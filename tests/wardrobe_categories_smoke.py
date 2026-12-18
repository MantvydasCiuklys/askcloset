"""Keep the entire focused or tapped wardrobe category between the scroll arrows."""
import os
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


url = os.getenv("FORMA_URL", "http://127.0.0.1:3000").rstrip("/")
assert urlparse(url).hostname in ("127.0.0.1", "localhost")
categories = ["All", "Tops", "Bottoms", "Outerwear", "Dresses", "Shoes", "Bags", "Accessories", "Laundry"]


def local_guest(route):
    request = urlparse(route.request.url)
    if request.netloc != urlparse(url).netloc:
        route.abort()
    elif request.path == "/api/auth/config":
        route.fulfill(json={"enabled": True, "issuer": "https://mock.clerk.accounts.dev",
                            "origins": [url], "publishableKey": "pk_test_mock"})
    elif request.path.startswith("/api/"):
        route.abort()
    else:
        route.continue_()


def visible(pill):
    # Probe both edges as well as the center. A visible sliver can belong
    # to the pill even when the next arrow receives a click on its label.
    assert pill.evaluate("""el => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return [1, width / 2, width - 1].every(dx =>
            el.contains(document.elementFromPoint(x + dx, y + height / 2)))
    }"""), f"{pill.get_attribute('aria-label')} is clipped or covered"


def run(browser, width, height, partial, touch):
    page = browser.new_page(viewport={"width": width, "height": height},
                            is_mobile=touch, has_touch=touch, service_workers="block",
                            reduced_motion="reduce" if touch else "no-preference")
    page.set_default_timeout(15000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""window.__internal_ClerkUICtor = function () {}
                            window.Clerk = { async load() {}, addListener() {} }""")
    page.route("**/*", local_guest)

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    try:
        page.goto(url)
        button("Wardrobe").press("Enter")
        page.evaluate("document.fonts.ready")
        forward, back = button("Next categories"), button("Previous categories")
        expect(forward).to_be_enabled()
        expect(back).to_be_disabled()
        button("All").focus()
        for key, names in (("Tab", categories[1:]), ("Shift+Tab", categories[-2::-1])):
            for name in names:
                page.keyboard.press(key)
                pill = button(name)
                expect(pill).to_be_focused()
                visible(pill)
                if name == "Outerwear":
                    page.keyboard.press("Space")
                    expect(pill).to_have_attribute("aria-pressed", "true" if key == "Tab" else "false")
                    visible(pill)
        for arrow, end in ((forward, "Laundry"), (back, "All")):
            expect(arrow).to_be_enabled()
            for _ in range(6):
                arrow.press("Enter")
                page.wait_for_timeout(150)
                if arrow.is_disabled():
                    break
            expect(arrow).to_be_disabled()
            expect(button(end)).to_be_focused()
            visible(button(end))

        # Scroll a category halfway behind the next arrow. Use physical pointer
        # coordinates because locator.click() would scroll it into view for us.
        first = button("All").bounding_box()
        pill = button(partial)
        box = pill.bounding_box()
        edge = forward.bounding_box()["x"]
        page.mouse.move(first["x"] + 16, first["y"] + 16)
        page.mouse.wheel(round(box["x"] + box["width"] / 2 - edge), 0)
        expect(back).to_be_enabled()
        box = pill.bounding_box()
        assert box["x"] < edge < box["x"] + box["width"]
        x, y = (box["x"] + edge) / 2, box["y"] + box["height"] / 2
        if touch:
            page.touchscreen.tap(x, y)
        else:
            page.mouse.move(x, y)
            page.mouse.down()
            assert abs(pill.bounding_box()["x"] - box["x"]) < 2
            page.mouse.up()
        expect(pill).to_have_attribute("aria-pressed", "true")
        visible(pill)

        page.set_viewport_size({"width": 1280, "height": 820})
        expect(forward).to_have_count(0)
        expect(back).to_have_count(0)
        visible(button("All"))
        visible(button("Laundry"))
        assert not errors, errors
        print(f"{width}×{height} categories passed", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        run(browser, 320, 568, "Outerwear", True)
        run(browser, 430, 932, "Dresses", False)
        run(browser, 568, 320, "Bags", True)
        browser.close()
