"""A picker owns its own Escape, even inside a profile with unsaved changes."""
import os

from playwright.sync_api import expect, sync_playwright
from planner_smoke import Visit, today


def check(browser, width, height, touch):
    # Resize a desktop rather than switching its input capabilities.
    initial = (width, height) if touch else (1280, 820)
    mode = 'touch' if touch else 'mouse'
    with Visit(browser, f'choices-{width}-{mode}', initial) as v:
        page = v.page
        page.set_viewport_size({'width': width, 'height': height})
        page.evaluate('document.fonts.ready')
        key = page.keyboard.press
        profile = v.button('Profile and preferences')
        pref = page.get_by_role('combobox', name='Preferred style')
        name = page.get_by_label('First name', exact=True)

        def cancel_picker(field, pointer):
            value = field.input_value()
            if pointer:
                field.tap() if touch else field.click()
            else:
                key('Space')
                key('ArrowDown')
            expect(page.locator('select:open')).to_have_count(1)
            key('Escape')
            expect(page.locator('select:open')).to_have_count(0)
            expect(field).to_be_focused()
            expect(field).to_have_value(value)

        v.tap('Profile and preferences')
        cancel_picker(pref, True)
        key('Escape')
        expect(profile).to_be_focused()
        v.tap('Profile and preferences')
        name.fill('Ada')
        key('Tab')
        expect(pref).to_be_focused()
        cancel_picker(pref, touch)
        expect(name).to_have_value('Ada')
        key('Escape')
        expect(v.button('Keep editing')).to_be_visible()
        key('Escape')
        expect(pref).to_be_focused()
        if touch:
            pref.select_option('Streetwear')
        else:
            key('Space')
            key('End')
            key('Enter')
        expect(pref).to_have_value('Streetwear')
        for size in ['Tops', 'Bottoms', 'Shoes', 'Monthly clothes budget (€)']:
            key('Tab')
            expect(v.page.get_by_label(size, exact=True)).to_be_focused()
        key('Tab')
        expect(v.button('Clear sample wardrobe')).to_be_focused()
        v.tap('Save preferences')
        expect(profile).to_be_focused()
        assert v.read()['preference'] == 'Streetwear' and v.read()['name'] == 'Ada'

        v.tap('Today')
        occasion = page.get_by_role('combobox', name='Occasion')
        style = page.get_by_role('combobox', name='Style', exact=True)
        occasion.select_option('Date night')
        cancel_picker(occasion, True)
        key('Tab')
        expect(style).to_be_focused()
        cancel_picker(style, touch)
        expect(style).to_have_value('Streetwear')
        v.snapshot('today')

        # The two fields should wrap before a long value overlaps its arrow.
        large = page.add_style_tag(content=':root, .choice select { font-size: 24px }')
        style.scroll_into_view_if_needed()
        if width == 320:
            assert style.bounding_box()['y'] >= occasion.bounding_box()['y'] + 48
        for field in (occasion, style):
            assert field.evaluate("""el => {
              const css = getComputedStyle(el)
              const ctx = document.createElement('canvas').getContext('2d')
              ctx.font = css.font
              return ctx.measureText(el.value).width <= el.clientWidth -
                parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)
            }""")
        v.snapshot('large')
        large.evaluate('el => el.remove()')

        v.tap('Plan outfit')
        page.locator(f'[data-date="{today}"]').last.focus()
        key('ArrowRight')
        key('Escape')
        expect(v.button('Plan outfit')).to_be_focused()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        try:
            for size in [(320, 568, False), (320, 568, True), (768, 1024, True), (1280, 820, False)]:
                check(browser, *size)
        finally:
            browser.close()
