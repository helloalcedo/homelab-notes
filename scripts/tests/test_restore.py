"""Exercise the real Git and ZIP formats without requiring a network or Git history."""

import json
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import unittest
import warnings
import zipfile


SCRIPTS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SCRIPTS))
from restore_check import git, verify  # noqa: E402

PREFIX = "homelab-notes/"
NAME = PREFIX + "설정/test file.bin"
DATA = bytes(range(256)) * 257  # Change a byte after the first 64 KiB read.


class Recovery(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        source = self.root / "original"
        source.mkdir()
        git(source, "init", "--quiet", "-b", "test/recovery")
        entry = source / NAME.removeprefix(PREFIX)
        entry.parent.mkdir()
        entry.write_bytes(DATA)
        (source / "empty").touch()
        git(source, "add", ".")
        git(source, "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
            "-c", "commit.gpgSign=false", "-c", "core.hooksPath=/dev/null",
            "commit", "--quiet", "-m", "Example")
        self.commit = git(source, "rev-parse", "HEAD").decode().strip()
        self.source = source
        self.bundle = self.root / "site.bundle"
        self.archive = self.root / "site.zip"
        git(source, "bundle", "create", str(self.bundle), "HEAD")
        git(source, "archive", "--format=zip", "--prefix=" + PREFIX,
            "--output=" + str(self.archive), "HEAD")

    def check(self):
        return verify(self.bundle, self.archive, self.commit)

    def rewrite(self, *entries):
        with zipfile.ZipFile(self.archive, "w", zipfile.ZIP_DEFLATED) as out:
            out.writestr(PREFIX + "empty", b"")
            for name, data in entries:
                out.writestr(name, data)

    def test_match_binary_unicode_and_empty_file(self):
        self.assertEqual(self.check(), {"result": "match", "files": 2})

    def test_single_branch_without_head(self):
        git(self.source, "bundle", "create", str(self.bundle), "test/recovery")
        self.assertEqual(self.check()["result"], "match")

    def test_does_not_guess_between_branches_without_head(self):
        git(self.source, "branch", "second")
        git(self.source, "bundle", "create", str(self.bundle), "--branches")
        self.assertEqual(self.check()["result"], "ambiguous-reference")

    def test_reference_is_required_and_independent(self):
        self.assertEqual(verify(self.bundle, self.archive, "HEAD")["result"], "invalid-reference")
        self.assertEqual(verify(self.bundle, self.archive, "0" * 40),
                         {"result": "wrong-commit", "actual": self.commit})

    def test_missing_extra_and_duplicate(self):
        self.rewrite()
        self.assertEqual(self.check(), {"result": "missing", "path": NAME})
        self.rewrite((NAME, DATA), ("../unexpected", b"extra"))
        self.assertEqual(self.check(), {"result": "extra", "path": "../unexpected"})
        with warnings.catch_warnings():
            warnings.filterwarnings("ignore", message="Duplicate name")
            self.rewrite((NAME, DATA), (NAME, DATA))
        self.assertEqual(self.check(), {"result": "duplicate", "path": NAME})

    def test_one_byte_and_length_changes(self):
        for data in (DATA[:-1] + b"!", DATA[:-1], DATA + b"\n"):
            with self.subTest(length=len(data)):
                self.rewrite((NAME, data))
                self.assertEqual(self.check(), {"result": "changed", "path": NAME})

    def test_rejects_symbolic_links(self):
        entry = zipfile.ZipInfo(NAME)
        entry.create_system = 3
        entry.external_attr = (stat.S_IFLNK | 0o777) << 16
        self.rewrite((entry, DATA))
        self.assertEqual(self.check(), {"result": "unsupported", "path": NAME})

    def test_invalid_inputs(self):
        self.archive.write_bytes(b"not a zip")
        self.assertEqual(self.check()["result"], "invalid-zip")
        self.bundle.write_bytes(b"not a bundle")
        self.assertEqual(self.check()["result"], "invalid-bundle")

    def test_cli_exit_codes(self):
        args = [sys.executable, str(SCRIPTS / "restore_check.py"),
                self.bundle, self.archive, "--commit", self.commit]
        ok = subprocess.run(args, capture_output=True)
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertEqual(json.loads(ok.stdout)["files"], 2)
        self.rewrite()
        mismatch = subprocess.run(args, capture_output=True)
        self.assertEqual(mismatch.returncode, 1, mismatch.stderr)
        self.assertEqual(json.loads(mismatch.stdout)["result"], "missing")
        self.archive.unlink()
        error = subprocess.run(args, capture_output=True)
        self.assertEqual(error.returncode, 2)
        self.assertIn(b"Cannot complete check", error.stderr)
