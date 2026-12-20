"""Offline tests with synthetic images, isolated state and no access to the Docker socket."""
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import call, patch

import deploy as dev


def version(letter):
    return dict(sha=letter * 40, php='php-' + letter, web='web-' + letter)


OLD, LIVE, NEW = map(version, 'abc')
DIGEST = 'd' * 64


class ApprovalTest(unittest.TestCase):
    def setUp(self):
        self.job = dict(id=5, run_attempt=2, head_repository=dict(full_name=dev.REPO),
                        head_sha=NEW['sha'], head_branch='main', event='push',
                        status='completed', conclusion='success')
        self.proof = dict(name=f'ucg-proof-2-{DIGEST}-{dev.COMPAT}-820000000', expired=False)

    def approve(self):
        responses = [dict(object=dict(sha=NEW['sha'])), dict(workflow_runs=[self.job]),
                     dict(artifacts=[self.proof])]
        with patch.object(dev, 'github', side_effect=responses):
            return dev.approved(DIGEST)

    def test_success(self):
        self.assertEqual(self.approve(), (NEW['sha'], 820000000))

    def test_failed_stale_or_forked_run(self):
        for key, value in dict(head_sha=LIVE['sha'], head_repository=dict(full_name='someone/fork'),
                               event='pull_request', status='in_progress', conclusion='failure',
                               head_branch='staging', run_attempt=3).items():
            with self.subTest(key=key), patch.dict(self.job, {key: value}), self.assertRaises(RuntimeError):
                self.approve()

    def test_proof_must_match_digest_and_schema_and_be_current(self):
        name = self.proof['name']
        for changes in [dict(expired=True), dict(name=name.replace(DIGEST, '0' * 64)),
                        dict(name=name.replace(dev.COMPAT, 'different'))]:
            with patch.dict(self.proof, changes), self.assertRaises(RuntimeError):
                self.approve()


class SwitchTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.state = dict(active=LIVE, previous=OLD)
        for key, value in dict(ROOT=self.root, STATE=self.root / 'state', RECEIPT=self.root / 'receipt',
                               ARCHIVE=self.root / 'images.tar.gz').items():
            self.mock(key, value)
        dev.STATE.write_text(json.dumps(self.state))
        for key in ('activate', 'check', 'verify', 'remove_images', 'run', 'capacity', 'approved'):
            setattr(self, key, self.mock(key))
        self.capacity.return_value = 3000 * dev.MIB
        self.approved.return_value = (NEW['sha'], 820000000)

    def mock(self, key, *args):
        p = patch.object(dev, key, *args)
        self.addCleanup(p.stop)
        return p.start()

    def switch(self):
        dev.switch(self.state, NEW, 'db', DIGEST)

    def test_switch_preserves_last_working_version(self):
        self.switch()
        self.assertEqual(self.run.call_args_list, [call(dev.BACKUP, 'backup'), call('bash', dev.RESTORE)])
        self.activate.assert_called_once_with(NEW, 'db')
        self.assertEqual(json.loads(dev.STATE.read_text()), dict(active=NEW, previous=LIVE))
        self.remove_images.assert_called_once_with({dev.tag(OLD['sha'], k): OLD[k] for k in ('web', 'php')})

    def test_backup_or_restore_drill_failure_does_not_switch(self):
        for calls in ([], [None]):
            self.run.side_effect = calls + [subprocess.CalledProcessError(1, 'restic')]
            with self.assertRaises(subprocess.CalledProcessError):
                self.switch()
        self.activate.assert_not_called()
        self.remove_images.assert_not_called()

    def test_newer_commit_during_backup(self):
        self.approved.return_value = ('f' * 40, 820000000)
        with self.assertRaises(RuntimeError):
            self.switch()
        self.activate.assert_not_called()

    def test_health_failure_restores_live_and_reports_failure(self):
        self.activate.side_effect = [RuntimeError('health'), None]
        with self.assertRaisesRegex(RuntimeError, 'health'):
            self.switch()
        self.assertEqual(self.activate.call_args_list, [call(NEW, 'db'), call(LIVE, 'db')])
        self.assertEqual(json.loads(dev.STATE.read_text()), self.state)
        self.remove_images.assert_not_called()

    def test_no_receipt_on_failure_and_only_rejected_candidate_removed(self):
        self.mock('prepare').return_value = NEW, DIGEST
        dev.RECEIPT.write_text('stale')
        self.activate.side_effect = [RuntimeError('health'), None]
        with self.assertRaisesRegex(RuntimeError, 'health'):
            dev.deploy(self.state, 'db')
        self.assertFalse(dev.RECEIPT.exists())
        self.remove_images.assert_called_once_with({dev.tag(NEW['sha'], k): NEW[k] for k in ('web', 'php')})

    def test_failed_rollback_preserves_images(self):
        self.mock('prepare').return_value = NEW, DIGEST
        self.activate.side_effect = [RuntimeError('health'), RuntimeError('rollback')]
        self.check.side_effect = [None, RuntimeError('uncertain')]
        with self.assertRaisesRegex(RuntimeError, 'uncertain'):
            dev.deploy(self.state, 'db')
        self.assertFalse(dev.RECEIPT.exists())
        self.remove_images.assert_not_called()

    def test_receipt_matches_workflow_on_retry_without_backup(self):
        self.mock('prepare').return_value = LIVE, DIGEST
        dev.deploy(self.state, 'db')
        self.assertEqual(dev.RECEIPT.read_text(), f"UCG_DEPLOYED {LIVE['sha']} {DIGEST}\n")
        self.run.assert_not_called()

    def test_manual_rollback_keeps_both_versions(self):
        dev.switch(self.state, OLD, 'db', None)
        self.assertEqual(json.loads(dev.STATE.read_text()), dict(active=OLD, previous=LIVE))
        self.remove_images.assert_not_called()

    def test_low_space_never_removes_active_or_imports_without_reserve(self):
        self.capacity.return_value = 1400 * dev.MIB
        with self.assertRaises(RuntimeError):
            dev.import_images(self.state, io.BytesIO(gzip.compress(b'archive')), NEW['sha'], 820000000)
        self.run.assert_not_called()
        self.remove_images.assert_called_once_with({dev.tag(OLD['sha'], k): OLD[k] for k in ('web', 'php')})
        self.assertEqual(json.loads(dev.STATE.read_text()), dict(active=LIVE, previous=None))

    def test_already_active_only_consumes_verified_archive(self):
        payload = b'already active'
        dev.ARCHIVE.write_bytes(payload)
        dev.ARCHIVE.chmod(0o600)
        self.approved.return_value = (LIVE['sha'], 100)
        self.run.side_effect = lambda *args, **kw: kw['stdout'].write(payload)
        with patch('pwd.getpwnam') as account:
            account.return_value.pw_uid = os.getuid()
            self.assertEqual(dev.prepare(self.state), (LIVE, hashlib.sha256(payload).hexdigest()))
        self.assertFalse(dev.ARCHIVE.exists())
        self.assertEqual(self.run.call_count, 1)
        self.activate.assert_not_called()

    def test_symlink_refused_before_copy(self):
        dev.ARCHIVE.symlink_to(dev.STATE)
        with patch('pwd.getpwnam'), self.assertRaises(RuntimeError):
            dev.prepare(self.state)
        self.run.assert_not_called()
