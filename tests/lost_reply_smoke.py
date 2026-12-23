"""Keep saving a member's edits when the replies to earlier saves get lost."""
import json
import os
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

url = os.getenv('FORMA_URL', 'http://127.0.0.1:3000').rstrip('/')


class Cloud:
    """The account's save rules: one revision at a time, and only its own history may replace it."""

    def __init__(self):
        self.state = {'items': [{'template': t, 'id': 'my-' + t, 'color': c}
                                for t, c in [('tee', 'White'), ('jeans', 'Blue')]]}
        self.revision = 'start'
        self.lost = 0
        self.refused = 0

    def save(self, route):
        headers, state = route.request.headers, route.request.post_data_json
        same = json.dumps(state, sort_keys=True) == json.dumps(self.state, sort_keys=True)
        own = headers['x-own-revisions'].split(',')
        if not (same or headers.get('if-match') == f'"{self.revision}"' or self.revision in own):
            self.refused += 1
            return route.fulfill(status=412, json={})
        if not same:
            self.state, self.revision = state, headers['x-revision']
        if self.lost:
            self.lost -= 1
            return route.abort()
        route.fulfill(status=204, headers={'ETag': f'"{self.revision}"'})

    def handle(self, route):
        path = urlparse(route.request.url)
        if path.netloc != urlparse(url).netloc:
            route.abort()
        elif path.path == '/api/auth/config':
            route.fulfill(json={'enabled': True, 'issuer': 'https://mock.clerk.accounts.dev',
                                'origins': [url], 'publishableKey': 'pk_test_mock'})
        elif path.path == '/api/auth/session':
            route.fulfill(json={'scope': 'clerk:' + 'A' * 64})
        elif path.path == '/api/state':
            if route.request.method == 'PUT':
                self.save(route)
            else:
                route.fulfill(json=self.state, headers={'ETag': f'"{self.revision}"'})
        elif path.path.startswith('/api/'):
            route.fulfill(status=503, json={})
        else:
            route.continue_()


def run(browser):
    cloud = Cloud()
    page = browser.new_page(viewport={'width': 390, 'height': 844}, service_workers='block')
    page.set_default_timeout(15000)
    page.add_init_script("""
    window.__internal_ClerkUICtor = function () {}
    window.Clerk = { async load(){}, addListener(){}, user: {id:'A'},
      session: {id:'s', getToken: async () => 'A'} }
    """)
    page.route('**/*', cloud.handle)
    page.goto(url)
    waiting = page.get_by_text('Changes saved on this device. Waiting to sync.')

    def rename(name):
        page.get_by_role('button', name='Profile and preferences', exact=True).click()
        page.get_by_label('First name').fill(name)
        page.get_by_role('button', name='Save preferences', exact=True).click()

    # Two saves in a row arrive, but the phone never hears back.
    cloud.lost = 2
    rename('Ona')
    expect(waiting).to_be_visible()
    rename('Rasa')
    expect(waiting).to_be_visible()
    assert cloud.state['name'] == 'Rasa', cloud.state
    rename('Ieva')
    expect(waiting).to_have_count(0)
    assert cloud.state['name'] == 'Ieva' and not cloud.refused, cloud.state

    # The next one syncs by itself, with no tap and no reconnect.
    cloud.lost = 1
    rename('Lina')
    expect(waiting).to_be_visible()
    expect(waiting).to_have_count(0, timeout=15000)
    page.wait_for_function("!Object.keys(localStorage).some((k) => k.endsWith('forma-sync-pending'))")

    # An edit from another device is still never overwritten.
    cloud.state, cloud.revision = {**cloud.state, 'budgetCents': 5000}, 'laptop'
    rename('Phone')
    expect(page.get_by_text('Combined with changes from another device')).to_be_visible()
    page.wait_for_function("!Object.keys(localStorage).some((k) => k.endsWith('forma-sync-pending'))")
    assert (cloud.state['name'], cloud.state['budgetCents']) == ('Phone', 5000)
    assert cloud.refused == 1
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            run(browser)
        finally:
            browser.close()
