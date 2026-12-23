"""Use a local guest wardrobe to exercise a year boundary, laundry and deletion."""
import json
import os
import re
from datetime import datetime, timezone
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


def fixture():
    pieces = {"tee": "White", "jeans": "Blue", "sneakers": "White", "loafers": "Brown",
              "dress": "Black", "boots": "Black", "trench": "Beige"}
    items = [{"id": name + "1", "template": name, "color": color, "laundry": name == "boots"}
             for name, color in pieces.items()]
    return {
        "items": items,
        "worn": [
            {"date": "2027-01-01", "ids": ["tee1", "jeans1", "sneakers1"]},
            {"date": "2027-01-01", "ids": ["tee1", "jeans1", "loafers1"]},
            {"date": "2026-12-31", "ids": ["dress1", "boots1", "trench1"], "occasion": "Evening"},
            {"date": "2026-12-30", "ids": ["tee1", "jeans1", "sneakers1"]},
        ],
        "shopping": [{"piece": items[0], "status": "bought", "date": 1798000000000, "priceCents": 4000}],
    }


def run(browser, w, h):
    base = os.getenv("FORMA_URL", "http://127.0.0.1:3000").rstrip("/")
    assert urlparse(base).hostname in ("127.0.0.1", "localhost")
    touch = w < 900
    page = browser.new_page(viewport={"width": w, "height": h}, is_mobile=touch, has_touch=touch,
                            service_workers="block", timezone_id="Europe/Vilnius", reduced_motion="reduce")
    page.set_default_timeout(12000)
    page.clock.set_fixed_time(datetime(2026, 12, 31, 22, 30, tzinfo=timezone.utc))
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = {async load(){}, addListener(){}}
        if (!localStorage.getItem('demo:forma-state'))
          localStorage.setItem('demo:forma-state', JSON.stringify(%s))
    """ % json.dumps(fixture()))

    def api(route):
        url = urlparse(route.request.url)
        if url.netloc != urlparse(base).netloc:
            return route.abort()
        if not url.path.startswith("/api/"):
            return route.continue_()
        if url.path == "/api/auth/config":
            return route.fulfill(json={"enabled": True, "issuer": "https://mock.clerk.accounts.dev",
                                       "origins": [base], "publishableKey": "pk_test_mock"})
        errors.append(url.path)
        return route.abort()

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def tap(*names):
        for name in names:
            control = button(name).last
            control.tap() if touch else control.click()

    def log():
        return page.evaluate("JSON.parse(localStorage.getItem('demo:forma-state')).worn")

    today = re.compile(r"^View .* worn Today")
    yesterday = re.compile(r"^View .* worn Yesterday")
    remove = re.compile(r"^Remove wear from Today")
    page.route("**/*", api)
    try:
        page.goto(base)
        tap("Saved", "Saved worn")
        expect(button(today)).to_have_count(2)
        assert len(set(button(remove).evaluate_all("els => els.map(el => el.ariaLabel)"))) == 2
        expect(page.get_by_text("Wed, Dec 30, 2026", exact=True)).to_be_visible()
        if touch:
            tap("Show most worn")
        expect(page.get_by_text("2 days · €20.00 per wear", exact=True)).to_be_visible()

        tap(yesterday)
        expect(button("Plan outfit")).to_have_count(0)
        tap("View Black ankle boots", "Mark clean", yesterday)
        expect(button("Plan outfit")).to_be_visible()
        tap("Close", "Wardrobe")
        for piece in ("White sneakers", "Brown loafers"):
            tap(piece, "Delete item", "Remove item")
        tap("Saved", "Saved worn")
        expect(button(today)).to_have_count(1)
        assert [row["ids"] for row in log()] == [
            ["tee1", "jeans1"], ["dress1", "boots1", "trench1"], ["tee1", "jeans1"],
        ]
        tap(today)
        expect(button("Plan outfit")).to_have_count(0)
        tap("View Blue jeans", "View wear history for Blue jeans", remove)
        expect(button(today)).to_have_count(0)
        tap("Undo")
        expect(button(today)).to_have_count(1)
        tap(remove, re.compile("^Remove wear from Dec 30, 2026"))
        expect(page.get_by_text("No wears for this piece")).to_be_visible()
        tap("Today", "Saved", "Show all")
        expect(button(yesterday)).to_have_count(1)
        page.reload()
        tap("Saved", "Saved worn")
        expect(button(yesterday)).to_have_count(1)
        assert [row["date"] for row in log()] == ["2026-12-31"]
        assert not errors, errors
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        run(chromium, 320, 568)
        run(chromium, 1366, 850)
        chromium.close()
        print("Wear history on desktop and touch passed.")
