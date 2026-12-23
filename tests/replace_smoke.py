"""Build a closet during a real check, then replace a basic used in a saved look."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def run(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.set_default_timeout(12000)
    photo = Path(__file__).resolve().parents[1] / "assets/shopping/cherry.webp"
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def visible(text):
        expect(page.get_by_text(text, exact=True).first).to_be_visible()

    def choose(name):
        with page.expect_file_chooser() as picker:
            tap(name)
        with page.expect_response(
            lambda r: r.url.endswith("/api/analyze"), timeout=45000
        ) as analysis:
            picker.value.set_files(photo)
        assert analysis.value.ok

    def persist(name):
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")
        ) as state:
            tap(name)
        assert state.value.ok
        return state.value.request.post_data_json

    def check_saved():
        with page.expect_response(
            lambda r: r.url.endswith("/api/photos/" + updated["photo"])
        ) as image:
            page.reload()
            tap("Saved")
            tap(look["title"])
            tap("Ruby cardigan")
        assert image.value.ok
        expect(page.get_by_role("dialog")).to_contain_text("Merino wool")
        expect(button("Add my photo")).to_have_count(0)
        tap("Close")
        expect(page.get_by_role("dialog")).to_contain_text(look["title"])
        tap("Close")

    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        choose("Upload photo")
        visible("Tap a piece you own to see if they go together.")
        tap("Pick basics")
        names = ["Red cardigan", "Blue jeans", "Black trousers", "White sneakers"]
        for name in names:
            tap(name)
        initial = persist("Add 4 items")
        basics = {p["name"]: p for p in initial["items"] if p.get("template")}
        assert set(basics) == set(names)
        assert not any(p.get("photo") for p in initial["items"])

        # The store photo is still a preview. Its lookalike is only a reference.
        visible("Your photo")
        visible("My wardrobe (4)" if width < 640 else "My wardrobe · 4 items")
        visible("Think twice")
        visible("You already have one like this.")
        expect(page.get_by_text("Very close visual match", exact=True)).to_have_count(0)
        tap("Wardrobe")
        for name in names:
            expect(button(name)).to_be_visible()
        tap("Today")
        look = persist("Save outfit")["saved"][0]
        item_id = basics["Red cardigan"]["id"]
        ids = {p["id"] for p in basics.values()}
        assert item_id in look["ids"] and set(look["ids"]) <= ids

        # Custom labels must survive even when recognition suggests other details.
        tap("Wardrobe")
        tap("Red cardigan")
        tap("Edit item")
        page.get_by_label("Name", exact=True).fill("Ruby cardigan")
        page.get_by_label("Material", exact=True).fill("Merino wool")
        edited = persist("Save changes")
        original = next(p for p in edited["items"] if p["id"] == item_id)
        tap("Ruby cardigan")
        tap("Add my photo")
        choose("Choose photo")
        expect(page.get_by_label("Name", exact=True)).to_have_value("Ruby cardigan")
        expect(page.get_by_label("Material", exact=True)).to_have_value("Merino wool")
        replaced = persist("Save photo")
        assert len(replaced["items"]) == len(initial["items"])
        updated = next(p for p in replaced["items"] if p["id"] == item_id)
        assert updated.get("photo") and updated.get("visual") and not updated.get("template")
        for key in ("name", "category", "color", "material", "style", "buttonFront"):
            assert updated[key] == original[key], key
        assert replaced["saved"] == [look]
        tap("Shopping")
        visible("Very close visual match")

        check_saved()
        tap("Profile and preferences")
        tap("Clear sample wardrobe")
        cleared = persist("Clear samples")
        assert {p["id"] for p in cleared["items"]} == ids
        assert updated in cleared["items"] and cleared["saved"] == [look]
        check_saved()
        assert not errors, errors
        print(f"Verified personal check, photo upgrade and saved outfit at {width}px.", flush=True)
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
