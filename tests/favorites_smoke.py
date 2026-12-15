"""Start in a store, then build a personal closet around the still-open check."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def run(browser):
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(45000)
    folder = Path(__file__).resolve().parents[1] / "assets"
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def tap(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    def visible(text):
        expect(page.get_by_text(text, exact=True).first).to_be_visible()

    def choose(name, paths):
        with page.expect_file_chooser() as picker:
            tap(name)
        picker.value.set_files([folder / (path + ".webp") for path in paths])

    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        choose("Upload photo", ["shopping/cherry"])
        visible("Start with one piece")
        visible("Red cardigan")
        tap("Add clothes to compare")
        pieces = ("knit", "butter", "jeans", "pants", "sneakers")
        choose("Add multiple photos", ["items/" + piece for piece in pieces])
        visible("5 of 5 selected")
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")
        ) as state:
            tap("Add 5 items")
        assert state.value.ok
        owned = [p for p in state.value.request.post_data_json["items"] if p.get("photo")]
        assert len(owned) == 5 and all(p["name"] != "Red cardigan" for p in owned)
        visible("My wardrobe (5)")
        visible("Red cardigan")
        visible("You can already wear both looks.")
        visible("Red sweater")
        visible("Probably skip")
        tap("The buttons")
        visible("Your yellow cardigan buttons up, too.")
        tap("Both")
        visible("Red with buttons would be new.")
        visible("Think twice")
        if os.getenv("CAPTURE"):
            page.wait_for_timeout(2900)
            page.screenshot(path="/tmp/askupgrade/favorites.png")
        print("Passed personal five-piece wardrobe and comparison using six uploaded photos.")
        assert not errors, errors
    except Exception:
        print(errors, page.locator("body").inner_text()[:1000])
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium")
        )
        run(browser)
        browser.close()
