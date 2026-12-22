"""Download the owner's clothes as a spreadsheet from Profile."""
import csv
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe


def run(browser, size):
    with Visit(browser, f'export-{size[0]}', size) as v:
        v.tap('Profile and preferences')
        expect(v.button('Save preferences')).to_be_visible()
        expect(v.button('Download as a spreadsheet')).to_have_count(0)
    closet = wardrobe(['jeans'])
    closet['items'][0]['note'] = 'Žalia, "M"'
    with Visit(browser, f'export-{size[0]}', size, closet) as v:
        v.tap('Profile and preferences')
        v.snapshot('profile')
        with v.page.expect_download() as saved:
            v.tap('Download as a spreadsheet')
        assert saved.value.suggested_filename == 'AskCloset wardrobe 2026-12-18.csv'
        with open(saved.value.path(), encoding='utf-8-sig', newline='') as f:
            rows = list(csv.DictReader(f))
        assert [r['Name'] for r in rows] == ['White T-shirt', 'Blue jeans', 'White sneakers']
        assert rows[0]['Note'] == 'Žalia, "M"' and rows[1]['In laundry'] == 'Yes'
        # The page stays usable, and Back still closes this sheet.
        v.page.wait_for_timeout(5100)
        v.tap('Close')
        v.page.wait_for_function('!history.state?.askcloset?.sheet')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
