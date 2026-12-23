"""Compare wishlist finds on desktop and phone without changing either record."""
import os

from playwright.sync_api import expect, sync_playwright


def run(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 860})
    page.set_default_timeout(10000)
    errors, writes = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: writes.append(r.method)
            if "/api/" in r.url and r.method != "GET" else None)

    def button(label):
        return page.get_by_role("button", name=label, exact=True).last

    def tap(label):
        button(label).click()

    def visible(text):
        expect(page.get_by_text(text, exact=True).last).to_be_visible()

    def no_personal_verdict():
        for label in ("Great addition", "Think twice", "Probably skip"):
            expect(page.get_by_text(label, exact=True)).to_have_count(0)

    def shot(name):
        if os.getenv("CAPTURE"):
            page.wait_for_timeout(300)
            page.screenshot(path=f"/tmp/wishlist-{name}-{width}.png")

    def save(name, price=None):
        tap("Check example " + name)
        if name == cardigan:
            tap("Both")
        tap("Wishlist")
        if price:
            page.get_by_label("Price (€)", exact=True).fill(price)
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")
        ) as stored:
            tap("Save to wishlist")
        assert stored.value.ok
        entries = stored.value.request.post_data_json["shopping"]
        assert entries[0]["piece"]["name"] == name and entries[0]["status"] == "wish"
        assert not entries[0].get("verdict")
        if name == cardigan:
            assert entries[0]["focus"] == "both"
        expect(button("Wishlisted")).to_be_visible()
        return entries

    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        cardigan, boots, bag = "Cherry red cardigan", "Black ankle boots", "Olive shoulder bag"
        save(cardigan, "79")
        tap("Check example " + boots)
        tap("Compare with wishlist")
        visible("Price not set")
        visible("€79.00")
        tap("View outfits for " + boots)
        tap("Back to my check")
        expect(button("Check example " + boots)).to_have_attribute("aria-pressed", "true")
        no_personal_verdict()
        assert writes == ["PUT"], writes
        save(boots, "99.50")
        tap("Check example " + bag)
        tap("Compare with wishlist")
        tap("Choose " + boots)
        visible("€99.50")
        visible(bag)
        tap("Choose again")
        tap("Choose " + cardigan)
        visible("€79.00")
        tap("Back to my check")
        visible(bag)
        assert writes == ["PUT", "PUT"], writes
        page.reload()
        tap("Saved")
        tap("Saved shopping")
        visible("€178.50")
        visible("on your wishlist")
        tap("Compare finds")
        visible("Sample wardrobe · 23 items")
        visible("€79.00")
        visible("€99.50")
        visible("Looks with shoes")
        visible("No substitute")
        visible("Example comparison")
        no_personal_verdict()
        assert page.evaluate("document.documentElement.scrollWidth") <= width
        shot("compare")
        tap("View similar pieces for " + cardigan)
        visible("Crew neck sweater")
        tap("Back to comparison")
        tap("View outfits for " + boots)
        visible("Outfit ideas")
        tap("Next look")
        tap("Previous look")
        shot("outfit")
        tap("Back to comparison")
        tap("Check again with " + cardigan)
        expect(button("Both")).to_have_attribute("aria-pressed", "true")
        no_personal_verdict()
        assert writes == ["PUT", "PUT"], writes

        entries = save(bag)
        tap("Shopping history and wishlist")
        visible("for 2 with a price")
        tap("Compare finds")
        tap("Choose " + boots)
        tap("Choose " + bag)
        visible("Price not set")
        tap("Choose again")
        tap("Choose " + cardigan)
        tap("Choose " + boots)
        visible("€79.00")
        tap("Close")
        for name in (cardigan, boots, bag):
            expect(button("View " + name)).to_be_visible()
        assert writes == ["PUT"] * 3, writes

        # A personal comparison can use the same finds without changing their history.
        tap("Add item")
        tap("Pick basics")
        for piece in ("Red sweater", "Blue jeans", "Black trousers", "White sneakers"):
            tap(piece)
        tap("Colors for Cardigan")
        tap("Cardigan in Yellow")
        tap("Done")
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")
        ) as stored:
            tap("Add 5 items")
        assert stored.value.ok
        state = stored.value.request.post_data_json
        assert state["shopping"] == entries
        assert {p["name"] for p in state["items"] if p.get("template")} == {
            "Red sweater", "Yellow cardigan", "Blue jeans", "Black trousers", "White sneakers",
        }
        tap("Compare finds")
        tap("Choose " + cardigan)
        tap("Choose " + boots)
        visible("My wardrobe · 5 items")
        visible("Think twice")
        visible("Great addition")
        visible("€79.00")
        visible("€99.50")
        tap("Check again with " + cardigan)
        visible("Red with buttons would be new.")
        expect(button("Both")).to_have_attribute("aria-pressed", "true")
        assert writes == ["PUT"] * 4, writes
        assert not errors, errors
        print(f"Compared two and three wishlist finds at {width}px.", flush=True)
    except Exception:
        print(width, errors, writes, page.locator("body").inner_text()[:1000])
        shot("failure")
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium")
        )
        for width in (1380, 390):
            run(browser, width)
        browser.close()
