"""Plan a week somewhere warmer or colder than at home."""
import os
import re

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def run(browser, size):
    closet = wardrobe(change=True)
    closet['items'].append({'template': 'trench', 'id': 'mine-coat', 'color': 'Black', 'name': 'Black coat'})
    closet['items'].append({'template': 'dress', 'id': 'mine-dress', 'color': 'Red', 'stored': True})
    with Visit(browser, f'trip-weather-{size[0]}', size, closet) as v:
        v.tap('Planner', 'Plan week or trip')
        v.snapshot('week')
        v.tap('8°C setting, change weather')
        v.text('Going somewhere warmer or colder? Pick what to expect. Your usual weather setting stays the same.')
        expect(v.button('Use my weather setting')).to_have_count(0)
        v.snapshot('expect')
        v.tap('Hot, about 32°C')
        v.text('Hot, 32°C')
        v.text('Clothes you’ve put away are left out. Take them out in Wardrobe.')
        v.snapshot('hot')

        # The choice is still marked, and the usual setting comes back in one tap.
        v.tap('Hot, 32°C, change weather')
        expect(v.button('Hot, about 32°C')).to_have_attribute('aria-pressed', 'true')
        v.tap('Use my weather setting')
        expect(v.page.get_by_text('Hot, 32°C')).to_have_count(0)
        expect(v.page.get_by_text(re.compile('°C setting$'))).to_be_visible()

        # Two weeks fit in one plan, and the packing list tells the two Fridays apart.
        v.tap('Dec 18 – 24, change dates', '14 days', 'Apply dates')
        expect(v.page.get_by_role('heading', name='Plan 14 days')).to_be_visible()
        v.tap('Packing list')
        expect(v.page.get_by_text(re.compile('Fri.25')).first).to_be_visible()
        v.snapshot('pack')
        v.tap('Back to outfits', 'Save 14 days')
        assert len(v.read()['plan']) == 14
        v.tap('Undo')
        assert not v.read()['plan']

        # A day in another season gets clothes for that season, also when picked on Today.
        if size[0] < 900:
            return
        for _ in range(7):
            v.tap('Next month')
        v.tap('Friday, July 9, 2027', 'Plan week or trip')
        v.text('About 23°C')
        v.tap('Close', 'Pick an outfit')
        v.text('Styled for 23°C, usual for the season')
        coats = v.button('Keep Black coat')
        expect(coats).to_have_count(0)
        v.snapshot('july')
        v.tap('Cancel picking outfit', 'Today')
        v.page.wait_for_timeout(300)
        expect(coats).not_to_have_count(0)


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(chromium, size)
        finally:
            chromium.close()
