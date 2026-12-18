"""Repack the full Expo typefaces losslessly for web. Requires fonttools[woff]."""

from pathlib import Path

from fontTools.ttLib import TTFont


root = Path(__file__).resolve().parents[1]
output = root / 'public' / 'fonts'
output.mkdir(exist_ok=True, parents=True)
for family, prefix, styles in (
    ('dm-sans', 'DMSans', ('400Regular', '500Medium', '600SemiBold', '700Bold')),
    ('lora', 'Lora', ('400Regular', '400Regular_Italic')),
):
    source = root / 'node_modules' / '@expo-google-fonts' / family
    license_text = (source / 'LICENSE_FONT').read_text(encoding='utf-8')
    (output / f'OFL-{family}.txt').write_text(
        '\n'.join(line.rstrip() for line in license_text.splitlines()).strip() + '\n',
        encoding='utf-8',
    )
    for style in styles:
        name = f'{prefix}_{style}'
        font = TTFont(source / style / f'{name}.ttf', recalcTimestamp=False)
        font.flavor = 'woff2'
        path = output / f'{name}.woff2'
        font.save(path)
        # Preserve every language and the exact advances used to lay out the native app.
        web = TTFont(path)
        assert web.getBestCmap() == font.getBestCmap()
        assert web['hmtx'].metrics == font['hmtx'].metrics
