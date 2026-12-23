"""Put an outfit together piece by piece, guided to what is still missing."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def run(browser, size):
    with Visit(browser, f'build-outfit-{size[0]}', size, wardrobe(change=True)) as v:
        v.tap('Saved', 'Create an outfit')
        v.snapshot('start')
        v.tap('Select White T-shirt')
        # The button leads to the next missing piece.
        v.tap('Choose bottoms')
        expect(v.button('Select White sneakers')).to_have_count(0)
        v.tap('Select Blue jeans', 'Choose shoes', 'Select White sneakers')
        v.page.get_by_label('Occasion').last.select_option('Weekend')
        v.snapshot('ready')
        # A second top takes the place of the first.
        v.tap('All', 'Select Light blue shirt')
        expect(v.button('Select White T-shirt')).to_be_visible()
        v.tap('Save outfit')
        v.text('Outfit saved')
        [look] = v.read()['saved']
        assert sorted(look['ids']) == ['mine-jeans', 'mine-shirt', 'mine-sneakers']
        assert look['occasion'] == 'Weekend'
        v.snapshot('saved')

        v.tap('Create an outfit', 'Select Light blue shirt', 'Select Blue jeans', 'Select White sneakers')
        v.text('You already saved this outfit.')
        expect(v.button('Save outfit')).to_be_disabled()
        # Nothing would be lost here, but a new combination asks first.
        v.tap('Select White T-shirt', 'Close', 'Keep editing', 'Select Light blue shirt', 'Close')
        expect(v.page.get_by_role('dialog')).to_have_count(0)
        assert len(v.read()['saved']) == 1


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
