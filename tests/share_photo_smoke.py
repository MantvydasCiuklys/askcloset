"""Share a photo and a link from another Android app to the installed app."""
import base64
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

url = os.getenv('FORMA_URL', 'http://127.0.0.1:3000').rstrip('/')
photo = Path(__file__).resolve().parents[1] / 'assets' / 'shopping' / 'cherry.webp'
android = ('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) '
           'Chrome/131.0.0.0 Mobile Safari/537.36')

# Android sends a share as the form described in the manifest.
share = """async ([image, text]) => {
  const { action, method, enctype, params } = (await (await fetch('/manifest.json')).json()).share_target
  const form = Object.assign(document.createElement('form'), { action, method, enctype })
  const words = Object.assign(document.createElement('input'), { name: params.text, value: text })
  form.append(words)
  if (image) {
    const bytes = Uint8Array.from(atob(image), (c) => c.charCodeAt(0))
    const files = new DataTransfer()
    files.items.add(new File([bytes], 'screenshot.webp', { type: 'image/webp' }))
    const input = Object.assign(document.createElement('input'), { type: 'file', name: params.files[0].name })
    input.files = files.files
    form.append(input)
  }
  document.body.append(form)
  form.submit()
}"""
image = base64.b64encode(photo.read_bytes()).decode()


def opened(browser, guest=False):
    page = browser.new_context(user_agent=android, viewport={'width': 390, 'height': 844},
                               is_mobile=True, has_touch=True).new_page()
    page.set_default_timeout(30000)
    if guest:
        page.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = { async load(){}, addListener(){} }
        """)
        page.route('**/api/auth/config', lambda route: route.fulfill(json={
            'enabled': True, 'issuer': 'https://mock.clerk.accounts.dev', 'origins': [url],
            'publishableKey': 'pk_test_mock'}))
    page.goto(url)
    page.get_by_role('button', name='Shopping', exact=True).first.wait_for()
    return page


def send(page, *shared):
    with page.expect_navigation(url=lambda target: '/share' not in target):
        page.evaluate(share, list(shared))


def run(browser):
    page = opened(browser)
    page.wait_for_function('!!navigator.serviceWorker.controller')
    received = []
    page.on('request', lambda r: received.append(r.url) if r.method == 'POST' else None)
    send(page, image, 'Red cardigan https://shop.example/cardigan?color=red')
    expect(page.get_by_role('button', name='View checked photo', exact=True)).to_be_visible()
    assert page.url == url + '/', page.url
    assert not page.evaluate("caches.has('askcloset-share')")
    page.get_by_role('button', name='Wishlist', exact=True).first.tap()
    expect(page.get_by_role('dialog').get_by_role('textbox').last).to_have_value(
        'https://shop.example/cardigan?color=red')

    # A shared link still opens the product link sheet.
    page.reload()
    send(page, None, 'Look https://shop.example/boots')
    expect(page.get_by_role('dialog').get_by_role('textbox').first).to_have_value(
        'https://shop.example/boots')
    page.context.close()

    # A guest's photo waits on the device until they sign in.
    page = opened(browser, guest=True)
    page.wait_for_function('!!navigator.serviceWorker.controller')
    send(page, image, '')
    expect(page.get_by_text('Sign in to check the photo you shared.')).to_be_visible()
    assert page.evaluate("caches.has('askcloset-share')")
    page.context.close()

    # Without the worker the server drops the photo, and the app says so.
    page = opened(browser)
    page.evaluate("""async () => {
      const worker = await navigator.serviceWorker.ready
      await worker.unregister()
    }""")
    page.goto('about:blank')
    page.context.add_init_script("delete Navigator.prototype.serviceWorker")
    page.goto(url)
    page.get_by_role('button', name='Shopping', exact=True).first.wait_for()
    send(page, image, '')
    expect(page.get_by_text('Couldn’t open the shared photo.', exact=False)).to_be_visible()
    page.context.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            run(browser)
        finally:
            browser.close()
