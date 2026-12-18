"""Recover a saved outfit with two laundry pieces without changing the saved copy."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit


def run(browser, size):
    pieces = [
        ('shirt', 'Oxford', 'Light blue', True),
        ('shirt', 'Silk blouse', 'Cream', False),
        ('pants', 'Trousers', 'Black', False),
        ('jeans', 'Jeans', 'Blue', False),
        ('loafers', 'Loafers', 'Brown', True),
        ('sneakers', 'Sneakers', 'White', False),
    ]
    state = {
        'items': [{'id': f'piece-{n}', 'template': key, 'name': name, 'color': color, 'laundry': dirty}
                  for n, (key, name, color, dirty) in enumerate(pieces)],
        'occasion': 'Weekend',
        'saved': [{'title': 'Office outfit', 'occasion': 'Work',
                   'ids': ['piece-0', 'piece-2', 'piece-4']}],
    }
    with Visit(browser, f'swaps-{size[0]}', size, state) as v:
        v.tap('Saved', 'Office outfit', 'Swap Oxford', 'Silk blouse')
        dialog = v.page.get_by_role('dialog')
        expect(dialog.get_by_role('button', name='Swap Loafers', exact=True)).to_be_visible()
        expect(dialog.get_by_role('button', name='Swap Silk blouse', exact=True)).to_be_visible()
        v.text('In laundry')
        v.snapshot('next')
        assert v.read()['occasion'] == 'Weekend'
        v.tap('Swap Loafers', 'Sneakers')
        expect(dialog).to_have_count(0)
        expect(v.page.get_by_role('combobox', name='Occasion')).to_have_value('Work')
        v.snapshot('updated')
        v.tap('View outfit pieces')
        for name in ('Silk blouse', 'Trousers', 'Sneakers'):
            expect(dialog.get_by_role('button', name=name, exact=True)).to_be_visible()
        expect(dialog.get_by_text('In laundry', exact=True)).to_have_count(0)
        v.tap('Close')
        if v.button('Next look').count() and v.button('Next look').is_enabled():
            v.tap('Next look')
            expect(v.page.get_by_role('combobox', name='Occasion')).to_have_value('Work')
            v.tap('View outfit pieces')
            expect(dialog.get_by_text('In laundry', exact=True)).to_have_count(0)
            v.tap('Close')
        assert v.read()['saved'][0]['ids'] == state['saved'][0]['ids']
        assert v.read()['occasion'] == 'Work'
        assert [p['laundry'] for p in v.read()['items']] == [p[3] for p in pieces]


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 810)]:
                run(browser, size)
        finally:
            browser.close()
