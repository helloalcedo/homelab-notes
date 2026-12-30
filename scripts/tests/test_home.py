"""Build the real templates against isolated publishing scenarios."""

import base64
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from html import unescape
from html.parser import HTMLParser


ROOT = Path(__file__).resolve().parents[2]


class Cards(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and "data-reader-link" in attrs:
            self.links.append(attrs["href"].rstrip("/").split("/")[-1])


class NavigationAndTour(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.site = Path(folder.name)
        for directory in ("assets", "layouts"):
            shutil.copytree(ROOT / directory, self.site / directory)
        shutil.copy(ROOT / "hugo.toml", self.site)
        for section in ("notes", "projects", "about", "search", "tour"):
            root = self.site / "content" / section
            root.mkdir(parents=True)
            (root / "_index.md").write_text(f'+++\ntitle = "{section}"\n+++\n')

    def add_record(self, section, slug, day, featured=False):
        post = self.site / "content" / section / f"{slug}.md"
        post.write_text(
            f'+++\ntitle = "{slug}"\ndate = 2020-01-{day:02d}\n'
            f'featured = {str(featured).lower()}\n+++\n'
        )

    def build(self):
        subprocess.run(
            [os.getenv("HUGO_BIN", "hugo"), "--source", str(self.site), "--quiet"],
            check=True,
        )

    def cards(self):
        self.build()
        cards = Cards()
        cards.feed((self.site / "public" / "tour" / "index.html").read_text(encoding="utf-8"))
        return cards.links

    def test_home_places_reading_after_the_cover_and_keeps_tour_separate(self):
        self.add_record("notes", "sample-note", 1, featured=True)
        self.build()
        html = (self.site / "public" / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="flight"', html)
        preview = html.split('data-preview="', 1)[1].split('"', 1)[0]
        self.assertTrue(base64.b64decode(unescape(preview), validate=True).startswith(b"\xff\xd8\xff"))
        self.assertIn('<summary aria-controls="destinations">', html)
        cover, reading = html.split('id="reading"', 1)
        self.assertIn('href="#reading" aria-label="아래 기록으로 이동"', cover)
        self.assertNotIn("sample-note", cover)
        self.assertIn('href="/homelab-notes/notes/sample-note/"', reading)
        self.assertIn('href="/homelab-notes/notes/"', reading)
        self.assertIn('href="#main"', reading)
        self.assertNotIn('id="project-heading"', reading)
        self.assertNotIn('id="story-particles"', html)
        self.assertNotIn('id="story-navigation"', html)
        self.assertNotIn("js/experience.", html)
        self.assertNotIn("data-search-index", html)
        self.assertIn("js/landing.", html)
        tour = (self.site / "public" / "tour" / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="story-particles"', tour)
        self.assertIn("js/experience.", tour)
        self.assertNotIn("js/landing.", tour)
        self.assertIn('class="story-brand" href="/homelab-notes/"', tour)
        menu = html.split('<nav id="destinations"', 1)[1].split("</nav>", 1)[0]
        for section in ("projects", "notes", "tour", "about", "search"):
            suffix = "#lab" if section == "tour" else ""
            self.assertIn(f'href="/homelab-notes/{section}/{suffix}"', menu)

    def test_home_has_no_empty_sections(self):
        self.build()
        html = (self.site / "public" / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="flight"', html)
        self.assertNotIn('id="reading"', html)
        self.assertNotIn('href="#reading"', html)

    def test_home_prioritizes_featured_project_and_three_newest_notes(self):
        self.add_record("projects", "picked", 1, featured=True)
        self.add_record("projects", "later", 2)
        for day in range(1, 5):
            self.add_record("notes", f"entry-{day}", day, featured=day == 1)
        self.build()
        html = (self.site / "public" / "index.html").read_text(encoding="utf-8")
        self.assertIn('href="/homelab-notes/projects/picked/"', html)
        self.assertNotIn("projects/later", html)
        self.assertNotIn("notes/entry-1", html)
        self.assertEqual(html.count('class="reading-note"'), 3)
        self.assertLess(html.index("notes/entry-4"), html.index("notes/entry-3"))
        self.assertLess(html.index("notes/entry-3"), html.index("notes/entry-2"))
        for day in range(2, 5):
            self.assertIn(f'datetime="2020-01-{day:02d}"', html)
            self.assertIn(f'aria-hidden="true">0{day}</span>', html)

    def test_two_cases_on_cover_can_differ_from_tour_and_pdf_is_optional(self):
        for day, slug in enumerate(["release", "restore", "third"], 1):
            self.add_record("projects", slug, day, featured=True)
        post = self.site / "content/projects/release.md"
        post.write_text(post.read_text().replace("date =", 'tour = true\ndate ='))

        self.assertEqual(self.cards(), ["release"])
        index = self.site / "public/index.html"
        home = index.read_text(encoding="utf-8")
        self.assertEqual(home.count('class="feature-link"'), 2)
        self.assertLess(home.index("projects/third/"), home.index("projects/restore/"))
        self.assertNotIn("projects/release/", home)
        self.assertNotIn("alcedo-portfolio.pdf", home)

        handout = self.site / "static/alcedo-portfolio.pdf"
        handout.parent.mkdir(exist_ok=True)
        handout.write_bytes(b"%PDF-1.7")
        self.build()
        home = index.read_text(encoding="utf-8")
        cover, reading = home.split('id="reading"', 1)
        for section in (cover, reading):
            self.assertIn('href="/homelab-notes/alcedo-portfolio.pdf"', section)

    def test_home_falls_back_to_newest_project_and_its_summary(self):
        self.add_record("projects", "first", 1)
        self.add_record("projects", "current", 2)
        path = self.site / "content" / "projects" / "current.md"
        path.write_text(path.read_text().replace("date =", 'summary = "최근 프로젝트 소개"\ndate ='))
        self.build()
        html = (self.site / "public" / "index.html").read_text(encoding="utf-8")
        self.assertIn('href="#reading"', html)
        self.assertIn('href="/homelab-notes/projects/current/"', html)
        self.assertIn("<p>최근 프로젝트 소개</p>", html)
        self.assertNotIn("projects/first", html)
        self.assertNotIn('id="notes-heading"', html)

    def test_empty_archives_skip_filters_and_lists(self):
        self.build()
        for section in ("projects", "notes"):
            html = (self.site / "public" / section / "index.html").read_text(encoding="utf-8")
            self.assertIn('class="empty-list"', html)
            for name in ("archive-count", "tag-filter", "record-list"):
                self.assertNotIn(f'class="{name}"', html)

        search = (self.site / "public/search/index.html").read_text(encoding="utf-8")
        self.assertIn("아직 공개한 기록이 없습니다.", search)
        self.assertNotIn('id="page-search"', search)
        tour = (self.site / "public/tour/index.html").read_text(encoding="utf-8")
        self.assertIn("아직 공개한 프로젝트가 없습니다.", tour)
        self.assertIn("공개 노트가 없습니다.", tour)
        self.assertNotIn("data-reader-link", tour)

    def test_search_has_a_static_list_without_the_index_or_javascript(self):
        self.add_record("projects", "one", 1)
        self.add_record("notes", "two", 2)
        source = self.site / "content/notes/two.md"
        source.write_text(source.read_text().replace('"two"', '"<b>記録</b> 👩🏽‍💻 یادداشت"'))
        self.build()
        html = (self.site / "public/search/index.html").read_text(encoding="utf-8")
        form, static_list = html.split('class="search-index-heading"', 1)
        self.assertIn("data-search-input disabled", form)
        self.assertIn('aria-describedby="page-search-status"', form)
        self.assertIn('href="/homelab-notes/projects/one/"', static_list)
        self.assertIn('href="/homelab-notes/notes/two/"', static_list)
        self.assertIn('&lt;b&gt;記録&lt;/b&gt; 👩🏽‍💻 یادداشت', static_list)
        self.assertNotIn("<b>記録</b>", static_list)

    def test_archive_numbers_and_adjacent_notes_share_the_same_order(self):
        self.add_record("projects", "unrelated", 2)
        for slug, day in (("last", 3), ("one", 1), ("other", 1), ("middle", 2)):
            self.add_record("notes", slug, day)
        self.build()
        notes = self.site / "public/notes"
        archive = (notes / "index.html").read_text(encoding="utf-8")
        rows = archive.split('class="note-row"')[1:]
        self.assertEqual(len(rows), 4)
        ordered = [row.split('href="', 1)[1].split('"', 1)[0] for row in reversed(rows)]
        self.assertEqual(ordered[-2:], ["/homelab-notes/notes/middle/", "/homelab-notes/notes/last/"])
        for i, url in enumerate(ordered):
            self.assertIn(f'class="row-index">0{i+1}</span>', rows[-i-1])
            page = (notes / url.rstrip("/").split("/")[-1] / "index.html").read_text(encoding="utf-8")
            self.assertIn(f'data-note-position="{i}" data-note-count="4"', page)
            if i:
                self.assertIn(f'href="{ordered[i-1]}" rel="prev"', page)
            if i + 1 < len(ordered):
                self.assertIn(f'href="{ordered[i+1]}" rel="next"', page)

    def test_notes_filter_only_offers_topics_with_published_notes(self):
        self.add_record("projects", "sample", 1)
        self.add_record("notes", "backup", 2)
        self.build()
        archive = self.site / "public" / "notes" / "index.html"
        self.assertNotIn('class="topic-picker"', archive.read_text(encoding="utf-8"))
        for slug, tags in (("projects/sample", '"shared", "project-only"'), ("notes/backup", '"shared"')):
            path = self.site / "content" / f"{slug}.md"
            path.write_text(path.read_text().replace("date =", f'tags = [{tags}]\ndate ='))
        self.build()
        html = archive.read_text(encoding="utf-8")
        topics = html.split('<details class="topic-picker">', 1)[1].split('</details>', 1)[0]
        self.assertIn('href="/homelab-notes/tags/shared/#notes"', topics)
        self.assertNotIn("project-only", topics)
        self.assertEqual(topics.count("<span>1</span>"), 2)
        self.assertIn('class="note-row"', html.split("</details>", 1)[1])

    def test_project_without_headings_keeps_repository_but_skips_empty_outline(self):
        self.add_record("projects", "brief", 1)
        path = self.site / "content" / "projects" / "brief.md"
        path.write_text(path.read_text().replace(
            "date =", 'repository = "https://example.org/source"\ncategory = "Projects"\ndate ='
        ) + "\n간단한 기록입니다.\n")
        self.build()
        html = (self.site / "public" / "projects" / "brief" / "index.html").read_text(encoding="utf-8")
        heading = html.split('<header class="article-heading">', 1)[1].split('</header>', 1)[0]
        self.assertEqual(heading.lower().count(">projects"), 1)
        self.assertIn('href="https://example.org/source"', heading)
        self.assertIn('class="record-number">01</span>', heading)
        self.assertNotIn('class="article-summary"', html)
        self.assertNotIn('class="toc"', html)
        self.assertIn('간단한 기록입니다.', html)

    def test_outline_preserves_article_order_and_section_links(self):
        self.add_record("notes", "procedure", 1)
        path = self.site / "content" / "notes" / "procedure.md"
        path.write_text(path.read_text().replace(
            "date =", 'category = "Backup"\nsummary = "절차 요약"\ndate ='
        ) + "\n## 설정 {#setup}\n\n본문\n\n## 검증 {#verify}\n")
        self.build()
        html = (self.site / "public" / "notes" / "procedure" / "index.html").read_text(encoding="utf-8")
        heading, rest = html.split('<div class="toc">', 1)
        outline, body = rest.split('</div>', 1)
        self.assertIn('aria-label="이 글의 순서"', outline)
        self.assertIn('<span>Backup</span>', heading)
        self.assertIn('<p class="article-summary">절차 요약</p>', heading)
        self.assertLess(outline.index('href="#setup"'), outline.index('href="#verify"'))
        self.assertLess(body.index('id="setup"'), body.index('id="verify"'))

    def test_picks_survive_new_publications(self):
        self.add_record("projects", "pick", 1, featured=True)
        self.add_record("projects", "later", 2)
        self.add_record("notes", "first", 1, featured=True)
        self.add_record("notes", "middle", 2)
        self.add_record("notes", "latest", 3)
        self.assertEqual(self.cards(), ["pick", "first", "latest"])

    def test_newest_is_not_repeated_if_featured(self):
        self.add_record("notes", "older", 1)
        self.add_record("notes", "picked", 2, featured=True)
        self.assertEqual(self.cards(), ["picked", "older"])

    def test_latest_records_without_picks(self):
        self.add_record("projects", "first", 1)
        self.add_record("projects", "current", 2)
        for day in range(1, 4):
            self.add_record("notes", f"note-{day}", day)
        self.assertEqual(self.cards(), ["current", "note-3", "note-2"])
