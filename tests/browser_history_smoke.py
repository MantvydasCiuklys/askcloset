"""Browser Back, Forward and reload across pages, checks and sheets."""
import os
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('FORMA_URL', 'http://127.0.0.1:3000/').rstrip('/') + '/'


def run(browser, width):
    page = browser.new_page(viewport={'width': width, 'height': 844})
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def on_page(name):
        expect(page.locator('#page-navigation').get_by_role('button', name=name)).to_have_attribute('aria-pressed', 'true')

    button('Today').click()
    button('Wardrobe').click()
    expect(page).to_have_url(URL + '#wardrobe')
    page.reload()
    on_page('Wardrobe')

    # Back closes a sheet, or the confirmation above it, before leaving the page.
    button('Butter cardigan').click()
    dialog = page.get_by_role('dialog', name='Butter cardigan')
    expect(dialog).to_be_visible()
    page.wait_for_function('history.state?.askcloset?.sheet')
    page.go_back()
    expect(dialog).to_have_count(0)
    on_page('Wardrobe')
    button('Butter cardigan').click()
    button('Edit item').click()
    page.get_by_label('Name', exact=True).fill('My cardigan')
    page.go_back()
    expect(button('Keep editing')).to_be_visible()
    page.wait_for_function('history.state?.askcloset?.sheet')
    button('Discard changes').click()
    page.keyboard.press('Escape')
    expect(page.get_by_role('dialog')).to_have_count(0)
    page.wait_for_function('!history.state?.askcloset?.sheet')

    # The app reloads right after a sheet closes when the account changes.
    button('Butter cardigan').click()
    page.wait_for_function('history.state?.askcloset?.sheet')
    with page.expect_event('domcontentloaded'):
        page.evaluate('''() => {
            document.querySelector('[role=dialog] [aria-label=Close]').click()
            location.reload()
        }''')
    on_page('Wardrobe')
    page.wait_for_function('!history.state?.askcloset?.sheet')

    # A sheet action that opens another page is a single step.
    button('Butter cardigan').click()
    button('Style this item').click()
    on_page('Today')
    expect(page).to_have_url(URL + '#today')
    page.go_back()
    on_page('Wardrobe')
    page.go_back()
    on_page('Today')
    page.go_back()
    on_page('Shopping')

    button('Check example Leather bomber jacket').click()
    expect(button('Back to shopping')).to_be_visible()
    page.wait_for_function('history.state?.askcloset?.example !== undefined')
    page.go_back()
    expect(button('Back to shopping')).to_have_count(0)
    page.go_forward()
    expect(button('Back to shopping')).to_be_visible()
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        for width in (390, 1280):
            run(browser, width)
        browser.close()
