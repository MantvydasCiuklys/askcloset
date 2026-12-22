"""Browse an isolated collection with repeated titles, laundry and sample looks."""
import itertools
import json
import os
import re
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


def fixtures(count):
    clothes = {"tee": "White", "shirt": "Blue", "knit": "Red", "pants": "Black",
               "jeans": "Blue", "sneakers": "White", "loafers": "Brown",
               "trench": "Beige", "tote": "Brown"}
    items = [{"id": "my-" + key, "template": key, "color": color, "laundry": key == "tee"}
             for key, color in clothes.items()]
    items += [{"id": key} for key in ["tee", "shirt", "knit", "jeans", "pants", "sneakers", "loafers", "redbag"]]
    saved = []
    for top, bottom, shoe in itertools.product(["tee", "shirt", "knit"], ["jeans", "pants"], ["sneakers", "loafers"]):
        for other, occasion in [("redbag", "Weekend"), ("tote", "Work"), ("trench", "Travel")]:
            prefix = "" if other == "redbag" else "my-"
            saved.append({"title": occasion + " layers", "occasion": occasion,
                          "ids": [prefix + k for k in [top, bottom, shoe, other]]})
    saved[-1]["title"] = "Conference layers"
    return {"items": items, "saved": saved[:count]}


def run(browser, count, width, height, member):
    base = os.getenv("FORMA_URL", "http://127.0.0.1:3000").rstrip("/")
    assert urlparse(base).hostname in ("127.0.0.1", "localhost")
    touch = width < 800
    page = browser.new_page(viewport={"width": width, "height": height}, has_touch=touch,
                            is_mobile=touch, service_workers="block", reduced_motion="reduce")
    page.set_default_timeout(20000)
    state = fixtures(count)
    writes, errors = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = {
          async load() {
            if (%s) {
              this.user = {id: 'A', fullName: 'Lina'}
              this.session = {id: 'session', getToken: async () => 'A'}
            } else {
              localStorage.setItem('demo:forma-state', JSON.stringify(%s))
            }
          },
          addListener() {}
        }
    """ % (json.dumps(member), json.dumps(state)))

    def fixture(route):
        path = urlparse(route.request.url).path
        if path == "/api/auth/config":
            return route.fulfill(json={"enabled": True, "issuer": "https://mock.clerk.accounts.dev",
                                       "origins": [base], "publishableKey": "pk_test_mock"})
        if path == "/api/auth/session" and member:
            return route.fulfill(json={"scope": "clerk:" + "A" * 64})
        if path == "/api/state" and member:
            if route.request.method == "PUT":
                writes.append(route.request.post_data_json["saved"])
                return route.fulfill(status=204, headers={"ETag": f'"revision{len(writes)}"'})
            return route.fulfill(json=state, headers={"ETag": '"initial"'})
        if path == "/api/stylist":
            return route.fulfill(status=204)
        errors.append("Unexpected request " + path)
        return route.fulfill(status=404)

    def button(label):
        return page.get_by_role("button", name=label, exact=True)

    def press(control):
        control.tap() if touch else control.click()

    def capture(name):
        if os.getenv("CAPTURE_DIR"):
            page.screenshot(path=Path(os.environ["CAPTURE_DIR"]) / f"smoke-{width}-{count}-{name}.png")

    def apply(label):
        press(page.get_by_role("button", name=re.compile("^Filter saved outfits,")))
        capture("filters")
        press(button(label))

    def change(control):
        with page.expect_response(lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")):
            control.focus()
            page.keyboard.press("Enter")

    page.route("**/api/**", fixture)
    hearts = button("Unsave outfit")
    search = page.get_by_role("textbox", name="Search outfits")
    try:
        page.goto(base)
        press(button("Saved"))
        expect(button("Saved outfits")).to_have_attribute("aria-pressed", "true")
        expect(hearts).to_have_count(min(count, 12))
        capture("open")
        if not count:
            expect(search).to_have_count(0)
            press(button("Discover outfits"))
            expect(button("Plan outfit")).to_be_visible()
        elif count == 1:
            expect(search).to_have_count(0)
            expect(page.get_by_text("Sample look", exact=True)).to_be_visible()
            press(button("Weekend layers"))
            expect(button("Remove from saved")).to_be_visible()
            page.keyboard.press("Escape")
        elif count == 6:
            expect(search).to_be_visible()
            change(hearts.first)
            expect(search).to_be_visible()
            expect(button("Work layers").first).to_be_focused()
            assert [x["ids"] for x in writes[-1]] == [x["ids"] for x in state["saved"][1:]]
            change(button("Undo"))
            expect(hearts).to_have_count(6)
            assert [x["ids"] for x in writes[-1]] == [x["ids"] for x in state["saved"]]
            apply("Sample looks")
            expect(hearts).to_have_count(2)
            expect(page.get_by_text("In laundry", exact=True)).to_have_count(0)
        else:
            assert all(size >= 44 for size in hearts.evaluate_all(
                "buttons => buttons.flatMap(b => [b.offsetWidth,b.offsetHeight])"))
            if not touch:
                more = button("Show 12 more outfits")
                for shown in [24, 36]:
                    more.focus()
                    page.keyboard.press("Enter")
                    expect(hearts).to_have_count(shown)
                    expect(button("Weekend layers").nth((shown-12)//3)).to_be_focused()
                expect(more).to_have_count(0)
            search.fill("conference")
            expect(hearts).to_have_count(1)
            press(button("Conference layers"))
            expect(button("Remove from saved")).to_be_visible()
            page.keyboard.press("Escape")
            expect(search).to_have_value("conference")
            search.fill("work trousers loafers")
            expect(hearts).to_have_count(3)
            apply("Ready to wear")
            expect(hearts).to_have_count(2)
            expect(page.get_by_text("Work · Blue shirt", exact=True)).to_be_visible()
            expect(page.get_by_text("Work · Red sweater", exact=True)).to_be_visible()
            capture("ready")
            apply("In laundry")
            expect(hearts).to_have_count(1)
            capture("laundry")
            assert not writes
            if member:
                change(hearts.first)
                expect(page.get_by_text("No matching outfits", exact=True)).to_be_visible()
                change(button("Undo"))
                expect(hearts).to_have_count(1)
                expect(search).to_have_value("work trousers loafers")
            search.fill("purple velvet")
            press(button("Show all outfits"))
            expect(search).to_have_value("")
            expect(hearts).to_have_count(12)
        assert not errors, errors
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        for case in [(0, 320, 568, False), (1, 390, 844, False), (6, 320, 568, True),
                     (36, 390, 844, False), (36, 667, 375, False), (36, 1366, 850, True)]:
            run(browser, *case)
            print("Passed saved outfits", case)
        browser.close()
