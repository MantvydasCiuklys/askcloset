"""Look back in the planner: a day without a plan shows what was worn, or asks."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe

ids = ['mine-tee', 'mine-jeans', 'mine-sneakers']


def day(v, name):
    v.page.get_by_role('button', name=name).first.click()


def run(browser, size):
    closet = wardrobe(change=True)
    closet['worn'] = [{'date': '2026-12-16', 'ids': ids, 'occasion': 'Work'}]
    closet['saved'] = [{'title': 'White and blue', 'named': True, 'ids': ids}]
    with Visit(browser, f'past-day-{size[0]}', size, closet) as v:
        v.tap('Planner')
        day(v, 'Wednesday, December 16')
        expect(v.button('Worn, White and blue')).to_be_visible()
        # Nothing is suggested for a day that is over.
        expect(v.button('Add to planner')).to_have_count(0)
        expect(v.button('Pick an outfit')).to_have_count(0)
        v.snapshot('worn')
        v.tap('Worn, White and blue')
        expect(v.page.get_by_role('dialog', name='White and blue')).to_be_visible()
        v.tap('Close')

        day(v, 'Tuesday, December 15')
        v.text('What did you wear?')
        expect(v.page.get_by_role('button', name='Add a note')).to_have_count(1)
        v.snapshot('ask')
        v.tap('Log an outfit', 'Select Light blue shirt', 'Select Blue jeans', 'Select White sneakers')
        v.snapshot('build')
        v.tap('Log outfit')
        v.text('Logged for Tue, Dec 15')
        assert sorted(w['date'] for w in v.read()['worn']) == ['2026-12-15', '2026-12-16']
        v.tap('Log another outfit', 'Select Light blue shirt', 'Select Blue jeans', 'Select White sneakers')
        v.text('Already logged for this day.')
        expect(v.button('Log outfit')).to_be_disabled()
        v.tap('Close')
        # A saved outfit is quicker to log. Worn once already that day, it isn't offered again.
        v.tap('Choose a saved outfit')
        v.snapshot('saved')
        v.tap('White and blue')
        expect(v.button('Worn, White and blue')).to_be_visible()
        expect(v.button('Choose a saved outfit')).to_have_count(0)
        assert len(v.read()['worn']) == 3
        # A week is still planned from today on.
        v.tap('Plan week or trip')
        expect(v.button('Dec 18 – 24, change dates')).to_be_visible()


    # The wear history leads to any day that has passed.
    with Visit(browser, f'log-day-{size[0]}', size, closet) as v:
        v.tap('Saved', 'Saved worn')
        v.snapshot('history')
        v.tap('Log a day')
        expect(v.page.get_by_role('dialog', name='Which day?')).to_be_visible()
        v.snapshot('pick')
        day(v, 'December 14')
        v.text('What did you wear?')
        expect(v.button('Log an outfit')).to_be_visible()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
