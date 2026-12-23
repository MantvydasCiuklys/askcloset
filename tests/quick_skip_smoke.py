"""Skip a priced find in one tap, and see what this month's purchases cost."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def check(v, text):
    v.tap('Describe an item')
    v.page.get_by_label('Describe the item').fill(text)
    v.button('Check my closet').or_(v.button('Check closet')).last.click()


def run(browser, size):
    with Visit(browser, f'quick-skip-{size[0]}', size, wardrobe()) as v:
        v.tap('Shopping')
        check(v, 'navy blazer €89')
        v.tap('Skip')
        v.text('Skip recorded in shopping history')
        entry = v.read()['shopping'][0]
        assert (entry['status'], entry['priceCents']) == ('skipped', 8900)
        # The recorded skip can still be corrected.
        v.tap('Skipped')
        expect(v.page.get_by_label('Price (€)')).to_have_value('89.00')
        v.tap('Close', 'Back to shopping')

        # Without a price, the sheet explains why one helps.
        check(v, 'red cardigan')
        v.tap('Skip')
        v.button('Log skip').wait_for()
        v.tap('Close', 'Back to shopping')
        assert len(v.read()['shopping']) == 1

        check(v, 'brown boots €120')
        v.tap('I bought it', 'Add to wardrobe')
        v.button('Style this item').wait_for()
        v.tap('Close', 'Saved', 'Saved shopping')
        if v.button('History').get_attribute('aria-pressed') != 'true':
            v.tap('History')
        v.text('spent this month')
        v.text('€120.00')
        v.text('in 1 skipped item')
        for total in ['spent this month', 'in 1 skipped item']:
            box = v.page.get_by_text(total, exact=True).bounding_box()
            assert box['x'] + box['width'] <= size[0], box
        v.snapshot('history')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
