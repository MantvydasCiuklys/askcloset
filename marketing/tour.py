"""Make a self-contained, step-by-step product tour from a local AskCloset build."""
import argparse
import base64
import shutil
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parent / 'public'
STEPS = ['list', 'review', 'closet', 'answer', 'find', 'owned', 'share']


def capture(origin, output, browser_path):
    parsed = urlsplit(origin)
    if (parsed.scheme != 'http' or parsed.hostname not in ('127.0.0.1', 'localhost')
            or parsed.username or parsed.password or parsed.path.strip('/') or parsed.query or parsed.fragment):
        raise ValueError('Pass a loopback HTTP origin.')
    origin = origin.rstrip('/')
    output.mkdir(parents=True, exist_ok=True)
    state = {'items': []}
    version = 1
    errors = []

    def local(route):
        nonlocal state, version
        request = route.request
        path = urlsplit(request.url).path
        if request.url.startswith(origin + '/'):
            if path == '/api/state':
                if request.method == 'GET':
                    return route.fulfill(json=state, headers={'ETag': f'"{version}"'})
                if request.method == 'PUT':
                    state = request.post_data_json
                    version += 1
                    return route.fulfill(status=204, headers={'ETag': f'"{version}"'})
            if path == '/api/analyze' and request.method == 'POST':
                return route.continue_()
            if request.method == 'GET' and not path.startswith('/api/'):
                return route.continue_()
            if path == '/api/auth/config' and request.method == 'GET':
                return route.fulfill(json={'enabled': False})
        errors.append((request.method, path))
        route.abort()

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=browser_path)
        page = browser.new_page(viewport={'width': 390, 'height': 860}, is_mobile=True, has_touch=True,
                                device_scale_factor=2, reduced_motion='reduce', service_workers='block')
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(30000)
        page.route('**/*', local)
        page.add_init_script("if (!localStorage.getItem('forma-state')) localStorage.setItem('forma-state',"
                             "JSON.stringify({items:[]}))")

        def button(name):
            return page.get_by_role('button', name=name, exact=True).last

        def shot(name):
            page.evaluate('document.fonts.ready')
            page.wait_for_timeout(500)
            if errors:
                raise RuntimeError(errors)
            page.screenshot(path=output / f'{name}.png')
            print(name, flush=True)

        try:
            page.goto(origin)
            button('Wardrobe').tap()
            button('Add a list').tap()
            field = page.get_by_role('textbox', name='Clothes you own')
            field.fill('Red sweater, blue jeans, white sneakers, black handbag and black sunglasses')
            field.blur()
            shot('list')
            button('Review list').tap()
            expect(button('Add 5 items')).to_be_enabled()
            shot('review')
            with page.expect_response(lambda r: r.request.method=='PUT' and r.url.endswith('/api/state')):
                button('Add 5 items').tap()
            assert {item['template'] for item in state['items']} == {'knit','jeans','sneakers','blackbag','glasses'}
            page.reload()
            button('Wardrobe').tap()
            expect(button('Red sweater')).to_be_visible()
            shot('closet')
            button('Shopping').tap()
            with page.expect_file_chooser() as picker:
                button('Upload photo').tap()
            with page.expect_response(lambda r: r.url.endswith('/api/analyze'), timeout=120000) as reply:
                picker.value.set_files(PUBLIC / 'about/in-the-shop.webp')
            assert reply.value.ok
            expect(button('View checked photo')).to_be_visible(timeout=30000)
            expect(page.get_by_text('You have a similar knit.',exact=True).last).to_be_visible()
            shot('answer')
            button('See Everyday outfit').tap()
            expect(button('Owned alternative')).to_be_visible()
            shot('find')
            button('Owned alternative').tap()
            expect(button('Save outfit')).to_be_visible()
            shot('owned')
            button('Share outfit image').tap()
            expect(button('Download PNG')).to_be_enabled(timeout=30000)
            shot('share')
        except Exception:
            print(page.locator('body').inner_text()[-800:], errors)
            raise
        finally:
            browser.close()


def render(screens, destination):
    def url(file, mime):
        return f'data:{mime};base64,' + base64.b64encode(file.read_bytes()).decode()

    html = (HERE / 'tour.html').read_text()
    for font in ['DMSans_400Regular', 'DMSans_600SemiBold', 'Lora_400Regular']:
        html = html.replace(f'../public/fonts/{font}.woff2', url(PUBLIC / f'fonts/{font}.woff2', 'font/woff2'))
    html = html.replace('../public/askcloset.svg', url(PUBLIC / 'askcloset.svg', 'image/svg+xml'))
    for step in STEPS:
        html = html.replace(f'tour/{step}.png', url(screens / f'{step}.png', 'image/png'))
    # Include the license notices when packaging the embedded fonts.
    for family in ['dm-sans','lora']:
        notice = (PUBLIC / f'fonts/OFL-{family}.txt').read_text()
        html = html.replace('</body>', f'<script type="text/plain" id="license-{family}">{notice}</script>\n</body>')
    destination.write_text(html)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('screens', type=Path)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--origin', help='Capture a new walkthrough using this local build')
    parser.add_argument('--browser', default=shutil.which('chromium'))
    args = parser.parse_args()
    if args.origin:
        capture(args.origin, args.screens, args.browser)
    if args.output:
        render(args.screens, args.output)
