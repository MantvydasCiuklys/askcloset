"""Change one account on a phone and a laptop, and keep the edits of both."""
import os

from playwright.sync_api import expect, sync_playwright

from lost_reply_smoke import Cloud, url


class Phone:
    def __init__(self, browser, cloud):
        self.cloud = cloud
        self.errors = []
        self.page = p = browser.new_page(viewport={'width': 390, 'height': 844}, service_workers='block')
        p.set_default_timeout(15000)
        p.on('pageerror', lambda e: self.errors.append(str(e)))
        p.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = { async load(){}, addListener(){}, user: {id:'A'},
          session: {id:'s', getToken: async () => 'A'} }
        const now = Date.now
        Date.now = () => now() + (window.later || 0)
        """)
        p.route('**/*', cloud.handle)
        p.goto(url)

    def tap(self, *names):
        for name in names:
            self.page.get_by_role('button', name=name, exact=True).last.click()

    def shows(self, text):
        expect(self.page.get_by_text(text, exact=True).last).to_be_visible()

    def laptop(self, **changes):
        """Save something from another device."""
        self.cloud.state = {**self.cloud.state, **changes}
        self.cloud.revision += '+'

    def item(self, key):
        return next((i for i in self.cloud.state['items'] if i['id'] == key), None)

    def rename(self, name):
        self.tap('Profile and preferences')
        self.page.get_by_label('First name').fill(name)
        self.tap('Save preferences')

    def synced(self):
        self.page.wait_for_function(
            "!Object.keys(localStorage).some((k) => k.includes(':forma-s'))")


def run(browser):
    cloud = Cloud()
    phone = Phone(browser, cloud)
    p = phone.page
    boots = {'template': 'boots', 'id': 'my-boots', 'color': 'Black'}
    phone.tap('Wardrobe')
    expect(phone.page.get_by_role('button', name='White T-shirt', exact=True)).to_be_visible()

    # Coming back to a phone that was left open shows what the laptop added.
    phone.laptop(items=[boots, *cloud.state['items']])
    p.evaluate("window.later = 60000; document.dispatchEvent(new Event('visibilitychange'))")
    phone.shows('Updated from another device')
    expect(p.get_by_role('button', name='Black ankle boots', exact=True)).to_be_visible()
    assert not cloud.refused

    # Both change something else before either hears of the other.
    phone.laptop(notes={'2030-01-05': 'Theatre'}, budgetCents=9000)
    phone.rename('Ona')
    phone.shows('Combined with changes from another device')
    phone.synced()
    state = cloud.state
    assert (state['name'], state['budgetCents'], state['notes']) == ('Ona', 9000, {'2030-01-05': 'Theatre'})
    assert len(state['items']) == 3 and cloud.refused == 1

    # An edit made offline still combines after the phone restarts.
    p.route('**/api/state', lambda route: route.abort())
    phone.rename('Rasa')
    phone.shows('Changes saved on this device. Waiting to sync.')
    phone.laptop(items=[i for i in cloud.state['items'] if i['id'] != 'my-boots'])
    p.unroute('**/api/state')
    p.reload()
    phone.shows('Combined with changes from another device')
    phone.synced()
    assert cloud.state['name'] == 'Rasa' and not phone.item('my-boots') and phone.item('my-tee')

    # Two different changes to the same day are for the owner to decide.
    p.route('**/api/state', lambda route: route.abort())
    phone.tap('Planner', 'Add a note')
    p.get_by_role('dialog').get_by_role('textbox').fill('Dentist')
    phone.tap('Save note')
    phone.shows('Changes saved on this device. Waiting to sync.')
    day = p.evaluate("""() => JSON.parse(JSON.parse(Object.entries(localStorage)
        .find(([k]) => k.endsWith('forma-state'))[1]).snapshot).notes""")
    key = next(k for k, v in day.items() if v == 'Dentist')
    phone.laptop(notes={**cloud.state['notes'], key: 'Lunch'})
    p.unroute('**/api/state')
    expect(p.get_by_text('Your account wardrobe changed elsewhere', exact=False)).to_be_visible(timeout=15000)
    assert cloud.state['notes'][key] == 'Lunch'
    assert not phone.errors, phone.errors
    p.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            run(browser)
        finally:
            browser.close()
