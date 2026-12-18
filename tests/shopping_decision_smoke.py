"""Check a store find against a real guest closet without recording a purchase."""
import os

from playwright.sync_api import expect, sync_playwright
from planner_smoke import Visit


def compare(browser, size):
    clothes = {'tee': 'White', 'jeans': 'Blue', 'sneakers': 'White',
               'boots': 'Black', 'knit': 'Red', 'blackbag': 'Black'}
    state = {'items': [{'id': 'mine-' + key, 'template': key, 'color': color}
                       for key, color in clothes.items()]}
    with Visit(browser, f'shopping-decision-{size[0]}', size, state) as visit:
        p = visit.page
        visit.tap('Check a product link')
        before = visit.read()
        p.get_by_label('Product link', exact=True).fill('https://shop.example/en/black-leather-ankle-boots')
        visit.tap('Check linked item')
        expect(visit.button('1 Similar')).to_be_visible()
        expect(visit.button('Save find')).to_be_visible()
        expect(visit.button('Skip')).to_be_visible()
        p.evaluate('document.fonts.ready')
        # Verify visible answers and unobstructed actions without auto-scrolling a button into view.
        p.wait_for_timeout(300)
        visit.snapshot('answer')
        for element in [p.get_by_role('heading').first, visit.button('Save find'), visit.button('Skip')]:
            expect(element).to_be_in_viewport(ratio=1)
            assert element.evaluate("""node => {
                const r = node.getBoundingClientRect()
                return [.1, .9].every(y => node.contains(document.elementFromPoint(
                    r.left + r.width / 2, r.top + y * r.height)))
            }"""), element.inner_text()
        assert visit.read()['items'] == before['items']
        visit.tap('The leather')
        visit.text('Check the material first.')
        expect(p.get_by_text('Check their label for leather.', exact=False).first).to_be_visible()
        visit.tap('1 Similar')
        expect(p.get_by_role('dialog')).to_contain_text('Black ankle boots')
        visit.tap('Close')
        visit.text('Check the material first.')
        after = visit.read()
        assert after['items'] == before['items']
        assert not after.get('shopping')
        assert not after.get('purchases')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for viewport in [(320, 568), (568, 320), (390, 844), (1280, 820)]:
                compare(browser, viewport)
        finally:
            browser.close()
