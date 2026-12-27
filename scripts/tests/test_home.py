"""Build the real templates against isolated publishing scenarios."""

import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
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
        self.assertIn('<summary aria-controls="destinations">', html)
        cover, reading = html.split('id="reading"', 1)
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

    def test_home_falls_back_to_newest_project_and_its_summary(self):
        self.add_record("projects", "first", 1)
        self.add_record("projects", "current", 2)
        path = self.site / "content" / "projects" / "current.md"
        path.write_text(path.read_text().replace("date =", 'summary = "최근 프로젝트 소개"\ndate ='))
        self.build()
        html = (self.site / "public" / "index.html").read_text(encoding="utf-8")
        self.assertIn('href="/homelab-notes/projects/current/"', html)
        self.assertIn("<p>최근 프로젝트 소개</p>", html)
        self.assertNotIn("projects/first", html)
        self.assertNotIn('id="notes-heading"', html)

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
