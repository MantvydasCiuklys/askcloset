"""Exercise transient Undo with a long local-only saved list and a simulated clock."""
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from saved_outfits_smoke import fixtures


def run(browser, base, w, h):
    page = browser.new_page(viewport={"width": w, "height": h}, has_touch=w < 800,
                            is_mobile=w < 800, service_workers="block", reduced_motion="reduce")
    page.set_default_timeout(10000)
    page.clock.install()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base + "/") else r.abort())
    page.route("**/api/auth/config", lambda r: r.fulfill(json={
        "enabled": True, "issuer": "https://mock.clerk.accounts.dev",
        "origins": [base], "publishableKey": "pk_test_mock",
    }))
    page.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = {
          async load(){localStorage.setItem('demo:forma-state', JSON.stringify(%s))},
          addListener(){}
        }
    """ % json.dumps(fixtures(12)))

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    hearts = button("Unsave outfit")
    work = button("Work layers").first
    undo = button("Undo")
    key = page.keyboard.press

    def remove():
        hearts.first.press("Enter")
        expect(undo).to_be_visible()

    try:
        page.goto(base)
        button("Saved").press("Enter")
        expect(hearts).to_have_count(12)
        status = page.get_by_role("status")
        expect(status).to_have_attribute("aria-live", "polite")
        remove()
        expect(work).to_be_focused()
        expect(status).to_contain_text("Removed from saved")
        expect(undo).to_have_attribute("aria-keyshortcuts", "Control+Z Meta+Z")
        if directory := os.getenv("CAPTURE_DIR"):
            page.screenshot(path=Path(directory) / f"undo-{w}.png")
        box = undo.bounding_box()
        assert box["height"] >= 44 and box["x"] + box["width"] <= w
        key("Control+z")
        expect(hearts).to_have_count(12)
        expect(work).to_be_focused()
        expect(status).to_contain_text("Change undone")

        # Tab navigation extends the window. Focus holds it until activation or blur.
        remove()
        page.clock.fast_forward(5500)
        key("Tab")
        page.clock.fast_forward(5500)
        expect(undo).to_be_visible()
        work.focus()
        undo.focus()
        page.clock.fast_forward(30000)
        expect(undo).to_be_focused()
        key("Enter")
        expect(hearts).to_have_count(12)
        expect(work).to_be_focused()

        # Keep the browser's text history and dialog shortcuts independent.
        remove()
        search = page.get_by_role("textbox", name="Search outfits")
        search.press_sequentially("w")
        expect(search).to_have_value("w")
        key("Control+z")
        expect(search).to_have_value("")
        expect(hearts).to_have_count(11)
        page.get_by_role("button", name=re.compile("^Filter saved outfits")).press("Enter")
        expect(page.get_by_role("dialog")).to_be_visible()
        key("Control+z")
        key("Escape")
        expect(page.get_by_role("dialog")).to_have_count(0)
        expect(hearts).to_have_count(11)
        work.press("Control+Shift+z")
        work.evaluate("""e => e.addEventListener('keydown', function claim(event) {
            if (event.key !== 'z') return
            event.preventDefault()
            e.removeEventListener('keydown', claim)
        })""")
        work.press("Control+z")
        expect(hearts).to_have_count(11)
        work.press("Meta+z")
        expect(hearts).to_have_count(12)

        # Replacing the action invalidates the first one, even on repeated presses.
        remove()
        remove()
        key("Control+z")
        key("Control+z")
        expect(hearts).to_have_count(11)
        remove()
        if w >= 800:
            undo.hover()
            page.clock.fast_forward(12000)
            expect(undo).to_be_visible()
            page.mouse.move(1, 1)
        page.clock.fast_forward(12000)
        expect(undo).to_have_count(0)
        key("Control+z")
        expect(hearts).to_have_count(10)
        assert not errors, errors
        print(f"Undo focus, shortcuts, editing and expiry passed at {w} × {h}.", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    base = os.getenv("FORMA_URL", "http://127.0.0.1:3000").rstrip("/")
    assert urlsplit(base).hostname in ("localhost", "127.0.0.1")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        for size in [(320, 568), (1280, 820)]:
            run(browser, base, *size)
        browser.close()
