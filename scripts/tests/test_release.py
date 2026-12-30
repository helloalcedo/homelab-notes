"""Verify the production checker from the command line, including subpaths."""

import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


CHECKER = Path(__file__).resolve().parents[1] / "verify-site.py"
BASE = "https://example.invalid/site/"
ARTICLE_URL = "/site/notes/example/"
RECORD = {"title": "검증", "url": ARTICLE_URL}
ASSET = b"console.log(1);"
HASH = "sha256-" + base64.b64encode(hashlib.sha256(ASSET).digest()).decode()


class Release(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.site = Path(temp.name)
        path = self.site / "notes/example"
        path.mkdir(parents=True)
        self.article = path / "index.html"
        self.html = f"""
            <title>검증</title>
            <link rel="canonical" href="{ARTICLE_URL}">
            <meta property="og:type" content="article">
            <script src="/site/main.js" integrity="{HASH}"></script>
            <body data-search-index="/site/index.json"><h1 id="example">검증</h1></body>
        """
        self.article.write_text(self.html)
        self.script = self.site / "main.js"
        self.script.write_bytes(ASSET)
        self.index = self.site / "index.json"
        self.index.write_text(json.dumps([RECORD]))
        (self.site / "sitemap.xml").write_text(f"<urlset><url><loc>{BASE}notes/example/</loc></url></urlset>")

    def check(self, error=None):
        result = subprocess.run([
            sys.executable, str(CHECKER), "--public-dir", str(self.site), "--base-url", BASE,
        ], capture_output=True, text=True)
        self.assertEqual(result.returncode, int(bool(error)), result.stderr)
        if error:
            self.assertIn(error, result.stderr)

    def test_intact_and_modified_scripts(self):
        self.check()
        self.script.write_bytes(ASSET + b"\n")
        self.check("integrity mismatch")
        self.script.unlink()
        self.check("points to missing")

    def test_missing_and_conflicting_integrity_attributes(self):
        self.article.write_text(self.html + '<script src="/site/main.js"></script>')
        self.check("integrity mismatch")
        self.article.write_text(self.html + '<link rel="stylesheet" href="/site/site.css">')
        (self.site / "site.css").touch()
        self.check("integrity mismatch")

    def test_interactive_study_must_ship_the_mask_and_static_fallback(self):
        self.article.write_text(self.html + (
            '<density-study data-map="/site/samples.jpg">'
            '<img src="/site/still.png"></density-study>'
        ))
        self.check("samples.jpg")
        (self.site / "samples.jpg").touch()
        self.check("still.png")
        (self.site / "still.png").touch()
        self.check()

    def test_search_index_is_required_even_with_static_links(self):
        self.index.unlink()
        self.check("missing search index")
        self.index.write_text("[")
        self.check("invalid search index")
        self.index.write_text("{}")
        self.check("expected an array")

    def test_search_requires_exactly_one_usable_entry_per_article(self):
        for records, issue in [
            ([], "missing article"),
            ([RECORD, RECORD], "duplicate search URL"),
            ([{**RECORD, "url": "/notes/example/"}], "unknown search URL"),
            ([{**RECORD, "url": "https://elsewhere.invalid/"}], "unknown search URL"),
            ([{**RECORD, "title": ""}], "invalid search entry"),
        ]:
            with self.subTest(issue=issue):
                self.index.write_text(json.dumps(records))
                self.check(issue)

    def test_article_must_reference_the_index(self):
        self.article.write_text(self.html.replace("/site/index.json", "/index.json"))
        self.check("wrong search index URL")
        self.article.write_text(self.html.replace("data-search-index", "data-old"))
        self.check("missing search index URL")

    def test_duplicate_id_and_missing_social_image(self):
        self.article.write_text(self.html + '<a id="example">test</a>')
        self.check("duplicate ID")
        self.article.write_text(self.html + '<meta property="og:image" content="/site/unavailable.png">')
        self.check("og:image points to missing")
