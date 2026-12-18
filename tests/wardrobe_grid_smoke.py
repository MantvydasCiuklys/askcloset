"""Keyboard and pointer paging, search and cross-page selection in a guest wardrobe."""
import os

from playwright.sync_api import expect, sync_playwright
from planner_smoke import Visit


def tiny(browser):
    closet = {'items': [{'id': 'mine', 'template': 'tee', 'color': 'White', 'laundry': True}]}
    with Visit(browser, 'wardrobe-grid-tiny', (320, 568), closet) as visit:
        visit.tap('Wardrobe')
        expect(visit.button('White T-shirt')).to_have_accessible_description('In laundry')
        expect(visit.button('Add another piece')).to_be_visible()
        visit.tap('Review laundry', 'Select White T-shirt', 'Mark 1 clean')
        expect(visit.button('White T-shirt')).to_have_accessible_description('')
        expect(visit.button('Complete an outfit')).to_be_visible()


def run(browser, size):
    items = [{'id': f'piece-{n}', 'template': 'tee', 'name': f'Tee {n:02d}',
              'color': 'Blue' if n % 2 else 'White', 'laundry': n == 8}
             for n in range(1, 52)]
    with Visit(browser, f'wardrobe-grid-{size[0]}', size, {'items': items}) as visit:
        page, button = visit.page, visit.button
        visit.tap('Wardrobe')
        expect(button('Tee 08')).to_have_accessible_description('In laundry')
        expect(button('Tee 07')).to_have_accessible_description('')

        def expand(label, first, second):
            button(label).focus()
            page.keyboard.press('Enter')
            expect(button(first)).to_be_focused()
            expect(button(first)).to_be_in_viewport(ratio=0.95)
            page.keyboard.press('Tab')
            expect(button(second)).to_be_focused()

        expand('Show 24 more', 'Tee 25', 'Tee 26')
        expand('Show 3 more', 'Tee 49', 'Tee 50')
        expect(button('Tee 51')).to_have_count(1)
        visit.snapshot('last')

        search = page.get_by_label('Search wardrobe', exact=True)
        search.fill('Tee 50')
        expect(page.locator('[aria-live=polite]').get_by_text('1 of 51', exact=True)).to_be_visible()
        page.keyboard.press('Tab')
        expect(button('Clear search')).to_be_focused()
        page.keyboard.press('Enter')
        expect(search).to_be_focused()
        expect(search).to_have_value('')
        expect(button('Tee 25')).to_have_count(0)
        visit.tap('Show 24 more')
        expect(button('Tee 25')).to_be_visible()
        expect(button('Tee 25')).not_to_be_focused()

        visit.tap('Manage laundry')
        expand('Show 24 more', 'Select Tee 26', 'Select Tee 27')
        page.keyboard.press('Enter')
        visit.tap('Select Tee 01')
        expect(button('Send 2 to laundry')).to_be_enabled()
        visit.tap('Deselect Tee 01')
        page.get_by_label('Find a piece').fill('Tee 50')
        visit.tap('Select all matching items')
        expect(button('Clear search and keep selected items')).to_be_in_viewport()
        expect(button('Send 2 to laundry')).to_be_in_viewport(ratio=1)
        visit.snapshot('outside-search')
        visit.tap('Send 2 to laundry')
        expect(button('Undo')).to_be_visible()
        assert [p['name'] for p in visit.read()['items'] if p.get('laundry')] == [
            'Tee 08', 'Tee 27', 'Tee 50']
        visit.tap('Undo')
        expect(button('Tee 27')).to_have_accessible_description('')
        assert [p['name'] for p in visit.read()['items'] if p.get('laundry')] == ['Tee 08']


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            tiny(browser)
            for viewport in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, viewport)
        finally:
            browser.close()
