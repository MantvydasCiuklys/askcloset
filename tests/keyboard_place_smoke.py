"""Keep the keyboard's place when an action removes the button that started it."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def run(browser, size):
    with Visit(browser, f'keyboard-place-{size[0]}', size, wardrobe(change=True)) as v:
        page = v.page
        content = page.locator('#page-content')
        page.get_by_role('button', name='Shopping', exact=True).first.click()
        page.get_by_role('button', name='Describe', exact=False).first.click()
        page.get_by_role('dialog').get_by_role('textbox').first.fill('navy wool blazer')
        page.keyboard.press('Enter')
        expect(content).to_be_focused()
        assert content.evaluate('e => getComputedStyle(e).outlineStyle') == 'none'

        v.tap('Today')
        v.button('New look').focus()
        page.keyboard.press('Enter')
        expect(v.button('New look')).to_be_focused()

        v.tap('Wardrobe', 'White T-shirt', 'Delete item')
        v.button('Remove item').focus()
        page.keyboard.press('Enter')
        v.text('Item removed')
        expect(content).to_be_focused()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
