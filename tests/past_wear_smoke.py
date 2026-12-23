"""Log an outfit for a day that has passed, from its plan and from any look."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, today, wardrobe

yesterday = '2026-12-17'
ids = ['mine-tee', 'mine-jeans', 'mine-sneakers']


def run(browser, size):
    # Yesterday's shirt is already in the wash. That must not break its plan.
    closet = wardrobe(['tee'], change=True)
    closet['plan'] = {yesterday: {'title': 'White and blue', 'ids': ids}}
    with Visit(browser, f'past-{size[0]}', size, closet) as v:
        v.tap('Planner')
        if size[0] >= 880:
            v.tap('Thursday, December 17, 2026, outfit planned')
        else:
            v.tap('Thursday, December 17, outfit planned')
        expect(v.page.get_by_text('Plan needs a swap')).to_have_count(0)
        v.tap('I wore this on Thu, Dec 17')
        v.text('Logged for Thu, Dec 17')
        v.snapshot('plan')
        assert [(w['date'], sorted(w['ids'])) for w in v.read()['worn']] == [(yesterday, sorted(ids))]
        v.tap('White and blue')
        dialog = v.page.get_by_role('dialog')
        expect(dialog.get_by_text('Swap this piece')).to_have_count(0)
        v.snapshot('details')
        v.tap('Worn on Thu, Dec 17, remove from wear history')
        assert not v.read()['worn']

    closet = wardrobe()
    closet['saved'] = [{'title': 'White and blue', 'ids': ids}]
    with Visit(browser, f'another-{size[0]}', size, closet) as v:
        v.tap('Saved', 'White and blue', 'Another day')
        v.snapshot('calendar')
        # Tomorrow has not happened yet.
        later = v.button('Saturday, December 19, 2026')
        expect(later).to_be_disabled()
        v.tap('Tuesday, December 15, 2026')
        v.text('Logged for Tue, Dec 15')
        v.tap('White and blue', 'Another day', 'Tuesday, December 15, 2026')
        v.text('Already logged for Tue, Dec 15.')
        assert [w['date'] for w in v.read()['worn']] == ['2026-12-15']
        v.tap('Close', 'I wore this today')
        v.text('Added to your wear history')
        assert sorted(w['date'] for w in v.read()['worn']) == ['2026-12-15', today]
        v.tap('Saved', 'Saved worn')
        expect(v.page.get_by_text('This month you’ve worn', exact=False)).to_have_count(0)
        v.snapshot('month')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
