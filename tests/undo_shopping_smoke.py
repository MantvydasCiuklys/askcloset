"""Take back a discarded check and a removed wishlist item."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def run(browser, size):
    with Visit(browser, f'undo-shopping-{size[0]}', size, wardrobe(change=True)) as v:
        v.page.get_by_role('button', name='Shopping', exact=True).first.click()
        v.page.get_by_role('button', name='Describe', exact=False).first.click()
        v.page.get_by_role('dialog').get_by_role('textbox').first.fill('navy wool blazer')
        v.page.keyboard.press('Enter')
        expect(v.button('Edit detected details')).to_be_visible()
        v.tap('Discard check')
        expect(v.button('Edit detected details')).to_have_count(0)
        v.tap('Undo')
        expect(v.button('Edit detected details')).to_be_visible()

        v.tap('Save find', 'Saved', 'Saved shopping')
        saved = v.read()['shopping']
        assert len(saved) == 1
        v.tap('View Navy blazer', 'Remove', 'Remove entry')
        v.text('Removed from your wishlist')
        assert v.read()['shopping'] == []
        v.snapshot('removed')
        v.tap('Undo')
        expect(v.button('View Navy blazer')).to_be_visible()
        assert v.read()['shopping'] == saved


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
