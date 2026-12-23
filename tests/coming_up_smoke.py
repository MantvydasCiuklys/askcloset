"""See the next planned days below the calendar and open one of them."""
import os
import re

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, today, tomorrow, wardrobe

look = {'title': 'White T-shirt & blue jeans', 'story': '', 'occasion': 'Work',
        'ids': ['mine-tee', 'mine-jeans', 'mine-sneakers']}


def run(browser, size):
    shirt = {**look, 'title': 'Shirt day', 'named': True, 'ids': ['mine-shirt', 'mine-jeans', 'mine-sneakers']}
    closet = {**wardrobe(['tee'], change=True),
              'plan': {'2026-12-10': look, today: shirt, '2026-12-22': look, '2027-01-04': shirt},
              'notes': {tomorrow: 'Train at 9:40', '2027-01-04': 'First day back', '2027-01-08': 'Theatre',
                        '2027-01-09': 'Brunch'}}
    with Visit(browser, f'coming-up-{size[0]}', size, closet) as v:
        v.tap('Planner')
        v.text('Coming up')
        # What is over stays out of the list, and a piece in the wash is mentioned in time.
        rows = v.page.get_by_role('button', name=re.compile('^(Today|Tomorrow|Tue, Dec 22|Mon, Jan 4|Fri, Jan 8), '))
        expect(rows).to_have_count(4)
        v.button('Tue, Dec 22, White T-shirt & blue jeans, White T-shirt in laundry').wait_for()
        rows.last.scroll_into_view_if_needed()
        v.snapshot('list')
        v.tap('Show all 6 days')
        expect(rows).to_have_count(5)
        v.tap('Mon, Jan 4, Shirt day, First day back')
        # The chosen day is opened in view, also on a phone.
        expect(v.page.get_by_text(re.compile('^(Mon, Jan 4|Monday, January 4)$')).first).to_be_in_viewport()
        v.snapshot('chosen')

        # A cancelled trip takes one tap, and notes and past days stay.
        v.tap('Clear 3 planned days')
        assert list(v.read()['plan']) == ['2026-12-10'] and len(v.read()['notes']) == 4
        v.tap('Undo')
        assert len(v.read()['plan']) == 4
        v.button('Clear 3 planned days').scroll_into_view_if_needed()
        v.snapshot('clear')

    # One planned day has nothing else to announce.
    with Visit(browser, f'coming-up-one-{size[0]}', size, {**wardrobe(), 'plan': {today: look}}) as v:
        v.tap('Planner')
        v.button('Remove from planner').wait_for()
        expect(v.page.get_by_text('Coming up')).to_have_count(0)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (844, 390), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
