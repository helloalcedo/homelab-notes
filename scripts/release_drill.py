#!/usr/bin/env python3
"""Compare two publication checks on the same, isolated Hugo build.

The fixture is a pinned, public revision of this project. It supplies both
the site and its old verifier. Neither public/ nor the working tree is edited.
"""

import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parents[1]
REFERENCE = "3d8a1a06fb8525102a68d4ff61d3c93c1b78ce6d"
BASE = "https://example.invalid/homelab-notes/"


def build(folder):
    source = folder / "source"
    target = folder / "site"
    snapshot = folder / "reference.zip"
    subprocess.run(["git", "archive", "--format=zip", f"--output={snapshot}", REFERENCE],
                   cwd=ROOT, check=True)
    # Only unpack the hard-coded reference, never a supplied archive.
    with zipfile.ZipFile(snapshot) as archive:
        archive.extractall(source)
    subprocess.run([
        os.environ.get("HUGO_BIN", "hugo"), "--minify", "--environment", "production",
        "--panicOnWarning", "--quiet", "--baseURL", BASE, "--destination", str(target),
    ], cwd=source, check=True)
    return source / "scripts/verify-site.py", target


def check(verifier, target, expected_reason):
    result = subprocess.run([
        sys.executable, str(verifier), "--public-dir", str(target), "--base-url", BASE,
    ], capture_output=True, text=True)
    if result.returncode == 0:
        return "pass"
    # A crash or an unrelated diagnostic cannot count as a successful rejection.
    if result.returncode == 1 and "Site verification failed" in result.stderr and expected_reason in result.stderr:
        return "block"
    raise RuntimeError(result.stderr.strip() or "verifier failed without a diagnostic")


def drill(folder):
    old, target = build(folder)
    new = ROOT / "scripts/verify-site.py"
    script, = target.glob("js/landing.*.js")
    index = target / "index.json"
    entries = json.loads(index.read_bytes())
    entries[0]["url"] = "/homelab-notes/notes/not-published/"
    scenarios = [
        ("intact", None, None, "", "pass", "pass"),
        ("missing-script", script, None, "points to missing", "block", "block"),
        ("missing-index", index, None, "missing search index", "pass", "block"),
        ("stale-link", index, json.dumps(entries).encode(), "unknown search URL", "pass", "block"),
        ("changed-script", script, script.read_bytes() + b"\n", "integrity mismatch", "pass", "block"),
    ]
    cases = []
    for name, path, replacement, reason, before, after in scenarios:
        if path:
            original = path.read_bytes()
            if replacement is None:
                path.unlink()
            else:
                path.write_bytes(replacement)
        try:
            cases.append({
                "case": name,
                "before": check(old, target, reason),
                "after": check(new, target, reason),
                "expected_before": before,
                "expected_after": after,
            })
        finally:
            if path:
                path.write_bytes(original)
    return {"commit": REFERENCE, "cases": cases}


def main():
    try:
        with tempfile.TemporaryDirectory() as tmp:
            report = drill(Path(tmp))
    except (subprocess.CalledProcessError, OSError, ValueError, RuntimeError) as exc:
        print(f"Check Git history, Hugo and the verification output: {exc}", file=sys.stderr)
        return 2
    print(json.dumps(report, indent=2))
    return int(any(case[stage] != case["expected_" + stage]
                   for case in report["cases"] for stage in ("before", "after")))


if __name__ == "__main__":
    raise SystemExit(main())
