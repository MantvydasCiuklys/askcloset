"""Review worn pieces on mobile without committing a person's image as a fixture."""
import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ASSETS = Path(__file__).resolve().parents[1] / "assets"
GROUP = ASSETS / "scan-example.jpg"


def run(browser):
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(12000)
    errors, uploads, regions = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: uploads.append(r.post_data_json["image"])
            if r.method == "POST" and r.url.endswith("/api/photos") else None)

    def scan(route):
        # Use the bundled demonstration photo to get real cutouts, then mimic
        # the worn response, which deliberately omits rectangular image crops.
        data = route.request.post_data_json
        assert data["mode"] == "outfit"
        if regions:
            route.fulfill(json=[])
            return
        response = route.fetch(post_data={**data, "mode": "flat"}, timeout=90000)
        assert response.ok
        for region in response.json():
            if region.get("piece"):
                regions.append({"bounds": region["bounds"], "piece": region["piece"]})
        assert len(regions) >= 3
        route.fulfill(json=regions[:3])

    auto_results = []

    def analyze(route):
        assert route.request.post_data_json["mode"] == "auto"
        route.fulfill(json={"outfit": auto_results.pop(0)})

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def pin(n):
        return page.get_by_role("button", name=re.compile(f"^Toggle scan piece {n},"))

    def choose(name, file=GROUP):
        with page.expect_file_chooser() as picker:
            tap(name)
        picker.value.set_files(file)

    def visible(text):
        expect(page.get_by_text(text, exact=True).last).to_be_visible(timeout=90000)

    page.route("**/api/scan", scan)
    page.route("**/api/analyze", analyze)
    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        tap("Add item")
        tap("Outfit photo")
        choose("Choose outfit photo")
        visible("3 of 3 selected")
        pin(2).click()
        visible("2 of 3 selected")
        expect(button("Include photo 2")).to_be_visible()
        tap("Hide original photo")
        expect(pin(1)).to_have_count(0)
        tap("Edit photo 1")
        expect(button("Toggle background")).to_have_count(0)
        page.get_by_label("Name", exact=True).fill("Work shirt")
        tap("Done editing")
        tap("Show original photo")
        expect(button("Toggle scan piece 1, Work shirt")).to_be_visible()
        assert not uploads
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")
        ) as stored:
            tap("Add 2 items")
        assert stored.value.ok
        assert uploads == [regions[i]["piece"]["photo"] for i in [0, 2]]

        # Explicit and automatic scans with no cutout offer a safe recovery.
        tap("Add item")
        tap("Outfit photo")
        choose("Take outfit photo")
        tap("Crop one piece")
        tap("Reanalyze crop")
        visible("Frame a single garment first. Keep faces outside the crop.")
        tap("Cancel crop")
        tap("Back to add item")
        auto_results.extend([[], regions[:2], regions[2:3], []])
        choose("Choose photo")
        expect(button("Crop one piece")).to_be_visible()
        expect(button("Add to wardrobe")).to_have_count(0)
        tap("Back to add item")

        # Two automatically split inputs share a numbered list. Previously
        # saved cutouts default to skipped and an unrecognized one needs a crop.
        choose("Choose photo")
        visible("1 of 2 selected")
        choose("Take another", ASSETS / "items/tee.webp")
        visible("1 of 3 selected")
        tap("Next scan")
        expect(pin(3)).to_be_visible()
        pin(3).click()
        visible("2 of 3 selected")
        choose("Take another", ASSETS / "items/knit.webp")
        visible("2 of 4 selected")
        tap("Edit photo 4")
        tap("Cancel crop")
        visible("2 of 4 selected")
        assert not auto_results and len(uploads) == 2
        assert not errors, errors
        print("Worn photo review, selective save and recovery passed.", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        run(browser)
        browser.close()
