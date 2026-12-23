"""Plan a day with an outfit that was saved before."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def run(browser, size):
    closet = wardrobe(change=True)
    # Without a saved outfit of their own, there is nothing to offer.
    with Visit(browser, f'pick-none-{size[0]}', size, closet) as v:
        v.tap('Planner', 'Pick an outfit')
        expect(v.button('Cancel picking outfit')).to_be_visible()
        expect(v.button('Choose a saved outfit')).to_have_count(0)

    look = {'title': 'With shirt', 'occasion': 'Work', 'story': '',
            'ids': ['mine-shirt', 'mine-jeans', 'mine-sneakers']}
    other = {**look, 'title': 'With tee', 'ids': ['mine-tee', 'mine-jeans', 'mine-sneakers']}
    closet['saved'] = [look, other]
    closet['plan'] = {'2026-12-19': other}
    with Visit(browser, f'pick-saved-{size[0]}', size, closet) as v:
        # The planner opens on the day that has a plan.
        v.tap('Planner')
        expect(v.button('Pick another outfit')).to_be_visible()
        v.tap('Friday, December 18' if size[0] < 700 else 'Friday, December 18, 2026, today')
        v.tap('Pick an outfit', 'Choose a saved outfit')
        v.text('Work · Planned for Sat, Dec 19')
        v.snapshot('choose')
        v.tap('Close')
        expect(v.button('Cancel picking outfit')).to_be_visible()
        v.tap('Choose a saved outfit', 'With shirt')
        v.text('Planned for Fri, Dec 18')
        assert v.read()['plan']['2026-12-18']['ids'] == look['ids']
        v.snapshot('planned')
        v.tap('Undo')
        assert '2026-12-18' not in v.read()['plan']

        # A planned day can get another outfit, and keeps its own when that is cancelled.
        v.tap('Saturday, December 19, outfit planned' if size[0] < 700 else 'Saturday, December 19, 2026, outfit planned')
        v.tap('Pick another outfit', 'Cancel picking outfit')
        assert v.read()['plan']['2026-12-19']['ids'] == other['ids']
        v.tap('Pick another outfit', 'Choose a saved outfit', 'With shirt')
        assert v.read()['plan']['2026-12-19']['ids'] == look['ids']


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
