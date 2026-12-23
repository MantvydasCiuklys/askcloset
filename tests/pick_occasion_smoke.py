"""Picking for another day uses that day's occasion and leaves today's alone."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe

today = '2026-12-18'


def run(browser, size):
    with Visit(browser, f'pick-occasion-{size[0]}', size, wardrobe(change=True)) as v:
        occasion = lambda: v.page.get_by_label('Occasion', exact=True)
        v.tap('Today')
        expect(occasion()).to_have_value('Everyday')
        v.tap('Planner', 'Pick an outfit')
        # A Friday starts as a workday, like the suggestion in the planner.
        expect(occasion()).to_have_value('Work')
        occasion().select_option('Date night')
        expect(occasion()).to_have_value('Date night')
        assert v.read().get('occasion', 'Everyday') == 'Everyday'
        v.tap('Plan outfit')
        expect(v.page.get_by_text('Planned for Fri, Dec 18')).to_be_visible()
        assert v.read()['plan'][today]['occasion'] == 'Date night'
        v.tap('Pick another outfit')
        expect(occasion()).to_have_value('Date night')
        v.tap('Cancel picking outfit', 'Today')
        expect(occasion()).to_have_value('Everyday')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        for size in [(390, 844), (1366, 850)]:
            run(browser, size)
        browser.close()
        print('Picking by occasion passed.')
