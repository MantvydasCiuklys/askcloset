"""Offer to install the app where the browser can, and explain the steps on an iPhone."""
import json
import os

from playwright.sync_api import expect, sync_playwright

url = os.getenv('FORMA_URL', 'http://127.0.0.1:3000').rstrip('/')
iphone = ('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 '
          '(KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1')


def visit(browser, member=False, agent=None, standalone=False):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                            reduced_motion='reduce', service_workers='block', user_agent=agent)
    page.set_default_timeout(12000)
    page.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = {
          async load(){
            if (%s) {
              this.user = {id:'a',fullName:'Lina'}
              this.session = {id:'member',getToken:async()=>'fixture'}
            }
          },
          addListener(){}
        }
        if (%s) Object.defineProperty(navigator, 'standalone', {value:true})
    """ % (json.dumps(member), json.dumps(standalone)))
    page.route('**/api/auth/config', lambda r: r.fulfill(json={
        'enabled': True, 'issuer': 'https://mock.clerk.accounts.dev', 'origins': [url],
        'publishableKey': 'pk_test_mock'}))
    page.route('**/api/auth/session', lambda r: r.fulfill(json={'scope': 'clerk:' + 64 * 'A'}))
    page.route('**/api/state', lambda r: r.fulfill(body='null', content_type='application/json'))
    page.goto(url)
    return page


def button(page, name):
    return page.get_by_role('button', name=name, exact=True).last


def run(browser):
    page = visit(browser)
    # A second event replaces the first, and each can ask only once.
    page.get_by_role('button', name='Profile').first.wait_for()
    offer = """() => {
        const event = new Event('beforeinstallprompt', {cancelable: true})
        event.prompt = async () => { window.asked = (window.asked || 0) + 1 }
        window.dispatchEvent(event)
        return event.defaultPrevented
    }"""
    assert page.evaluate(offer)
    page.get_by_role('button', name='Profile').first.tap()
    button(page, 'Install the app').tap()
    expect(button(page, 'Install the app')).to_have_count(0)
    assert page.evaluate('window.asked') == 1
    page.evaluate(offer)
    expect(button(page, 'Install the app')).to_be_visible()
    if directory := os.getenv('CAPTURE_DIR'):
        page.screenshot(path=directory + '/install-offer.png')
    page.evaluate("window.dispatchEvent(new Event('appinstalled'))")
    expect(button(page, 'Install the app')).to_have_count(0)
    page.close()

    for member, standalone in [(True, False), (False, False), (True, True)]:
        page = visit(browser, member, iphone, standalone)
        page.get_by_role('button', name='Profile').first.tap()
        button(page, 'Save preferences').wait_for()
        # A guest's clothes would not follow them to the home screen.
        if member and not standalone:
            button(page, 'Add to home screen').tap()
            page.get_by_text('Tap Share in your browser’s toolbar.').wait_for()
            if directory := os.getenv('CAPTURE_DIR'):
                page.wait_for_timeout(300)
                page.screenshot(path=directory + '/install-steps.png')
            button(page, 'Close').tap()
            button(page, 'Save preferences').wait_for()
        else:
            expect(button(page, 'Add to home screen')).to_have_count(0)
        page.close()

    page = browser.new_page()
    manifest = page.request.get(url + '/manifest.json').json()
    for shortcut in manifest['shortcuts']:
        page.goto(url + shortcut['url'])
        tab = page.get_by_role('button', name=shortcut['short_name'], exact=True)
        expect(tab.first).to_have_attribute('aria-pressed', 'true')
        page.goto('about:blank')
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            run(browser)
        finally:
            browser.close()
