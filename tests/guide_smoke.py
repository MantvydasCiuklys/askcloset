"""Follow the interactive shopping guide into a simulated guest closet."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def run(browser, base, w, h):
    page = browser.new_page(viewport={"width": w, "height": h}, has_touch=w < 850,
                            is_mobile=w < 850, reduced_motion="reduce")
    page.set_default_timeout(16000)
    errors, writes = [], []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("response", lambda res: errors.append(res.url) if res.status >= 400 else None)
    page.on("request", lambda r: writes.append(r.url) if r.method != "GET" else None)
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
    page.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = { async load(){}, addListener(){} }
    """)
    page.route("**/api/auth/config", lambda r: r.fulfill(json={
        "enabled": True, "issuer": "https://mock.clerk.accounts.dev", "origins": [base],
        "publishableKey": "pk_test_guide",
    }))

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def capture(step):
        if directory := os.getenv("CAPTURE_DIR"):
            Path(directory).mkdir(parents=True, exist_ok=True)
            page.wait_for_timeout(220)
            page.screenshot(path=str(Path(directory) / f"guide-{w}-{step}.png"))

    page.goto(base + "/about/")
    page.evaluate("document.fonts.ready")
    expect(page.get_by_role("heading", level=1)).to_contain_text("Before you buy it")
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    capture("start")
    page.get_by_role("link", name="Try a sample check").press("Enter")
    button("Try the sweater").click()
    expect(page.get_by_role("status")).to_contain_text("Red sweater")
    for occasion in ("Everyday", "Work", "Date night"):
        button(occasion).click()
        expect(button(occasion)).to_have_attribute("aria-pressed", "true")
        expect(page.locator(".arrange .top")).to_have_attribute("src", "/catalog/knit.webp")
        page.evaluate("Promise.all(Array.from(document.querySelectorAll('.arrange img'), x => x.decode()))")
    capture("swap")
    button("Try the cardigan").click()
    page.get_by_role("link", name="Check the cardigan in AskCloset").click()
    expect(button("See sample Date night outfit")).to_be_visible(timeout=18000)
    assert page.url == base + "/"
    capture("check")
    page.go_back()
    page.get_by_text("What happens to my photos?", exact=True).click()
    expect(page.locator("details[open] p")).to_contain_text("server for analysis")
    page.get_by_role("link", name="Pick my basics").click()
    expect(page.get_by_role("dialog", name="Pick basics")).to_be_visible(timeout=18000)
    capture("basics")
    assert page.url == base + "/"
    page.keyboard.press("Escape")
    button("How shopping checks work").click()
    guide = page.get_by_role("link", name="Interactive shopping guide", exact=False)
    expect(guide).to_have_attribute("href", "/about/")
    expect(guide).to_have_attribute("target", "_blank")
    assert not errors and not writes, (errors, writes)
    page.close()
    print(f"Guide to Date night and basics passed at {w}×{h}")


if __name__ == "__main__":
    base = os.getenv("FORMA_URL", "http://127.0.0.1:3000/").rstrip("/")
    assert urlsplit(base).hostname in ("localhost", "127.0.0.1")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        for width, height in ((320, 568), (390, 844), (667, 375), (1366, 840)):
            run(browser, base, width, height)
        browser.close()
