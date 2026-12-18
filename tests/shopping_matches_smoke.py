"""Exercise duplicate recommendations on a locally seeded guest screen."""
import json
import os
from urllib.parse import urlencode, urlsplit
from playwright.sync_api import expect, sync_playwright


def run(browser, base):
    cardigan = dict(template="cherry", name="Red cardigan", color="Red", style="Casual",
                    category="Tops", buttonFront=True)
    jeans = dict(template="jeans", name="Blue jeans", color="Blue", style="Casual", category="Bottoms")
    items = [
        dict(cardigan, id="cotton", material="Cotton", laundry=True),
        dict(cardigan, id="merino", material="Merino wool", style="Classic"),
        dict(cardigan, id="cashmere", material="Cashmere"),
        dict(jeans, id="denim", material="Denim"),
        dict(jeans, id="estimate", material="Wool", materialEstimated=True),
        dict(template="sneakers", name="White sneakers", color="White", style="Sporty",
             category="Shoes", id="sneakers", material=""),
    ]
    page = browser.new_page(viewport={"width": 320, "height": 568}, has_touch=True, is_mobile=True,
                            service_workers="block", reduced_motion="reduce")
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
          async load(){localStorage.setItem('demo:forma-state', JSON.stringify({items: %s}))},
          addListener(){}
        }
    """ % json.dumps(items))

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    try:
        page.goto(base + "/?" + urlencode({"url": "https://shop.example/red-wool-cardigan"}))
        button("Check linked item").tap()
        first = "Red cardigan, Merino wool, Classic, 1 of 3"
        second = "Red cardigan, Cashmere, Casual, 2 of 3"
        third = "Red cardigan, Cotton, Casual, In laundry, 3 of 3"
        expect(button("Compare with " + first)).to_contain_text("Merino wool · Classic")
        button("Compare with " + second).tap()
        expect(page.get_by_role("dialog")).to_contain_text("Cashmere")
        button("Close").tap()
        button("View similar pieces").tap()
        expect(button(first)).to_be_visible()
        expect(button(second)).to_be_visible()
        expect(button(third)).to_contain_text("In laundry")
        button(third).tap()
        expect(page.get_by_role("dialog")).to_contain_text("currently in the laundry")
        button("Close").tap()

        known = "Blue jeans, Denim, Casual, 1 of 2"
        unknown = "Blue jeans, Material unknown, Casual, 2 of 2"
        expect(button("Pair with " + known)).to_be_visible()
        expect(button("Pair with " + unknown)).to_be_visible()
        button("View all pairings").tap()
        expect(button("White sneakers")).to_be_visible()
        expect(button(unknown)).to_contain_text("Material unknown")
        expect(button(unknown)).not_to_contain_text("Wool")
        button(known).tap()
        expect(page.get_by_role("dialog")).to_contain_text("Wear them together")
        assert not errors, errors
    finally:
        page.close()


if __name__ == "__main__":
    url = os.getenv("FORMA_URL", "http://127.0.0.1:3000").rstrip("/")
    assert urlsplit(url).hostname in ("localhost", "127.0.0.1")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        run(browser, url)
        browser.close()
