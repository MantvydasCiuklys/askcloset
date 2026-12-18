"""Compare grid and detail bytes using synthetic photos and a local mock account."""
from base64 import b64decode
import os
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def run(browser, base, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, is_mobile=width < 800,
                            has_touch=width < 800, service_workers="block", reduced_motion="reduce")
    page.set_default_timeout(12000)
    errors, reads = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = {
          user: {id:'mock'}, session: {id:'session', getToken:async()=>'mock'},
          async load(){}, addListener(){}
        }
    """)
    scope = "clerk:" + "A" * 64
    names = ["Navy cardigan", "Red sweater", "White shirt"]
    items = [{"id": str(i), "name": name, "category": "Tops", "style": "Casual",
              "color": name.split()[0], "photo": f"11111111-2222-4333-8444-{i:012d}"}
             for i, name in enumerate(names)]
    preview, original, jpeg = page.evaluate("""() => {
      function sample(width, format) {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = width * .75
        const ctx = canvas.getContext('2d')
        const paint = ctx.createLinearGradient(0,0,width,width)
        paint.addColorStop(0,'#5844ab')
        paint.addColorStop(1,'#163456')
        ctx.fillStyle = paint
        ctx.fillRect(4,4,width-8,canvas.height-8)
        return canvas.toDataURL('image/' + format)
      }
      return [sample(320,'webp'), sample(960,'png'), sample(640,'jpeg')]
    }""")
    assert preview.startswith("data:image/webp;") and len(preview) < len(original)
    routes = {"/api/photos/" + item["photo"]: i for i, item in enumerate(items)}

    def handle(route):
        req = route.request
        path = urlsplit(req.url)
        if not req.url.startswith(base + "/"):
            errors.append("External request")
            return route.abort()
        if not path.path.startswith("/api/"):
            return route.continue_()
        if path.path == "/api/auth/config":
            return route.fulfill(json={"enabled": True, "issuer": "https://mock.clerk.accounts.dev",
                                       "origins": [base], "publishableKey": "pk_test_mock"})
        if path.path == "/api/auth/session":
            return route.fulfill(json={"scope": scope})
        if path.path == "/api/state" and req.method == "GET":
            return route.fulfill(json={"items": items}, headers={"ETag": '"initial"'})
        if path.path in routes:
            tile = path.query == "size=thumb"
            accept = ("image/webp, " if tile else "") + "image/png, image/jpeg, text/plain;q=0.5"
            if (req.method != "GET" or req.headers.get("authorization") != "Bearer mock"
                    or req.headers.get("x-account-scope") != scope or req.headers.get("accept") != accept
                    or path.query not in ("", "size=thumb")):
                errors.append("Invalid private photo request")
                return route.abort()
            index = routes[path.path]
            reads.append((index, tile))
            if index == 2:
                return route.fulfill(body=jpeg, content_type="text/plain")
            src = preview if index == 0 and tile else original
            media, data = src.split(",")
            return route.fulfill(body=b64decode(data), content_type=media[5:].split(";")[0])
        errors.append("Unexpected API call " + path.path)
        return route.abort()

    def check_image(container, name, src, width):
        image = container.get_by_alt_text(name, exact=True)
        expect(image).to_be_visible()
        assert image.evaluate("""async (img, expected) => {
            await img.decode()
            return img.src === expected && img.naturalWidth
        }""", src) == width

    page.route("**/*", handle)
    try:
        page.goto(base)
        strip = page.get_by_role("button", name="View wardrobe", exact=True)
        check_image(strip, names[0], preview, 320)
        check_image(strip, names[1], original, 960)
        check_image(strip, names[2], jpeg, 640)
        strip.click()
        tile = page.get_by_role("button", name=names[0], exact=True)
        check_image(tile, names[0], preview, 320)
        assert sorted(reads) == [(0, True), (1, True), (2, True)], reads
        for index in (0, 0, 2):
            page.get_by_role("button", name=names[index], exact=True).click()
            detail = page.get_by_role("dialog", name=names[index], exact=True)
            check_image(detail, names[index], jpeg if index == 2 else original, 640 if index == 2 else 960)
            detail.get_by_role("button", name="Close").click()
        assert reads[3:] == [(0, False), (2, False)], reads
        assert not page.evaluate("JSON.stringify([localStorage,sessionStorage]).includes('data:image/')")
        assert not errors, errors
        sizes = [len(b64decode(src.split(",")[1])) for src in (preview, original)]
        print(f"Grid {sizes[0]} bytes, detail {sizes[1]} bytes, fallback and reuse passed at {width} × {height}.")
    finally:
        page.close()


if __name__ == "__main__":
    base = os.getenv("FORMA_URL", "http://127.0.0.1:3000").rstrip("/")
    assert urlsplit(base).hostname in ("localhost", "127.0.0.1")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        for dimensions in [(390, 844), (1280, 820)]:
            run(browser, base, *dimensions)
        browser.close()
