"""Keep your sizes in the profile and see them while checking an item."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def run(browser, size):
    with Visit(browser, f'sizes-{size[0]}', size, wardrobe()) as v:
        v.tap('Profile and preferences')
        field = v.page.get_by_label('Bottoms', exact=True)
        # A field below the fold scrolls into view and keeps the keyboard open.
        field.click()
        v.page.wait_for_timeout(300)
        expect(field).to_be_focused()
        v.page.keyboard.press('Tab')
        expect(v.page.get_by_label('Shoes', exact=True)).to_be_focused()
        field.fill(' 28 ')
        v.snapshot('profile')
        v.tap('Close', 'Keep editing', 'Save preferences')
        assert v.read()['sizes'] == {'Bottoms': '28'}

        v.tap('Shopping', 'Describe an item')
        v.page.get_by_label('Describe the item').fill('green midi skirt')
        v.button('Check closet' if size[0] < 375 else 'Check my closet').click()
        v.page.get_by_text('your size 28', exact=False).first.wait_for()
        v.snapshot('check')

        # An emptied field leaves nothing behind.
        v.tap('Profile and preferences')
        expect(field).to_have_value('28')
        field.fill('')
        v.tap('Save preferences')
        assert 'sizes' not in v.read()

    # A note on a similar piece at home helps to choose in the shop.
    closet = wardrobe()
    closet['items'][1]['note'] = 'Size 29, runs small'
    with Visit(browser, f'size-note-{size[0]}', size, closet) as v:
        v.tap('Shopping', 'Describe an item')
        v.page.get_by_label('Describe the item').fill('black jeans')
        v.button('Check closet' if size[0] < 375 else 'Check my closet').click()
        similar = v.button('Compare with Blue jeans')
        expect(similar).to_contain_text('Size 29, runs small')
        similar.scroll_into_view_if_needed()
        v.snapshot('similar')
        similar.click()
        v.text('Size 29, runs small')
        v.snapshot('pair')
        v.tap('Close')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
