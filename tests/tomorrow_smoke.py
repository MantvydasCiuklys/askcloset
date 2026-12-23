"""Look ahead to tomorrow's outfit in the evening, while there is time to wash something."""
import os
import re
from datetime import datetime, timezone

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, tomorrow, wardrobe


def run(browser, size):
    closet = {**wardrobe(['shirt'], change=True), 'notes': {tomorrow: 'Train at 9:40'},
              'plan': {tomorrow: {'title': 'Shirt day', 'story': '', 'occasion': 'Work',
                                  'ids': ['mine-shirt', 'mine-jeans', 'mine-sneakers']}}}
    with Visit(browser, f'tomorrow-{size[0]}', size, closet) as v:
        row = v.page.get_by_role('button', name=re.compile('^View tomorrow’s plan'))
        v.tap('Today')
        v.button('New look').wait_for()
        # The morning is about today.
        expect(row).to_have_count(0)
        v.page.clock.set_fixed_time(datetime(2026, 12, 18, 17, 30, tzinfo=timezone.utc))
        v.tap('Reload', 'Today')
        expect(row).to_have_accessible_name(
            'View tomorrow’s plan, Shirt day, Train at 9:40, Light blue shirt in laundry')
        v.snapshot('evening')
        row.click()
        expect(v.page.get_by_role('dialog', name='Shirt day')).to_be_visible()
        v.text(re.compile('^Sat, Dec 19'))


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
