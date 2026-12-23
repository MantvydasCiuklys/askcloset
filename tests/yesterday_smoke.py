"""Log yesterday's outfit from Today while it is still remembered."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe

ids = ['mine-tee', 'mine-jeans', 'mine-sneakers']


def run(browser, size):
    closet = wardrobe(change=True)
    closet['plan'] = {'2026-12-17': {'title': 'White and blue', 'occasion': 'Work', 'story': '',
                                     'ids': ids}}
    ask = 'Did you wear this yesterday?'
    with Visit(browser, f'yesterday-{size[0]}', size, closet) as v:
        v.tap('Today')
        v.page.get_by_text(ask).scroll_into_view_if_needed()
        v.snapshot('ask')
        v.tap('Yes')
        v.text('Logged for Thu, Dec 17')
        assert v.read()['worn'][0]['date'] == '2026-12-17'
        expect(v.page.get_by_text(ask)).to_have_count(0)
        v.tap('Undo')
        # It may have been something else after all.
        v.tap('Something else', 'Select Light blue shirt', 'Select Blue jeans', 'Select White sneakers')
        v.tap('Log outfit')
        assert sorted(v.read()['worn'][0]['ids']) == ['mine-jeans', 'mine-shirt', 'mine-sneakers']
        expect(v.page.get_by_text(ask)).to_have_count(0)
        v.tap('Undo', 'Hide until tomorrow')
        expect(v.page.get_by_text(ask)).to_have_count(0)
        v.tap('Saved', 'Today')
        expect(v.button('Wear today')).to_be_visible()
        expect(v.page.get_by_text(ask)).to_have_count(0)

    del closet['plan']
    with Visit(browser, f'yesterday-none-{size[0]}', size, closet) as v:
        v.tap('Today')
        expect(v.button('Wear today')).to_be_visible()
        expect(v.page.get_by_text('yesterday')).to_have_count(0)

    closet['saved'] = [{'title': 'Shirt day', 'named': True, 'occasion': 'Work',
                         'ids': ['mine-shirt', 'mine-jeans', 'mine-sneakers']}]
    closet['worn'] = [{'date': f'2026-12-{d}', 'ids': ids, 'occasion': 'Work'} for d in (12, 14, 15)]
    with Visit(browser, f'yesterday-log-{size[0]}', size, closet) as v:
        v.tap('Today')
        v.page.get_by_text('What did you wear yesterday?').scroll_into_view_if_needed()
        v.snapshot('open')
        v.tap('Choose a saved outfit')
        v.page.get_by_role('dialog').get_by_role('button', name='Shirt day').click()
        v.text('Logged for Thu, Dec 17')
        assert v.read()['worn'][0]['ids'] == ['mine-shirt', 'mine-jeans', 'mine-sneakers']
        expect(v.page.get_by_text('What did you wear yesterday?')).to_have_count(0)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
