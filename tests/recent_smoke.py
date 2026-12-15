"""Compare temporary store checks and keep only the explicitly wishlisted photo."""
import os
import re
from pathlib import Path
from uuid import UUID

from playwright.sync_api import expect, sync_playwright


def run(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.set_default_timeout(12000)
    photos = Path(__file__).resolve().parents[1] / "assets/shopping"
    edited = "Ruby cardigan"
    errors, writes = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: writes.append((r.method, r.url.split("/api/")[-1]))
            if "/api/" in r.url and r.method != "GET" and not r.url.endswith("/analyze") else None)

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def visible(text):
        expect(page.get_by_text(text, exact=True).first).to_be_visible()

    def upload(asset):
        with page.expect_file_chooser() as picker:
            tap("Upload photo")
        with page.expect_response(
            lambda r: r.url.endswith("/api/analyze"), timeout=45000
        ) as analysis:
            picker.value.set_files(photos / (asset + ".webp"))
        assert analysis.value.ok
        visible("Your photo")
        return analysis.value.json()

    def empty_checks():
        expect(button("Upload photo")).to_be_visible()
        expect(button("View checked photo")).to_have_count(0)
        expect(checks).to_have_count(0)
        expect(button("Compare photos")).to_have_count(0)

    def verify_wishlist():
        tap("Saved")
        tap("Saved shopping")
        tap("View " + edited)
        expect(page.get_by_role("dialog")).to_contain_text("€67.95")
        tap("Close")

    checks = page.get_by_role("button", name=re.compile(r"^View check \d+, "))
    first = page.get_by_label("Price for item 1", exact=True)
    second = page.get_by_label("Price for item 2", exact=True)
    name = page.get_by_label("Name", exact=True)
    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        cherry = upload("cherry")
        tap("Edit detected details")
        name.fill(edited)
        tap("Check against wardrobe")
        expect(button("Compare photos")).to_have_count(0)
        boots = upload("boots")["name"]
        expect(checks).to_have_count(2)
        tap("Compare photos")
        first.fill("99")
        second.fill("67,95")
        tap("Back to my check")
        tap("View check 1, " + edited)
        tap("Edit detected details")
        expect(name).to_have_value(edited)
        tap("Close")

        # Prices follow the photo, even when the comparison columns swap.
        tap("Compare photos")
        expect(first).to_have_value("67.95")
        expect(second).to_have_value("99.00")
        tap("Back to my check")
        upload("bomber")
        expect(checks).to_have_count(3)
        tap("Compare photos")
        visible("Choose a recent photo")
        tap("Choose " + edited)
        expect(first).to_have_value("")
        expect(second).to_have_value("67.95")
        first.fill("112.50")
        tap("Choose again")
        tap("Choose " + boots)
        expect(first).to_have_value("112.50")
        expect(second).to_have_value("99.00")
        tap("Back to my check")
        assert not writes, writes

        tap("View check 1, " + edited)
        tap("Wishlist")
        expect(page.get_by_label("Price (€)", exact=True)).to_have_value("67.95")
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")
        ) as state, page.expect_response(
            lambda r: r.request.method == "POST" and r.url.endswith("/api/photos")
        ) as stored:
            tap("Save to wishlist")
        assert stored.value.ok and state.value.ok
        assert stored.value.request.post_data_json["image"] == cherry["photo"]
        snapshot = state.value.request.post_data_json
        assert not any(p.get("photo") for p in snapshot["items"])
        entry, = snapshot["shopping"]
        assert entry["status"] == "wish" and entry["priceCents"] == 6795
        assert entry["piece"]["name"] == edited
        assert UUID(entry["piece"]["photo"]) == UUID(stored.value.json()["id"])

        tap("Clear recent photos")
        tap("Cancel")
        expect(checks).to_have_count(3)
        tap("Clear recent photos")
        tap("Clear photos")
        empty_checks()
        verify_wishlist()

        # Refresh with a live comparison so a successful clear cannot mask persistence.
        tap("Shopping")
        upload("boots")
        upload("olive")
        tap("Compare photos")
        first.fill("25")
        # A first-time shopper can fill gaps without losing the photos or prices.
        tap("Pick basics to compare")
        for piece in ("White T-shirt", "Blue jeans", "White sneakers", "Black handbag"):
            tap(piece)
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")
        ) as added:
            tap("Add 4 items")
        updated = added.value.request.post_data_json
        assert updated["shopping"] == [entry]
        assert not any(p.get("photo") for p in updated["items"])
        visible("My wardrobe · 4 items")
        expect(first).to_have_value("25.00")
        visible("Looks with shoes")
        page.reload()
        empty_checks()
        verify_wishlist()
        assert writes == [("POST", "photos"), ("PUT", "state"), ("PUT", "state")], writes
        assert not errors, errors
        print(f"Verified recent checks, prices and wishlist isolation at {width}px.", flush=True)
    except Exception:
        print(width, errors, writes, page.locator("body").inner_text()[:1800], flush=True)
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium")
        )
        for width in (1380, 360):
            run(browser, width)
        browser.close()
