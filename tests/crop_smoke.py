"""Reframe a store screenshot, retry without losing edits, and crop a wardrobe photo."""
import base64
import os
from pathlib import Path
import struct
from uuid import UUID

from playwright.sync_api import expect, sync_playwright


def store_screenshot(browser):
    """A storefront with a strong border that needs the manual crop fallback.

    The plain flat lay is covered by shop_photo_smoke.py.
    """
    page = browser.new_page(viewport={"width": 840, "height": 720})
    folder = Path(__file__).resolve().parents[1] / "assets"

    def product(path):
        image = base64.b64encode((folder / path).read_bytes()).decode()
        return f'<img src="data:image/webp;base64,{image}">'

    page.set_content(f"""
        <style>
          body {{ margin:0; text-align:center; font: bold 26px/80px sans-serif }}
          section {{ display:flex; background:#f0ecfa }}
          img {{ width:380px; height:520px; padding:20px; object-fit:contain }}
        </style>
        <header style="background:#352741;color:#fff">New arrivals</header>
        <section>{product("shopping/cherry.webp")}{product("items/jeans.webp")}</section>
        Shop the collection
    """)
    image = page.screenshot()
    page.close()
    return {"name": "store.png", "mimeType": "image/png", "buffer": image}


def run(browser, width, store):
    phone = width < 600
    page = browser.new_page(viewport={"width": width, "height": 850}, has_touch=phone)
    page.set_default_timeout(10000)
    errors, analyzed, writes = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def request(req):
        if req.url.endswith("/api/analyze") and req.method == "POST":
            image = base64.b64decode(req.post_data_json["image"])
            analyzed.append(struct.unpack(">II", image[16:24]))
        elif "/api/" in req.url and req.method in ("POST", "PUT", "DELETE"):
            writes.append(req.method)

    page.on("request", request)

    def tap(name):
        page.get_by_role("button", name=name, exact=True).last.click()

    def shot(name):
        if os.getenv("CAPTURE"):
            page.screenshot(path=f"/tmp/crop-{name}-{width}.png")

    def drag(target, dx, dy):
        box = page.get_by_test_id("crop-" + target).bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        if phone:
            session = page.context.new_cdp_session(page)
            for step in range(7):
                session.send("Input.dispatchTouchEvent", {
                    "type": "touchMove" if step else "touchStart",
                    "touchPoints": [{"x": x + dx * step / 6, "y": y + dy * step / 6}],
                })
            session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            session.detach()
        else:
            page.mouse.move(x, y)
            page.mouse.down()
            page.mouse.move(x + dx, y + dy, steps=6)
            page.mouse.up()
        page.wait_for_timeout(120)

    frame = page.get_by_test_id("crop-frame")
    name = page.get_by_label("Name", exact=True)
    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        with page.expect_file_chooser() as picker:
            tap("Upload photo")
        picker.value.set_files(store)
        expect(page.get_by_text("Your photo", exact=True)).to_be_visible(timeout=45000)
        tap("Edit detected details")
        name.fill("Keep my edit")
        tap("Crop photo")
        original = frame.bounding_box()
        tap("Shrink crop")
        tap("Move crop right")
        assert frame.bounding_box()["x"] > original["x"]
        tap("Reset crop")
        assert frame.bounding_box()["width"] == original["width"]

        # A failed analysis or cancellation must preserve the previous review.
        page.route("**/api/analyze", lambda route: route.fulfill(status=422), times=1)
        tap("Reanalyze crop")
        expect(page.get_by_text("We couldn’t identify that area.", exact=False)).to_be_visible()
        tap("Cancel crop")
        expect(name).to_have_value("Keep my edit")

        tap("Crop photo")
        drag("nw", original["width"] * .5, original["height"] * .1)
        drag("se", 0, -original["height"] * .1)
        selection = frame.bounding_box()
        assert abs(selection["width"] / original["width"] - .5) < .02, selection
        assert abs(selection["height"] / original["height"] - .8) < .02, selection
        shot("selection")
        tap("Reanalyze crop")
        expect(name).to_be_visible(timeout=45000)
        assert name.input_value() and name.input_value() != "Keep my edit"
        assert abs(analyzed[-1][0] - 420) < 10 and abs(analyzed[-1][1] - 576) < 10, analyzed
        tap("Toggle background")
        tap("Check against wardrobe")
        tap("Edit detected details")
        tap("Crop photo")
        assert abs(frame.bounding_box()["width"] - selection["width"]) < 1
        drag("frame", -original["width"] * .5, 0)
        assert abs(frame.bounding_box()["x"] - original["x"]) < 2
        tap("Reset crop")
        tap("Reanalyze crop")
        expect(name).to_be_visible(timeout=45000)
        assert analyzed[-1] == (840, 720), analyzed
        tap("Check against wardrobe")
        assert not writes, writes

        tap("Add item")
        with page.expect_file_chooser() as picker:
            tap("Choose photo")
        picker.value.set_files(store)
        expect(name).to_be_visible(timeout=45000)
        tap("Crop photo")
        tap("Shrink crop")
        tap("Reanalyze crop")
        expect(name).to_be_visible(timeout=45000)
        assert abs(analyzed[-1][0] - 756) < 2, analyzed
        assert not writes, writes
        name.fill("Cropped sweater")
        with page.expect_response(lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")) as state:
            tap("Add to wardrobe")
        assert state.value.ok
        added = next(item for item in state.value.request.post_data_json["items"]
                     if item["name"] == "Cropped sweater")
        UUID(added["photo"])
        assert not {"original", "crop", "cutout"}.intersection(added)
        assert writes == ["POST", "PUT"], writes
        page.reload()
        tap("Wardrobe")
        tap("Cropped sweater")
        tap("Edit item")
        expect(name).to_have_value("Cropped sweater")
        expect(page.get_by_role("button", name="Crop photo")).to_have_count(0)
        assert not errors, errors
        print(f"Passed store and wardrobe crop at {width}px.", flush=True)
    except Exception:
        print(width, analyzed, errors, writes, page.locator("body").inner_text()[:1000])
        shot("failure")
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium")
        )
        store = store_screenshot(browser)
        for width in (1380, 390):
            run(browser, width, store)
        browser.close()
