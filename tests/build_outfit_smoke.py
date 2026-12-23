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
        # Its own category is open now, so there is nothing more to lead to.
        expect(v.button('Choose bottoms')).to_be_disabled()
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

        # A saved outfit can be changed later, and takes the place of the old one.
        v.tap('Shirt & blue jeans', 'Add or remove pieces')
        expect(v.button('Save changes')).to_be_disabled()
        v.tap('Select White T-shirt', 'Save changes')
        v.text('Outfit updated')
        [look] = v.read()['saved']
        assert sorted(look['ids']) == ['mine-jeans', 'mine-sneakers', 'mine-tee']
        assert look['occasion'] == 'Weekend'

        # The owner's own name stays when the pieces change, and replaces the suggested one.
        v.tap('White T-shirt & blue jeans', 'Rename outfit')
        v.page.get_by_label('Outfit name').fill('  Friday   dinner ')
        v.snapshot('name')
        v.tap('Save name')
        expect(v.page.get_by_role('dialog', name='Friday dinner')).to_be_visible()
        v.snapshot('named')
        v.tap('Add or remove pieces', 'Select Light blue shirt', 'Save changes')
        [look] = v.read()['saved']
        assert look['title'] == 'Friday dinner' and 'mine-shirt' in look['ids'], look
        v.tap('Friday dinner', 'Rename outfit', 'Use the suggested name', 'Add or remove pieces')
        v.tap('Select White T-shirt', 'Save changes')
        [look] = v.read()['saved']
        assert look['title'] == 'White T-shirt & blue jeans' and 'named' not in look, look

        # A planned outfit goes back to its own sheet, where the change is confirmed.
        v.tap('White T-shirt & blue jeans', 'Plan outfit')
        v.page.get_by_role('button', name='Plan for').last.click()
        v.tap('Planner', 'White T-shirt & blue jeans', 'Add or remove pieces')
        v.tap('Select Light blue shirt', 'Use these pieces')
        v.page.get_by_role('button', name='Update').last.click()
        [plan] = v.read()['plan'].values()
        assert sorted(plan['ids']) == ['mine-jeans', 'mine-shirt', 'mine-sneakers']
        assert len(v.read()['saved']) == 1

        # An outfit can start from one piece, and closing goes back to it.
        v.tap('Wardrobe', 'Light blue shirt', 'Create an outfit with this')
        expect(v.button('Deselect Light blue shirt')).to_be_visible()
        v.snapshot('from-item')
        v.tap('Close')
        expect(v.page.get_by_role('dialog', name='Light blue shirt')).to_be_visible()
        v.tap('Create an outfit with this', 'Select Blue jeans', 'Select White sneakers', 'Save outfit')
        v.text('Outfit saved')
        assert len(v.read()['saved']) == 2

    # Without any shoes, the sheet says why the outfit can't be finished.
    closet = wardrobe(change=True)
    closet['items'] = [p for p in closet['items'] if p['id'] != 'mine-sneakers']
    with Visit(browser, f'build-shoeless-{size[0]}', size, closet) as v:
        v.tap('Saved', 'Create an outfit', 'Select White T-shirt', 'Select Blue jeans', 'Choose shoes')
        v.text('You have no shoes in your wardrobe yet. Add a pair to complete an outfit.')
        v.snapshot('shoeless')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
