#!/bin/bash
# Local integration test. All account and key changes stay inside this disposable container.
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
if command -v cygpath >/dev/null; then
    root=$(cygpath -m "$root")
    export MSYS_NO_PATHCONV=1
fi
docker run --rm -i --network none --mount "type=bind,source=$root,target=/src,readonly" \
    --entrypoint /bin/bash node:24-bookworm -s <<'CONTAINER'
set -euo pipefail
home=/var/lib/ucg-deploy
keys=$home/.ssh/authorized_keys
useradd -d "$home" -M -s /bin/sh ucg-deploy
install -d -m 750 -o root -g ucg-deploy "$home" "$home/.ssh"
cd /tmp
ssh-keygen -q -t ed25519 -N '' -f test_key
fp=$(ssh-keygen -lf test_key.pub | awk '{print $2}')
printf 'restrict,command="/bin/echo UCG_SSH_DEV_OK" %s\n' "$(cat test_key.pub)" > original
install -m 640 -o root -g ucg-deploy original "$keys"
if bash /src/install-receiver.sh 2>error; then exit 1; fi
grep -q 'unexpected deployment key' error
cmp original "$keys"
sed -E "s|SHA256:[A-Za-z0-9+/]{43}|$fp|" /src/install-receiver.sh > install-test.sh
cp /src/receive.sh .
bash install-test.sh
cmp original "$keys.before-transfer"
printf 'restrict,command="/usr/local/bin/ucg-receive-dev" %s\n' "$(cat test_key.pub)" > expected
cmp expected "$keys"
[[ $(stat -c %U:%G:%a "$keys") == root:ucg-deploy:640 ]]
[[ $(stat -c %U:%G:%a /usr/local/bin/ucg-receive-dev) == root:root:755 ]]
if bash install-test.sh 2>error; then exit 1; fi
cmp expected "$keys"
runuser -u ucg-deploy -- bash -s <<'TEST'
#!/bin/bash
# Run in a disposable container only, as the isolated ucg-deploy test user.
set -euo pipefail
[[ -f /.dockerenv && $(id -un) == ucg-deploy ]]
cd /var/lib/ucg-deploy/incoming
[[ -z $(ls -A) ]]
receiver=/usr/local/bin/ucg-receive-dev
send() { SSH_ORIGINAL_COMMAND="$1" "$receiver"; }
reject() {
    if send "$1" <<< "$2" 2>/dev/null; then echo 'Unexpected acceptance' >&2; exit 1; fi
    [[ ! -e .upload && $(sha256sum images.tar.gz | cut -d' ' -f1) == "$digest" ]]
}
revision=$(printf 'a%.0s' {1..40})
digest=$(printf 'test\n' | sha256sum | cut -d' ' -f1)
command="ucg-receive $revision $digest"
[[ $(send 'echo UCG_ORIGINAL_TEST') == UCG_SSH_DEV_OK ]]
for attempt in 1 2; do
    [[ $(send "$command 5" <<< test) == "UCG_RECEIVED $revision $digest 5" ]]
    [[ $(stat -c %a images.tar.gz) == 600 ]]
done
reject '' ''
reject 'id' ''
reject 'sftp' ''
reject 'ucg-activate main' ''
reject 'ucg-activate; id' ''
reject 'ucg-activate' ''
reject "$command 5; echo ok" test
reject "$command 5" bad
reject "$command 5" longer
reject "$command 5" fake
reject "$command 0" ''
reject "$command 536870913" ''
reject "ucg-receive bad $digest 5" test
reject "ucg-receive $revision Z 5" test
exec 8<.
flock -n 8
reject "$command 5" test
flock -u 8
echo 'Receiver OK - receipt, retry, permissions, denied commands, bounds, checksum, lock, previous archive preserved'
TEST
cp -p "$keys.before-transfer" "$keys"
cmp original "$keys"
echo 'Installation and rollback OK'
CONTAINER
