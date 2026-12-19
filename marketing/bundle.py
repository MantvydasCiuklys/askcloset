"""Build the offline campaign viewer from the panel exports and film."""
import argparse
import json
from pathlib import Path
import shutil
import zipfile

SOURCE = Path(__file__).resolve().parent
SCREENS = 'start waiting cutout answer idea wear'.split()


def captions():
    text = (SOURCE / 'Captions.md').read_text(encoding='utf-8')

    def section(name):
        return text.split('## ' + name + '\n', 1)[1].split('\n## ', 1)[0].strip()

    descriptions = [s.split('** ', 1)[1] for s in section('Image descriptions').splitlines()
                    if s.startswith('- **')]
    if len(descriptions) != 5:
        raise ValueError('Include four panel descriptions and the link description.')
    film, summary = section('Shopping film').split('**Video description**')
    return {
        'Carousel': section('Carousel'),
        'Stories': section('Second angle'),
        'Film': film.split('\n\n', 1)[1].strip(),
        'Link': section('Short caption'),
        'images': descriptions,
        'description': summary.strip().split('\n\n', 1)[0].replace('- ', ''),
    }


def assemble(output, screens, brand=False, cards=None):
    source = output / 'Source'
    parts = []
    for folder in ('Carousel', 'Stories'):
        for name in ('01-find', '02-compare', '03-style', '04-wear'):
            parts.append(output / folder / (name + '.jpg'))
    parts.extend([output / 'share.jpg', output / 'AskCloset-shopping.mp4'])
    for path in parts:
        if not path.is_file() or not path.stat().st_size:
            raise FileNotFoundError(path)

    def include(file, target):
        target.parent.mkdir(exist_ok=True, parents=True)
        if file.resolve() != target.resolve():
            shutil.copyfile(file, target)
        parts.append(target)

    include(SOURCE / 'Captions.md', output / 'Captions.md')
    for screen in SCREENS:
        include(screens / (screen + '.png'), source / 'marketing/screens' / (screen + '.png'))
    files = [
        'public/askcloset.svg', 'public/askcloset512.png', 'public/about/in-the-shop.webp',
        'assets/shopping/cherry.webp', 'public/fonts/*.woff2', 'public/fonts/OFL-*.txt',
        'marketing/README.md', 'marketing/Captions.md', 'marketing/on-the-street.webp',
        'marketing/campaign.html', 'marketing/campaign.css', 'marketing/render.py',
        'marketing/capture_demo.py', 'marketing/bundle.py', 'marketing/film.py',
        'marketing/film.html', 'marketing/film.js', 'marketing/film.css',
        'marketing/kit.html', 'marketing/kit.js', 'marketing/kit.css',
    ]
    files.extend(f'assets/items/{name}.webp' for name in ['jeans', 'knit', 'blackbag', 'sneakers', 'glasses'])
    for pattern in files:
        matches = sorted(SOURCE.parent.glob(pattern))
        if not matches:
            raise FileNotFoundError(pattern)
        for file in matches:
            include(file, source / file.relative_to(SOURCE.parent))

    html = (SOURCE / 'kit.html').read_text(encoding='utf-8')
    if cards:
        for name in ['Should-I-get-it.png', 'Which-look.png', 'From-my-closet.png']:
            include(cards / name, output / 'Cards' / name)
    else:
        start, _, after = html.partition('<!-- START_CARDS -->')
        html = start + after.split('<!-- END_CARDS -->', 1)[1]
    if brand:
        html = html.replace('<!-- BRAND_LINK -->',
                            '<a class="save" href="Brand/AskCloset-brand-kit.zip" download>'
                            'Full brand kit · ZIP <span aria-hidden="true">↓</span></a>')
    body = json.dumps(captions(), ensure_ascii=False).replace('<', r'\u003c')
    index = output / 'index.html'
    index.write_text(html.replace('__CONTENT__', body), encoding='utf-8')
    parts.append(index)
    return parts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='Folder with rendered panels, preview and shopping film')
    parser.add_argument('screens', type=Path, help='The six captured frames used for this film')
    parser.add_argument('--archive', type=Path, help='Also write only the included materials to a ZIP')
    parser.add_argument('--brand', type=Path, help='Optional original AskCloset brand kit ZIP')
    parser.add_argument('--cards', type=Path, help='Optional folder with the three sample outfit cards')
    args = parser.parse_args()
    files = assemble(args.output, args.screens, args.brand, args.cards)
    if args.brand:
        target = args.output / 'Brand' / 'AskCloset-brand-kit.zip'
        target.parent.mkdir(exist_ok=True)
        if args.brand.resolve() != target.resolve():
            shutil.copyfile(args.brand, target)
        files.append(target)
    if args.archive:
        with zipfile.ZipFile(args.archive, mode='w', compression=zipfile.ZIP_DEFLATED) as z:
            for file in files:
                z.write(file, Path('AskCloset') / file.relative_to(args.output))


if __name__ == '__main__':
    main()
