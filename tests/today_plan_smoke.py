"""Today opens with the outfit that was planned for it."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe

today = '2026-12-18'


def look(title, *ids):
    return {'title': title, 'occasion': 'Work', 'story': 'Ready.', 'ids': ['mine-' + i for i in ids]}


def run(browser, size):
    closet = wardrobe(change=True)
    closet['plan'] = {today: look('Office shirt', 'shirt', 'jeans', 'sneakers')}
    title = lambda v, name: v.page.get_by_role('heading', name=name, exact=True)
    with Visit(browser, f'today-plan-{size[0]}', size, closet) as v:
        v.tap('Today')
        expect(title(v, 'Office shirt')).to_be_visible()
        expect(v.page.get_by_text('PLANNED FOR TODAY')).to_be_visible()
        expect(v.button('View today’s plan')).to_have_count(0)
        v.snapshot('open')
        # Other ideas are one tap away, and the plan stays in reach.
        v.tap('Next look')
        expect(v.button('View today’s plan')).to_be_visible()
        v.tap('Previous look', 'Wear today')
        assert v.read()['worn'][0]['ids'] == closet['plan'][today]['ids']

    # A plan that can't be worn doesn't take the place of one that can.
    next(p for p in closet['items'] if p['id'] == 'mine-shirt')['laundry'] = True
    with Visit(browser, f'today-plan-wash-{size[0]}', size, closet) as v:
        v.tap('Today')
        expect(v.page.get_by_text('Plan needs a swap')).to_be_visible()
        expect(title(v, 'Office shirt')).to_have_count(0)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        for size in [(320, 568), (390, 844), (1366, 850)]:
            run(browser, size)
        browser.close()
        print('Today’s plan passed.')
