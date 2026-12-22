"""Verify manual recovery instead of an arbitrary verdict, and one-tap category correction."""
import base64
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ASSETS = Path(__file__).resolve().parents[1] / "assets"


def sample_photos(browser):
    fixture = browser.new_page(viewport={"width": 480, "height": 520})
    try:
        fixture.set_content('<body style="background:white"></body>')
        blank = fixture.screenshot()
        # A cropped photograph of the dress leaves both dress and skirt plausible.
        data = base64.b64encode((ASSETS / "items/dress.webp").read_bytes()).decode()
        fixture.set_content(f'<body style="margin:0"><img src="data:image/webp;base64,{data}"></body>')
        box = fixture.locator("img").bounding_box()
        cut = 105  # Omit the neckline and shoulders from the 414px dress.
        partial = fixture.screenshot(omit_background=True, clip={
            "x": 0, "y": cut, "width": box["width"], "height": box["height"] - cut,
        })
        return (
            {"name": "blank.png", "mimeType": "image/png", "buffer": blank},
            {"name": "partial.png", "mimeType": "image/png", "buffer": partial},
        )
    finally:
        fixture.close()


def run(browser):
    blank, partial = sample_photos(browser)
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(20000)
    writes, errors = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: writes.append(r.url)
            if r.method in ("POST", "PUT", "DELETE") and not r.url.endswith("/api/analyze") else None)

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def send(file, expected):
        with page.expect_file_chooser() as picker:
            tap("Upload photo")
        with page.expect_response(lambda r: r.url.endswith("/api/analyze"), timeout=60000) as response:
            picker.value.set_files(file)
        assert response.value.status == expected, response.value.status
        return answers[-1]

    # Read the answer on its way to the app. Chromium can discard the body of a
    # response before a test asks for it.
    answers = []

    def analyze(route):
        response = route.fetch(timeout=60000)
        answers.append(response.json() if response.status == 200 else None)
        route.fulfill(response=response)

    page.route("**/api/analyze", analyze)
    name = page.get_by_label("Name", exact=True)
    choice = page.get_by_text("Which item is it?", exact=True)
    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        for file in [blank, ASSETS / "brand/icon.png"]:
            send(file, 422)
            expect(page.get_by_text("Check this photo", exact=True)).to_be_visible()
            expect(button("Crop photo")).to_be_enabled()
            expect(name).to_have_value("")
            expect(button("Check against wardrobe")).to_be_disabled()
            tap("Close")

        # A clear skirt should go straight to a check without an extra confirmation.
        result = send(ASSETS / "items/satin.webp", 200)
        assert result["name"] == "Beige skirt" and result["category"] == "Bottoms"
        expect(button("View checked photo")).to_be_visible()
        expect(choice).to_have_count(0)
        tap("Edit detected details")
        expect(name).to_have_value("Beige skirt")
        expect(button("Bottoms")).to_have_attribute("aria-pressed", "true")
        tap("Check against wardrobe")
        tap("Crop store photo")
        expect(page.get_by_test_id("crop-frame")).to_be_visible()
        tap("Cancel crop")
        tap("Close")
        tap("Discard check")
        expect(button("View checked photo")).to_have_count(0)

        result = send(partial, 200)
        assert (result["name"], result["category"]) == ("Black skirt", "Bottoms")
        alternative = result["tagSuggestion"]
        assert (alternative["name"], alternative["category"]) == ("Black dress", "Dresses")
        expect(choice).to_be_visible()
        expect(button("Confirm " + result["name"])).to_be_enabled()
        expect(button("Crop to one piece")).to_be_enabled()
        tap("Confirm " + alternative["name"])
        expect(choice).to_have_count(0)
        tap("Edit detected details")
        expect(name).to_have_value(alternative["name"])
        expect(button(alternative["category"])).to_have_attribute("aria-pressed", "true")
        tap("Check against wardrobe")
        expect(choice).to_have_count(0)
        tap("Discard check")
        assert not writes and not errors, (writes, errors)
        print("Verified blank and unrelated photo recovery, direct recognition and ambiguous item correction.")
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        run(browser)
        browser.close()
