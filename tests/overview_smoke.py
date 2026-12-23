"""Open the wardrobe's totals from its count, and go from a total to the clothes."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit

pieces = {'tee': 'White', 'jeans': 'Blue', 'sneakers': 'White', 'dress': 'Black', 'boots': 'Black'}


def closet():
    items = [{'id': t + '1', 'template': t, 'color': c} for t, c in pieces.items()]
    items[0]['paidCents'] = 2000
    items[4]['paidCents'] = 12000
    return {
        'items': items,
        'worn': [{'date': '2026-12-18', 'ids': ['tee1', 'jeans1', 'sneakers1']},
                 {'date': '2026-12-15', 'ids': ['tee1', 'boots1']}],
    }


def run(browser, size):
    with Visit(browser, 'overview-' + str(size[0]), size, closet()) as v:
        v.tap('Wardrobe', 'Wardrobe overview, 5 items')
        v.text('You paid €140.00 for the 2 with a price.')
        v.text('worn in the last 30 days')
        v.snapshot('sheet')
        v.tap('Show 2 in Shoes')
        expect(v.button('White sneakers')).to_be_visible()
        expect(v.button('White T-shirt')).to_have_count(0)
        v.text('2 of 5')
        v.tap('All', 'Wardrobe overview, 5 items', 'Show 2 in Black', 'Remove Black filter')
        v.tap('Wardrobe overview, 5 items', 'View White T-shirt')
        v.text('Worn 2 days · €10.00 per wear')

    # Once the log covers a month, clothes that stayed in the closet are one tap away.
    state = closet()
    state['worn'].append({'date': '2026-11-02', 'ids': ['boots1', 'jeans1', 'tee1']})
    with Visit(browser, 'resting-' + str(size[0]), size, state) as v:
        v.tap('Wardrobe', 'Wardrobe overview, 5 items')
        v.snapshot('sheet')
        v.tap('Show 1 not worn in 30 days')
        expect(v.page.get_by_role('dialog')).to_have_count(0)
        expect(v.button('White T-shirt')).to_have_count(0)
        v.text('1 of 5')
        v.snapshot('shown')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1366, 768)]:
                run(browser, size)
        finally:
            browser.close()
