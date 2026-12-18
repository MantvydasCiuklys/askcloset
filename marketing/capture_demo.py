"""Photograph the shopping experience in an isolated local sample wardrobe."""
import argparse
import json
from pathlib import Path
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

SOURCE = Path(__file__).resolve().parent
COLORS = dict(knit='Red', jeans='Blue', sneakers='White', blackbag='Black', glasses='Black')


def capture(browser, origin, output):
    # Never attach to the user's browser or a remote wardrobe.
    url = urlsplit(origin)
    if url.scheme != 'http' or url.hostname not in ('127.0.0.1', 'localhost') or url.username \
            or url.password or url.path.strip('/') or url.query or url.fragment:
        raise ValueError('Start the demo locally and pass a loopback HTTP origin.')
    origin = origin.rstrip('/')
    state = {'items': [{'id': 'base-' + t, 'template': t, 'color': c} for t, c in COLORS.items()]}
    page = browser.new_page(viewport={'width': 390, 'height': 860}, is_mobile=True,
                            has_touch=True, device_scale_factor=3, reduced_motion='reduce',
                            service_workers='block')
    page.set_default_timeout(30000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def local(route):
        request = route.request
        path = urlsplit(request.url).path
        if request.url.startswith(origin + '/'):
            if path == '/api/state':
                if request.method == 'GET':
                    return route.fulfill(json=state, headers={'ETag': '"1"'})
                return route.fulfill(status=204, headers={'ETag': '"2"'})
            if path == '/api/analyze' and request.method == 'POST':
                return route.continue_()
            if request.method == 'GET' and (not path.startswith('/api/') or path == '/api/auth/config'):
                return route.continue_()
        errors.append((request.method, path))
        route.abort()

    def shot(name):
        page.evaluate('document.fonts.ready')
        page.wait_for_timeout(420)
        if errors:
            raise RuntimeError(errors)
        page.screenshot(path=output / (name + '.png'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True).last

    output.mkdir(exist_ok=True, parents=True)
    page.route('**/*', local)
    page.add_init_script("localStorage.setItem('forma-state', JSON.stringify(" + json.dumps(state) + "))")
    page.goto(origin + '/')
    expect(button('Upload photo')).to_be_visible()
    shot('start')
    with page.expect_file_chooser() as picker:
        button('Upload photo').tap()
    with page.expect_response(lambda r: r.url.endswith('/api/analyze'), timeout=110000) as result:
        picker.value.set_files(SOURCE.parent / 'public/about/in-the-shop.webp')
        shot('waiting')
    assert result.value.ok
    expect(button('View checked photo')).to_be_visible()
    shot('answer')
    button('View checked photo').tap()
    shot('cutout')
    button('Close').tap()
    button('See Everyday outfit').tap()
    expect(button('Owned alternative')).to_be_visible()
    shot('idea')
    button('Owned alternative').tap()
    shot('wear')
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--origin', default='http://127.0.0.1:3000')
    parser.add_argument('--browser', default=shutil.which('chromium'))
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.browser)
        capture(browser, args.origin, args.output)
        browser.close()
