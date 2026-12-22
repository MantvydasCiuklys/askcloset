"""Protect camera shots and chosen video moments, with no external media or physical camera."""
import base64
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


MODELS = Path(__file__).resolve().parents[1] / "public" / "models"
STREAM = """
const camera = window.fakeCamera = { tracks: [], denied: true, requests: 0 };
Object.defineProperty(navigator, 'mediaDevices', { value: {
  getUserMedia: async ({ audio }) => {
    camera.requests++
    if (audio !== false) throw new Error('Video import must not request audio')
    if (camera.denied) throw new DOMException('Denied', 'NotAllowedError')
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 360
    const context = canvas.getContext('2d')
    const draw = () => {
      context.fillStyle = camera.lowLight ? '#2b1f26' : '#edeae7'
      context.fillRect(0, 0, 360, 360)
      context.fillStyle = camera.lowLight ? '#120a15' : '#693546'
      context.fill(new Path2D('M130 50 Q180 90 230 50 L275 72 L320 135 L263 166 L243 139 L243 310 L117 310 L117 139 L97 166 L40 135 L85 72 Z'))
    }
    draw()
    const stream = canvas.captureStream(10)
    const [track] = stream.getTracks()
    camera.tracks.push(track)
    const timer = setInterval(() => track.readyState === 'ended' ? clearInterval(timer) : draw(), 100)
    return stream
  }
}})
"""


def run(browser, width, height):
    mobile = width < 800
    page = browser.new_page(viewport={"width": width, "height": height}, has_touch=mobile)
    page.set_default_timeout(20000)
    page.add_init_script(STREAM)
    if width == 320:
        page.add_init_script("window.IntersectionObserver = undefined")
    posts, uploads, errors = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def intercept(route):
        if route.request.method == "GET":
            return route.continue_()
        path = route.request.url.split("/api/")[-1]
        posts.append(path)
        if path == "analyze":
            uploads.append(route.request.post_data_json["image"])
            assert base64.b64decode(uploads[-1])[:2] == b"\xff\xd8"
            if (width, len(posts)) in {(667, 1), (1380, 2)}:
                return route.fulfill(status=503, json={})
            return route.fulfill(json={
                "name": "Burgundy cardigan", "category": "Tops", "color": "Burgundy",
                "style": "Classic", "material": "Wool",
                "photo": base64.b64encode((MODELS / "cardigan.png").read_bytes()).decode(),
            })
        return route.fulfill(status=422, json={})

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def stopped():
        page.wait_for_function("() => fakeCamera.tracks.every(t => t.readyState === 'ended')")

    def snapshot(name):
        if os.getenv("CAPTURE_DIR"):
            page.wait_for_timeout(300)
            page.screenshot(path=Path(os.environ["CAPTURE_DIR"]) / f"video-{width}-{name}.png")

    page.route("**/api/**", intercept)
    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        tap("Wardrobe")
        tap("Add item")
        tap("Live or video scan" if mobile else "Video import")
        snapshot("entry")
        if width == 390:
            tap("Try a 3D scan")
            expect(button("See a 3D example")).to_be_visible()
            assert page.evaluate("fakeCamera.requests") == 0
            assert not posts, posts
        elif mobile:
            tap("Start live scan")
            expect(button("Try again")).to_be_visible()
            if width == 667:
                page.evaluate("fakeCamera.lowLight = true")
            page.evaluate("fakeCamera.denied = false")
            tap("Try again")
            # A steady, well-lit piece should be captured automatically. Low
            # light should show guidance and wait for an explicit shutter tap.
            if width == 667:
                expect(page.get_by_text("Find more light")).to_be_visible()
                expect(button("Review photos")).to_be_disabled()
                tap("Take photo")
            expect(button("Review photos")).to_be_enabled(timeout=10000)
            snapshot("capture")
            tap("Close")
            expect(button("Keep editing")).to_be_visible()
            stopped()
            tap("Keep editing")
            expect(button("Resume")).to_be_visible()
            tap("Resume")
            expect(button("Take photo")).to_be_enabled()
            tap("Back to video import")
            stopped()
            tap("Keep editing")
            tap("Review photos")
            stopped()
            tap("Review 1 more" if width == 320 else "View photo 1")
            page.keyboard.press("Escape")
            expect(button("View photo 1")).to_be_visible()
            tap("Start over")
            tap("Keep editing")
            page.mouse.click(width // 2, 4)
            tap("Keep editing")
            tap("Skip photo 1")
            expect(button("Select a photo")).to_be_disabled()
            tap("Include photo 1")
            snapshot("review")
            assert not posts, posts
            tap("Check 1 photo")
            if width == 667:
                expect(button("Try this photo again")).to_be_visible()
                tap("Close")
                expect(button("Check 1 photo")).to_be_visible()
                assert posts == ["analyze"], posts
                tap("Check 1 photo")
            expect(button("Edit photo 1")).to_be_visible()
            assert posts == ["analyze"] * (2 if width == 667 else 1), posts
        else:
            with page.expect_file_chooser() as picker:
                tap("Choose video")
            picker.value.set_files(MODELS / "cardigan.mp4")
            expect(button("Add another moment")).to_be_visible(timeout=50000)
            before = page.locator("img[data-time]").count()
            tap("Add another moment")
            tap("Next moment")
            snapshot("moment")
            tap("Use this photo")
            expect(page.locator("img[data-time]")).to_have_count(before + 1)
            tap("Change video")
            expect(button("Keep editing")).to_be_visible()
            tap("Keep editing")
            expect(page.locator("img[data-time]")).to_have_count(before + 1)
            tap("Add another moment")
            tap("Next moment")
            expect(page.get_by_text("Photo 1 already uses this moment.")).to_be_visible()
            expect(button("Use this photo")).to_be_disabled()
            page.keyboard.press("Escape")
            expect(button("Change video")).to_be_visible()
            tap("Skip photo 1")
            tap("Change photo 1")
            page.set_viewport_size({"width": 667, "height": 375})
            tap("Next moment")
            expect(button("Replace photo")).to_be_enabled()
            snapshot("landscape")
            tap("Replace photo")
            page.set_viewport_size({"width": width, "height": height})
            page.keyboard.press("Escape")
            tap("Keep editing")
            expect(button("Include photo 1")).to_be_visible()
            snapshot("selection")
            assert not posts, posts
            expected = page.locator("img[data-time]").evaluate_all(
                "(frames) => frames.slice(1).map(img => img.src.split(',')[1])"
            )
            tap("Check 2 photos")
            expect(button("Try this photo again")).to_be_visible()
            tap("Cancel analysis")
            tap("Keep editing")
            expect(button("Include photo 1")).to_be_visible()
            expect(button("Check 2 photos")).to_be_visible()
            tap("Change video")
            tap("Discard changes")
            expect(button("Choose video")).to_be_visible()
            assert posts == ["analyze", "analyze"], posts
            assert uploads == expected
        assert not errors, errors
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        for size in [(320, 568), (390, 844), (667, 375), (1380, 900)]:
            run(browser, *size)
            print("Passed wardrobe video import at", size)
        browser.close()
