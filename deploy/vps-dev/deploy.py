"""Root-only UCG DEV switch. The SSH account supplies bytes, never commands or configuration."""
import contextlib
import fcntl
import gzip
import hashlib
import json
import os
from pathlib import Path
import pwd
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import urllib.request


ROOT = Path('/opt/ucg-dev/automation')
STATE = ROOT / 'versions.json'
INCOMING = Path('/var/lib/ucg-deploy/incoming')
ARCHIVE = INCOMING / 'images.tar.gz'
RECEIPT = Path('/run/ucg-dev-deploy.receipt')
PROJECT = 'ucg-vps-dev'
DB = PROJECT + '-db-1'
PRIVATE = '/home/ubuntu/.config/ucg-vps-dev'
BACKUP = '/usr/local/sbin/ucg-restic-backup'
RESTORE = '/etc/ucg-dev-backup/ucg-test-restore.sh'
REPO = 'sloumach/ucg-plateform'
MIB = 1024 ** 2
MAX_ARCHIVE = 512 * MIB
MIGRATIONS = 'b705da4f8b350185b4d9707ae044e6bd7b462216074425be4de3530dfadfdb65'
# Approved migration tree, Compose blob and smoke script blob, in workflow order.
COMPAT = ('7b7061599a67c35478e35c442160b5afc492c135-'
          'e353f498bef30ff5ab64fb02ab3c95e7e5481b67-'
          'e7a6dade85d7c56e2bef9a733c916e27129a07ea')
PINNED = {
    'compose.yaml': 'f00343e576e96e23a8a5b6e716f265cdcf5602f0130bdd7a58aa6190e2069639',
    'check.sh': '25cfce9b9cda90ee560be6f9399094a6bbe60d0415f34773c899840e7379737d',
    BACKUP: '848e055eb9f203c3fcf8e92573a59d7e066abd7d4f7f32175de71eedc4fff428',
    RESTORE: 'a502ec32453e2578938141ad98f02a8dbfb6f72ef6463b1676dabd9c2b6dfb5f',
}


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def output(*args):
    return run(*args, stdout=subprocess.PIPE, text=True).stdout.strip()


def github(path):
    request = urllib.request.Request('https://api.github.com/repos/' + REPO + '/' + path,
                                     headers={'Cache-Control': 'no-cache'})
    with urllib.request.urlopen(request, timeout=20) as response:
        return json.load(response)


def approved(digest):
    sha = github('git/ref/heads/main')['object']['sha']
    require(re.fullmatch('[a-f0-9]{40}', sha), 'Invalid main revision')
    runs = github('actions/workflows/release-candidate.yml/runs?branch=main&event=push'
                  f'&head_sha={sha}&per_page=1')['workflow_runs']
    require(len(runs) == 1, 'Missing preparation')
    job = runs[0]
    require(job['head_repository']['full_name'] == REPO and job['head_sha'] == sha
            and job['head_branch'] == 'main' and job['event'] == 'push'
            and job['status'] == 'completed' and job['conclusion'] == 'success',
            'Latest main push not ready')
    artifacts = github(f"actions/runs/{int(job['id'])}/artifacts?per_page=100")['artifacts']
    prefix = f"ucg-proof-{int(job['run_attempt'])}-{digest}-{COMPAT}-"
    sizes = [a['name'][len(prefix):] for a in artifacts
             if a['expired'] is False and a['name'].startswith(prefix)]
    require(len(sizes) == 1 and re.fullmatch('[1-9][0-9]{0,9}', sizes[0]),
            'Missing or expired proof, wrong digest or changed migrations/Compose/checks')
    return sha, int(sizes[0])


def atomic(path, data, mode=0o600):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(data.encode())
        tmp.flush()
        os.fchmod(tmp.fileno(), mode)
        os.fsync(tmp.fileno())
    os.replace(tmp.name, path)


def tag(rev, kind):
    require(re.fullmatch('[a-f0-9]{40}', rev) and kind in ('php', 'web'), 'Invalid release')
    return f'{PROJECT}-{kind}:{rev}'


def image_id(name):
    info = output('docker', 'image', 'inspect', '-f', '{{.Id}} {{.Os}}/{{.Architecture}}', name)
    require(re.fullmatch('sha256:[0-9a-f]{64} linux/amd64', info), 'Unexpected image platform')
    return info.split()[0]


def release(sha):
    return dict(sha=sha, php=image_id(tag(sha, 'php')), web=image_id(tag(sha, 'web')))


def compose(version, *args):
    run('docker', 'compose', '-p', PROJECT, '--env-file', PRIVATE + '/runtime.conf',
        '--env-file', PRIVATE + '/realtime.conf', '-f', str(ROOT / 'compose.yaml'), *args,
        env=dict(os.environ, UCG_RELEASE_SHA=version['sha']))


def verify(version):
    require(release(version['sha']) == version, 'Image changed')
    compose(version, 'config', '--quiet')


def inspect(name, template):
    return output('docker', 'container', 'inspect', '-f', template, name)


def database():
    status = inspect(DB, '{{.Id}} {{.State.StartedAt}} {{.State.Health.Status}}')
    require(status.endswith(' healthy'), 'PostgreSQL unavailable')
    return status


def volume(name, destination, suffix):
    mounts = inspect(name, '{{range .Mounts}}{{println .Destination .Name}}{{end}}')
    require(f'{destination} {PROJECT}_{suffix}' in mounts.splitlines(), 'Wrong volume on ' + name)


def check(version, db):
    verify(version)
    require(database() == db, 'PostgreSQL changed')
    volume(DB, '/var/lib/postgresql/data', 'pgdata')
    rows = run('docker', 'exec', DB, 'psql', '-X', '-w', '-U', 'ucg', '-d', 'ucg_platform',
               '-v', 'ON_ERROR_STOP=1', '-Atc', 'SELECT migration FROM migrations ORDER BY migration COLLATE "C";',
               stdout=subprocess.PIPE).stdout
    require(hashlib.sha256(rows).hexdigest() == MIGRATIONS, 'Unexpected migrations')
    for service in ('app', 'reverb', 'worker', 'scheduler', 'web'):
        name = f'{PROJECT}-{service}-1'
        kind = 'web' if service == 'web' else 'php'
        if kind == 'php':
            volume(name, '/app/storage', 'storage')
        state = inspect(name, '{{.Image}} {{.Config.Image}} {{.State.Status}} '
                        '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}')
        health = 'none' if service in ('worker', 'scheduler') else 'healthy'
        require(state == f"{version[kind]} {tag(version['sha'], kind)} running {health}",
                'Unexpected state for ' + name)
    run('bash', './check.sh', '18081')


def activate(version, db):
    verify(version)
    up = ('up', '-d', '--no-deps', '--no-build', '--pull', 'never')
    compose(version, *up, '--wait', '--wait-timeout', '120', 'app', 'reverb', 'web')
    compose(version, *up, 'worker', 'scheduler')
    time.sleep(6)
    check(version, db)
    for service in ('worker', 'scheduler'):
        require(inspect(f'{PROJECT}-{service}-1', '{{.RestartCount}}') == '0', service + ' restarted')


def capacity():
    docker = Path(output('docker', 'info', '-f', '{{.DockerRootDir}}'))
    require(docker.stat().st_dev == ROOT.stat().st_dev == INCOMING.stat().st_dev,
            'Reassess capacity for split filesystems')
    free = shutil.disk_usage(docker).free
    require(free >= 1280 * MIB, 'Less than 1.25 GiB free')
    memory = re.search(r'MemAvailable:\s+(\d+)', Path('/proc/meminfo').read_text())
    require(memory and int(memory[1]) >= 524288, 'Less than 512 MiB RAM available')
    return free


def remove_images(images):
    in_use = output('docker', 'ps', '-a', '--format', '{{.Image}}').splitlines()
    for name, expected in images.items():
        require(image_id(name) == expected, 'Unrecognized image ' + name)
        require(name not in in_use, 'Image tag in use')
    for name in images:
        run('docker', 'image', 'rm', '--no-prune', name)


def retire(state, target, *, before_import=False):
    previous = state['previous']
    if not previous or previous['sha'] in (state['active']['sha'], target):
        return
    remove_images({tag(previous['sha'], k): previous[k] for k in ('php', 'web')})
    if before_import:
        state['previous'] = None
        atomic(STATE, json.dumps(state))


def import_images(state, source, sha, size):
    total = 0
    with gzip.GzipFile(fileobj=source) as archive:
        while chunk := archive.read(MIB):
            total += len(chunk)
            require(total <= 1280 * MIB, 'Archive too large')
    # Allow for both the Docker import workspace and all new layers, even without reuse.
    # The import workspace goes away before backup, which requires 1.25 GiB free.
    needed = max(total + size + 896 * MIB, size + 1280 * MIB)
    if capacity() < needed:
        retire(state, sha, before_import=True)
    require(capacity() >= needed, 'Insufficient space to import safely')
    source.seek(0)
    run('docker', 'image', 'load', '-q', stdin=source)
    return release(sha)


def prepare(state):
    uid = pwd.getpwnam('ucg-deploy').pw_uid
    info = ARCHIVE.lstat()
    require(stat.S_ISREG(info.st_mode) and stat.S_IMODE(info.st_mode) == 0o600
            and info.st_nlink == 1 and info.st_uid == uid and 0 < info.st_size <= MAX_ARCHIVE,
            'Invalid incoming file')
    require(capacity() >= info.st_size + 1280 * MIB, 'No space for protected copy')
    with tempfile.TemporaryFile(dir=ROOT) as source:
        # The sender cannot change the bytes between verification and docker load.
        run('runuser', '-u', 'ucg-deploy', '--', 'head', '-c', str(MAX_ARCHIVE + 1),
            str(ARCHIVE), stdout=source, timeout=90)
        require(source.tell() == info.st_size, 'Transfer changed')
        source.seek(0)
        digest = hashlib.sha256()
        while chunk := source.read(MIB):
            digest.update(chunk)
        sha, size = approved(digest.hexdigest())
        require(os.path.samestat(info, ARCHIVE.lstat()), 'Transfer replaced')
        ARCHIVE.unlink()
        source.seek(0)
        if sha == state['active']['sha']:
            return state['active'], digest.hexdigest()
        return import_images(state, source, sha, size), digest.hexdigest()


def switch(state, target, db, digest):
    active = state['active']
    verify(target)
    capacity()
    run(BACKUP, 'backup')
    run('bash', RESTORE)
    capacity()
    check(active, db)
    if digest:
        require(approved(digest)[0] == target['sha'], 'Candidate superseded')
    try:
        activate(target, db)
        atomic(STATE, json.dumps(dict(state, active=target, previous=active)))
    except (RuntimeError, OSError, subprocess.SubprocessError):
        print('Switch failed, restoring ' + active['sha'])
        activate(active, db)
        print('UCG ROLLBACK OK')
        raise
    print('UCG DEPLOY OK ' + target['sha'])
    retire(state, target['sha'])


def deploy(state, db):
    RECEIPT.unlink(missing_ok=True)
    target, digest = prepare(state)
    if target != state['active']:
        try:
            switch(state, target, db, digest)
        except (RuntimeError, OSError, subprocess.SubprocessError):
            # An unused candidate can otherwise prevent even the next transfer.
            # Keep both versions if the rollback is uncertain or state already advanced.
            if json.loads(STATE.read_text()) == state and target != state['previous']:
                check(state['active'], db)
                remove_images({tag(target['sha'], k): target[k] for k in ('php', 'web')})
            raise
    atomic(RECEIPT, f"UCG_DEPLOYED {target['sha']} {digest}\n", 0o644)


def main(mode):
    require(os.geteuid() == 0, 'Root required')
    os.umask(0o077)
    os.environ.clear()
    os.environ.update(PATH='/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
                      HOME='/root', LC_ALL='C', UCG_WEB_PORT='18081', COMPOSE_REMOVE_ORPHANS='false')
    os.chdir(ROOT)
    with contextlib.ExitStack() as stack:
        lock = os.open('/run/lock/ucg-dev-switch.lock', os.O_CREAT | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
        stack.callback(os.close, lock)
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        directory = os.open(INCOMING, os.O_DIRECTORY | os.O_NOFOLLOW)
        stack.callback(os.close, directory)
        fcntl.flock(directory, fcntl.LOCK_EX | fcntl.LOCK_NB)
        for path, digest in PINNED.items():
            require(hashlib.sha256(Path(path).read_bytes()).hexdigest() == digest, 'Modified ' + path)
        state = json.loads(STATE.read_text())
        db = database()
        check(state['active'], db)
        capacity()
        if mode == 'check':
            print('UCG PRECHECK OK')
        elif mode == 'rollback':
            require(state['previous'], 'No previous version')
            switch(state, state['previous'], db, None)
        elif mode == 'apply':
            deploy(state, db)
        else:
            raise RuntimeError('Expected check, apply or rollback')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) == 2 else 'check')
