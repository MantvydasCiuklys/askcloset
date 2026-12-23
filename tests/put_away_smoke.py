"""Put clothes away for the season, one by one or together, and take them out again."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def away(v):
    return sorted(p['id'] for p in v.read()['items'] if p.get('stored'))


def run(browser, size):
    closet = wardrobe(change=True)
    closet['saved'] = [{'title': 'White and blue', 'ids': ['mine-tee', 'mine-jeans', 'mine-sneakers']}]
    with Visit(browser, f'put-away-{size[0]}', size, closet) as v:
        v.tap('Wardrobe', 'White T-shirt', 'Put away')
        v.text('1 item put away')
        assert away(v) == ['mine-tee']
        v.snapshot('grid')
        # New outfits use the other top, and the saved outfit is still there.
        v.tap('Today')
        expect(v.button('Keep Light blue shirt')).to_be_visible()
        expect(v.button('Keep White T-shirt')).to_have_count(0)
        v.tap('Saved', 'White and blue', 'White T-shirt')
        v.text('Put away · Left out of new outfits')
        v.snapshot('item')
        v.tap('Take out')
        assert away(v) == []
        v.tap('Wardrobe', 'Put clothes away')
        expect(v.button('Put away').last).to_be_disabled()
        v.tap('Select White T-shirt', 'Select Blue jeans')
        v.snapshot('choose')
        v.tap('Put away 2')
        assert away(v) == ['mine-jeans', 'mine-tee']
        v.tap('Undo')
        assert away(v) == []
        v.tap('Put clothes away', 'Select Blue jeans', 'Put away 1', 'Filter and sort wardrobe', 'Put away')
        v.tap('Show 1 item')
        expect(v.button('White T-shirt')).to_have_count(0)
        v.tap('Put clothes away')
        v.page.get_by_role('dialog').get_by_role('button', name='Put away', exact=True).first.click()
        v.tap('Select Blue jeans', 'Take out 1')
        assert away(v) == []
        # A look that only misses something put away points to the wardrobe, not to a shop.
        v.tap('White sneakers', 'Put away', 'Today')
        v.text('Some of your clothes are put away.')
        v.snapshot('today')
        v.tap('Open wardrobe', 'White sneakers', 'Take out')
        # The emptied filter lets go, so the clothes are in view.
        expect(v.button('White T-shirt')).to_be_visible()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
