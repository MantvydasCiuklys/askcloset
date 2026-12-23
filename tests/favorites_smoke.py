"""Start in a store, then build a personal closet around the still-open check."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def run(browser):
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(45000)
    folder = Path(__file__).resolve().parents[1] / "assets"
    errors, uploads = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: uploads.append(r.url)
            if r.method == "POST" and r.url.endswith("/api/photos") else None)

    def tap(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    def visible(text, timeout=10000):
        expect(page.get_by_text(text, exact=True).first).to_be_visible(timeout=timeout)

    def choose(name, paths):
        with page.expect_file_chooser() as picker:
            tap(name)
        picker.value.set_files([folder / (path + ".webp") for path in paths])

    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        choose("Upload photo", ["shopping/cherry"])
        visible("Tap a piece you own to see if they go together.", timeout=60000)
        visible("Red cardigan")
        tap("Add clothes to compare")
        pieces = ("knit", "butter", "jeans", "pants", "sneakers")
        choose("Choose photo", ["items/" + piece for piece in pieces])
        visible("5 of 5 selected", timeout=220000)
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
        # A visible shade difference warrants comparing these two reds in person.
        visible("Think twice")
        visible("The store photo looks darker. Compare the shades in daylight.")
        tap("The buttons")
        visible("Your yellow cardigan buttons up, too.")
        tap("Both")
        visible("Red with buttons would be new.")
        visible("Think twice")
        if os.getenv("CAPTURE"):
            page.wait_for_timeout(2900)
            page.screenshot(path="/tmp/askupgrade/favorites.png")
        # An exact duplicate should receive the stronger recommendation.
        choose("Upload photo", ["items/knit"])
        visible("Very close visual match", timeout=60000)
        visible("Probably skip")
        tap("View check 1, Red cardigan")
        visible("Red with buttons would be new.")
        assert len(uploads) == 5, uploads
        print("Verified a shade warning and an exact duplicate against five personal photos.")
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
