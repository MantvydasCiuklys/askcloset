"""Turning a store cutout rechecks its actual pixels and keeps the selected link."""
import base64
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright


def run(browser, w, h):
    base = os.getenv("FORMA_URL", "http://127.0.0.1:3000").rstrip("/")
    assert urlsplit(base).hostname in ("localhost", "127.0.0.1")
    page = browser.new_page(viewport={"width": w, "height": h}, has_touch=w < 800, is_mobile=w < 800)
    requests, errors = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(12000)

    def shot(step):
        if directory := os.getenv("CAPTURE_DIR"):
            page.wait_for_timeout(300)
            page.screenshot(path=str(Path(directory) / f"rotate-{w}-{step}.png"))

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def recognize(route):
        data = route.request.post_data_json
        requests.append(data)
        initial = data.get("mode") == "auto"
        if len(requests) == 4:
            return route.fulfill(status=503, json={})
        route.fulfill(json={
            "photo": data["image"], "name": "Red knit" if initial else "Red cardigan",
            "category": "Tops", "color": "Red", "material": "Wool", "style": "Casual",
            "upright": 1 if initial else 3,
        })

    def pick():
        with page.expect_file_chooser() as picker:
            tap("Choose product screenshot")
        picker.value.set_files({"name":"sideways.png", "mimeType":"image/png", "buffer":base64.b64decode(image)})

    try:
        page.route("**/api/analyze", recognize)
        link = "https://shop.example/en/cardigan-red"
        page.goto(base + "/?url=" + link)
        reference = base64.b64encode((Path(__file__).parents[1] / "assets/shopping/cherry.webp").read_bytes()).decode()
        image = page.evaluate("""async ref => {
          const pic=new Image()
          pic.src='data:image/webp;base64,'+ref
          await pic.decode()
          const c = document.createElement('canvas')
          c.width=420
          c.height=520
          const ctx=c.getContext('2d')
          ctx.translate(0,c.height)
          ctx.rotate(-Math.PI/2)
          ctx.drawImage(pic,20,20,480,380)
          return c.toDataURL('image/png').split(',')[1]
        }""", reference)
        pick()
        expect(button("Rotate and recheck")).to_be_visible(timeout=12000)
        shot("before")
        tap("Rotate and recheck")
        expect(button("Undo rotation")).to_be_visible(timeout=12000)
        expect(button("View checked photo")).to_contain_text("Red cardigan")
        assert len(requests) == 2 and requests[0]["mode"] == "auto" and "mode" not in requests[1]
        for request, dimensions in zip(requests, [[420, 520], [520, 420]]):
            assert page.evaluate("""async data => {
              const pic=new Image(); pic.src='data:image/png;base64,'+data
              await pic.decode(); return [pic.naturalWidth,pic.naturalHeight]
            }""", request["image"]) == dimensions
        shot("turned")
        tap("Wishlist")
        expect(page.get_by_label("Product link", exact=True)).to_have_value(link)
        tap("Close")
        tap("Undo rotation")
        expect(button("View checked photo")).to_contain_text("Red knit")
        expect(button("Rotate and recheck")).to_have_count(0)
        tap("Back to shopping")
        tap("Check a product link")
        page.get_by_label("Product link", exact=True).fill(link)
        # Reopening this check would keep the orientation we explicitly chose.
        # Start a new screenshot check to exercise an interrupted reanalysis.
        expect(button("Reopen check, Red knit, Unsaved")).to_be_visible()
        tap("Start a separate check")
        pick()
        tap("Rotate and recheck")
        expect(button("Undo rotation")).to_be_visible(timeout=12000)
        assert len(requests) == 4 and requests[2]["mode"] == "auto" and "mode" not in requests[3]
        expect(page.get_by_text("Rotated. Kept the original labels.", exact=True)).to_be_visible()
        expect(button("View checked photo")).to_contain_text("Red knit")
        shot("offline")
        tap("Keep rotation")
        expect(button("Undo rotation")).to_have_count(0)
        tap("Wishlist")
        expect(page.get_by_label("Product link", exact=True)).to_have_value(link)
        assert not errors, errors
        print(f"Shopping rotation, undo, link retention and interrupted recheck passed at {w} × {h}.",flush=True)
    except Exception:
        shot("failure")
        print(page.locator("body").inner_text()[:800], errors)
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        for size in [(390, 844), (320, 568), (1280, 800)]:
            run(browser, *size)
        browser.close()
