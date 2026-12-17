"""Simulate desktop paste and file-drop gestures without touching the OS clipboard."""
import base64
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def run(browser):
    page = browser.new_page(viewport={"width": 1380, "height": 850})
    page.set_default_timeout(10000)
    assets = Path(__file__).resolve().parents[1] / "assets"
    requests, errors = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: requests.append(r.url.split("/api/")[-1])
            if r.method in ("POST", "PUT", "DELETE") else None)
    page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
    overlay = page.get_by_text("Drop a photo to check", exact=True)

    def gesture(kind, image=None, copies=1):
        content = base64.b64encode(image).decode() if image else None
        return page.evaluate("""({kind,content,copies})=>{
            const transfer = new DataTransfer()
            if(content){
                const bytes=Uint8Array.from(atob(content),ch=>ch.charCodeAt(0))
                for(let n=0;n<copies;n++)
                    transfer.items.add(new File([bytes],'shop.webp',{type:'image/webp'}))
            } else transfer.setData('text/plain','https://shop.example/coat')
            const options={bubbles:true,cancelable:true}
            const event=kind==='paste'
                ?new ClipboardEvent(kind,{...options,clipboardData:transfer})
                :new DragEvent(kind,{...options,dataTransfer:transfer})
            document.activeElement.dispatchEvent(event)
            return event.defaultPrevented
        }""", {"kind": kind, "content": content, "copies": copies})

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def photo(action, image):
        with page.expect_response(
            lambda r: r.request.method == "POST" and r.url.endswith("/api/analyze"), timeout=45000
        ) as analysis:
            assert gesture(action, image)
        assert analysis.value.ok
        expect(button("Crop store photo")).to_be_visible()

    shirt = (assets / "items/shirt.webp").read_bytes()
    jeans = (assets / "items/jeans.webp").read_bytes()

    try:
        # Ignore links, text and photos intended for other parts of the app.
        expect(button("Upload photo")).to_be_visible()
        assert not gesture("paste")
        tap("Wardrobe")
        assert not gesture("paste", shirt)
        tap("Shopping")
        tap("Add item")
        expect(button("Pick basics")).to_be_visible()
        assert not gesture("paste", shirt)
        tap("Close")
        tap("Check a product link")
        field = page.get_by_label("Product link", exact=True)
        field.focus()
        assert not gesture("paste", shirt)
        tap("Close")
        expect(field).to_have_count(0)
        assert not requests

        # A file dragged over the page shows a target. Leaving cancels it.
        gesture("dragenter", shirt)
        assert gesture("dragover", shirt)
        expect(overlay).to_be_visible()
        if os.getenv("CAPTURE"):
            page.screenshot(path="/tmp/askcloset-drop.png")
        gesture("dragleave", shirt)
        expect(overlay).to_have_count(0)
        assert gesture("drop", shirt, 2)
        expect(page.get_by_text("Check one image at a time.", exact=True)).to_be_visible()
        assert gesture("paste", b"unreadable")
        expect(page.get_by_text("Couldn’t open that photo.", exact=False)).to_be_visible()
        assert not requests

        gesture("dragenter", shirt)
        photo("drop", shirt)
        expect(overlay).to_have_count(0)
        tap("Edit detected details")
        expect(page.get_by_label("Name", exact=True)).to_have_value("Light blue striped button-down shirt")
        tap("Close")
        tap("Discard check")
        expect(button("Crop store photo")).to_have_count(0)
        photo("paste", jeans)
        tap("Edit detected details")
        expect(page.get_by_label("Name", exact=True)).to_have_value("Blue jeans")
        assert requests == ["analyze", "analyze"], requests
        assert not errors, errors
        print("Verified drag, paste, image recovery and editing without saving photos.")
    except Exception:
        print(requests, errors, page.locator("body").inner_text()[:1000])
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        run(browser)
        browser.close()
