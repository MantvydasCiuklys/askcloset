"""Tell a long wishlist apart by what suits the wardrobe today."""
import os
import re

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit

day = 24 * 60 * 60 * 1000
now = 1797580800000  # December 18, 2026
closet = [('tee', 'White'), ('jeans', 'Blue'), ('sneakers', 'White'), ('shirt', 'White'),
          ('pants', 'Black'), ('blazer', 'Black'), ('blackbag', 'Black'), ('knit', 'Beige')]
finds = [('tee', 'White', 2500), ('boots', 'Black', 9900), ('pants', 'Navy', None),
         ('satin', 'Red', 4500)]


def run(browser, size):
    state = {
        'items': [{'template': t, 'id': 'mine-' + t, 'color': c} for t, c in closet],
        'shopping': [{'piece': {'template': t, 'id': 'find-' + t, 'color': c}, 'status': 'wish',
                      'date': now - i * day, **({'priceCents': cents} if cents else {})}
                     for i, (t, c, cents) in enumerate(finds)],
    }
    with Visit(browser, f'wishlist-order-{size[0]}', size, state) as v:
        cards = v.page.get_by_role('button', name=re.compile('^View '))
        names = lambda: [c.get_attribute('aria-label')[5:] for c in cards.all()]
        v.tap('Saved', 'Saved shopping')
        expect(cards).to_have_count(4)
        assert names()[0] == 'White T-shirt', names()
        expect(cards.first).to_contain_text('Think twice')
        v.tap('Best match')
        v.snapshot('best')
        expect(cards.first).to_contain_text('Great addition')
        # Screen readers hear the button's name alone, so the rest is its description.
        assert cards.first.get_attribute('aria-description').endswith('Great addition')
        assert {'Black ankle boots', 'Red midi skirt'} == set(names()[:2]), names()
        v.tap('Price')
        assert names() == ['White T-shirt', 'Red midi skirt', 'Black ankle boots',
                           'Navy trousers'], names()

        # A short wishlist needs no order.
        v.tap('View White T-shirt', 'Remove', 'Remove entry')
        expect(cards).to_have_count(3)
        expect(v.button('Best match')).to_have_count(0)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
