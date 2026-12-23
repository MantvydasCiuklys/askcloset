"""Verify skip links, destination names and keyboard focus across the main app."""
import os
import re

from playwright.sync_api import expect, sync_playwright
from planner_smoke import Visit, wardrobe


def visit(browser, width, height, state):
    with Visit(browser, 'jump-' + str(width), (width, height), state) as v:
        p = v.page
        content = p.get_by_role('main')
        nav = p.get_by_role('navigation')
        expect(content).to_be_visible()
        original = p.title()
        assert 'AskCloset' in original

        def jump(label):
            link = p.get_by_role('link', name=label)
            link.focus()
            expect(link).to_be_in_viewport()
            link.press('Enter')

        jump('Skip to content')
        expect(content).to_be_focused()
        p.keyboard.press('Tab')
        assert content.evaluate('el => el.contains(document.activeElement)')
        jump('Skip to navigation')
        expect(nav.get_by_role('button', name='Shopping')).to_be_focused()
        for tab in ['Today', 'Wardrobe', 'Saved', 'Planner', 'Shopping']:
            b = nav.get_by_role('button', name=tab, exact=True)
            b.press('Enter')
            expect(content).to_be_focused()
            expect(content).to_have_accessible_name(tab)
            expect(content.get_by_role('heading', level=1)).to_have_count(1)
            expect(p).to_have_title(original if tab == 'Shopping' else tab + ' — AskCloset')
            if tab == 'Wardrobe':
                v.snapshot('wardrobe')
            p.keyboard.press('Tab')
            focused = content.evaluate('''el => [
                el.contains(document.activeElement), document.activeElement.getAttribute("aria-label")
            ]''')
            assert focused[0], focused
        nav.get_by_role('button', name='Saved').click()
        expect(content).to_have_accessible_name('Saved')
        expect(content).not_to_be_focused()
        expect(p).to_have_url(re.compile('#saved$'))


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            visit(browser, 390, 844, None)
            visit(browser, 1280, 820, wardrobe())
            visit(browser, 568, 320, wardrobe())
        finally:
            browser.close()
