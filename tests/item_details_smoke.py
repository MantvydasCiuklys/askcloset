"""Verify item actions and cancellation from the wardrobe and from a planned outfit."""
import os
import re

from playwright.sync_api import expect, sync_playwright
from planner_smoke import Visit, wardrobe, today


def item(browser, size):
    with Visit(browser, f'item-{size[0]}', size, wardrobe()) as v:
        v.tap('Wardrobe', 'White T-shirt')
        p = v.page
        dialog = p.get_by_role('dialog')
        before = v.read()
        expect(dialog).to_contain_text('Sign in to add your photo')
        # A piece without outfits shows how it could be worn.
        expect(dialog).to_contain_text('Outfit ideas')
        p.get_by_role('button', name=re.compile('^Open .* idea for ')).first.click()
        expect(v.button('View White T-shirt').or_(v.button('White T-shirt')).last).to_be_visible()
        v.tap('Close')
        if not v.button('Style this item').count():
            v.tap('White T-shirt')
        # The three frequent actions should always be immediately reachable.
        for label in ['Style this item', 'To laundry', 'Edit item']:
            expect(v.button(label)).to_be_in_viewport(ratio=1)
        v.snapshot('basic')
        v.tap('Delete item', 'Cancel', 'Edit item')
        p.get_by_label('Name', exact=True).fill('Edited tee')
        p.keyboard.press('Escape')
        v.tap('Keep editing')
        expect(p.get_by_label('Name', exact=True)).to_have_value('Edited tee')
        v.tap('Close', 'Discard changes')
        expect(dialog).to_contain_text('White T-shirt')
        v.tap('Add my photo')
        expect(v.button('Sign in for photos')).to_be_visible()
        v.tap('Close', 'Add 3D view')
        expect(v.button('Sign in to scan')).to_be_visible()
        v.tap('Close')
        expect(dialog).to_contain_text('White T-shirt')
        assert v.read()['items'] == before['items']
        # A price typed by hand is kept, checked, and can be cleared again.
        v.tap('Price paid')
        price = p.get_by_label('Price paid (€)')
        price.fill('abc')
        v.tap('Save price')
        v.text('Enter a price like 79 or 79.95, or leave it blank.')
        price.fill('24,90')
        v.snapshot('price')
        v.tap('Save price')
        expect(v.button('Price paid')).to_contain_text('€24.90')
        v.snapshot('paid')
        assert v.read()['items'][0]['paidCents'] == 2490
        v.tap('Price paid')
        expect(price).to_have_value('24.90')
        price.fill('')
        v.tap('Save price')
        expect(v.button('Price paid')).to_contain_text('Add price')
        assert 'paidCents' not in v.read()['items'][0]
        v.tap('Edit item')
        p.get_by_label('Size or note').fill(' Arket, size M ')
        v.snapshot('note-edit')
        v.tap('Save changes')
        assert v.read()['items'][0]['note'] == 'Arket, size M'
        if not dialog.count():
            v.tap('White T-shirt')
        expect(dialog).to_contain_text('Arket, size M')
        v.snapshot('note')
        v.tap('To laundry', 'White T-shirt')
        expect(v.button('Style this item')).to_have_count(0)
        expect(v.button('Mark clean')).to_be_in_viewport(ratio=1)
        v.snapshot('laundry')
        v.tap('Mark clean')
        assert not any(piece.get('laundry') for piece in v.read()['items'])


def plan(browser):
    closet = wardrobe(['tee'], change=True)
    ids = ['mine-tee', 'mine-jeans', 'mine-sneakers']
    closet['plan'] = {today: {'title': 'White and blue', 'ids': ids}}
    with Visit(browser, 'back-to-plan', (390, 844), closet) as v:
        v.tap('Planner', 'Review and swap', 'White T-shirt', 'Close')
        expect(v.button('Swap White T-shirt')).to_be_visible()
        v.tap('Swap White T-shirt', 'Light blue shirt', 'Blue jeans', 'Keep editing')
        expect(v.button('Swap Light blue shirt')).to_be_visible()
        v.tap('Blue jeans', 'Discard changes', 'Close')
        expect(v.button('Swap White T-shirt')).to_be_visible()
        expect(v.button('Swap Light blue shirt')).to_have_count(0)
        assert v.read()['plan'][today]['ids'] == ids


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for viewport in [(320, 568), (568, 320), (390, 844), (1280, 820)]:
                item(browser, viewport)
            plan(browser)
        finally:
            browser.close()
