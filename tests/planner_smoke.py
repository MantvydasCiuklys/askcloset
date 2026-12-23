"""Plan personal looks, swap dirty clothes and pack a trip with a local-only, fixed-clock guest."""
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


today, tomorrow = '2026-12-18', '2026-12-19'
url = os.getenv('FORMA_URL', 'http://127.0.0.1:3000').rstrip('/')
assert urlparse(url).hostname in ('127.0.0.1', 'localhost')


def wardrobe(dirty=(), change=False):
    colors = {'tee': 'White', 'jeans': 'Blue', 'sneakers': 'White'}
    if change:
        colors['shirt'] = 'Light blue'
    return {'items': [{'template': t, 'id': 'mine-' + t, 'color': c, 'laundry': t in dirty}
                      for t, c in colors.items()]}


class Visit:
    def __init__(self, browser, name, size, state=None):
        self.name = name
        self.errors = []
        self.width, h = size
        self.touch = self.width < 900
        self.page = p = browser.new_page(viewport={'width': self.width, 'height': h},
                                         is_mobile=self.touch, has_touch=self.touch,
                                         service_workers='block', reduced_motion='reduce',
                                         timezone_id='Europe/Vilnius')
        p.set_default_timeout(15000)
        p.on('pageerror', lambda e: self.errors.append(str(e)))
        p.clock.set_fixed_time(datetime(2026, 12, 18, 8, 30, tzinfo=timezone.utc))
        p.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = {
          async load(){
            const state = %s
            if (state && !localStorage.getItem('demo:forma-state'))
              localStorage.setItem('demo:forma-state', JSON.stringify(state))
          },
          addListener(){}
        }
        """ % json.dumps(state))

        def local(route):
            req = route.request
            path = urlparse(req.url)
            if path.netloc != urlparse(url).netloc:
                route.abort()
            elif path.path == '/api/auth/config':
                route.fulfill(json={'enabled': True, 'issuer': 'https://mock.clerk.accounts.dev',
                                   'origins': [url], 'publishableKey': 'pk_test_mock'})
            elif path.path.startswith('/api/'):
                self.errors.append(req.method + ' ' + path.path)
                route.abort()
            else:
                route.continue_()
        p.route('**/*', local)
        p.goto(url, wait_until='domcontentloaded')

    def button(self, name):
        return self.page.get_by_role('button', name=name, exact=True).last

    def tap(self, *names):
        for name in names:
            if name == 'Reload':
                # Closing a sheet steps the history back. A reload sent meanwhile is dropped.
                self.page.wait_for_function('!history.state?.askcloset?.sheet')
                self.page.reload(wait_until='domcontentloaded')
                continue
            b = self.button(name)
            if self.touch:
                b.tap()
            else:
                b.click()

    def text(self, message):
        expect(self.page.get_by_text(message, exact=True).last).to_be_visible()

    def read(self):
        # The app saves just after it shows a change.
        self.page.wait_for_timeout(120)
        return self.page.evaluate("JSON.parse(localStorage.getItem('demo:forma-state'))")

    def snapshot(self, step):
        if directory := os.getenv('CAPTURE_DIR'):
            self.page.wait_for_timeout(200)
            self.page.screenshot(path=str(Path(directory) / f'{self.name}-{step}.png'))

    def __enter__(self):
        return self

    def __exit__(self, typ, value, tb):
        if typ or self.errors:
            self.snapshot('failure')
            print(self.page.locator('body').inner_text()[-800:], self.errors)
        self.page.close()
        if not typ:
            assert not self.errors
            print(self.name, 'passed', flush=True)


def swap_and_plan(browser):
    closet = wardrobe(['tee'], change=True)
    closet['plan'] = {today: {'title': 'White and blue', 'ids': ['mine-tee', 'mine-jeans', 'mine-sneakers']}}
    with Visit(browser, 'laundry', (390, 844), closet) as v:
        v.tap('Planner', 'Review and swap')
        v.snapshot('blocked')
        v.tap('Close', 'Today', 'View today’s plan', 'Swap White T-shirt', 'Light blue shirt')
        v.snapshot('preview')
        assert v.read()['plan'][today]['ids'][0] == 'mine-tee'
        v.tap('Close', 'Keep editing', 'Update Fri, Dec 18')
        v.text('Planned for Fri, Dec 18')
        assert v.read()['plan'][today]['ids'][0] == 'mine-shirt'
        v.tap('Planner', 'Undo')
        v.text('Plan needs a swap')
        assert v.read()['plan'][today]['ids'][0] == 'mine-tee'
        v.tap('Saturday, December 19', 'Pick an outfit')
        v.text('Pick for Sat, Dec 19')
        expect(v.button('Wear today')).to_have_count(0)
        v.tap('Plan outfit')
        v.text('Planned for Sat, Dec 19')
        assert set(v.read()['plan']) == {today, tomorrow}
        v.tap('Sunday, December 20', 'Pick an outfit', 'Cancel picking outfit')
        v.text('Sunday, December 20')
        assert set(v.read()['plan']) == {today, tomorrow}


def sample_week(browser):
    with Visit(browser, 'sample', (360, 740)) as v:
        v.tap('Planner', 'Plan week or trip', 'Save 7 days')
        v.text('7 days planned')
        initial = v.read()['plan']
        v.tap('Today', 'Add yours', 'Pick basics', 'White T-shirt', 'Blue jeans',
              'White sneakers', 'Add 3 items', 'Planner')
        v.text('Sample outfit planned')
        v.snapshot('offer')
        v.tap('Plan week or trip')
        v.text('1 look for 7 days')
        assert initial == v.read()['plan']
        v.tap('Replace samples')
        v.text('7 days planned')
        assert all(set(p['ids']).isdisjoint(initial[d]['ids']) for d, p in v.read()['plan'].items())
        v.tap('Undo')
        v.text('Sample outfit planned')
        assert v.read()['plan'] == initial
        v.tap('Replace sample')
        v.text('Planned for Fri, Dec 18')
        personal = v.read()['plan'][today]
        assert personal != initial[today]
        v.tap('Plan week or trip', 'Replace samples')
        v.text('6 days planned')
        assert v.read()['plan'][today] == personal


def trip(browser, size):
    with Visit(browser, 'trip-' + str(size[0]), size, wardrobe()) as v:
        v.tap('Planner', 'Plan week or trip', 'Dec 18 – 24, change dates', '2 days', 'Apply dates', 'Save 2 days')
        v.text('2 days planned')
        v.tap('Saved', 'Planner', 'Packing list')
        v.text('Dec 18 – 19')
        v.tap('Pack White T-shirt', 'Pack Blue jeans', 'Done', 'Wardrobe', 'White sneakers',
              'To laundry', 'Planner', 'Packing list')
        v.text('2 of 3 packed')
        v.snapshot('blocked')
        v.tap('Mark clean White sneakers', 'Pack White sneakers')
        v.text('3 of 3 packed')
        v.tap('Reset packing list', 'Undo packing reset')
        v.text('3 of 3 packed')
        # Things outside the wardrobe count, survive a reset, and can go again.
        v.tap('Add charger', 'Pack Charger', 'Add passport')
        v.text('4 of 5 packed')
        v.tap('Remove Passport from the list')
        v.text('4 of 4 packed')
        v.snapshot('extras')
        v.tap('Reset packing list', 'Done', 'Reload', 'Planner', 'Packing list')
        v.text('Dec 18 – 19')
        v.text('0 of 4 packed')
        saved = v.read()['packing'][0]
        assert saved['count'] == 2 and saved['extras'] == [{'name': 'Charger', 'packed': False}], saved


def incomplete(browser):
    with Visit(browser, 'partial', (320, 568), wardrobe(['tee', 'jeans', 'sneakers'])) as v:
        v.tap('Today', 'Review laundry', 'Select White sneakers', 'Mark 1 clean', 'Plan outfit')
        v.text('Finish this look')
        v.snapshot('hint')
        assert not v.read()['plan']
        v.tap('Review laundry', 'Select all 2 matching items', 'Mark 2 clean', 'Plan outfit')
        v.tap('Plan for Fri, Dec 18')
        v.text('Planned for Fri, Dec 18')
        assert len(v.read()['plan'][today]['ids']) == 3


def transitions(browser, size):
    with Visit(browser, 'week-steps-' + str(size[0]), size) as v:
        page = v.page

        def focus(name):
            target = page.get_by_role('dialog').get_by_role('button', name=name, exact=True).last
            expect(target).to_be_focused(timeout=3500)
            expect(target).to_be_in_viewport(ratio=.8)
            return target

        def offset():
            return page.get_by_role('dialog').evaluate("""d => [...d.querySelectorAll('*')]
              .find(e => getComputedStyle(e).overflowY==='auto')?.scrollTop || 0""")

        def step(name):
            v.button(name).focus()
            initial = offset()
            page.keyboard.press('Enter')
            focus('Close')
            assert offset() == 0, (name, offset(), initial)
            return initial

        v.button('Planner').press('Enter')
        v.button('Plan week or trip').press('Enter')
        focus('Close')
        step('Set all occasions')
        v.button('Evening').press('Enter')
        focus('Set all occasions')
        # Activate the last row in the same frame that focus scrolls it into view.
        # The opener must be visible on return even before a scroll event fires.
        last_occasion = 'Evening, change occasion for Thursday, December 24'
        v.button(last_occasion).evaluate('b => { b.focus(); b.click() }')
        focus('Close')
        page.keyboard.press('Escape')
        focus(last_occasion)
        for name, go_back in [
            (last_occasion, None),
            ('Preview Thursday, December 24', 'Back to outfits'),
            ('Packing list', None),
        ]:
            initial = step(name)
            if name == 'Packing list':
                v.snapshot('packing')
            if go_back:
                v.button(go_back).press('Enter')
            else:
                page.keyboard.press('Escape')
            focus(name)
            assert abs(offset() - initial) < 5
        if size == (390, 844):
            # The last day moves to a different row when the phone turns.
            step(last_occasion)
            page.set_viewport_size({'width': 844, 'height': 390})
            page.keyboard.press('Escape')
            focus(last_occasion)
        else:
            # The button is still the way back when its own words have changed.
            step(last_occasion)
            v.button('Work').press('Enter')
            focus(last_occasion.replace('Evening', 'Work'))
        page.keyboard.press('Escape')
        expect(v.button('Plan week or trip')).to_be_focused()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(568, 320), (320, 568), (390, 844), (1280, 820)]:
                transitions(browser, size)
            swap_and_plan(browser)
            incomplete(browser)
            sample_week(browser)
            for size in [(320, 568), (1366, 850)]:
                trip(browser, size)
        finally:
            browser.close()
