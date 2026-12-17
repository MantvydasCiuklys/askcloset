"""Import photos through the real analysis and storage API in a fresh browser profile."""
import os
from pathlib import Path
from uuid import UUID

from playwright.sync_api import expect, sync_playwright


def run(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 870})
    page.set_default_timeout(8000)
    errors = []
    posts = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: posts.append(r.url.split("/api/")[-1])
            if "/api/" in r.url and r.method == "POST" else None)

    def tap(label):
        page.get_by_role("button", name=label, exact=True).first.click()

    def shot(name):
        if os.getenv("CAPTURE"):
            page.screenshot(path=f"/tmp/batch-{name}-{width}.png")

    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        tap("Add item")
        shot("picker")
        with page.expect_file_chooser() as picker:
            tap("Choose photo")
        assert picker.value.is_multiple()
        folder = Path(__file__).resolve().parents[1] / "assets" / "items"
        picker.value.set_files([folder / f"{name}.webp" for name in ("shirt", "jeans", "sneakers")])
        # Analysis is serial and each of the three requests has a 40 second budget.
        expect(page.get_by_text("3 of 3 selected", exact=True)).to_be_visible(timeout=150000)
        assert posts.count("analyze") == 3, posts
        shot("review")

        tap("Exclude photo 3")
        tap("Edit photo 1")
        name = "My indigo shirt"
        page.get_by_label("Name", exact=True).fill(name)
        page.get_by_label("Color", exact=True).fill("Indigo")
        tap("Done editing")
        expect(page.get_by_text(name, exact=True)).to_be_visible()
        expect(page.get_by_text("2 of 3 selected", exact=True)).to_be_visible()
        assert "photos" not in posts, posts
        shot("selected")

        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state"),
            timeout=35000,
        ) as stored:
            tap("Add 2 items")
        assert stored.value.ok, stored.value.status
        assert posts.count("photos") == 2, posts
        items = stored.value.request.post_data_json["items"]
        added = [item for item in items if item.get("photo")]
        assert len(added) == 2
        assert len({UUID(item["photo"]) for item in added}) == 2
        assert any(item["name"] == name and item["color"] == "Indigo" for item in added)

        page.reload()
        tap("Wardrobe")
        tap(name)
        expect(page.get_by_text("Indigo", exact=True).last).to_be_visible()
        shot("reloaded")
        assert not errors, errors
        print(f"Passed batch import and reload at {width}px.", flush=True)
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
