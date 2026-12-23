"""Set a monthly budget and see what a price would leave of it."""
import os
import re

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe

now = 1797580800000  # December 18, 2026


def run(browser, size):
    closet = {**wardrobe(), 'shopping': [
        {'piece': {'template': 'tee', 'id': 'mine-tee', 'color': 'White'}, 'status': 'bought',
         'date': now, 'priceCents': 3000}]}
    with Visit(browser, f'budget-{size[0]}', size, closet) as v:
        v.tap('Profile and preferences')
        field = v.page.get_by_label('Monthly clothes budget (€)')
        field.fill('a lot')
        v.text('Enter an amount like 150 or 150.50, or leave it blank.')
        expect(v.button('Save preferences')).to_be_disabled()
        field.fill('100')
        v.snapshot('profile')
        v.tap('Save preferences')
        assert v.read()['budgetCents'] == 10000

        v.tap('Shopping')
        left = v.button('€70.00 left this month, €30.00 of €100.00 spent')
        left.scroll_into_view_if_needed()
        expect(left).to_be_visible()
        v.snapshot('start')
        v.tap('Describe an item')
        v.page.get_by_label('Describe the item').fill('green midi skirt')
        v.button('Check closet' if size[0] < 375 else 'Check my closet').click()
        v.page.get_by_role('button', name=re.compile('^(Per wear|Cost per wear)')).last.click()
        price = v.page.get_by_label('Price (€)')
        price.fill('90')
        v.text('€20.00 over your budget this month')
        v.snapshot('over')
        price.fill('45')
        v.text('Leaves €25.00 of your budget this month')
        v.tap('Use this estimate')
        note = v.page.get_by_text('Leaves €25.00 of your budget this month')
        note.scroll_into_view_if_needed()
        expect(note).to_be_visible()
        v.snapshot('check')

        v.tap('Saved', 'Saved shopping', 'History')
        v.text('of €100.00 this month')
        v.snapshot('history')
        v.tap('Profile and preferences')
        field.fill('')
        v.tap('Save preferences')
        assert 'budgetCents' not in v.read()
        v.text('spent this month')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
