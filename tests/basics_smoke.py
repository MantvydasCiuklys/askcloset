"""Start with templates, select multiple shades, and verify a personal closet across reloads."""
import os
from uuid import UUID

from playwright.sync_api import expect, sync_playwright


def run(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.set_default_timeout(12000)
    posts, errors = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: posts.append(r.url)
            if r.method == "POST" and "/api/" in r.url else None)

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def visible(text):
        expect(page.get_by_text(text, exact=True).last).to_be_visible()

    def shot(name):
        if os.getenv("CAPTURE"):
            page.wait_for_timeout(300)
            page.screenshot(path=f"/tmp/basics-{name}-{width}.png")

    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        tap("Wardrobe" if width == 320 else "Add item")
        tap("Pick basics")
        visible("0 selected")
        expect(button("Add to wardrobe")).to_be_disabled()
        shot("start")
        tap("White T-shirt")
        tap("Blue jeans")
        tap("White sneakers")
        visible("3 selected")
        shot("selected")
        tap("Colors for T-shirt")
        tap("T-shirt in Black")
        visible("T-shirt · 2 selected")
        shot("colors")
        tap("T-shirt in Navy")
        tap("T-shirt in Navy")
        tap("Done")
        visible("4 selected")
        tap("Show Bottoms basics")
        tap("Black trousers")
        expect(button("Add 5 items")).to_be_enabled()
        tap("Show All basics")
        tap("Red sweater")
        tap("Red sweater")
        visible("5 selected")
        assert not posts, posts
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")
        ) as stored:
            tap("Add 5 items")
        assert stored.value.ok
        state = stored.value.request.post_data_json
        added = [p for p in state["items"] if p.get("template")]
        assert len({UUID(p["id"]) for p in added}) == 5
        assert [p["name"] for p in added] == [
            "White T-shirt", "Blue jeans", "White sneakers", "Black T-shirt", "Black trousers",
        ]
        assert all(not p.get("photo") and not p.get("visual") for p in added)
        page.reload()
        tap("Wardrobe")
        for p in added:
            expect(button(p["name"])).to_be_visible()
        shot("wardrobe")
        tap("Add item")
        tap("Pick basics")
        visible("0 selected")
        expect(button("White sneakers")).to_be_disabled()
        tap("Colors for T-shirt")
        expect(button("T-shirt in White")).to_be_disabled()
        expect(button("T-shirt in Black")).to_be_disabled()
        shot("owned")
        tap("T-shirt in Gray")
        tap("Done")
        expect(button("Add 1 item")).to_be_enabled()
        tap("Clear selection")
        visible("0 selected")
        tap("Back to add item")
        expect(button("Choose photo")).to_be_visible()
        assert not posts and not errors, (posts, errors)
        print(f"Verified photo-free onboarding, shades and re-entry at {width}px.", flush=True)
    except Exception:
        print(width, errors, posts, page.locator("body").inner_text()[:1800])
        shot("failure")
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium")
        )
        for width in (320, 390, 1380):
            run(browser, width)
        browser.close()
