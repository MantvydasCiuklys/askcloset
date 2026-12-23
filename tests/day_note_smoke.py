"""Write down what a day is for, and see it on Today when that day comes."""
import os
import re

from playwright.sync_api import expect, sync_playwright

from planner_smoke import Visit, wardrobe

today = '2026-12-18'


def run(browser, size):
    with Visit(browser, f'day-note-{size[0]}', size, wardrobe()) as v:
        v.tap('Planner', 'Add a note')
        v.page.get_by_label('Note for the day').fill(' Dinner at 7 ')
        v.snapshot('sheet')
        v.tap('Save note')
        v.snapshot('planner')
        assert v.read()['notes'] == {today: 'Dinner at 7'}
        # The calendar shows that there is something to read on that day.
        expect(v.page.get_by_role('button', name='Friday, December 18').first).to_have_accessible_name(
            re.compile('has a note'))
        # The day keeps its note while a whole week is planned around it.
        v.tap('Plan week or trip')
        v.text('Dinner at 7')
        v.snapshot('week')
        v.tap('Close', 'Reload', 'Today')
        v.text('Dinner at 7')
        v.snapshot('today')
        # Half a note asks before it is thrown away.
        v.tap('Planner', 'Edit note, Dinner at 7')
        v.page.get_by_label('Note for the day').fill('Dinner at 8')
        v.tap('Close', 'Keep editing', 'Save note', 'Edit note, Dinner at 8', 'Remove note')
        expect(v.button('Add a note')).to_be_visible()
        assert not v.read().get('notes')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568), (390, 844), (1280, 820)]:
                run(browser, size)
        finally:
            browser.close()
