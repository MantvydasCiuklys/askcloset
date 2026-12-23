"""Plan a week somewhere warmer or colder than at home."""
import os
import re

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def run(browser, size):
    closet = wardrobe(change=True)
    closet['items'].append({'template': 'dress', 'id': 'mine-dress', 'color': 'Red', 'stored': True})
    with Visit(browser, f'trip-weather-{size[0]}', size, closet) as v:
        v.tap('Planner', 'Plan my week')
        v.snapshot('week')
        v.tap('Change weather')
        v.text('Going somewhere warmer or colder? Pick what to expect. Your usual weather setting stays the same.')
        expect(v.button('Use my weather setting')).to_have_count(0)
        v.snapshot('expect')
        v.tap('Hot, about 32°C')
        v.text('Hot, 32°C')
        v.text('Clothes you’ve put away are left out. Take them out in Wardrobe.')
        v.snapshot('hot')

        # The choice is still marked, and the usual setting comes back in one tap.
        v.tap('Change weather')
        expect(v.button('Hot, about 32°C')).to_have_attribute('aria-pressed', 'true')
        v.tap('Use my weather setting')
        expect(v.page.get_by_text('Hot, 32°C')).to_have_count(0)
        expect(v.page.get_by_text(re.compile('°C setting$'))).to_be_visible()


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(chromium, size)
        finally:
            chromium.close()
