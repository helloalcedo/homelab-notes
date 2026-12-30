"""Measure the cold font payload of the same Hugo source with two font layouts.

Optional local experiment. Requires Playwright Python and Chromium. Copies the
inputs to a temporary directory, then changes only the priority font rules.
"""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[2]
ROUTES = ("", "projects/restore-check/")


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def measure(browser, url):
    # A separate context prevents the article from reusing the cover's cache.
    with browser.new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2,
        is_mobile=True, has_touch=True, locale="ko-KR", reduced_motion="reduce",
    ) as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        response = page.goto(url)
        if not response or not response.ok:
            raise RuntimeError(f"Could not load {url}")
        page.evaluate("document.fonts.ready")
        page.wait_for_load_state("networkidle")
        sizes = page.evaluate("""() => {
            if (Array.from(document.fonts).some(face => face.status === 'error')) {
                throw new Error('A font failed to load');
            }
            return performance.getEntriesByType('resource')
                .filter(entry => new URL(entry.name).pathname.includes('/fonts/'))
                .map(entry => entry.encodedBodySize);
        }""")
        if errors or not sizes or not all(sizes):
            raise RuntimeError((errors, sizes))
        return page.locator("body").inner_text(), {"requests": len(sizes), "bytes": sum(sizes)}


def experiment(browser, source, output, base):
    for folder in ("assets", "content", "layouts", "static"):
        shutil.copytree(ROOT / folder, source / folder)
    shutil.copy(ROOT / "hugo.toml", source)
    stylesheet = source / "assets/css/priority-fonts.css"
    report = {"/" + route: {} for route in ROUTES}
    copy = {}
    for variant in ("existing_chunks", "priority_subsets"):
        if variant == "existing_chunks":
            stylesheet.write_text("/* Use the original unicode ranges. */\n", encoding="utf-8")
        else:
            shutil.copy(ROOT / "assets/css/priority-fonts.css", stylesheet)
        subprocess.run([
            os.getenv("HUGO_BIN", "hugo"), "--quiet", "--minify", "--environment", "production",
            "--panicOnWarning", "--baseURL", base, "--cleanDestinationDir", "--destination", str(output),
        ], cwd=source, check=True)
        for route in ROUTES:
            text, result = measure(browser, base + route)
            if copy.setdefault(route, text) != text:
                raise ValueError(f"Visible text differs for /{route}")
            report["/" + route][variant] = result
    return report


def main():
    with TemporaryDirectory() as folder, ThreadingHTTPServer(
        ("127.0.0.1", 0), partial(Quiet, directory=folder)
    ) as server:
        base = f"http://127.0.0.1:{server.server_port}/homelab-notes/"
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as playwright:
                with playwright.chromium.launch(executable_path=shutil.which("chromium")) as browser:
                    data = experiment(browser, Path(folder) / "source", Path(folder) / "homelab-notes", base)
                    print(json.dumps({"chromium": browser.version, "pages": data}, indent=2))
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
