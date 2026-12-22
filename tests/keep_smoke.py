"""Generate around favorite pieces and verify the Today screen on mobile and desktop."""
import os
import re

from playwright.sync_api import expect, sync_playwright


def run(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def button(name):
        return page.get_by_role("button", name=name, exact=True).first

    def tap(name):
        button(name).click()

    def persist(name):
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")
        ) as state:
            tap(name)
        assert state.value.ok
        return state.value.request.post_data_json

    def pieces():
        controls = page.get_by_role("button", name=re.compile("^(Keep|Unlock) "))
        return set(controls.evaluate_all(
            "nodes => nodes.map(n => n.getAttribute('aria-label').split(' ').slice(1).join(' '))"
        )) - {"all pieces"}

    # Samples cannot be worn, so there the button has room for a longer name.
    another = page.get_by_role("button", name=re.compile("^(Generate outfit|New look)$"))

    def generate():
        original = pieces()
        with page.expect_response(lambda r: r.url.endswith("/api/stylist")) as response:
            another.click()
        expect(another).to_be_visible()
        assert pieces() != original
        # The stylist receives anonymous attributes, never photos or identifiers.
        for option in response.value.request.post_data_json["outfits"]:
            for item in option:
                assert set(item) <= {"category", "color", "style", "material"}

    def locked(*names):
        for name in names:
            expect(button("Unlock " + name)).to_be_visible()
            expect(button(name)).to_be_visible()

    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        tap("Today")
        sample = pieces()
        tap("Keep Relaxed jeans")
        tap("Keep Crescent bag")
        assert sample == pieces()
        locked("Relaxed jeans", "Crescent bag")
        tap("Next look")
        locked("Relaxed jeans", "Crescent bag")
        tap("Previous look")
        assert pieces() == sample
        generate()
        locked("Relaxed jeans", "Crescent bag")
        saved = persist("Save outfit")
        assert "kept" not in saved
        look = saved["saved"][0]
        assert {"jeans", "blackbag"} <= set(look["ids"])
        tap("Plan outfit")
        planned = persist(re.compile("^Plan for "))
        assert list(planned["plan"].values()) == [look]

        with page.expect_response(lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")) as state:
            page.get_by_role("combobox", name="Occasion").select_option("Work")
        assert state.value.ok and state.value.request.post_data_json["occasion"] == "Work"
        page.get_by_role("combobox", name="Style").select_option("Classic")
        tap("Change weather")
        tap("Rainy")
        persist("Apply conditions")
        locked("Relaxed jeans", "Crescent bag")
        tap("Unlock Crescent bag")
        locked("Relaxed jeans")
        expect(button("Keep Crescent bag")).to_be_visible()

        # An answer to the previous request must not replace a newer selection.
        pending = []
        page.route("**/api/stylist", lambda route: pending.append(route), times=1)
        with page.expect_request("**/api/stylist"):
            another.click()
        expect(button("Styling…")).to_be_visible()
        tap("Unlock all pieces")
        tap("Next look")
        selected = pieces()
        with page.expect_response("**/api/stylist"):
            pending[0].fulfill(json={"index": 0, "title": "Stale result", "tip": "Stale tip"})
        expect(another).to_be_visible()
        expect(page.get_by_text("Stale result", exact=True)).to_have_count(0)
        assert pieces() == selected

        # A pin from the wardrobe can be combined with a lock, or removed on its own.
        tap("Wardrobe")
        tap("Butter cardigan")
        tap("Style this item")
        locked("Butter cardigan")
        other = min(pieces() - {"Butter cardigan"})
        tap("Keep " + other)
        tap("Unpin item")
        expect(button("Keep Butter cardigan")).to_be_visible()
        locked(other)

        # Adding a first personal wardrobe must release any remaining demo locks.
        tap("Add item")
        tap("Pick basics")
        own = {"White T-shirt", "Blue jeans", "Black trousers", "White sneakers"}
        for name in sorted(own):
            tap(name)
        persist("Add 4 items")
        tap("Today")
        expect(button("Unlock all pieces")).to_have_count(0)
        assert pieces() <= own
        tap("Keep White T-shirt")
        tap("Keep White sneakers")
        generate()
        locked("White sneakers", "White T-shirt")
        bottom = (pieces() & {"Black trousers", "Blue jeans"}).pop()
        tap("Keep " + bottom)
        another.click()
        expect(page.get_by_text("Try unlocking a piece for more options.")).to_be_visible()
        locked("White sneakers", "White T-shirt", bottom)

        tap(bottom)
        persist("To laundry")
        locked("White sneakers", "White T-shirt")
        assert pieces() == own - {bottom}
        page.reload()
        tap("Today")
        expect(button("Unlock all pieces")).to_have_count(0)
        assert pieces() == own - {bottom}
        assert not errors, errors
        print(f"Verified Today outfit locks and regeneration at {width}px.", flush=True)
    except Exception:
        print(width, errors, page.locator("body").inner_text()[:1800], flush=True)
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium")
        )
        for width in (390, 1380):
            run(browser, width)
        browser.close()
