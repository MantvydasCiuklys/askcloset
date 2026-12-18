"""Render the standalone campaign layouts. Only local, public sample art is used."""
import argparse
import shutil
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

SOURCE = Path(__file__).resolve().parent


def render(browser, output, story=False, review=False):
    size = 1920 if story else 1350
    folder = output / ('Stories' if story else 'Carousel')
    folder.mkdir(parents=True, exist_ok=True)
    page = browser.new_page(viewport={'width': 1280, 'height': size + 8},
                            device_scale_factor=1/3 if review else 1)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('requestfailed', lambda r: errors.append(r.url))
    def sample_assets(route):
        request = urlsplit(route.request.url)
        file = (SOURCE.parent / request.path.lstrip('/')).resolve()
        if request.hostname == 'campaign.local' and file.is_relative_to(SOURCE.parent) and file.is_file():
            route.fulfill(path=file)
        else:
            route.abort()

    page.route('**/*', sample_assets)
    page.goto('http://campaign.local/marketing/campaign.html')
    if story:
        page.locator('body').evaluate("e => e.classList.add('story')")
    page.evaluate('document.fonts.ready')
    page.evaluate('Promise.all([...document.images].map(i => i.decode()))')
    assert not errors, errors
    panels = page.locator('.panel').all()
    for i, panel in enumerate(panels, start=1):
        name = panel.get_attribute('id')
        details = panel.evaluate("""e => {
            const rect = e.getBoundingClientRect()
            const bounds = sel => e.querySelector(sel).getBoundingClientRect()
            return {
                width: e.scrollWidth,
                height: e.scrollHeight,
                title: bounds('h1').height,
                top: bounds('header').top - rect.top,
                bottom: rect.bottom - bounds('footer').bottom
            }
        }""")
        print(folder.name, name, details)
        assert details['width'] == 1080 and details['height'] == size
        assert details['top'] >= (250 if story else 50)
        assert details['bottom'] >= (320 if story else 50)
        panel.screenshot(path=folder / f'{i:02d}-{name}.jpg', type='jpeg', quality=96)
    if not story:
        page.locator('#share').screenshot(path=output / 'share.jpg', type='jpeg', quality=92)
    page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--review', action='store_true', help='Print-size layouts at 1/3 scale')
    parser.add_argument('--browser', default=shutil.which('chromium'))
    args = parser.parse_args()
    with sync_playwright() as engine:
        browser = engine.chromium.launch(executable_path=args.browser)
        for story in (False, True):
            render(browser, args.output, story, args.review)
        browser.close()


if __name__ == '__main__':
    main()
