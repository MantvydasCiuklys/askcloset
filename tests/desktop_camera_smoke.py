"""Exercise the browser still camera with canvas streams and intercepted photo requests."""
import base64
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


# Install before navigation. Never request a real camera or use a personal image.
CAMERAS = """
const camera = window.fakeCamera = { mode: 'ready', calls: [], tracks: [], urls: new Set() };
const media = new EventTarget();
Object.defineProperty(navigator, 'mediaDevices', { value: media });
media.enumerateDevices = async () => ['desk', 'side'].map(deviceId => ({kind: 'videoinput', deviceId}));
media.getUserMedia = async options => {
  camera.calls.push(options);
  if (camera.mode === 'wait') await new Promise(resolve => camera.allow = resolve);
  else if (camera.mode !== 'ready') throw new DOMException('Mock camera failure', camera.mode);
  const id = options.video.deviceId?.exact || 'desk';
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 450;
  const context = canvas.getContext('2d');
  // The colored shirt and off-center pocket make switching and mirroring visible.
  function draw() {
    context.fillStyle = '#efe9df';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = id === 'desk' ? '#9a3657' : '#1c6c56';
    context.fill(new Path2D('M350 46 Q400 112 450 46 L510 60 L604 154 L544 214 L492 166 L492 404 L308 404 L308 166 L256 214 L196 154 L290 60 Z'));
    context.fillStyle = '#efc076';
    context.fillRect(328, 134, 54, 60);
  }
  draw();
  const stream = canvas.captureStream(10);
  const [track] = stream.getVideoTracks();
  camera.tracks.push(track);
  track.getSettings = () => ({ deviceId: id });
  const timer = setInterval(() => track.readyState === 'ended' ? clearInterval(timer) : draw(), 100);
  return stream;
};
const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
URL.createObjectURL = blob => {
  const url = create(blob);
  if (blob.type.startsWith('image/')) camera.urls.add(url);
  return url;
};
URL.revokeObjectURL = url => { camera.urls.delete(url); revoke(url); };
"""


def run(browser, width=1280):
    page = browser.new_page(viewport={"width": width, "height": 780})
    page.add_init_script(CAMERAS)
    page.set_default_timeout(30000)
    posts, images, errors = [], [], []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def intercept(route):
        if route.request.method == "GET":
            return route.continue_()
        path = route.request.url.split("/api/")[-1]
        posts.append(path)
        # Keep all previews in this isolated page, including the final approved frame.
        if path in ("analyze", "scan"):
            images.append(route.request.post_data_json["image"])
            assert base64.b64decode(images[-1])[:2] == b"\xff\xd8"
        route.fulfill(status=422, json={})

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def stopped():
        page.wait_for_function("() => fakeCamera.tracks.every(track => track.readyState === 'ended')")

    def live():
        expect(button("Capture photo")).to_be_enabled(timeout=12000)
        expect(button("Switch camera")).to_be_visible(timeout=12000)
        expect(button("Capture photo")).to_be_focused()
        assert page.evaluate("fakeCamera.tracks.filter(t => t.readyState === 'live').length") == 1

    def mode(value):
        page.evaluate("value => fakeCamera.mode = value", value)

    def shot(name):
        if os.getenv("CAPTURE"):
            page.wait_for_timeout(350)
            folder = Path(os.getenv("CAPTURE_DIR", "/tmp"))
            page.screenshot(path=folder / f"camera-{width}-{name}.png")

    page.route("**/api/**", intercept)
    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        expect(button("Take a photo")).to_be_visible()
        assert page.evaluate("fakeCamera.calls.length") == 0
        if width < 600:
            with page.expect_file_chooser() as picker:
                tap("Take a photo")
            assert picker.value.element.get_attribute("capture") in ("environment", "camera")
            picker.value.set_files([])
            assert not page.evaluate("fakeCamera.calls.length") and not posts
            print("Mobile kept the system camera picker.", flush=True)
            return

        # Late permission must not turn on the camera after closing the overlay.
        mode("wait")
        tap("Take a photo")
        page.wait_for_function("() => !!fakeCamera.allow")
        expect(button("Capture photo")).to_be_disabled()
        shot("waiting")
        tap("Close")
        page.evaluate("fakeCamera.allow()")
        page.wait_for_function("() => fakeCamera.tracks.length === 1")
        stopped()
        assert not posts

        # A blocked or missing camera offers a library and returns to the original sheet.
        tap("Add item")
        mode("NotAllowedError")
        tap("Take a photo")
        expect(page.get_by_text("Camera access is off", exact=True)).to_be_visible()
        shot("blocked")
        mode("NotFoundError")
        tap("Try again")
        expect(page.get_by_text("No camera found", exact=True)).to_be_visible()
        with page.expect_file_chooser() as picker:
            tap("Choose photo")
        assert picker.value.element.get_attribute("capture") is None
        picker.value.set_files([])
        expect(button("Try again")).to_have_count(0)
        expect(button("Pick basics")).to_be_visible()
        assert not posts

        mode("ready")
        tap("Take a photo")
        live()
        page.keyboard.press("Escape")
        expect(button("Capture photo")).to_have_count(0)
        stopped()
        expect(button("Pick basics")).to_be_visible()
        expect(button("Take a photo")).to_be_focused()
        tap("Close")

        # Switch cameras, review, reject and retake without sending the first frame.
        tap("Take a photo")
        live()
        page.evaluate("fakeCamera.tracks.at(-1).dispatchEvent(new Event('ended'))")
        expect(page.get_by_text("No camera found", exact=True)).to_be_visible()
        stopped()
        tap("Try again")
        live()
        shot("live")
        tap("Switch camera")
        live()
        assert page.evaluate("fakeCamera.calls.at(-1).video.deviceId.exact") == "side"
        button("Capture photo").dblclick()
        expect(button("Use photo")).to_be_enabled()
        expect(button("Use photo")).to_be_focused()
        stopped()
        shot("review")
        assert not posts and not page.evaluate("fakeCamera.urls.size")
        tap("Retake")
        live()
        assert page.evaluate("fakeCamera.calls.at(-1).video.deviceId.exact") == "side"
        page.keyboard.press("Space")
        stopped()
        expect(button("Use photo")).to_be_focused()
        assert not posts
        with page.expect_request("**/api/analyze"):
            page.keyboard.press("Enter")
        page.wait_for_function("() => fakeCamera.urls.size === 0")
        assert posts == ["analyze"], posts
        assert page.evaluate("fakeCamera.calls.every(call => call.audio === false)")
        # Check the full uncropped, unmirrored frame from the second camera.
        width_px, height_px, pocket, shirt = page.evaluate("""async data => {
          const image = new Image();
          image.src = 'data:image/jpeg;base64,' + data;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(image, 0, 0);
          const pixel = x => [...ctx.getImageData(x, 160, 1, 1).data];
          return [image.width, image.height, pixel(350), pixel(450)];
        }""", images[0])
        assert (width_px, height_px) == (800, 450)
        assert pocket[0] > 200 and shirt[1] > shirt[0] + 45

        # Group scans share the same picker. Keep actions reachable in a short desktop window.
        page.reload()
        page.set_viewport_size({"width": 720, "height": 330})
        tap("Add item")
        tap("Lay out items")
        tap("Take group photo")
        live()
        expect(button("Capture photo")).to_be_in_viewport(ratio=0.98)
        shot("short")
        tap("Capture photo")
        expect(button("Use photo")).to_be_in_viewport(ratio=0.98)
        stopped()
        with page.expect_request("**/api/scan"):
            tap("Use photo")
        page.wait_for_function("() => fakeCamera.urls.size === 0")
        assert posts == ["analyze", "scan"], posts
        assert not errors, errors
        print("Desktop still capture, permission recovery, retake and group scan passed.", flush=True)
    except Exception:
        shot("failure")
        print(posts, errors, page.locator("body").inner_text()[-1250:])
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
            args=["--use-fake-device-for-media-stream"],
        )
        for size in (1280, 390):
            run(browser, size)
        browser.close()
