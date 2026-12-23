"""Check linked shopping finds on an isolated guest device. No store or account access."""
import os
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from playwright.sync_api import expect, sync_playwright


def run(browser, url, w, h):
    assert urlsplit(url).hostname in ("localhost", "127.0.0.1")
    page = browser.new_page(viewport={"width": w, "height": h}, has_touch=w < 850, is_mobile=w < 850)
    page.set_default_timeout(16000)
    errors, requests = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: requests.append((r.method, r.url)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url + "/") else r.abort())
    page.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = {
          async load(){}, addListener(){},
          openSignIn(){window.attemptedSignIn = true}
        }
    """)
    page.route("**/api/auth/config", lambda r: r.fulfill(json={
        "enabled": True, "issuer": "https://mock.clerk.accounts.dev", "origins": [url],
        "publishableKey": "pk_test_mock",
    }))

    def capture(step):
        if directory := os.getenv("CAPTURE_DIR"):
            page.wait_for_timeout(260)
            page.mouse.move(0, 0)
            page.screenshot(path=str(Path(directory) / f"link-{w}-{step}.png"))

    def button(label):
        return page.get_by_role("button", name=label, exact=True).last

    def tap(label):
        button(label).click()

    def field(name):
        return page.get_by_label(name, exact=True).last

    link = "https://shop.example/uk/knits/navy-wool-cardigan.html/p/3599?color=red&size=M#regular"
    try:
        page.goto(url + "/?" + urlencode({"text": "Just found this " + link}))
        product = field("Product link")
        expect(product).to_have_value(link)
        expect(page).to_have_url(url + "/")
        expect(page.get_by_text("Navy wool cardigan", exact=True)).to_be_visible()
        capture("preview")
        tap("Describe linked item")
        description = field("Describe the item")
        expect(description).to_have_value("Navy wool cardigan")
        capture("review")
        tap("Color: Green")
        expect(description).to_have_value("Green wool cardigan")
        page.keyboard.press("Escape")
        tap("Keep editing")
        expect(description).to_have_value("Green wool cardigan")
        tap("Close")
        tap("Discard changes")
        expect(product).to_have_value(link)
        tap("Check linked item")
        expect(button("View checked photo")).to_contain_text("Navy cardigan")
        capture("result")
        tap("Save find")
        tap("Saved · Edit")
        expect(product).to_have_value(link)
        field("Price (€)").fill("39,95")
        tap("Close")
        tap("Keep editing")
        expect(field("Price (€)")).to_have_value("39,95")
        capture("price")
        tap("Save changes")
        expect(field("Price (€)")).to_have_count(0)
        page.wait_for_function("""() => {
          const state = JSON.parse(localStorage.getItem('demo:forma-state') || '{}')
          return state.shopping?.[0]?.priceCents === 3995
        }""")
        saved = page.evaluate("JSON.parse(localStorage.getItem('demo:forma-state')).shopping")
        assert len(saved) == 1 and saved[0]["url"] == link
        assert saved[0]["piece"]["material"] == "Wool" and saved[0]["piece"]["color"] == "Navy"
        tap("Back to shopping")
        tap("Check a product link")
        product.fill("javascript:alert(1)")
        expect(button("Describe linked item")).to_be_disabled()
        product.fill("https://shop.example/blue-white-shirt")
        tap("Describe linked item")
        expect(description).to_have_value("Shirt")
        expect(button("Pick a color")).to_be_disabled()
        tap("Color: Light blue")
        check = "Check closet" if w < 375 else "Check my closet"
        expect(button(check)).to_be_enabled()
        tap(check)
        expect(button("View checked photo")).to_contain_text("Light blue shirt")
        capture("second")
        # Re-open the navy cardigan check, whose three suggestions include denim.
        tap("Back to shopping")
        tap("Check again, Navy cardigan")
        tap("I own Blue jeans")
        tap("I own White sneakers")
        capture("picked")
        assert not page.evaluate("JSON.parse(localStorage.getItem('demo:forma-state')).items.filter(p => p.template).length")
        tap("Add 2 and check")
        expect(button("I own Blue jeans")).to_have_count(0)
        expect(button("View checked photo")).to_contain_text("Navy cardigan")
        page.wait_for_function("""() => {
          const state = JSON.parse(localStorage.getItem('demo:forma-state'))
          return state.items.filter(p => p.template).length === 2
        }""")
        owned = page.evaluate("JSON.parse(localStorage.getItem('demo:forma-state')).items.filter(p => p.template)")
        assert sorted(p["template"] for p in owned) == ["jeans", "sneakers"]
        capture("result-personal")

        # A whole message can be pasted. Its words describe a link that says nothing.
        tap("Back to shopping")
        tap("Check a product link")
        product.fill("Light blue linen shirt https://sho.example/x7Kq")
        expect(product).to_have_value("https://sho.example/x7Kq")
        expect(page.get_by_text("Light blue linen shirt", exact=True)).to_be_visible()
        tap("Describe linked item")
        expect(description).to_have_value("Light blue linen shirt")
        tap("Close")
        product.fill("https://sho.example/other")
        expect(page.get_by_text("Light blue linen shirt", exact=True)).to_have_count(0)
        tap("Close")
        discard = button("Discard changes")
        if discard.count():
            discard.click()
        tap("Check again, Navy cardigan")

        # Exact links offer to reopen the original check. Different sizes stay independent.
        tap("Back to shopping")
        tap("Check a product link")
        product.fill(link.replace("size=M", "size=L"))
        expect(button("Check linked item")).to_be_enabled()
        product.fill(link)
        expect(button("Check linked item")).to_have_count(0)
        capture("resume-wish")
        tap("Reopen check, Navy cardigan, On your wishlist · €39.95")
        expect(button("Saved · Edit")).to_be_visible()
        expect(button("Compare with wishlist")).to_have_count(0)
        tap("Skip")
        expect(field("Price (€)")).to_have_value("39.95")
        field("Price (€)").fill("65")
        tap("Log skip")
        page.wait_for_function("""() => {
          const [entry] = JSON.parse(localStorage.getItem('demo:forma-state')).shopping
          return entry.status === 'skipped' && entry.priceCents === 6500
        }""")
        assert not page.evaluate("window.attemptedSignIn")

        # A fresh share after a restart should still reuse the saved ID and amount.
        page.goto(url + "/?" + urlencode({"url": link}))
        expect(product).to_have_value(link)
        capture("resume-skip")
        tap("Reopen check, Navy cardigan, Skipped · €65.00")
        tap("Skipped")
        expect(field("Price (€)")).to_have_value("65.00")
        expect(product).to_have_value(link)
        tap("Save changes")
        expect(product).to_have_count(0)
        history = page.evaluate("JSON.parse(localStorage.getItem('demo:forma-state')).shopping")
        assert len(history) == 1 and history[0]["piece"]["id"] == saved[0]["piece"]["id"]
        assert history[0]["priceCents"] == 6500 and history[0]["url"] == link
        tap("I bought it")
        tap("Add to wardrobe")
        tap("Close")
        tap("Check a product link")
        product.fill(link)
        capture("resume-purchase")
        tap("View purchase, Navy cardigan, Bought · €65.00")
        expect(button("Edit item")).to_be_visible()
        tap("Close")

        # Deliberately checking another variant keeps the purchase and the new draft separate.
        tap("Check a product link")
        product.fill(link)
        tap("Start a separate check")
        tap("Check linked item")
        tap("Cost per wear" if w >= 365 else "Per wear, cost per wear")
        field("Price (€)").fill("42")
        tap("Save estimate")
        tap("Back to shopping")
        tap("Check a product link")
        product.fill(link)
        expect(button("View purchase, Navy cardigan, Bought · €65.00")).to_be_visible()
        capture("resume-multiple")
        tap("Reopen check, Navy cardigan, Unsaved · €42.00")
        tap("€42.00, cost per wear")
        expect(field("Price (€)")).to_have_value("42.00")
        tap("Done")
        # The same catalog illustration should never silently add a second item.
        saved_before = page.evaluate("localStorage.getItem('demo:forma-state')")
        tap("I bought it")
        expect(page.get_by_role("heading", name="Already in your closet?")).to_be_visible()
        capture("purchase-duplicate")
        tap("View my item")
        expect(button("Edit purchase details")).to_be_visible()
        tap("Close")
        assert page.evaluate("localStorage.getItem('demo:forma-state')") == saved_before
        tap("I bought it")
        tap("Add a separate item")
        expect(field("Price paid (€)")).to_have_value("42.00")
        tap("Add to wardrobe")
        tap("Edit purchase details")
        paid = field("Price paid (€)")
        expect(paid).to_have_value("42.00")
        paid.fill("34,95")
        page.keyboard.press("Escape")
        tap("Keep editing")
        expect(paid).to_have_value("34,95")
        capture("purchase-edit")
        tap("Save changes")
        expect(page.get_by_text("€34.95", exact=True).last).to_be_visible()
        tap("Close")
        tap("Saved")
        tap("Saved shopping")
        history = page.evaluate("JSON.parse(localStorage.getItem('demo:forma-state')).shopping")
        purchases = [row for row in history if row["status"] == "bought" and row.get("url") == link]
        assert sorted(row["priceCents"] for row in purchases) == [3495, 6500]
        assert len(set(row["piece"]["id"] for row in purchases)) == 2
        assert not page.evaluate("window.attemptedSignIn")
        assert not any("shop.example" in u and not u.startswith(url + "/") for _, u in requests)
        assert not [(m, u) for m, u in requests if m != "GET" or ("/api/" in u and not u.endswith("/api/auth/config"))]
        assert not errors, errors
        print(f"Link preview, edit, recovery, repeat links and guest privacy passed at {w} × {h}.", flush=True)
    except Exception:
        capture("failure")
        print(page.locator("body").inner_text()[-900:], errors)
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        base = os.getenv("FORMA_URL", "http://127.0.0.1:3000").rstrip("/")
        for dimensions in [(390, 844), (320, 568), (667, 375), (1260, 880)]:
            run(browser, base, *dimensions)
        browser.close()
