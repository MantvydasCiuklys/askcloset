"""Review a multi-piece photograph and import several camera shots in one save."""
import base64
import os
from pathlib import Path
from uuid import UUID

from playwright.sync_api import expect, sync_playwright


ITEMS = Path(__file__).resolve().parents[1] / "assets/items"


def fixture(browser):
    page = browser.new_page(viewport={"width": 1200, "height": 1060})

    def garment(name, x, y, w, h):
        src = base64.b64encode((ITEMS / (name + ".webp")).read_bytes()).decode()
        return (f'<img src="data:image/webp;base64,{src}" '
                f'style="left:{x}px;top:{y}px;width:{w}px;height:{h}px">')

    page.set_content("""
    <style>body{background:#e8ddcb}
    img{position:absolute;object-fit:contain;filter:drop-shadow(3px 4px 6px #30201a26)}</style>
    """ + garment("shirt", 64, 40, 480, 480) +
                     garment("jeans", 630, 55, 460, 925) +
                     garment("sneakers", 88, 650, 415, 305))
    photo = page.screenshot(type="jpeg", quality=91)
    page.close()
    return {"name": "closet.jpg", "mimeType": "image/jpeg", "buffer": photo}


def run(browser, width, group):
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.set_default_timeout(12000)
    posts, errors = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: posts.append(r.url.split("/api/")[-1])
            if r.method == "POST" and "/api/" in r.url else None)

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def visible(text):
        expect(page.get_by_text(text, exact=True).last).to_be_visible(timeout=90000)

    def shot(name):
        if os.getenv("CAPTURE"):
            page.wait_for_timeout(300)
            page.screenshot(path=f"/tmp/onboard-{name}-{width}.png")

    def send(action, file):
        with page.expect_file_chooser() as picker:
            tap(action)
        if action.startswith("Take"):
            assert picker.value.element.get_attribute("capture") in ["environment", "camera"]
        picker.value.set_files(file)

    def save(action):
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state"), timeout=35000
        ) as stored:
            tap(action)
        assert stored.value.ok
        return [p for p in stored.value.request.post_data_json["items"]
                if p.get("photo") or p.get("template")]

    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        tap("Wardrobe")
        visible("Build your wardrobe")
        shot("wardrobe")
        tap("Scan several pieces")
        visible("One photo, several pieces")
        shot("guide")
        tap("Back to add item")
        tap("Pick basics")
        tap("Blue jeans")
        original, = save("Add 1 item")
        assert original["template"] == "jeans"
        tap("Add item")
        tap("Scan several pieces")
        send("Choose group photo", group)
        visible("3 of 3 selected")
        assert posts == ["scan"], posts
        shot("scan")
        tap("Use photo for Blue jeans")
        expect(button("Add 2 · Update 1")).to_be_enabled()
        tap("Undo update for Blue jeans")
        expect(button("Add 3 items")).to_be_enabled()
        tap("Use photo for Blue jeans")
        tap("Edit photo 1")
        page.get_by_label("Name", exact=True).fill("Work blouse")
        tap("Done editing")
        expect(button("Add 2 · Update 1")).to_be_enabled()
        tap("Crop another piece")
        tap("Cancel crop")
        visible("Work blouse")
        if width < 600:
            tap("Crop another piece")
            # Deliberately cut out just the shirt from the upper left of the original.
            frame = page.get_by_test_id("crop-frame").bounding_box()
            corner = page.get_by_test_id("crop-se").bounding_box()
            page.mouse.move(corner["x"] + corner["width"]/2, corner["y"] + corner["height"]/2)
            page.mouse.down()
            page.mouse.move(frame["x"] + frame["width"]*.49, frame["y"] + frame["height"]*.55, steps=7)
            page.mouse.up()
            tap("Reanalyze crop")
            visible("4 of 4 selected")
            tap("Exclude photo 4")
            visible("3 of 4 selected")
        assert not posts.count("photos")
        shot("update")
        items = save("Add 2 · Update 1")
        assert posts.count("photos") == 3 and len(items) == 3
        assert {p["category"] for p in items} == {"Tops", "Bottoms", "Shoes"}
        assert all(not p.get("template") and len(p["visual"]) == 512 for p in items)
        assert len({UUID(p["photo"]) for p in items}) == 3
        assert next(p for p in items if p["id"] == original["id"])["name"] == "Blue jeans"
        page.reload()
        tap("Wardrobe")
        expect(button("Work blouse")).to_be_visible()
        expect(button("Blue jeans")).to_be_visible()
        shot("owned")

        if width < 600:
            tap("Add item")
            send("Take a photo", ITEMS / "knit.webp")
            name = page.get_by_label("Name", exact=True)
            expect(name).to_have_value("Red sweater", timeout=60000)
            expect(page.get_by_label("Color", exact=True)).to_have_value("Red")
            expect(button("Take another")).to_be_enabled()
            name.fill("Sunday sweater")
            send("Take another", ITEMS / "pants.webp")
            visible("2 of 2 selected")
            visible("Sunday sweater")
            tap("Exclude photo 2")
            send("Take another", ITEMS / "tee.webp")
            visible("2 of 3 selected")
            send("Add more photos", [ITEMS / "blackbag.webp", ITEMS / "loafers.webp"])
            visible("4 of 5 selected")
            shot("camera")
            assert posts.count("photos") == 3
            after = save("Add 4 items")
            assert len(after) == 7 and len({p["id"] for p in after}) == 7
            assert any(p["name"] == "Sunday sweater" for p in after)
            assert posts.count("photos") == 7
        assert not errors, errors
        print("Wardrobe import passed at", width, flush=True)
    except Exception:
        shot("failure")
        print(width, errors, posts, page.locator("body").inner_text()[:1500], flush=True)
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        group = fixture(browser)
        for width in (390, 1380):
            run(browser, width, group)
        browser.close()
