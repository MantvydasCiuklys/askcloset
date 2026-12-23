"""Bring up a purchase that is still unworn while it may go back to the store."""
import os
import re
from datetime import datetime, timezone

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def run(browser, size):
    closet = wardrobe()
    tee = {'id': 'mine-tee', 'template': 'tee', 'name': 'White T-shirt', 'category': 'Tops',
           'color': 'White', 'material': 'Cotton', 'style': 'Any style'}
    closet['shopping'] = [{'piece': tee, 'status': 'bought', 'priceCents': 4500,
                           'date': int(datetime(2026, 12, 9, 12, tzinfo=timezone.utc).timestamp() * 1000)}]
    closet['worn'] = [{'ids': ['mine-jeans', 'mine-sneakers'], 'occasion': 'Work', 'date': '2026-12-16'}]
    with Visit(browser, f'untried-{size[0]}', size, closet) as v:
        row = v.page.get_by_role('button', name=re.compile('not worn yet. Bought 9 days ago'))
        v.tap('Today')
        row.scroll_into_view_if_needed()
        v.snapshot('row')
        row.click()
        expect(v.page.get_by_role('dialog').get_by_text(tee['name']).first).to_be_visible()
        # Taking it back clears it from the wardrobe and the spending, not from the history.
        v.tap('Delete item', 'I returned it')
        v.text('Marked as returned')
        expect(row).to_have_count(0)
        v.tap('Undo')
        expect(row).to_be_visible()
        v.tap('Saved', 'Saved shopping', 'History')
        v.text('Bought · €45.00 · Dec 9 · Not worn yet')
        v.tap('View White T-shirt')
        v.snapshot('purchase')
        v.tap('I returned it')
        v.text('Returned · €45.00 · Dec 18')
        expect(v.page.get_by_text('this month')).to_have_count(0)
        v.snapshot('returned')
        v.tap('Undo', 'Today')
        # Wearing it settles the question.
        v.page.get_by_role('button', name='Wear today', exact=True).click()
        expect(row).to_have_count(0)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
