"""Wardrobe discovery, search, refinement and recovery on phones and desktop."""
import os

from playwright.sync_api import expect, sync_playwright


def run(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.set_default_timeout(10000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def capture(name):
        if os.getenv("CAPTURE"):
            page.screenshot(path=f"/tmp/wardrobe-{name}-{width}.png")

    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        tap("Wardrobe")
        tap("Tops")
        tap("Filter and sort wardrobe")
        tap("Light blue")
        tap("Classic")
        capture("filters")
        tap("Show 1 item")
        shirt = button("Striped Oxford shirt")
        expect(shirt).to_be_visible()
        expect(button("Butter cardigan")).to_have_count(0)
        search = page.get_by_label("Search wardrobe", exact=True)
        search.fill("cotton blue")
        expect(shirt).to_be_visible()
        capture("refined")
        tap("Reset wardrobe")
        expect(search).to_have_value("")
        expect(button("Belted trench")).to_be_visible()

        tap("Filter and sort wardrobe")
        tap("Ready to wear")
        tap("Black")
        tap("Reset filters")
        tap("Name A–Z")
        tap("Show 23 items")
        expect(button("Remove Name A–Z filter")).to_be_visible()
        assert button("Belted trench").bounding_box()["x"] < button("Black midi dress").bounding_box()["x"]
        tap("Remove Name A–Z filter")
        search.fill("zhx")
        expect(page.get_by_text("No matches", exact=True)).to_be_visible()
        tap("Clear search")
        expect(shirt).to_be_visible()

        if width < 600:
            forward = button("Next categories")
            expect(forward).to_be_enabled()
            for _ in range(6):
                if forward.is_disabled():
                    break
                forward.press("Enter")
                page.wait_for_timeout(400)
            expect(forward).to_be_disabled()
            expect(button("Laundry")).to_be_in_viewport(ratio=0.98)
        else:
            expect(button("Next categories")).to_have_count(0)
        tap("Laundry")
        expect(page.get_by_text("All your clothes are clean.")).to_be_visible()
        tap("Show all clothes")
        expect(button("All")).to_be_in_viewport(ratio=0.98)
        expect(shirt).to_be_visible()

        tap("Pick basics")
        tap("White T-shirt")
        tap("Add 1 item")
        tap("Complete an outfit")
        expect(button("Choose photo")).to_be_visible()
        assert not errors, errors
    except Exception:
        capture("error")
        print(errors, page.locator("body").inner_text()[:1000])
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        for width in (390, 1380):
            run(browser, width)
        browser.close()
        print("Wardrobe filters passed on mobile and desktop")
