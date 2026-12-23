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

    # Several prices can be added at once, the most worn clothes first.
    with Visit(browser, 'prices-' + str(size[0]), size, closet()) as v:
        v.tap('Wardrobe', 'Wardrobe overview, 5 items', 'Add prices')
        fields = v.page.get_by_role('dialog').get_by_role('textbox')
        expect(fields).to_have_count(3)
        expect(v.button('Save prices')).to_be_disabled()
        names = [f.get_attribute('aria-label') for f in fields.all()]
        assert names[2] == 'Price of Black dress in euros', names
        v.page.get_by_label('Price of Blue jeans in euros').fill('sixty')
        v.text('Enter each price like 79 or 79.95.')
        expect(v.button('Save prices')).to_be_disabled()
        v.page.get_by_label('Price of Blue jeans in euros').fill('60')
        v.page.get_by_label('Price of White sneakers in euros').fill('79,95')
        v.snapshot('typed')
        v.tap('Close', 'Keep editing', 'Save 2 prices')
        v.text('2 prices added')
        paid = {p['template']: p.get('paidCents') for p in v.read()['items']}
        assert paid == {'tee': 2000, 'jeans': 6000, 'sneakers': 7995, 'dress': None, 'boots': 12000}, paid
        v.tap('Undo')
        assert not next(p for p in v.read()['items'] if p['template'] == 'jeans').get('paidCents')

    # Two pieces that do the same job sit side by side, with how often each is worn.
    state = closet()
    state['items'].append({'id': 'tee2', 'template': 'tee', 'color': 'White', 'name': 'Old white tee'})
    with Visit(browser, 'alike-' + str(size[0]), size, state) as v:
        v.tap('Wardrobe', 'Wardrobe overview, 6 items')
        v.page.get_by_text('Much alike').scroll_into_view_if_needed()
        expect(v.button('View White T-shirt, worn 2 days')).to_be_visible()
        v.button('View Old white tee, not worn').scroll_into_view_if_needed()
        v.snapshot('pair')
        v.tap('View Old white tee, not worn')
        expect(v.page.get_by_role('dialog', name='Old white tee')).to_be_visible()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1366, 768)]:
                run(browser, size)
        finally:
            browser.close()
