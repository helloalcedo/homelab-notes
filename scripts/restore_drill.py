#!/usr/bin/env python3
"""Replay the published recovery experiment with a full local Git history."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

from restore_check import git, verify


ROOT = Path(__file__).resolve().parents[1]
REFERENCE = "3d8a1a06fb8525102a68d4ff61d3c93c1b78ce6d"
TARGET = "homelab-notes/hugo.toml"


def modified_zip(source, destination, fault):
    # Use valid ZIP files and recompute the CRC even for the one-byte edit.
    with zipfile.ZipFile(source) as before, zipfile.ZipFile(destination, "w") as after:
        for member in before.infolist():
            data = before.read(member)
            if member.filename == TARGET:
                if fault == "missing":
                    continue
                if fault == "changed":
                    data = bytes([data[0] ^ 1]) + data[1:]
            after.writestr(member, data)
        if fault == "extra":
            after.writestr("homelab-notes/extra.txt", b"extra\n")


def drill(folder):
    repo = folder / "source.git"
    git(folder, "init", "--bare", "-q", str(repo))
    # Import only the public reference and its ancestors. Do not touch the
    # caller's branch, worktree, staging area or local configuration.
    git(repo, "fetch", "--quiet", "--no-tags", str(ROOT), REFERENCE)
    git(repo, "update-ref", "--no-deref", "HEAD", REFERENCE)
    bundle, archive = folder / "backup.bundle", folder / "backup.zip"
    git(repo, "bundle", "create", str(bundle), "HEAD")
    git(repo, "archive", "--format=zip", "--prefix=homelab-notes/", "-o", str(archive), "HEAD")
    with zipfile.ZipFile(archive) as source:
        size = source.getinfo(TARGET).file_size

    cases = [{"expected": "match", **verify(bundle, archive, REFERENCE)}]
    for fault in ("missing", "extra", "changed"):
        damaged = folder / (fault + ".zip")
        modified_zip(archive, damaged, fault)
        cases.append({"expected": fault, **verify(bundle, damaged, REFERENCE)})

    previous = git(repo, "rev-parse", "HEAD^").decode().strip()
    git(repo, "update-ref", "--no-deref", "HEAD", previous)
    older = folder / "older.bundle"
    git(repo, "bundle", "create", str(older), "HEAD")
    cases.append({"expected": "wrong-commit", **verify(older, archive, REFERENCE)})
    return {"commit": REFERENCE, "file": TARGET, "bytes": size, "cases": cases}


def main():
    with tempfile.TemporaryDirectory() as tmp:
        try:
            report = drill(Path(tmp))
        except (subprocess.CalledProcessError, OSError) as exc:
            print(f"Drill failed. Check Git, disk space and the full history of {REFERENCE}: {exc}",
                  file=sys.stderr)
            return 2
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return int(any(case["result"] != case["expected"] for case in report["cases"]))


if __name__ == "__main__":
    raise SystemExit(main())
