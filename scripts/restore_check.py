#!/usr/bin/env python3
"""Check a trusted Git bundle and a ZIP against an independently recorded commit.

Supply a self-contained bundle with HEAD or a single branch. Compare regular
files with UTF-8 paths only. Read ZIP members as streams, never extract them.
Use in a clean Git environment with trusted inputs and checkout filters.
"""

import argparse
from collections import Counter
import json
from pathlib import Path
import re
import stat
import subprocess
import tempfile
import zipfile
import zlib


def git(folder, *args):
    return subprocess.run(
        ["git", "-C", str(folder), *args], check=True, capture_output=True,
    ).stdout


def same_bytes(file, archive, member):
    if file.stat().st_size != member.file_size:
        return False
    with file.open("rb") as original, archive.open(member) as candidate:
        while chunk := original.read(65536):
            if candidate.read(len(chunk)) != chunk:
                return False
        return not candidate.read(1)


def compare(root, archive, prefix):
    names = git(root, "ls-files", "--stage", "-z").decode("utf-8").split("\0")
    files = {}
    for record in filter(None, names):
        metadata, name = record.split("\t", 1)
        if metadata.split()[0] not in ("100644", "100755"):
            return {"result": "unsupported", "path": name}
        files[prefix + name] = root / name

    members = [entry for entry in archive.infolist() if not entry.is_dir()]
    counts = Counter(entry.filename for entry in members)
    # Report the structural cause before opening any member, including duplicates
    # that a filename -> entry dictionary would silently collapse.
    for kind, paths in (
        ("duplicate", {name for name, count in counts.items() if count > 1}),
        ("missing", files.keys() - counts.keys()),
        ("extra", counts.keys() - files.keys()),
    ):
        if paths:
            return {"result": kind, "path": min(paths)}
    for entry in members:
        if stat.S_IFMT(entry.external_attr >> 16) not in (0, stat.S_IFREG):
            return {"result": "unsupported", "path": entry.filename}
        if not same_bytes(files[entry.filename], archive, entry):
            return {"result": "changed", "path": entry.filename}
    return {"result": "match", "files": len(files)}


def select_branch(folder, bundle):
    # Without HEAD, clone can leave an unborn default branch even when it
    # restored every object. Never guess which tip to compare in a multi-branch bundle.
    heads = git(folder, "bundle", "list-heads", str(bundle)).decode().splitlines()
    refs = [head.partition(" ")[2] for head in heads]
    if "HEAD" in refs:
        return []
    branches = [ref.removeprefix("refs/heads/") for ref in refs if ref.startswith("refs/heads/")]
    if len(branches) == 1:
        return ["--branch=" + branches[0]]
    return None


def verify(bundle, archive, commit, prefix="homelab-notes/"):
    if not re.fullmatch(r"[a-f0-9]{40}|[a-f0-9]{64}", commit):
        return {"result": "invalid-reference"}
    if not bundle.is_file():
        return {"result": "invalid-bundle"}
    with tempfile.TemporaryDirectory() as staging:
        root = Path(staging) / "restored"
        try:
            bundle = bundle.resolve()
            options = select_branch(staging, bundle)
            if options is None:
                return {"result": "ambiguous-reference"}
            # No other repository supplies objects during a real recovery.
            git(staging, "clone", "--quiet", "--no-local", "--no-checkout",
                *options, str(bundle), str(root))
            git(root, "fsck", "--full")
            actual = git(root, "rev-parse", "HEAD").decode().strip()
            if actual != commit:
                return {"result": "wrong-commit", "actual": actual}
            git(root, "-c", "core.autocrlf=false", "-c", "core.hooksPath=/dev/null",
                "checkout", "--quiet", "--detach", commit)
        except (subprocess.CalledProcessError, UnicodeDecodeError):
            return {"result": "invalid-bundle"}
        try:
            with zipfile.ZipFile(archive) as snapshot:
                return compare(root, snapshot, prefix)
        except (zipfile.BadZipFile, EOFError, zlib.error, RuntimeError):
            return {"result": "invalid-zip"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--commit", required=True, help="full expected commit ID, recorded separately")
    parser.add_argument("--prefix", default="homelab-notes/", help="exact folder prefix in ZIP")
    args = parser.parse_args()
    try:
        result = verify(args.bundle, args.archive, args.commit, args.prefix)
    except (OSError, subprocess.CalledProcessError, UnicodeError) as exc:
        parser.exit(2, f"Cannot complete check: {exc}\n")
    print(json.dumps(result, ensure_ascii=False))
    return 0 if result["result"] == "match" else 1


if __name__ == "__main__":
    raise SystemExit(main())
