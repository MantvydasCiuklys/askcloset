"""Estimate cost per wear, change prices, and save only an explicitly chosen amount."""
from pathlib import Path
from urllib.parse import urlsplit
import os

from playwright.sync_api import expect, sync_playwright


def run(browser, url, w, h):
    assert urlsplit(url).hostname in ("localhost", "127.0.0.1")
    page = browser.new_page(viewport={"width": w, "height": h}, has_touch=w < 900, is_mobile=w < 900)
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = {async load(){}, addListener(){}, openSignIn(){throw Error('sign-in unexpected')}}
    """)
    page.route("**/api/auth/config", lambda r: r.fulfill(json={
        "enabled": True, "issuer": "https://mock.clerk.accounts.dev", "origins": [url],
        "publishableKey": "pk_test_mock",
    }))

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def shot(step):
        if directory := os.getenv("CAPTURE_DIR"):
            page.wait_for_timeout(250)
            page.mouse.move(0, 0)
            page.screenshot(path=str(Path(directory) / f"value-{w}-{step}.png"))

    def read():
        return page.evaluate("JSON.parse(localStorage.getItem('demo:forma-state') || '{}').shopping || []")

    try:
        page.goto(url + "/?url=https://shop.example/en/red-cardigan")
        tap("Check linked item")
        estimate = "Per wear, cost per wear" if w < 365 else "Cost per wear"
        button(estimate).scroll_into_view_if_needed()
        shot("before")
        tap(estimate)
        price = page.get_by_label("Price (€)", exact=True)
        wears = page.get_by_label("Expected wears", exact=True)
        expect(price).to_have_value("")
        expect(wears).to_have_value("")
        expect(button("Use this estimate")).to_be_disabled()
        price.fill("39,95")
        tap("10 wears, €4.00 per wear")
        expect(wears).to_have_value("10")
        expect(page.get_by_text("€39.95 over 10 wears", exact=True)).to_be_visible()
        shot("estimate")
        wears.fill("0")
        expect(button("Use this estimate")).to_be_disabled()
        wears.fill("15")
        expect(page.get_by_text("€2.66", exact=True).first).to_be_visible()
        tap("Close")
        tap("Keep editing")
        expect(wears).to_have_value("15")
        tap("Use this estimate")
        expect(button("€2.66 / wear, cost per wear")).to_contain_text("€2.66")
        assert not read()
        button("€2.66 / wear, cost per wear").scroll_into_view_if_needed()
        shot("applied")
        tap("Wishlist")
        tap("Save to wishlist")
        expect(button("Wishlisted")).to_be_visible()
        page.wait_for_function("() => JSON.parse(localStorage.getItem('demo:forma-state') || '{}').shopping?.length")
        entry, = read()
        assert entry["priceCents"] == 3995 and "estimatedWears" not in entry and "worn" not in entry
        tap("€2.66 / wear, cost per wear")
        expect(wears).to_have_value("15")
        price.fill("")
        tap("Remove price")
        expect(button("Update")).to_be_visible()
        assert read() == [entry]
        tap("Update")
        expect(price).to_have_value("")
        tap("Save changes")
        page.wait_for_function("() => !('priceCents' in JSON.parse(localStorage.getItem('demo:forma-state')).shopping[0])")
        assert not errors, errors
        print(f"Draft scenarios, wear math and explicit price changes passed at {w} × {h}.",flush=True)
    except Exception:
        shot("failure")
        print(page.locator("body").inner_text()[-800:], errors)
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        url = os.getenv("FORMA_URL", "http://127.0.0.1:3000").rstrip("/")
        for dimensions in [(390, 844), (320, 568), (667, 375), (1220, 850)]:
            run(browser, url, *dimensions)
        browser.close()
