"""Open the pieces not worn lately from the wear log, and sort the wardrobe by wear."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit

today = '2026-12-18'
pieces = {'tee': 'White', 'jeans': 'Blue', 'sneakers': 'White', 'dress': 'Black', 'boots': 'Black'}


def closet(first):
    return {
        'items': [{'id': t + '1', 'template': t, 'color': c} for t, c in pieces.items()],
        'worn': [{'date': today, 'ids': ['tee1', 'jeans1', 'sneakers1']},
                 {'date': first, 'ids': ['tee1', 'boots1']}],
    }


def run(browser, size):
    with Visit(browser, 'resting', size, closet('2026-11-01')) as v:
        v.tap('Saved', 'Saved worn')
        v.snapshot('log')
        v.tap('See 2 not worn in 30 days')
        for name in ['Black dress', 'Black ankle boots']:
            expect(v.button(name)).to_be_visible()
        expect(v.button('White T-shirt')).to_have_count(0)
        v.snapshot('wardrobe')
        v.tap('Filter and sort wardrobe')
        v.snapshot('filters')
        v.tap('Any time', 'Most worn', 'Show 5 items')
        v.snapshot('sorted')
        expect(v.button('Remove Most worn filter')).to_be_visible()
        names = v.page.locator('[role=button]').evaluate_all('els => els.map(el => el.ariaLabel)')
        assert names.index('White T-shirt') < names.index('Blue jeans') < names.index('Black dress')
        # Leaving the wardrobe drops the filter, so a later visit shows everything.
        v.tap('Saved', 'Saved worn', 'See 2 not worn in 30 days', 'Today', 'Wardrobe')
        expect(v.button('White T-shirt')).to_be_visible()
    # A log that began this week cannot say what was left out for a month.
    with Visit(browser, 'new log', size, closet('2026-12-14')) as v:
        v.tap('Saved', 'Saved worn')
        expect(v.page.get_by_role('button', name='not worn in')).to_have_count(0)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(390, 844), (1380, 900)]:
                run(browser, size)
        finally:
            browser.close()
