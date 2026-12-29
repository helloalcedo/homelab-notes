"""Optional interaction tests. Run with Playwright Python and Chromium installed."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[2]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def check_touch(page, base):
    page.goto(base)
    page.wait_for_selector("html[data-flight]", state="attached")
    menu = page.locator(".switch")
    button = menu.locator("summary")
    box = button.bounding_box()
    x, y = (box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    session = page.context.new_cdp_session(page)

    def touch(kind, *points):
        session.send("Input.dispatchTouchEvent", {
            "type": kind,
            "touchPoints": [{"id": i, "x": px, "y": py} for i, (px, py) in enumerate(points, 1)],
        })

    # A second finger during a stroke must not toggle the menu on cancellation.
    page.evaluate("window.cancelled = 0; addEventListener('pointercancel', () => cancelled++)")
    touch("touchStart", (x, y))
    touch("touchMove", (x - 4, y + 2))
    touch("touchStart", (x - 4, y + 2), (110, 410))
    touch("touchMove", (x - 45, y + 15), (85, 380))
    touch("touchCancel")
    page.wait_for_function("cancelled === 2")
    expect(menu).not_to_have_attribute("open", "")
    button.tap()
    expect(menu).to_have_attribute("open", "")
    page.keyboard.press("Escape")
    touch("touchStart", (x, y))
    touch("touchMove", (x - 90, y + 80))
    touch("touchEnd")
    expect(menu).not_to_have_attribute("open", "")
    button.tap()
    expect(menu).to_have_attribute("open", "")
    page.keyboard.press("Escape")
    session.detach()


def check_search(page, base):
    failed = "**/index.json"
    page.route(failed, lambda r: r.fulfill(status=503, body=""))
    page.goto(base + "search/?q=Git")
    field = page.locator("#page-search")
    retry = page.locator(".search-page [data-search-retry]")
    expect(retry).to_be_visible()
    expect(page.locator(".search-index-heading")).to_be_visible()
    expect(field).to_have_value("Git")
    page.unroute(failed)
    retry.click()
    expect(page.locator("#page-search-results a").first).to_be_visible()
    expect(field).to_be_focused()
    field.fill("복원" * 200)
    expect(field).to_have_attribute("aria-invalid", "true")
    expect(page.locator("#page-search-results li")).to_have_count(0)
    field.fill("Git 백업")
    expect(page.locator("#page-search-results a").first).to_be_visible()
    field.press("ArrowDown")
    expect(page.locator("#page-search-results a").first).to_be_focused()


def check_reader(page, base):
    article = base + "notes/git-backup-restore/"
    page.goto(article)
    next_link = page.locator(".reader-pages a").first
    expect(next_link).to_be_visible()
    target = next_link.evaluate("a => a.href")
    reader = page.locator(".article-reader")
    reader.evaluate("e => e.scrollTop = 544")
    requests = []

    def fail(route):
        requests.append(route.request.url)
        route.fulfill(status=503, body="")

    page.route(target, fail)
    next_link.evaluate("link => { for (let i = 0; i < 10; i++) link.click() }")
    retry = page.locator("[data-reader-retry]")
    expect(retry).to_be_visible()
    expect(page).to_have_url(article)
    assert requests == [target]
    assert reader.evaluate("e => e.scrollTop") == 544
    page.unroute(target)
    retry.click()
    expect(page).to_have_url(target)
    expect(page.locator("html")).to_have_attribute("data-reader-phase", "reading")
    page.go_back()
    page.wait_for_function("document.querySelector('.article-reader')?.scrollTop === 544")
    expect(page).to_have_url(article)


def main():
    with TemporaryDirectory() as folder, ThreadingHTTPServer(
        ("127.0.0.1", 0), partial(Handler, directory=folder)
    ) as server:
        base = f"http://127.0.0.1:{server.server_port}/homelab-notes/"
        subprocess.run([
            os.getenv("HUGO_BIN", "hugo"), "--quiet", "--minify", "--baseURL", base,
            "--destination", str(Path(folder) / "homelab-notes"),
        ], cwd=ROOT, check=True)
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
                page = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                for check in (check_touch, check_search, check_reader):
                    check(page, base)
                    print(check.__name__, "passed")
                assert not errors, errors
                browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
