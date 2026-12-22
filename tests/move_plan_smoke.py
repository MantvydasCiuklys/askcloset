"""Move a planned outfit to an open day, then trade days with another plan."""
import os

from playwright.sync_api import sync_playwright

from planner_smoke import Visit, today, tomorrow, wardrobe

sunday = '2026-12-20'


def titles(v):
    return {day: look['title'] for day, look in v.read()['plan'].items()}


def run(browser, size):
    closet = wardrobe(change=True)
    look = {'story': '', 'occasion': 'Everyday'}
    closet['plan'] = {
        today: {**look, 'title': 'With tee', 'ids': ['mine-tee', 'mine-jeans', 'mine-sneakers']},
        tomorrow: {**look, 'title': 'With shirt', 'ids': ['mine-shirt', 'mine-jeans', 'mine-sneakers']},
    }
    before = {today: 'With tee', tomorrow: 'With shirt'}
    with Visit(browser, f'move-plan-{size[0]}', size, closet) as v:
        v.tap('Planner', 'Move to another day')
        # The next open day is offered first.
        v.snapshot('open')
        v.tap('Move to Sun, Dec 20')
        assert titles(v) == {tomorrow: 'With shirt', sunday: 'With tee'}
        v.text('Moved to Sun, Dec 20')
        # The planner follows the outfit to its new day.
        v.button('With tee').wait_for()
        v.tap('Undo')
        assert titles(v) == before

        v.page.get_by_role('button', name='Friday, December 18').first.click()
        v.tap('Move to another day')
        v.page.locator(f'[data-date="{tomorrow}"]').last.click()
        v.text('Swaps days with “With shirt”.')
        v.snapshot('swap')
        v.tap('Swap with Sat, Dec 19')
        assert titles(v) == {today: 'With shirt', tomorrow: 'With tee'}
        v.text('Outfits swapped')
        v.snapshot('done')

    # Nothing is planned, and today's outfit is already on.
    ids = ['mine-tee', 'mine-jeans', 'mine-sneakers']
    closet = {**wardrobe(change=True), 'worn': [{'date': today, 'ids': ids, 'occasion': 'Work'}]}
    with Visit(browser, f'tomorrow-{size[0]}', size, closet) as v:
        v.tap('Planner', 'Add to planner')
        assert list(v.read()['plan']) == [tomorrow]


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
