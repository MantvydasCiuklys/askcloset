"""A blocked sign-in provider must allow a safe retry without exposing any wardrobe."""
import os
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


def check(browser, base, stall):
    # The tested server runs without Clerk, so its policy rightly blocks this mock.
    page = browser.new_page(viewport={"width": 320, "height": 568}, service_workers="block",
                            bypass_csp=True)
    page.set_default_timeout(10000)
    page.clock.install()
    errors, requests, blocked = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    issuer = "https://mock.clerk.accounts.dev"
    scope = "clerk:" + "B" * 64
    sdk = """
        window.Clerk = {
            async load() {
                const stage = '%s'
                if (stage === 'load' && !sessionStorage.retry)
                    return new Promise(done => { window.finish = done })
                if (stage !== 'token') return
                const id = sessionStorage.retry ? 'B' : 'A'
                this.user = {id}
                this.session = {id, async getToken() {
                    if (id === 'A') return new Promise(done => { window.finish = done })
                    return id
                }}
            },
            addListener() { return () => {} }
        }
    """ % stall

    def serve(route):
        request = route.request
        path = urlparse(request.url).path
        if request.url.startswith(issuer + "/npm/"):
            component = "ui" if path.endswith("ui.browser.js") else "sdk"
            if component == stall and not blocked:
                blocked.append(route)
                return
            script = "window.__internal_ClerkUICtor = function() {}" if component == "ui" else sdk
            return route.fulfill(body=script, content_type="text/javascript",
                                 headers={"Access-Control-Allow-Origin": base})
        if not request.url.startswith(base + "/"):
            errors.append(request.url)
            return route.abort()
        if not path.startswith("/api/"):
            return route.continue_()
        requests.append(path)
        assert "x-wardrobe" not in request.headers
        if path == "/api/auth/config":
            assert "authorization" not in request.headers
            if stall == "config" and not blocked:
                blocked.append(route)
                return
            return route.fulfill(json={"enabled": True, "issuer": issuer, "origins": [base],
                                       "publishableKey": "pk_test_mock"})
        assert request.headers.get("authorization") == "Bearer B"
        if path == "/api/auth/session":
            return route.fulfill(json={"scope": scope})
        assert path == "/api/state" and request.headers["x-account-scope"] == scope
        return route.fulfill(body="null", content_type="application/json")

    page.route("**/*", serve)
    try:
        with page.expect_request("**/api/auth/config"):
            page.goto(base, wait_until="domcontentloaded")
        if stall in ("ui", "sdk"):
            filename = "ui.browser.js" if stall == "ui" else "clerk.browser.js"
            tag = page.locator('script[src$="' + filename + '"]')
            expect(tag).to_have_count(1)
        elif stall != "config":
            page.wait_for_function("() => !!window.finish")
        page.clock.fast_forward(21_000)
        expect(page.get_by_text("Couldn’t load your wardrobe", exact=True)).to_be_visible()
        assert requests == ["/api/auth/config"]
        assert page.evaluate("localStorage.length") == 0
        if stall in ("ui", "sdk"):
            expect(tag).to_have_count(0)
        page.evaluate("sessionStorage.retry = 'yes'; window.firstAttempt = true")
        page.get_by_role("button", name="Try again").click()
        if stall == "token":
            page.get_by_role("button", name="Profile and preferences").click()
            expect(page.get_by_text("Signed in as B", exact=True)).to_be_visible()
            page.evaluate("window.finish('A')")
            assert requests[2:] == ["/api/auth/session", "/api/state"]
        else:
            expect(page.get_by_text("Sign in", exact=True).first).to_be_visible()
            assert page.evaluate("!!window.firstAttempt") == (stall == "config")
            assert len(requests) == 2
        assert requests[:2] == ["/api/auth/config"] * 2
        assert not errors, errors
    finally:
        if blocked:
            blocked[0].abort()
        page.close()


if __name__ == "__main__":
    base = os.getenv("FORMA_URL", "http://127.0.0.1:3000").rstrip("/")
    assert urlparse(base).hostname in ("127.0.0.1", "localhost")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        for stage in ("config", "ui", "sdk", "load", "token"):
            check(browser, base, stage)
            print("Verified safe retry after stalled", stage, flush=True)
        browser.close()
