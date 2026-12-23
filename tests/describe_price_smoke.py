"""Pick up a price written into the description, without touching one typed in its own field."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def run(browser, size):
    with Visit(browser, f'describe-price-{size[0]}', size, wardrobe()) as v:
        v.tap('Shopping', 'Describe an item')
        item = v.page.get_by_label('Describe the item')
        price = v.page.get_by_label('Price (€)')
        item.press_sequentially('navy blazer €89')
        expect(price).to_have_value('89')
        v.snapshot('filled')
        for _ in range(4):
            item.press('Backspace')
        expect(price).to_have_value('')
        price.fill('75')
        item.press_sequentially(' €60')
        expect(price).to_have_value('75')
        price.fill('')
        item.fill('navy blazer 49,95 eur')
        expect(price).to_have_value('49,95')
        v.button('Check my closet').or_(v.button('Check closet')).last.click()
        v.page.get_by_text('€49.95').first.wait_for()
        v.snapshot('result')

        # No illustration fits a scarf, so the sheet points to a photo instead of a T-shirt.
        v.tap('Back to shopping', 'Describe an item')
        item.fill('blue silk scarf')
        v.text('We don’t have an illustration of a scarf yet. A photo works for any piece.')
        v.button('Sign in for photos').wait_for()
        expect(v.button('Type: T-shirt')).to_have_count(0)
        v.snapshot('photo')
        v.tap('All 21 types', 'Type: T-shirt')
        expect(item).to_have_value('Blue silk T-shirt')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
