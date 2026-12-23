"""Reconsider a real find without duplicating its photo, entry or skipped amount."""
import os
from pathlib import Path
from urllib.parse import urlencode
from uuid import UUID

from playwright.sync_api import expect, sync_playwright


def run(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 860})
    page.set_default_timeout(10000)
    posts, errors = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: posts.append(r.url.split("/api/")[-1])
            if "/api/" in r.url and r.method == "POST" else None)

    def tap(label):
        page.get_by_role("button", name=label, exact=True).last.click()

    def shot(name):
        if os.getenv("CAPTURE"):
            page.screenshot(path=f"/tmp/journal-{name}-{width}.png")

    def commit(label, status):
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state"),
            timeout=30000,
        ) as stored:
            tap(label)
        assert stored.value.ok, stored.value.status
        state = stored.value.request.post_data_json
        assert len(state["shopping"]) == 1
        entry = state["shopping"][0]
        assert entry["status"] == status
        assert entry["priceCents"] == 7950 and entry["url"] == link
        owned = [p for p in state["items"] if p.get("photo")]
        assert owned == ([entry["piece"]] if status == "bought" else [])
        return entry["piece"]

    try:
        base = os.getenv("FORMA_URL", "http://127.0.0.1:3000/")
        link = "https://shop.example/oxford?color=blue&size=medium"
        product = page.get_by_label("Product link", exact=True)
        if width < 640:
            page.goto(base + "?" + urlencode({"text": "Blue Oxford " + link}))
            expect(product).to_have_value(link)
            assert "?" not in page.url
        else:
            page.goto(base)
        with page.expect_file_chooser() as picker:
            tap("Choose product screenshot" if width < 640 else "Upload photo")
        picker.value.set_files(Path(__file__).resolve().parents[1] / "assets/items/shirt.webp")
        expect(page.get_by_text("Your photo", exact=True)).to_be_visible(timeout=45000)
        assert posts == ["analyze"], posts

        tap("Wishlist")
        price = page.get_by_label("Price (€)", exact=True)
        price.fill("79,50")
        if width < 640:
            expect(product).to_have_value(link)
        else:
            product.fill(link)
        piece = commit("Save to wishlist", "wish")
        UUID(piece["photo"])
        assert posts == ["analyze", "photos"], posts
        view = "View " + piece["name"]

        tap("Shopping history and wishlist")
        tap(view)
        expect(page.get_by_text("shop.example", exact=True)).to_be_visible()
        tap("Skip it")
        expect(price).to_have_value("79.50")
        expect(product).to_have_value(link)
        assert commit("Log skip", "skipped") == piece
        skipped = page.get_by_text("in 1 skipped item", exact=True)
        expect(skipped).to_be_visible()
        expect(skipped.locator("..")).to_contain_text("€79.50")
        shot("skipped")

        page.reload()
        tap("Saved")
        tap("Saved shopping")
        expect(skipped).to_be_visible()
        expect(skipped.locator("..")).to_contain_text("€79.50")
        tap(view)
        assert commit("Move to wishlist", "wish") == piece
        expect(skipped).to_have_count(0)
        tap(view)
        tap("Check again")
        expect(page.get_by_text("Wishlist item", exact=True).first).to_be_visible()
        tap("I bought it")
        assert commit("Add to wardrobe", "bought") == piece
        expect(page.get_by_text("Style this item", exact=True)).to_be_visible()

        page.reload()
        tap("Saved")
        tap("Saved shopping")
        expect(page.get_by_text("Bought · €79.50", exact=False)).to_be_visible()
        expect(skipped).to_have_count(0)
        shot("bought")
        tap("Wishlist")
        expect(page.get_by_text("Your wishlist is empty", exact=True)).to_be_visible()
        tap("Wardrobe")
        tap(piece["name"])
        expect(page.get_by_text("Style this item", exact=True)).to_be_visible()
        assert posts == ["analyze", "photos"], posts
        assert not errors, errors
        print(f"Passed wishlist, skipped total and purchase history at {width}px.", flush=True)
    except Exception:
        print(width, errors, posts, page.locator("body").inner_text()[:1000])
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
