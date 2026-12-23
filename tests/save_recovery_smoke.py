"""Exercise full storage and sync conflicts locally, without reaching an account or losing a pending edit."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

origin = os.getenv('FORMA_URL', 'http://127.0.0.1:3000').rstrip('/')
assert urlparse(origin).hostname in ('127.0.0.1', 'localhost')


def run(browser, size):
    width, height = size
    page = browser.new_page(viewport={'width':width, 'height':height}, has_touch=width < 900,
                            is_mobile=width < 900, reduced_motion='reduce', service_workers='block')
    page.set_default_timeout(10000)
    accepted, errors, calls = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.membership = []
        window.Clerk = {
          async load(){}, addListener(){},
          user: {id:'a',fullName:'Lina'}, session: {id:'member',getToken:async()=>'fixture'},
          openUserProfile(){membership.push('account')},
          async signOut(){membership.push('exit'); throw Error('Simulated provider failure')}
        }
        const insert = Storage.prototype.setItem
        Storage.prototype.setItem = function(key, value) {
          if(window.full && key.endsWith(':forma-state')) throw new DOMException('Storage full', 'QuotaExceededError')
          return insert.call(this,key,value)
        }
    """)
    conflict = False
    def serve(route):
        req = route.request
        path = urlparse(req.url).path
        if not req.url.startswith(origin + '/'):
            errors.append(path)
            return route.abort()
        if path == '/api/auth/config':
            return route.fulfill(json={'enabled':True, 'issuer':'https://mock.clerk.accounts.dev',
                                       'origins':[origin], 'publishableKey':'pk_test_mock'})
        if path == '/api/auth/session':
            return route.fulfill(json={'scope':'clerk:' + 'A'*64})
        if path == '/api/state':
            assert req.headers.get('authorization') == 'Bearer fixture'
            calls.append(req.method)
            if req.method == 'GET':
                if not accepted:
                    return route.fulfill(body='null',content_type='application/json')
                return route.fulfill(json=accepted[-1],headers={'ETag':f'"rev{len(accepted)}"'})
            assert req.method == 'PUT'
            if conflict:
                return route.fulfill(status=412)
            accepted.append(req.post_data_json)
            return route.fulfill(status=204, headers={'ETag':f'"rev{len(accepted)}"'})
        if path.startswith('/api/'):
            errors.append(path)
            return route.abort()
        return route.continue_()
    page.route('**/*', serve)

    def button(label):
        return page.get_by_role('button',name=label,exact=True).last

    def tap(*labels):
        for label in labels:
            if width < 900:
                button(label).tap()
            else:
                button(label).click()

    def snapshot(name):
        if folder := os.getenv('CAPTURE_DIR'):
            page.wait_for_timeout(220)
            page.screenshot(path=str(Path(folder) / f'{width}-{name}.png'))

    def protected():
        return page.evaluate("!window.dispatchEvent(new Event('beforeunload',{cancelable:true}))")

    name = page.get_by_label('First name', exact=True)
    try:
        page.goto(origin)
        tap('Profile and preferences')
        name.fill('Mia')
        page.evaluate('window.full=true')
        tap('Save preferences')
        expect(button('Retry sync')).to_be_visible()
        assert not accepted and protected()
        tap('Profile and preferences', 'Account', 'Back to profile', 'Sign out')
        snapshot('unsaved')
        tap('Try saving again')
        expect(page.get_by_text('Still unable to save.', exact=False)).to_be_visible()
        assert page.evaluate('membership') == [] and protected()
        tap('Stay signed in')
        expect(name).to_have_value('Mia')
        tap('Sign out', 'Sign out anyway')
        expect(page.get_by_text('Could not sign out. Try again.')).to_be_visible()
        assert page.evaluate('membership') == ['exit'] and protected()
        page.evaluate('window.full=false')
        tap('Sign out', 'Try saving again')
        expect(button('Sign out anyway')).to_have_count(0)
        assert not protected()
        assert [entry['name'] for entry in accepted] == ['Mia']
        assert page.evaluate('membership') == ['exit']

        conflict = True
        name.fill('May')
        tap('Save preferences', 'Load account copy')
        snapshot('conflict')
        tap('Keep my changes', 'Profile and preferences')
        expect(name).to_have_value('May')
        tap('Close', 'Load account copy')
        with page.expect_navigation(wait_until='domcontentloaded'):
            tap('Discard and reload')
        tap('Profile and preferences')
        expect(name).to_have_value('Mia')
        # A refused save first reads the account copy to see if the edits can be combined.
        assert calls == ['GET','PUT','PUT','GET','GET'],calls
        assert not errors, errors
        print('Recovery and conflict passed',size,flush=True)
    except Exception:
        print(errors,calls,page.locator('body').inner_text()[-720:])
        snapshot('failure')
        raise
    finally:
        page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for viewport in [(320,568),(568,320),(390,844),(1280,820)]:
                run(browser, viewport)
        finally:
            browser.close()
