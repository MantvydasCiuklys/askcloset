"""Send the pieces of an outfit that was just worn to the laundry."""
import os
import re

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def dirty(v):
    return [p['id'] for p in v.read()['items'] if p.get('laundry')]


def run(browser, size):
    closet = wardrobe(change=True)
    closet['saved'] = [{'title': 'White and blue', 'ids': ['mine-tee', 'mine-jeans', 'mine-sneakers']}]
    closet['worn'] = [{'date': '2026-12-08', 'occasion': 'Work', 'ids': closet['saved'][0]['ids']}]
    with Visit(browser, f'wash-{size[0]}', size, closet) as v:
        v.tap('Today')
        expect(v.button('Send to laundry')).to_have_count(0)
        v.tap('Wear today')
        v.snapshot('worn')
        v.tap('Send to laundry')
        # A top usually needs a wash after a day. Jeans and shoes can wait.
        v.text('1 selected')
        v.text('From the outfit you wore')
        v.snapshot('choose')
        v.tap('Send 1 to laundry')
        assert dirty(v) in (['mine-tee'], ['mine-shirt'])
        v.tap('Undo')
        assert not dirty(v)

        # The same offer follows a wear logged from a saved look.
        v.tap('Saved', 'White and blue')
        if v.button('I wore this today').count():
            v.tap('I wore this today', 'White and blue')
        v.text('Worn twice, last today')
        v.snapshot('details')
        v.tap('Laundry', 'Select Blue jeans', 'Send 2 to laundry')
        assert sorted(dirty(v)) == ['mine-jeans', 'mine-tee']

    # Planned clothes come first when it is time to do the washing.
    closet = wardrobe(['jeans', 'shirt'], change=True)
    closet['plan'] = {'2026-12-22': {'title': 'Office', 'story': '', 'occasion': 'Work',
                                     'ids': ['mine-shirt', 'mine-sneakers']}}
    with Visit(browser, f'wash-planned-{size[0]}', size, closet) as v:
        v.tap('Wardrobe', 'In laundry' if v.button('In laundry').count() else 'Laundry', 'Manage laundry')
        v.text('Light blue shirt is planned for Tue, Dec 22.')
        v.snapshot('needed')
        v.tap('Select planned piece')
        expect(v.button('Select planned piece')).to_have_count(0)
        v.tap('Mark 1 clean')
        assert dirty(v) == ['mine-jeans']

    # Otherwise the clothes worn this week do, the latest first.
    closet = wardrobe(change=True)
    closet['worn'] = [{'date': '2026-12-17', 'occasion': 'Work', 'ids': ['mine-sneakers']},
                      {'date': '2026-12-16', 'occasion': 'Work', 'ids': ['mine-jeans']},
                      {'date': '2026-11-02', 'occasion': 'Work', 'ids': ['mine-tee']}]
    with Visit(browser, f'wash-recent-{size[0]}', size, closet) as v:
        v.tap('Wardrobe', 'Manage laundry')
        v.page.get_by_text('Recently worn ones come first.').wait_for()
        choices = v.page.get_by_role('dialog').get_by_role('button', name=re.compile('^Select (White|Blue)'))
        names = [b.get_attribute('aria-label') for b in choices.all()]
        assert names[:2] == ['Select White sneakers', 'Select Blue jeans'], names


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
