"""Protect preference drafts and private guest selections through nested dialogs and sign-in."""
import json
import os
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


def run(browser, url, w, h):
    page = browser.new_page(viewport={'width': w, 'height': h}, has_touch=w < 900,
                            is_mobile=w < 900, reduced_motion='reduce', service_workers='block')
    page.set_default_timeout(12000)
    writes, errors = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = {
          async load(){
            if(sessionStorage.getItem('member')) {
              this.user = {id:'a',fullName:'Lina'}
              this.session = {id:'member',getToken:async()=>'fixture'}
            }
          },
          addListener(fn){this.changed=fn},
          openUserProfile(){throw Error('Unexpected account action')},
          signOut(){throw Error('Unexpected sign out')},
          openSignIn(){window.signInRequested=true}
        }
    """)

    def serve(r):
        req = r.request
        path = urlparse(req.url).path
        if not req.url.startswith(url + '/'):
            return r.abort()
        if path == '/api/auth/config':
            return r.fulfill(json={'enabled': True, 'issuer': 'https://mock.clerk.accounts.dev',
                                   'origins': [url], 'publishableKey': 'pk_test_mock'})
        if path == '/api/auth/session':
            return r.fulfill(json={'scope': 'clerk:' + 64 * 'A'})
        if path == '/api/state':
            assert req.headers.get('authorization') == 'Bearer fixture'
            if req.method == 'GET':
                if not writes:
                    return r.fulfill(body='null', content_type='application/json')
                return r.fulfill(json=writes[-1], headers={'ETag': f'"rev{len(writes)}"'})
            assert req.method == 'PUT'
            writes.append(req.post_data_json)
            return r.fulfill(status=204, headers={'ETag': f'"rev{len(writes)}"'})
        if path.startswith('/api/'):
            errors.append(path)
            return r.abort()
        return r.continue_()
    page.route('**/*', serve)

    def button(label):
        return page.get_by_role('button', name=label, exact=True).last

    def tap(*labels):
        for label in labels:
            button(label).click()

    def shot(step):
        if directory := os.getenv('CAPTURE_DIR'):
            page.wait_for_timeout(240)
            page.screenshot(path=str(Path(directory) / f'profile-{w}-{step}.png'))

    name = page.get_by_label('First name', exact=True)
    style = page.get_by_role('combobox', name='Preferred style')

    def intact():
        expect(name).to_have_value('Lina')
        expect(style).to_have_value('Classic')

    def edit():
        name.fill('Lina')
        style.select_option('Classic')
        intact()

    def review():
        tap('Bring your guest items')
        expect(button('Review my picks')).to_be_disabled()
        expect(button('Select Blue jeans')).to_have_count(0)
        page.get_by_role('checkbox').check()
        tap('Review my picks', 'Select Blue jeans')

    try:
        page.goto(url)
        tap('Profile and preferences')
        shot('guest')
        edit()
        name.focus()
        page.keyboard.press('Escape')
        expect(page.get_by_role('dialog', name='Discard changes?')).to_be_visible()
        expect(page.locator('[aria-modal="true"]')).to_have_count(1)
        expect(page.get_by_role('textbox', name='First name')).to_have_count(0)
        expect(page.get_by_role('navigation')).to_have_count(0)
        page.keyboard.press('Escape')
        expect(name).to_be_focused()
        intact()
        tap('Clear sample wardrobe', 'Cancel')
        intact()
        tap('Sign in', 'Keep editing')
        assert not page.evaluate('!!window.signInRequested')
        intact()
        tap('Clear sample wardrobe', 'Clear samples')
        expect(button('Clear sample wardrobe')).to_have_count(0)
        intact()
        shot('cleared')
        tap('Save preferences')
        expect(name).to_have_count(0)
        expect(page.get_by_role('navigation')).to_be_visible()
        guest = page.evaluate("JSON.parse(localStorage.getItem('demo:forma-state'))")
        assert guest['preference'] == 'Classic' and guest['items'] == []
        guest.update({'items': [{'template': template, 'color': color, 'category': category,
                                 'name': 'guest-only', 'id': f'private-id{i}'}
                                for i, (template, color, category) in enumerate([
                                    ('jeans', 'Blue', 'Bottoms'), ('tee', 'White', 'Tops'),
                                    ('sneakers', 'White', 'Shoes'), ('shirt', 'White', 'Tops')])]})
        ids = ['private-id0', 'private-id1', 'private-id2']
        yesterday, tomorrow = (str(date.today() + timedelta(days=n)) for n in (-1, 1))
        guest.update({'worn': [{'date': yesterday, 'ids': ids, 'occasion': 'Work'}],
                      'plan': {tomorrow: {'title': 'guest-only', 'story': '', 'ids': ids, 'occasion': 'Travel'}},
                      'notes': {tomorrow: 'guest-only'}})
        page.evaluate("""value=>{
          localStorage.setItem('demo:forma-state',JSON.stringify(value))
          sessionStorage.setItem('member','1')
        }""", guest)
        page.reload()
        tap('Wardrobe')
        expect(button('Bring your guest items')).to_be_visible()
        tap('Profile and preferences')
        shot('member')
        edit()
        tap('Account', 'Keep editing', 'Sign out', 'Keep editing')
        intact()
        review()
        page.keyboard.press('Escape')
        expect(button('Keep editing')).to_be_visible()
        expect(page.locator('[aria-modal="true"]')).to_have_count(1)
        expect(button('Deselect Blue jeans')).to_have_count(0)
        tap('Keep editing')
        expect(button('Deselect Blue jeans')).to_be_visible()
        shot('review')
        tap('Close', 'Discard changes')
        intact()
        review()
        # A storage notification revokes the first selection and requires fresh ownership.
        page.evaluate("window.dispatchEvent(new StorageEvent('storage',{key:'demo:forma-state'}))")
        expect(button('Add to my account')).to_have_count(0)
        assert not writes
        review()
        tap('Select all 4', 'Clear selection')
        expect(button('Add to my account')).to_be_disabled()
        tap('Guest days')
        expect(button('Bring wear history')).to_be_disabled()
        tap('Guest wardrobe', 'Select all 4')
        shot('all')
        tap('Guest days', 'Bring planned outfits', 'Bring wear history')
        expect(button('Leave out wear history')).to_be_visible()
        shot('days')
        tap('Add to my account')
        expect(page.get_by_text('4 personal items', exact=False).last).to_be_visible()
        intact()
        tap('Save preferences')
        expect(name).to_have_count(0)
        page.wait_for_function("() => !localStorage.getItem('clerk:'+'A'.repeat(64)+':forma-sync-pending')")
        assert len(writes) == 2 and writes[-1]['preference'] == 'Classic'
        assert writes[0]['name'] != 'Lina' and writes[-1]['name'] == 'Lina'
        assert all(v not in json.dumps(writes) for v in ['guest-only', 'private-id'])
        assert 'notes' not in writes[-1]
        moved = {p['id'] for p in writes[-1]['items'] if p.get('template', 'shirt') != 'shirt'}
        [wear] = writes[-1]['worn']
        assert (wear['date'], wear['occasion'], set(wear['ids'])) == (yesterday, 'Work', moved), wear
        plan = writes[-1]['plan']
        assert list(plan) == [tomorrow] and set(plan[tomorrow]['ids']) == moved, plan
        assert plan[tomorrow]['occasion'] == 'Travel', plan
        assert not errors, errors
        print('Profile guard, explicit guest consent and private import passed at', w, flush=True)
    except Exception:
        shot('failed')
        print(page.locator('body').inner_text()[-710:], errors)
        raise
    finally:
        page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        url = os.getenv('FORMA_URL', 'http://127.0.0.1:3000').rstrip('/')
        assert urlparse(url).hostname in ['localhost', '127.0.0.1']
        for w, h in ((320, 568), (390, 844), (667, 350), (1380, 900)):
            run(browser, url, w, h)
        browser.close()
