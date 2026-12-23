"""Narrow a long shopping history and open a purchase in the wardrobe."""
import os
import re

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, today, wardrobe

day = 24 * 60 * 60 * 1000
now = 1797580800000  # December 18, 2026


def entries():
    kinds = ['bought', 'skipped', 'wish']
    colors = ['Black', 'Navy', 'Gray']
    rows = [{'piece': {'template': 'pants', 'id': f'find-{i}', 'color': colors[i % 3],
                       'name': f'{kinds[i % 3].title()} find {i}'},
             'status': kinds[i % 3], 'date': now - i * 5 * day, 'priceCents': 45000}
            for i in range(15)]
    # This one is in the wardrobe. The other purchases have since been removed.
    rows[0]['piece'] = {'template': 'tee', 'id': 'mine-tee', 'color': 'White'}
    return rows


def run(browser, size):
    closet = {**wardrobe(change=True), 'shopping': entries(),
              'worn': [{'date': today, 'ids': ['mine-tee', 'mine-jeans'], 'occasion': 'Everyday'}]}
    with Visit(browser, f'shopping-history-{size[0]}', size, closet) as v:
        finds = v.page.get_by_role('button', name=re.compile('^View '))
        v.tap('Saved', 'Saved shopping', 'History')
        v.text('€2,250.00')
        v.text('in 5 skipped items')
        expect(finds).to_have_count(10)
        v.text('Bought · €450.00 · Dec 18 · Worn once')
        v.snapshot('all')
        v.tap('Skipped')
        expect(finds).to_have_count(5)
        v.tap('Bought')
        expect(finds).to_have_count(5)

        # The spending belongs to the history, and the open total to the wishlist.
        v.tap('Wishlist')
        v.text('on your wishlist')
        expect(v.page.get_by_text('in 5 skipped items')).to_have_count(0)
        expect(v.button('Skipped')).to_have_count(0)
        v.page.evaluate("""() => {
            const keep = async (text) => { window.sharedText = text.text ?? text }
            Object.defineProperty(navigator, 'share', { value: keep, configurable: true })
            Object.defineProperty(navigator, 'clipboard', { value: { writeText: keep } })
        }""")
        v.tap('Share wishlist')
        v.page.wait_for_function('window.sharedText')
        lines = v.page.evaluate('window.sharedText').split('\n')
        assert lines[:2] == ['My wishlist', '• Wish find 2 · €450.00'] and len(lines) == 6, lines

        # An older wish asks again, and a purchase goes straight to the wardrobe.
        v.tap('View Wish find 5')
        v.text('On your wishlist for 3 weeks. Would you still wear it?')
        v.snapshot('wish')
        v.tap('I bought it')
        price = v.page.get_by_label('Price paid (€)')
        expect(price).to_have_value('450.00')
        price.fill('399')
        v.snapshot('bought')
        v.tap('Add to wardrobe')
        expect(v.page.get_by_role('dialog', name='Wish find 5')).to_be_visible()
        v.text('€399.00')
        v.tap('Close')
        expect(v.button('View Wish find 5')).to_have_count(0)

        v.tap('History')
        v.text('Bought · €399.00 · Dec 18 · Not worn yet')
        v.tap('All', 'View Skipped find 1')
        v.snapshot('skipped')
        v.tap('Close', 'View Bought find 3')
        v.button('Edit purchase').wait_for()
        expect(v.button('View in wardrobe')).to_have_count(0)
        v.tap('Close', 'View White T-shirt')
        v.snapshot('owned')
        v.tap('View in wardrobe')
        expect(v.page.get_by_role('dialog', name='White T-shirt')).to_be_visible()
        v.tap('Close')


    # With a few purchases in the wardrobe, the history says how many get worn.
    for row, kind in zip([row for row in closet['shopping'] if row['status'] == 'bought'],
                         ('tee', 'jeans', 'sneakers')):
        row['piece'] = {'template': kind, 'id': 'mine-' + kind, 'color': 'White'}
    with Visit(browser, f'purchases-worn-{size[0]}', size, closet) as v:
        v.tap('Saved', 'Saved shopping', 'History')
        v.text('You’ve worn 2 of the 3 pieces you bought.')
        v.snapshot('use')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
