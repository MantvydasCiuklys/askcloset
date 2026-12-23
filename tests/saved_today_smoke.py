"""Bring back a saved outfit that suits the day, and wear it from there."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def run(browser, size):
    closet = wardrobe(change=True)
    closet['weather'] = {'temp': 18, 'condition': 'Cloudy', 'city': ''}
    closet['saved'] = [
        {'title': 'With tee', 'occasion': 'Everyday', 'story': '',
         'ids': ['mine-tee', 'mine-jeans', 'mine-sneakers']},
        {'title': 'With shirt', 'occasion': 'Work', 'story': '',
         'ids': ['mine-shirt', 'mine-jeans', 'mine-sneakers']}]
    # Yesterday's outfit isn't a new idea.
    closet['worn'] = [{'date': '2026-12-17', 'occasion': 'Everyday', 'ids': closet['saved'][0]['ids']}]
    with Visit(browser, f'saved-today-{size[0]}', size, closet) as v:
        v.tap('Today')
        if v.button('Previous look').count() and not v.button('With shirt').count():
            # The outfit on the card itself is left out below it.
            v.tap('Next look')
        expect(v.button('With shirt')).to_be_visible()
        expect(v.button('With tee')).to_have_count(0)
        v.button('With shirt').scroll_into_view_if_needed()
        v.snapshot('row')
        v.tap('With shirt', 'I wore this today')
        assert v.read()['worn'][-1]['ids'] == closet['saved'][1]['ids'] or \
            v.read()['worn'][0]['ids'] == closet['saved'][1]['ids']
        expect(v.button('With shirt')).to_have_count(0)
        expect(v.page.get_by_text('From your saved outfits')).to_have_count(0)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
