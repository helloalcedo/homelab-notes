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


def check_portfolio(page, base):
    page.emulate_media(reduced_motion="reduce")
    page.goto(base)
    page.locator(".cover-links a").first.tap()
    expect(page).to_have_url(base + "#reading")
    cases = page.locator(".feature-link")
    expect(cases).to_have_count(2)
    pdf = page.locator('.portfolio-links a[href$=".pdf"]').evaluate("a => a.href")
    response = page.request.get(pdf)
    assert response.ok and response.body().startswith(b"%PDF-")
    for link in cases.all():
        link.click()
        page.locator(".case-outcome a").click()
        assert page.url.endswith("/#results")
        rows = page.locator("details.experiment-case")
        expect(rows).to_have_count(5)
        item = rows.nth(3)
        item.locator("summary").press("Enter")
        expect(item.locator("samp")).to_be_visible()
        report = page.locator('.data-links a[href$=".json"]').evaluate("a => a.href")
        data = page.request.get(report).json()
        assert len(data["cases"]) == rows.count()
        page.go_back()  # remove #results
        page.go_back()
        expect(page).to_have_url(base + "#reading")


def check_study(page, base):
    page.emulate_media(reduced_motion="reduce")
    url = base + "notes/mobile-particles/#study"
    page.goto(url)
    study = page.locator("density-study")
    canvas = study.locator("canvas")
    expect(canvas).to_be_visible()
    study.locator("input:checked").press("ArrowRight")
    expect(study.locator("output")).to_have_text("표본 128,000개")
    canvas.dispatch_event("contextlost")
    expect(study.locator("img")).to_be_visible()
    expect(study.locator("output")).to_have_text("표본 77,205개")
    canvas.dispatch_event("contextrestored")
    expect(canvas).to_be_visible()
    expect(study.locator("output")).to_have_text("표본 128,000개")

    mask = study.evaluate("s => new URL(s.dataset.map, location.href).href")
    page.route(mask, lambda route: route.abort())
    with page.expect_event("requestfailed", predicate=lambda r: r.url == mask):
        page.reload()
    expect(canvas).to_be_hidden()
    expect(study.locator("fieldset")).to_be_hidden()
    study.locator("img").evaluate("img => img.decode()")
    page.unroute(mask)


def check_scene_entry(page, base):
    # The first layout is a long, unenhanced document. A smooth fragment
    # scroll started here can outlive it and overshoot the fixed stage.
    url = base + "tour/#work"
    with page.context.browser.new_context(reduced_motion="no-preference") as context:
        static = context.new_page()
        # Disabling all scripts would also disable smooth scrolling in CSS.
        static.route("**/js/experience*.js", lambda route: route.abort())
        static.goto(url)
        assert static.evaluate("!window.__particleStory")
        assert static.locator("html").evaluate("el => getComputedStyle(el).scrollBehavior") == "auto"
        expect(static.locator("#work h2")).to_be_in_viewport()

    page.emulate_media(reduced_motion="no-preference")
    page.goto(base + "#work")
    page.wait_for_url(url, wait_until="commit")
    page.wait_for_function("window.__particleStory?.state.enhanced")
    page.evaluate("document.fonts.ready")
    page.evaluate("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))")
    expect(page).to_have_url(url)
    expect(page.locator('#story-navigation [aria-current="step"]')).to_have_attribute("href", "#work")
    expect(page.locator("#work [data-reader-link]")).to_be_in_viewport()
    state = page.evaluate("window.__particleStory.state")
    assert abs(state["target"] - 2.46) < .002, state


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
                for check in (check_touch, check_search, check_reader, check_portfolio, check_study, check_scene_entry):
                    check(page, base)
                    print(check.__name__, "passed")
                assert not errors, errors
                browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
