"""Simulate a dropped network during a save and during recovery of the device profile."""
import os
from playwright.sync_api import expect, sync_playwright


def run(browser):
    context = browser.new_context(viewport={"width": 390, "height": 844})
    page = context.new_page()
    page.set_default_timeout(12000)
    failed = []
    writes = []
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def tap(name):
        page.get_by_role("button", name=name, exact=True).last.click()

    def visible(text):
        expect(page.get_by_text(text, exact=True).first).to_be_visible()

    def unavailable(route):
        if route.request.method == "PUT":
            failed.append(route.request.post_data_json)
        route.fulfill(status=503, content_type="application/json", body="null")

    def resync(action):
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state") and r.ok
        ) as stored:
            action()
        writes.append(stored.value.request.post_data_json)
        expect(page.get_by_role("button", name="Retry sync", exact=True)).to_have_count(0)

    try:
        page.goto(os.getenv("FORMA_URL","http://127.0.0.1:3000/"))
        tap("Check example Cherry red cardigan")
        visible("Sample wardrobe (23)")
        expect(page.get_by_text("Probably skip", exact=True)).to_have_count(0)
        page.route("**/api/state", unavailable)
        tap("Wishlist")
        tap("Save to wishlist")
        visible("Changes saved on this device. Waiting to sync.")
        assert len(failed)==1 and failed[0]["shopping"][0]["piece"]["id"]=="cherry"
        assert not failed[0]["shopping"][0].get("verdict")
        page.unroute("**/api/state")
        resync(lambda:tap("Retry sync"))
        assert writes[0]==failed[0]
        page.route("**/api/state", unavailable)
        tap("Check example Black ankle boots")
        tap("Wishlist")
        tap("Save to wishlist")
        visible("Changes saved on this device. Waiting to sync.")
        assert len(failed)==2
        page.unroute("**/api/state")
        resync(page.reload)
        assert writes[1]==failed[1] and len(writes[1]["shopping"])==2
        assert {entry["piece"]["id"] for entry in writes[1]["shopping"]} == {"cherry", "boots"}

        # A returning device with a server copy but missing local cache should
        # wait for a successful read instead of initializing the sample state.
        page.evaluate("localStorage.removeItem('forma-state')")
        page.route("**/api/state", unavailable)
        page.reload()
        visible("Couldn’t load your wardrobe")
        assert len(failed)==2
        page.unroute("**/api/state")
        tap("Try again")
        tap("Saved")
        tap("Saved shopping")
        visible("Compare finds")
        visible("Cherry red cardigan")
        visible("Black ankle boots")
        assert not errors, errors
        print("Verified local persistence, manual retry, restart sync and safe recovery.")
    finally:
        context.close()


if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"))
        run(browser)
        browser.close()
