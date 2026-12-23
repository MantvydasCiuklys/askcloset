"""Every page leads somewhere useful before the first piece is added."""
import os

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit


def picks(v, name):
    v.snapshot(name)
    v.tap('Pick basics')
    expect(v.page.get_by_role('dialog', name='Pick basics')).to_be_visible()
    v.tap('Close')


def run(browser, size):
    with Visit(browser, f'empty-{size[0]}', size, {'items': []}) as v:
        v.tap('Today')
        v.text('Ready for a new look?')
        picks(v, 'today')
        v.tap('Add my own', 'Close', 'Saved')
        v.text('Keep your best looks')
        expect(v.button('Create an outfit')).to_have_count(0)
        picks(v, 'saved')
        v.tap('Planner')
        v.page.get_by_role('button', name='December 17').first.click()
        expect(v.button('Log an outfit')).to_have_count(0)
        picks(v, 'planner')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
