"""Refine a shop photo locally, then send just the edited cutout for reanalysis."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


SHOP = Path(__file__).resolve().parents[1] / "public" / "about" / "in-the-shop.webp"


def run(browser):
    page = browser.new_page(viewport={"width": 320, "height": 568}, has_touch=True, is_mobile=True)
    page.set_default_timeout(15000)
    errors, writes = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: writes.append(r.url.split("/api/")[-1])
            if "/api/" in r.url and r.method in ("POST", "PUT", "DELETE") else None)

    def button(label):
        return page.get_by_role("button", name=label, exact=True).last

    def analyze(action):
        with page.expect_response(lambda r: r.url.endswith("/api/analyze"), timeout=90000) as found:
            action()
        assert found.value.ok
        return found.value.request.post_data_json

    stage = page.get_by_role("application", name="Garment cutout")
    canvas = stage.locator("canvas").first

    def touch(x, y):
        box = canvas.bounding_box()
        page.touchscreen.tap(box["x"] + box["width"] * x, box["y"] + box["height"] * y)

    def sample():
        # The hanger, tag, first button and middle of this cardigan, in canvas coordinates.
        return canvas.evaluate("""c => [[.5,.125],[.51,.19],[.5,.24],[.5,.5]].map(([x,y]) =>
            Array.from(c.getContext("2d").getImageData(x*c.width,y*c.height,1,1).data))""")

    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        with page.expect_file_chooser() as picker:
            button("Upload photo").click()
        original = analyze(lambda: picker.value.set_files(SHOP))
        button("Edit detected details").click()
        name = page.get_by_label("Name", exact=True)
        name.fill("Shop cardigan")
        button("Refine edges").click()
        button("Erase area").click()
        expect(button("Erase area")).to_have_attribute("aria-pressed", "true")
        for width, height in [(320, 568), (568, 320), (390, 844)]:
            page.set_viewport_size({"width": width, "height": height})
            for control in [stage, button("Erase area"), button("Apply changes")]:
                expect(control).to_be_in_viewport(ratio=0.99)

        # An ambiguous keyboard tap makes no change. The fallback is the regular brush.
        before = sample()
        assert all(pixel[3] > 100 for pixel in before)
        stage.press("Enter")
        expect(button("Use brush")).to_be_visible()
        expect(button("Undo")).to_be_disabled()
        expect(button("Apply changes")).to_be_disabled()
        assert sample() == before
        button("Use brush").click()
        expect(page.get_by_role("slider", name="Brush size")).to_be_visible()
        touch(.5, .5)
        assert sample()[-1] == [0, 0, 0, 0]
        button("Undo").click()
        assert sample() == before

        button("Erase area").click()
        touch(.5, .125)
        expect(button("Apply changes")).to_be_enabled()
        after = sample()
        assert after == [[0, 0, 0, 0], *before[1:]]
        button("Undo").click()
        assert sample() == before
        touch(.5, .5)
        button("Redo").click()  # A refused selection must preserve the redo stack.
        assert sample() == after
        button("Reset edits").click()
        assert sample() == before
        button("Undo").click()
        assert sample() == after
        assert writes == ["analyze"]
        edited = analyze(button("Apply changes").click)
        assert set(edited) == {"image"} and edited["image"] != original["image"]
        expect(name).to_have_value("Shop cardigan")
        button("Check against wardrobe").click()
        expect(button("View checked photo")).to_contain_text("Shop cardigan")
        assert writes == ["analyze", "analyze"] and not errors, (writes, errors)
        print("Local edge selection, brush fallback, history and reanalysis passed.", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        run(browser)
        browser.close()
