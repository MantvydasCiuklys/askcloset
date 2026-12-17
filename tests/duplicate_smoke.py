"""Verify duplicate selection, explicit inclusion and repeat imports after a reload."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def run(browser):
    page = browser.new_page(viewport={"width": 390, "height": 850})
    page.set_default_timeout(10000)
    page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
    photo = (Path(__file__).resolve().parents[1] / "assets/items/shirt.webp").read_bytes()
    errors, uploads, analyses = [], [], []
    page.on("request", lambda r: analyses.append(r) if r.url.endswith("/api/analyze") else None)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: uploads.append(r) if r.url.endswith("/api/photos") and r.method == "POST" else None)

    def tap(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    def choose(count):
        tap("Add item")
        with page.expect_file_chooser() as picker:
            tap("Choose photo")
        picker.value.set_files([
            {"name": f"same-{i}.webp", "mimeType": "image/webp", "buffer": photo}
            for i in range(count)
        ])
        expect(page.get_by_text("Review photos", exact=True)).to_be_visible(timeout=60000)

    choose(2)
    assert len(analyses) == 1, "identical photos should only be analyzed once"
    expect(page.get_by_text("Same photo as item 1", exact=True)).to_be_visible()
    expect(page.get_by_text("1 of 2 selected", exact=True)).to_be_visible()
    if os.getenv("CAPTURE"):
        page.screenshot(path="/tmp/batch-duplicates.png")
    tap("Include photo 2")
    tap("Edit photo 1")
    page.get_by_label("Name", exact=True).fill("Work shirt")
    tap("Done editing")
    expect(page.get_by_text("2 of 2 selected", exact=True)).to_be_visible()
    tap("Exclude photo 2")
    assert not uploads
    with page.expect_response(lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")) as stored:
        tap("Add 1 item")
    assert stored.value.ok and len(uploads) == 1

    page.reload()
    choose(1)
    assert len(analyses) == 2, "each new batch requests a fresh analysis"
    expect(page.get_by_text("Same photo as Work shirt in your wardrobe", exact=True)).to_be_visible()
    expect(page.get_by_text("0 of 1 selected", exact=True)).to_be_visible()
    tap("Include photo 1")
    expect(page.get_by_role("button", name="Add 1 item", exact=True)).to_be_enabled()
    assert len(uploads) == 1
    tap("Close")
    tap("Discard changes")
    tap("Add item")
    with page.expect_file_chooser() as picker:
        tap("Choose photo")
    picker.value.set_files({"name":"again.webp","mimeType":"image/webp","buffer":photo})
    expect(page.get_by_text("Same photo as Work shirt in your wardrobe", exact=True)).to_be_visible(timeout=45000)
    expect(page.get_by_text("0 of 1 selected", exact=True)).to_be_visible()
    assert len(uploads) == 1
    assert not errors, errors
    page.close()
    print("Duplicate photo review passed.")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium")
        )
        run(browser)
        browser.close()
