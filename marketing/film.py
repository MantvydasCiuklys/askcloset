"""Render the silent portrait demo with local screenshots, Chromium and FFmpeg."""
import argparse
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

SOURCE = Path(__file__).resolve().parent
FPS = 30


def render(browser, screens, output, proof):
    page = browser.new_page(viewport={'width': 1080, 'height': 1920},
                            device_scale_factor=1/3 if proof else 1)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))

    def local(route):
        u = urlsplit(route.request.url)
        relative = u.path.lstrip('/')
        root, child = SOURCE.parent, relative
        if relative.startswith('marketing/screens/'):
            root, child = screens, Path(relative).name
        path = (root / child).resolve()
        if u.hostname == 'campaign.local' and path.is_relative_to(root) and path.is_file():
            return route.fulfill(path=path)
        errors.append(relative)
        route.abort()

    page.route('**/*', local)
    page.goto('http://campaign.local/marketing/film.html')
    page.evaluate('document.fonts.ready')
    page.evaluate('Promise.all([...document.images].map(i => i.decode()))')
    assert not errors, errors
    markers = page.evaluate('window.markers')
    duration = page.evaluate('window.duration')
    if proof:
        output.mkdir(exist_ok=True, parents=True)
        for index, t in enumerate(markers):
            page.evaluate('t=>window.seek(t)', t)
            page.screenshot(path=output / f'{index+1}.png')
        for index, end in enumerate(page.evaluate('scenes.filter(s=>s.querySelector(".touch")).map(s=>s.end)')):
            page.evaluate('t=>window.seek(t)', end - .36)
            page.screenshot(path=output / ('tap.png' if not index else f'tap-{index+1}.png'))
    else:
        args = [
            'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-threads', '2', '-f', 'image2pipe',
            '-framerate', str(FPS), '-vcodec', 'png', '-i', 'pipe:0', '-an',
            '-vf', 'scale=out_color_matrix=bt709,format=yuv420p', '-colorspace', 'bt709',
            '-color_trc', 'bt709', '-color_primaries', 'bt709', '-c:v', 'libx264', '-crf', '17',
            '-threads', '2', '-preset', 'medium', '-movflags', '+faststart', str(output),
        ]
        with subprocess.Popen(args, stdin=subprocess.PIPE) as encoder:
            previous, screenshot = None, None
            for frame in range(round(duration * FPS)):
                if frame % FPS == 0:
                    print(frame // FPS, '/', duration, flush=True)
                # All motion is scripted. Hold a lossless frame between identical
                # layouts while still delivering every frame at the original rate.
                current = page.evaluate('t=>{window.seek(t); return document.body.innerHTML}', frame / FPS)
                if current != previous:
                    previous, screenshot = current, page.screenshot()
                encoder.stdin.write(screenshot)
            encoder.stdin.close()
            if encoder.wait() != 0:
                raise RuntimeError('Video encoding failed')
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('screens', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--proof', action='store_true', help='Export one small PNG per scene instead')
    parser.add_argument('--browser', default=shutil.which('chromium'))
    args = parser.parse_args()
    with sync_playwright() as pw:
        engine = pw.chromium.launch(executable_path=args.browser)
        render(engine, args.screens.resolve(), args.output, args.proof)
        engine.close()
