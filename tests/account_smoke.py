"""Exercise the actual Expo UI with a simulated Clerk client and in-memory API."""
import os
from urllib.parse import urlparse
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright


def run(browser):
    base = os.getenv("FORMA_URL", "http://127.0.0.1:3000/").rstrip("/")
    assert urlparse(base).hostname in ("127.0.0.1", "localhost")
    page = browser.new_page(viewport={"width": 390, "height": 844})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = {
          async load() { this.select(sessionStorage.getItem('test-member')) },
          select(id) {
            if (id) sessionStorage.setItem('test-member',id)
            else sessionStorage.removeItem('test-member')
            this.user = id && {id, fullName: 'Member '+id}
            this.session = id && {id: 'session-'+id, getToken: async () => id}
            this.onChange?.()
          },
          addListener(fn) {this.onChange = fn},
          openSignIn() {this.select('A')},
          async signOut() {
            const previous = this.user.id
            // Clerk notifies listeners before its network request settles.
            this.user = this.session = null
            this.onChange()
            const ok = await new Promise(resolve => { window.finishLogout = resolve })
            delete window.finishLogout
            if (ok === 'unknown') {
              sessionStorage.removeItem('test-member')
              throw new Error('simulated missing session')
            }
            if (!ok) {
              this.select(previous)
              throw new Error('simulated network error')
            }
            this.select(null)
          }
        }
    """)
    scopes = {k: "clerk:" + k * 64 for k in ("A", "B", "C")}
    credential = str(uuid4())
    transfers = []
    private_calls = []
    states = {}
    revision = '"demo-version"'

    def api(route):
        req = route.request
        path = urlparse(req.url).path
        if path == "/api/auth/config":
            return route.fulfill(json={
                "enabled": True, "issuer": "https://mock.clerk.accounts.dev",
                "origins": [base], "publishableKey": "pk_test_mock",
            })
        private_calls.append(path)
        member = req.headers.get("authorization", "").removeprefix("Bearer ")
        assert member in scopes
        if path == "/api/auth/session":
            return route.fulfill(json={"scope": scopes[member]})
        assert req.headers["x-account-scope"] == scopes[member]
        if path == "/api/auth/transfer":
            assert member == "A" and req.headers["x-wardrobe"] == credential
            assert req.post_data_json["consent"] and req.post_data_json["pending"]
            transfers.append(1)
            if len(transfers) == 1:
                return route.fulfill(status=503)
            states[member] = req.post_data_json["local"]
            return route.fulfill(status=204)
        assert "x-wardrobe" not in req.headers
        if path == "/api/state" and req.method == "GET":
            return route.fulfill(json=states[member], headers={"ETag": revision})
        if path == "/api/state" and req.method == "PUT":
            assert member == "A" and req.headers["if-match"] == revision
            return route.fulfill(status=412)
        raise AssertionError(path)

    def tap(name):
        page.get_by_role("button", name=name, exact=True).last.click()

    def visible(text):
        expect(page.get_by_text(text, exact=True).first).to_be_visible()

    pending = page.get_by_role("dialog", name="Signing out…", exact=True)

    def begin_logout():
        page.evaluate("window.startedLogout = true")
        tap("Sign out")
        page.wait_for_function("() => typeof window.finishLogout === 'function'", timeout=2500)
        assert page.evaluate("document.body.style.visibility === 'hidden'")
        assert page.evaluate("sessionStorage.getItem('test-member')") == "B"
        expect(pending).to_be_visible()
        expect(pending.get_by_role("progressbar")).to_be_visible()
        expect(pending.get_by_role("status")).to_have_text("Please keep this tab open.")
        expect(page.get_by_role("textbox", name="First name")).to_have_count(0)
        # Neither an Escape key nor a focus change should dismiss the private profile.
        for key in ("Escape", "Tab", "Escape", "Shift+Tab", "Escape"):
            page.keyboard.press(key)
            expect(pending).to_be_visible()
            assert page.evaluate("""() => {
                const active = document.querySelector('dialog[open]')
                return !!active && (document.activeElement === document.body ||
                    active.contains(document.activeElement))
            }""")

    try:
        page.route("**/api/**", api)
        page.goto(base)
        visible("Sign in")
        demo = page.evaluate("JSON.parse(localStorage.getItem('demo:forma-state'))")
        assert not private_calls
        states["B"] = {**demo, "name": "Second"}
        states["C"] = {**demo, "name": "Third"}
        page.evaluate("""([device, snapshot, scope]) => {
            localStorage.setItem('forma-device', device)
            localStorage.setItem('forma-state', JSON.stringify({...snapshot, name:'Previous'}))
            localStorage.setItem('forma-sync-pending',device)
            localStorage.setItem(scope+':forma-state', JSON.stringify({...snapshot, name:'Stale'}))
        }""", [credential, demo, scopes["B"]])
        tap("Sign in")
        visible("Move your previous wardrobe?")
        assert not transfers
        tap("Move my wardrobe and photos")
        visible("Transfer could not be confirmed. Please retry.")
        assert page.evaluate("localStorage.getItem('forma-device')") == credential
        tap("Move my wardrobe and photos")
        tap("Profile and preferences")
        expect(page.get_by_label("First name")).to_have_value("Previous")
        assert len(transfers) == 2
        assert page.evaluate("localStorage.getItem('forma-device')") is None
        page.get_by_label("First name").fill("Unsynced")
        tap("Save preferences")
        visible("Load account copy")
        assert page.evaluate("localStorage.getItem('" + scopes["A"] + ":forma-sync-pending')")
        page.evaluate("window.Clerk.select('B')")
        tap("Profile and preferences")
        visible("Signed in as Member B")
        expect(page.get_by_label("First name")).to_have_value("Second")
        assert page.evaluate("localStorage.getItem('" + scopes["B"] + ":forma-state')") is None
        # A provider exception before any session notification must also
        # release the privacy screen and leave the profile ready to retry.
        page.evaluate("""() => {
            const signOut = window.Clerk.signOut
            window.Clerk.signOut = function() {
                this.signOut = signOut
                throw new Error('simulated client exception')
            }
        }""")
        tap("Sign out")
        visible("Could not sign out. Try again.")
        expect(pending).to_have_count(0)
        expect(page.get_by_role("button", name="Sign out", exact=True)).to_be_focused()
        page.keyboard.press("Escape")
        expect(page.get_by_label("First name")).to_have_count(0)
        tap("Profile and preferences")
        expect(page.get_by_text("Could not sign out. Try again.")).to_have_count(0)
        for success in (False, True):
            begin_logout()
            if not success:
                expect(pending.get_by_role("status")).to_contain_text(
                    "Check your connection", timeout=11000
                )
            page.evaluate("ok => window.finishLogout(ok)", success)
            if not success:
                visible("Could not sign out. Try again.")
                visible("Signed in as Member B")
                assert page.evaluate("window.startedLogout && document.body.style.visibility !== 'hidden'")
                expect(pending).to_have_count(0)
                expect(page.get_by_role("button", name="Sign out", exact=True)).to_be_focused()
        visible("Sign in")
        expect(pending).to_have_count(0)
        page.reload()
        visible("Sign in")
        assert page.evaluate("sessionStorage.getItem('test-member')") is None
        tap("Profile and preferences")
        expect(page.get_by_label("First name")).to_have_value(demo["name"])

        # If Clerk rejects without restoring the identity, keep the old account
        # covered until the user explicitly reloads.
        page.set_viewport_size({"width": 320, "height": 568})
        page.evaluate("window.Clerk.select('B')")
        tap("Profile and preferences")
        visible("Signed in as Member B")
        begin_logout()
        page.evaluate("window.finishLogout('unknown')")
        visible("Couldn’t confirm sign-out")
        assert page.evaluate("window.startedLogout && document.body.style.visibility === 'hidden'")
        expect(pending).to_have_count(0)
        expect(page.get_by_role("button", name="Reload safely")).to_be_focused()
        page.keyboard.press("Escape")
        expect(page.get_by_role("button", name="Reload safely")).to_be_visible()
        expect(page.get_by_role("textbox", name="First name")).to_have_count(0)
        tap("Reload safely")
        visible("Sign in")

        # An account switch during the request must discard the waiting screen.
        page.set_viewport_size({"width": 1380, "height": 870})
        page.evaluate("window.Clerk.select('B')")
        tap("Profile and preferences")
        visible("Signed in as Member B")
        begin_logout()
        page.evaluate("window.Clerk.select('C')")
        tap("Profile and preferences")
        visible("Signed in as Member C")
        expect(page.get_by_label("First name")).to_have_value("Third")
        expect(pending).to_have_count(0)
        assert not errors, errors
        print("Simulated sign-in, opt-in, failed transfer, retry, stale saves, switch and logout passed.")
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        run(browser)
        browser.close()
