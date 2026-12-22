"""Test the exported Metro worker. Set SPIN_FALLBACK=1 for local WebGL and WebM."""
import os
import re
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


MODEL = Path(__file__).resolve().parents[1] / "public" / "models" / "cardigan.glb"
PROBE = """
window.spin = { active: 0, finished: 0, camera: 0, shared: [] }
window.Worker = class extends Worker {
  constructor(url, options) {
    super(url, options)
    if (options?.name !== 'AskCloset 360') return
    spin.active++
    this.addEventListener('message', e => { if (e.data.type === 'done') spin.finished++ })
    const terminate = this.terminate.bind(this)
    this.terminate = () => { spin.active--; terminate() }
  }
}
Object.defineProperty(navigator, 'mediaDevices', {
  value: { getUserMedia: () => { spin.camera++; throw new Error('Unexpected camera access') } }
})
Object.defineProperty(navigator, 'canShare', { value: data => data.files?.length === 1 })
Object.defineProperty(navigator, 'share', { value: async data => {
  const file = data.files[0]
  spin.shared.push([Object.keys(data), file.name, file.size, file.lastModified])
  throw new DOMException('Dismissed', 'AbortError')
}})
"""
FALLBACK = """
window.Worker = undefined
const supported = VideoEncoder.isConfigSupported.bind(VideoEncoder)
VideoEncoder.isConfigSupported = config => config.codec.startsWith('avc')
  ? Promise.resolve({ supported: false })
  : supported(config)
"""


def run(browser, fallback):
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    page.set_default_timeout(45000)
    page.add_init_script(PROBE + (FALLBACK if fallback else ""))
    url = os.getenv("FORMA_URL", "http://127.0.0.1:3000/")
    errors, posts = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def intercept(route):
        if route.request.method != "GET":
            posts.append(route.request.method)
            return route.abort()
        if urlparse(route.request.url).netloc != urlparse(url).netloc:
            return route.abort()
        route.continue_()

    def button(label):
        return page.get_by_role("button", name=label, exact=isinstance(label, str)).last

    page.route("**/*", intercept)
    try:
        page.goto(url)
        entry = re.compile(r"^(Explore 3D scanning|3D scan)$")
        for label in ["Wardrobe", "Add item", entry, "See a 3D example"]:
            button(label).click()
        button("Spin garment").wait_for()
        button("Save 360° video").click()
        progress = page.get_by_role("progressbar", name="Video progress")
        expect(progress).to_have_attribute("aria-valuenow", re.compile(r"^[1-9]"), timeout=45000)
        button("Cancel video").click()
        button("Save 360° video").wait_for()
        assert page.evaluate("spin.active") == 0
        with page.expect_download() as save:
            button("Download 3D model").click()
        assert save.value.path().read_bytes() == MODEL.read_bytes()

        button("Save 360° video").click()
        button("Cancel video").wait_for()
        page.evaluate("window.dispatchEvent(new Event('pagehide'))")
        button("Try again").wait_for()
        assert page.evaluate("spin.active") == 0
        button("Try again").click()
        download = button(re.compile(r"^Download (MP4|WEBM)$"))
        download.wait_for(timeout=240000)
        assert page.evaluate("spin.active") == 0
        # A missing Metro dependency can otherwise silently fall back to the main thread.
        assert page.evaluate("spin.finished") == (0 if fallback else 1)
        preview = page.locator('video[aria-label="One full turn of the 3D model"]')
        expect(preview).to_have_js_property("videoWidth", 720, timeout=10000)
        assert preview.evaluate(
            "(v) => v.videoHeight === 720 && Math.abs(v.duration - 6) < 0.06 && v.paused && !v.loop"
        )
        button("Play video").click()
        button("Pause video").click()
        position = page.get_by_role("slider", name="Video position")
        # The slider follows a pause a moment later. A key press before that
        # would start from an outdated position.
        page.wait_for_function(
            "([video, slider]) => Number(slider.value) === Math.round(video.currentTime * 24)",
            arg=[preview.element_handle(), position.element_handle()],
        )
        position.press("Home")
        position.press("ArrowRight")
        assert abs(preview.evaluate("(v) => v.currentTime") - 1 / 24) < .01
        viewer = page.locator("canvas[role=img]").last
        initial_width = viewer.evaluate("(v) => v.width")
        for width, height in [(320, 568), (667, 375)]:
            page.set_viewport_size({"width": width, "height": height})
            expect(position).to_be_in_viewport(ratio=1)
            expect(download).to_be_in_viewport(ratio=1)
            expect(button("Share video")).to_be_in_viewport(ratio=1)
            assert viewer.evaluate("(v) => v.width") == initial_width
        button("Share video").click()
        expect(page.get_by_text("Couldn’t share", exact=False)).to_have_count(0)
        with page.expect_download() as save:
            download.click()
        ext = Path(save.value.suggested_filename).suffix
        size = save.value.path().stat().st_size
        assert ext in (".mp4", ".webm") and size > 1000
        if fallback:
            assert ext == ".webm"
        assert page.evaluate("spin.shared") == [[["files"], "AskCloset-360" + ext, size, 0]]
        page.keyboard.press("Escape")
        button("Save 360° video").wait_for()
        expect(viewer).not_to_have_js_property("width", initial_width)
        assert page.evaluate("spin.camera") == 0
        assert not errors and not posts, (errors, posts)
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
            args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        run(browser, fallback=os.getenv("SPIN_FALLBACK") == "1")
        print("Passed local 360° video export")
        browser.close()
