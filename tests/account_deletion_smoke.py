"""Delete an account in the actual Expo UI with a simulated Clerk client and API."""
import os
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

SCOPE = "clerk:" + "A" * 64
OTHER = "clerk:" + "B" * 64
CLERK = """
    window.__internal_ClerkUICtor = function () {}
    window.Clerk = {
      async load() { this.set(!sessionStorage.getItem('gone')) },
      set(signedIn) {
        if (!signedIn) sessionStorage.setItem('gone', '1')
        this.user = signedIn ? {
          id: 'A', fullName: 'Member A',
          deleteSelfEnabled: !!sessionStorage.getItem('can-delete'),
          delete: async () => {
            window.deletions = (window.deletions || 0) + 1
            if (sessionStorage.getItem('verify')) throw new Error('reverification required')
            sessionStorage.setItem('deleted', '1')
            this.set(false)
          },
        } : null
        this.session = signedIn ? {id: 'session-A', getToken: async () => 'A'} : null
        this.onChange?.()
      },
      addListener(fn) { this.onChange = fn },
      openSignIn() {},
      openUserProfile(options) { window.profile = options || 'complete' },
      async signOut() { sessionStorage.setItem('signed-out', '1'); this.set(false) },
    }
"""


def run(browser, size, can_delete=False, verify=False, leave=None):
    base = os.getenv("FORMA_URL", "http://127.0.0.1:3000/").rstrip("/")
    assert urlparse(base).hostname in ("127.0.0.1", "localhost")
    page = browser.new_page(viewport=size)
    errors, deletions, late = [], [], []
    failing = [True]
    page.on("pageerror", lambda e: errors.append(str(e)))
    flags = "".join(
        f"sessionStorage.setItem('{name}', '1');"
        for name, on in (("can-delete", can_delete), ("verify", verify)) if on
    )
    page.add_init_script(flags + CLERK)

    def api(route):
        req = route.request
        path = urlparse(req.url).path
        if path == "/api/auth/config":
            return route.fulfill(json={
                "enabled": True, "issuer": "https://mock.clerk.accounts.dev",
                "origins": [base], "publishableKey": "pk_test_mock",
            })
        if path == "/api/auth/session":
            return route.fulfill(json={"scope": SCOPE})
        assert req.headers["x-account-scope"] == SCOPE
        if path == "/api/account":
            assert req.method == "DELETE"
            deletions.append(1)
            return route.fulfill(status=503 if failing[0] else 204)
        if not failing[0] and req.method != "GET":
            late.append(path)
        if path == "/api/state" and req.method == "GET":
            return route.fulfill(body="null", content_type="application/json")
        return route.fulfill(status=204, headers={"ETag": '"two"'})

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def text(value):
        return page.get_by_text(value, exact=True).first

    try:
        page.route("**/api/**", api)
        page.goto(base + "/")
        page.evaluate("""([own, other]) => {
            localStorage.setItem(own + ':forma-note', '1')
            localStorage.setItem(other + ':forma-state', '{"kept":true}')
        }""", [SCOPE, OTHER])
        button("Profile and preferences").click()
        expect(text("Signed in as Member A")).to_be_visible()

        # Clerk's own profile must not offer a deletion that leaves photos behind.
        button("Account").click()
        assert page.evaluate("profile.appearance.elements.profileSection__danger.display") == "none"
        button("Profile and preferences").click()

        button("Delete account").click()
        expect(text("Delete your account?")).to_be_visible()
        assert not deletions
        button("Keep my account").click()
        expect(text("Delete your account?")).to_have_count(0)
        assert not deletions

        button("Delete account").click()
        expect(text("You’ll be signed out. Signing in again starts an empty wardrobe.")).to_have_count(
            0 if can_delete else 1
        )
        folder = os.getenv("SCREENSHOTS")
        if folder:
            page.screenshot(path=f"{folder}/delete-{size['width']}-{can_delete}.png")
        button("Delete everything").click()
        expect(text("Deletion not confirmed")).to_be_visible()
        # Part of the wardrobe may be gone, so nothing may offer to keep it.
        expect(page.get_by_text("Keep my account", exact=True)).to_have_count(0)
        assert len(deletions) == 1 and not page.evaluate("window.deletions || 0")
        assert page.evaluate("s => localStorage.getItem(s + ':forma-note')", SCOPE) == "1"

        failing[0] = False
        button("Try again").click()
        if verify:
            expect(text("Your wardrobe is deleted")).to_be_visible()
            if folder:
                page.screenshot(path=f"{folder}/signin-{size['width']}.png")
            # Leaving must not return to the deleted wardrobe that is still in memory.
            # Clerk's screen also needs a page without a sheet that holds the focus.
            if leave:
                page.evaluate("window.stale = true")
                button(leave).click()
                page.wait_for_function("() => !window.stale")
                button("Profile and preferences").click()
                assert page.evaluate("window.profile") == (None if leave == "Close" else "complete")
            button("Sign out").click()
        expect(text("Sign in")).to_be_visible()
        assert len(deletions) == 2
        assert page.evaluate("!!sessionStorage.getItem('deleted')") == (can_delete and not verify)
        assert page.evaluate("!!sessionStorage.getItem('signed-out')") == (verify or not can_delete)
        keys = page.evaluate("Object.keys(localStorage)")
        # A reload that is still signed in opens a new, empty wardrobe on this device.
        fresh = [SCOPE + ":forma-device"] if leave else []
        assert [key for key in keys if key.startswith(SCOPE)] == fresh, keys
        assert OTHER + ":forma-state" in keys
        assert not late, late
        assert not errors, errors
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        run(browser, {"width": 390, "height": 844})
        run(browser, {"width": 1280, "height": 820}, can_delete=True)
        run(browser, {"width": 320, "height": 568}, can_delete=True, verify=True)
        run(browser, {"width": 390, "height": 844}, can_delete=True, verify=True, leave="Close")
        run(browser, {"width": 390, "height": 844}, can_delete=True, verify=True, leave="Open account settings")
        browser.close()
    print("Confirmed, retried and complete account deletion passed.")
