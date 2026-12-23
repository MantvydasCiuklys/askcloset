"""A screen that fails leaves a way back instead of an empty page, and no data is lost."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def run(browser, size):
    with Visit(browser, f'crash-{size[0]}', size, wardrobe()) as v:
        v.tap('Wardrobe', 'White T-shirt', 'To laundry')
        # Stand in for a mistake in one screen: reading its dates starts to fail.
        v.page.evaluate("""() => {
            Date.prototype.toLocaleDateString = () => { throw new Error('Simulated failure') }
        }""")
        v.tap('Planner')
        expect(v.page.get_by_role('alert')).to_contain_text('Your wardrobe is safe')
        v.snapshot('screen')
        v.tap('Start again')
        v.tap('Wardrobe', 'White T-shirt')
        expect(v.button('Mark clean')).to_be_visible()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
