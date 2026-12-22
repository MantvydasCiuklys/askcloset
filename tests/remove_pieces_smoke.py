"""Remove several pieces from the wardrobe at once, and bring them back."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def owned(v):
    return sorted(p['id'] for p in v.read()['items'] if p['id'].startswith('mine-'))


def run(browser, size):
    closet = wardrobe(change=True)
    closet['saved'] = [{'title': 'White and blue', 'ids': ['mine-tee', 'mine-jeans', 'mine-sneakers']}]
    everything = ['mine-jeans', 'mine-shirt', 'mine-sneakers', 'mine-tee']
    with Visit(browser, f'remove-pieces-{size[0]}', size, closet) as v:
        v.tap('Wardrobe', 'Remove several pieces')
        expect(v.button('Remove pieces')).to_be_disabled()
        v.tap('Select White T-shirt', 'Select Blue jeans')
        v.text('2 selected')
        v.snapshot('choose')
        v.tap('Remove 2 pieces')
        v.text('2 pieces will leave your wardrobe, along with the look that uses them.')
        v.snapshot('confirm')
        v.tap('Cancel')
        v.text('2 selected')
        assert owned(v) == everything
        v.page.get_by_role('button', name='Remove 2 pieces', exact=True).click()
        v.page.get_by_role('button', name='Remove 2 pieces', exact=True).last.click()
        v.text('2 items removed')
        assert owned(v) == ['mine-shirt', 'mine-sneakers']
        assert not v.read()['saved']
        # Two pieces are quicker to remove one by one.
        expect(v.button('Remove several pieces')).to_have_count(0)
        v.tap('Undo')
        assert owned(v) == everything
        assert len(v.read()['saved']) == 1


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
