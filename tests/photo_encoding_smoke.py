"""Measure upload preparation, transparent rotation and browser object URL lifetime."""
import base64
import os

from playwright.sync_api import expect, sync_playwright


def run(browser):
    page = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True)
    page.set_default_timeout(20000)
    page.add_init_script("""(() => {
        const create = URL.createObjectURL, revoke = URL.revokeObjectURL;
        window.photoURLs = new Set();
        URL.createObjectURL = (obj) => {
            const id = create(obj);
            if (obj.type?.startsWith('image/')) photoURLs.add(id);
            return id;
        };
        URL.revokeObjectURL = (id) => {
            photoURLs.delete(id);
            revoke(id);
        };
    })()""")
    requests = []
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def recognize(route):
        data = route.request.post_data_json["image"]
        requests.append(data)
        route.fulfill(json={
            "photo": data, "name": "Stripe shirt", "category": "Tops", "color": "Blue",
            "material": "Cotton", "style": "Casual",
        })

    def tap(name):
        page.get_by_role("button", name=name, exact=True).last.click()

    def inspect(encoded):
        return page.evaluate("""async data => {
            const img = new Image();
            img.src = 'data:image/png;base64,' + data;
            await img.decode();
            const c = document.createElement('canvas');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0);
            const pixel = (x,y) => Array.from(ctx.getImageData(x,y,1,1).data);
            return [c.width,c.height,pixel(15,15),pixel(c.width - 15,15)];
        }""", encoded)

    try:
        page.route("**/api/analyze", recognize)
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        tap("Add item")
        data = page.evaluate("""() => {
            const c = document.createElement('canvas');
            c.width = 4032; c.height = 3024;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#7244b3';
            ctx.fillRect(0,0,c.width/2,c.height/2);
            return c.toDataURL('image/png').split(',')[1];
        }""")
        with page.expect_file_chooser() as picker:
            tap("Choose photo")
        picker.value.set_files({"name":"large.png", "mimeType":"image/png", "buffer":base64.b64decode(data)})
        tap("Crop photo")
        tap("Rotate photo clockwise")
        tap("Reanalyze crop")
        expect(page.get_by_label("Name", exact=True)).to_have_value("Stripe shirt")
        assert len(requests) == 2, len(requests)
        purple, clear = [114, 68, 179, 255], [0, 0, 0, 0]
        assert inspect(requests[0]) == [1200, 900, purple, clear]
        assert inspect(requests[1]) == [900, 1200, clear, purple]
        assert not errors, errors
        count = page.evaluate("photoURLs.size")
        print(f"Large photo shrunk and rotated with alpha. Remaining photo URLs: {count}")
        assert count == 0
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        run(browser)
        browser.close()
