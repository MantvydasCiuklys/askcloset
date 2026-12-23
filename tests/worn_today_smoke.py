"""What was worn today stays in view, and a trip keeps its weather once it is saved."""
import os
import re

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe

today = '2026-12-18'


def run(browser, size):
    with Visit(browser, f'worn-today-{size[0]}', size, wardrobe(change=True)) as v:
        weather = lambda: v.page.get_by_role('button', name=re.compile('change weather$'))
        v.tap('Today', 'Wear today', 'Reload', 'Today')
        expect(v.button('View what you wore today')).to_contain_text('Worn today')
        v.tap('Planner', 'Plan week or trip')
        # The week starts tomorrow, as today is already settled.
        expect(v.page.get_by_role('button', name=re.compile('^Dec 19'))).to_be_visible()
        weather().click()
        v.page.get_by_text('Hot', exact=True).click()
        expect(weather()).to_contain_text('Hot, 32°C')

        # Closing the sheet keeps the choices for the next time.
        v.tap('Close', 'Plan week or trip')
        expect(weather()).to_contain_text('Hot, 32°C')
        v.page.get_by_role('button', name=re.compile('^Save .* days?$')).click()
        saved = v.read()
        assert today not in saved['plan']
        assert saved['packing'][0]['expected'] == {'temp': 32, 'condition': 'Sunny'}
        v.tap('Reload', 'Planner', 'Remove from planner', 'Plan week or trip')
        expect(weather()).to_contain_text('Hot, 32°C')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        for size in [(390, 844), (1366, 850)]:
            run(browser, size)
        browser.close()
        print('Worn today and trip weather passed.')
