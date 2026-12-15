"""Verify manual recovery instead of an arbitrary verdict, and one-tap category correction."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def run(browser):
    fixture=browser.new_page(viewport={"width":480,"height":520})
    fixture.set_content('<body style="background:white"></body>')
    blank={"name":"blank.png","mimeType":"image/png","buffer":fixture.screenshot()}
    fixture.close()
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(20000)
    assets=Path(__file__).resolve().parents[1]/"assets"
    writes=[]
    errors=[]
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: writes.append(r.url) if r.method in ("POST","PUT") and not r.url.endswith("/api/analyze") else None)

    def tap(name):
        page.get_by_role("button",name=name,exact=True).last.click()

    def send(file, expected):
        with page.expect_file_chooser() as picker:
            tap("Upload photo")
        with page.expect_response(lambda r:r.url.endswith("/api/analyze")) as response:
            picker.value.set_files(file)
        assert response.value.status==expected, response.value.status

    try:
        page.goto(os.getenv("FORMA_URL","http://127.0.0.1:3000/"))
        for file in [blank, assets/"brand/icon.png"]:
            send(file,422)
            expect(page.get_by_text("We couldn’t identify this photo.", exact=False)).to_be_visible()
            expect(page.get_by_role("button",name="Check against wardrobe",exact=True)).to_be_disabled()
            tap("Close")
        send(assets/"items/satin.webp",200)
        expect(page.get_by_text("Which piece did you photograph?",exact=True)).to_be_visible()
        tap("Confirm Beige skirt")
        expect(page.get_by_text("Which piece did you photograph?",exact=True)).to_have_count(0)
        tap("Edit detected details")
        expect(page.get_by_label("Name",exact=True)).to_have_value("Beige skirt")
        tap("Check against wardrobe")
        tap("Crop store photo")
        expect(page.get_by_test_id("crop-frame")).to_be_visible()
        tap("Cancel crop")
        tap("Close")
        tap("Discard check")
        assert not writes and not errors,(writes,errors)
        print("Verified blank and unrelated photo recovery and ambiguous garment correction.")
    finally:
        page.close()


if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"))
        run(browser)
        browser.close()
