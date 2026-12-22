"""Follow the notice after adding clothes to an outfit, and bring back a removed piece."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def run(browser, size):
    with Visit(browser, 'notice', size) as v:
        # One top makes no outfit, so the notice has nothing to offer.
        v.tap('Pick basics', 'White T-shirt', 'Add 1 item')
        v.text('Added to wardrobe')
        expect(v.button('See outfits')).to_have_count(0)
        v.tap('Shopping', 'Pick basics', 'Blue jeans', 'White sneakers', 'Add 2 items')
        v.text('2 pieces added to wardrobe')
        v.snapshot('added')
        box = v.button('See outfits').bounding_box()
        assert box['height'] >= 44 and box['x'] + box['width'] <= size[0]
        # The shortcut belongs to Undo and must not move the page.
        v.page.keyboard.press('Control+z')
        expect(v.button('See outfits')).to_be_visible()
        v.tap('See outfits')
        expect(v.button('Wear today')).to_be_visible()
        expect(v.button('See outfits')).to_have_count(0)

    closet = wardrobe()
    closet['saved'] = [{'title': 'White and blue', 'ids': ['mine-tee', 'mine-jeans', 'mine-sneakers']}]
    with Visit(browser, 'remove', size, closet) as v:
        v.tap('Wardrobe')
        before = v.read()
        v.tap('White T-shirt', 'Delete item')
        v.text('White T-shirt will leave your wardrobe, along with the look that uses it.')
        v.snapshot('confirm')
        v.tap('Remove item')
        v.text('Item removed')
        v.snapshot('removed')
        assert len(v.read()['items']) == 2 and not v.read()['saved']
        v.tap('Undo')
        v.text('Change undone')
        after = v.read()
        # Loading fills in a basic's details, so compare what identifies each piece and look.
        for key in ['items', 'saved']:
            assert [x.get('id', x.get('ids')) for x in after[key]] == \
                   [x.get('id', x.get('ids')) for x in before[key]]


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1380, 900)]:
                run(browser, size)
        finally:
            browser.close()
