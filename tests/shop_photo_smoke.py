"""Check several garments from a single store photo and save only the selected cutout."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from photo_analysis import analyze


GROUP = Path(__file__).resolve().parents[1] / "assets" / "scan-example.jpg"


def run(browser):
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(12000)
    errors, uploads = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: uploads.append(r.post_data_json["image"])
            if r.method == "POST" and r.url.endswith("/api/photos") else None)

    def button(label):
        return page.get_by_role("button", name=label, exact=True).last

    def tap(label):
        button(label).click()

    def visible(text):
        expect(page.get_by_text(text, exact=True).last).to_be_visible()

    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        with page.expect_file_chooser() as picker:
            tap("Upload photo")
        # A dropped connection in the store offers the same photo again.
        page.route("**/api/analyze", lambda route: route.abort())
        picker.value.set_files(GROUP)
        visible("Photo analysis is unavailable")
        page.unroute("**/api/analyze")
        request, result = analyze(page, lambda: tap("Retry analysis"))
        assert request.post_data_json["mode"] == "auto"
        regions = result["outfit"]
        assert len(regions) == 5 and not any("image" in region for region in regions)
        expect(button("Crop another piece")).to_be_visible(timeout=50000)
        first, second = [region["piece"] for region in regions[:2]]
        tap("Check piece 2, " + second["name"])
        checked = button("View checked photo")
        expect(checked).to_contain_text(second["name"])
        tap("View checked photo")
        visible("Original")
        visible("Selected piece")
        for field in ("category", "color", "style", "material"):
            if second[field]:
                visible(second[field])
        tap("Close")

        # Switch from a marker to a thumbnail without taking another photo.
        tap("Other pieces")
        page.get_by_role("button", name="Check " + first["name"], exact=True).first.click()
        expect(checked).to_contain_text(first["name"])
        tap("Other pieces")
        tap("Check piece 2, " + second["name"])
        expect(checked).to_contain_text(second["name"])
        tap("Edit detected details")
        page.get_by_label("Name", exact=True).fill("Weekend pick")
        tap("Check against wardrobe")
        expect(checked).to_contain_text("Weekend pick")
        assert not uploads

        tap("Wishlist")
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")
        ) as stored:
            tap("Save to wishlist")
        assert stored.value.ok
        assert uploads == [second["photo"]]
        state = stored.value.request.post_data_json
        saved, = state["shopping"]
        assert saved["status"] == "wish" and saved["piece"]["name"] == "Weekend pick"
        assert not any(item["id"] == saved["piece"]["id"] for item in state["items"])
        assert "data:image/" not in stored.value.request.post_data
        expect(button("Wishlisted")).to_be_visible()
        assert not errors, errors
        print("Store photo selection, details and selective wishlist save passed.", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        run(browser)
        browser.close()
