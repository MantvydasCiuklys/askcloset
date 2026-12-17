"""Run with .venv/bin/python tests/extraction_test.py after the vision setup."""
import base64
import io
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

import numpy as np
from PIL import Image, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'vision'))
import predict
import scan


def frame(image, fmt='PNG'):
    stream = io.BytesIO()
    image.save(stream, fmt, quality=84)
    stream.seek(0)
    return stream


def place(canvas, name, x, y, size, angle=0, shadow=False):
    with Image.open(ROOT / f'assets/{name}.webp') as source:
        item = ImageOps.contain(source, (size, size)).rotate(angle, Image.Resampling.BICUBIC,
                                                             expand=True)
    left, top = x - item.width // 2, y - item.height // 2
    if shadow:
        mask = Image.new('L', canvas.size)
        mask.paste(item.getchannel('A'), (left + 12, top + 10))
        canvas.paste((50, 39, 26, 255), mask=mask.filter(ImageFilter.GaussianBlur(12)).point(
            lambda a: a * .18))
    canvas.alpha_composite(item, (left, top))


def flat_lay(texture):
    height, width = 950, 1300
    y, x = np.indices((height, width), dtype='float32')
    x, y = x / width, y / height
    light = 8 * x - 12 * y
    if texture:
        color = (218, 215, 200)
        noise = np.random.default_rng(42).normal(size=x.shape)
        light += (-12 * np.cos(x * 115 + 2 * np.sin(5 * y)) + 18 * np.sin(x * 152) *
                  np.cos(y * 36) + 17 * noise + 24 * np.sin(4 * x - 1) * np.cos(8 * y))
    else:
        color = (222, 217, 208)
        light += -133 * np.exp(-((x - .51) ** 2 + (y - .8) ** 2) * 6) + 32 * np.sin(8 * x)
    pixels = np.clip(np.array(color) + light[:, :, None], 0, 255)
    image = Image.fromarray(pixels.astype('uint8')).convert('RGBA')
    for garment in (('items/shirt', 272, 240, 445, -5), ('items/jeans', 682, 460, 858, 2),
                    ('items/knit', 1063, 231, 398, 4), ('items/sneakers', 265, 706, 394, 5),
                    ('items/blackbag', 1065, 704, 398, -4)):
        place(image, *garment, shadow=True)
    return frame(image.convert('RGB'), 'JPEG')


def photo(piece):
    return np.asarray(Image.open(io.BytesIO(base64.b64decode(piece['photo']))))


class ExtractionTest(unittest.TestCase):
    def test_warm_browns_and_olives(self):
        # Keep the garment type fixed to isolate color from shape and texture.
        with np.load(predict.ROOT / 'labels.npz') as labels:
            bag = labels['kind'][list(predict.kind).index('handbag')]
        samples = [((120, 94, 71), 'Brown'), ((135, 107, 89), 'Brown'),
                   ((112, 112, 90), 'Olive'), ((69, 63, 34), 'Olive'),
                   ((95, 95, 94), 'Charcoal'), ((173, 143, 110), 'Beige')]
        with patch.object(predict, 'visual_features', return_value=bag):
            for rgb, expected in samples:
                with self.subTest(color=rgb):
                    image = Image.new('RGBA', (96, 96), rgb)
                    self.assertEqual(predict.describe(image, None)['color'], expected)

    def test_texture_and_uneven_lighting(self):
        for texture in (True, False):
            with self.subTest(texture=texture):
                pieces = [row['piece'] for row in scan.scan(flat_lay(texture))]
                self.assertCountEqual([p['category'] for p in pieces],
                                      ['Tops', 'Bottoms', 'Tops', 'Shoes', 'Bags'])
                # The strap should be intact with a transparent hole.
                bag = photo(next(p for p in pieces if p['category'] == 'Bags'))
                self.assertGreater(bag.shape[0], bag.shape[1])
                self.assertEqual(bag[bag.shape[0] // 4, bag.shape[1] // 2, 3], 0)

    def test_overlapping_crops_preserve_only_their_own_garment(self):
        scene = Image.new('RGBA', (800, 640))
        place(scene, 'items/knit', 290, 282, 400, 35)
        place(scene, 'items/blackbag', 442, 490, 300)
        sweater, bag = scan.scan(frame(scene))
        self.assertGreater(sweater['bounds']['bottom'], bag['bounds']['top'])
        self.assertEqual(bag['piece']['name'], 'Black handbag')
        data = photo(bag['piece'])
        self.assertFalse(np.any((data[:, :, 0] > 80) & (data[:, :, 1] < 40)))
        self.assertFalse(data[data[:, :, 3] == 0].any())

    def test_nearby_matching_shoes_form_one_item(self):
        scene = Image.new('RGBA', (1300, 950), (212, 216, 203))
        place(scene, 'items/knit', 306, 454, 545, -10)
        place(scene, 'shoe-left', 933, 330, 454)
        place(scene, 'shoe-right', 933, 618, 454, 180)
        sweater, shoes = scan.scan(frame(scene.convert('RGB'), 'JPEG'))
        self.assertEqual(sweater['piece']['category'], 'Tops')
        self.assertEqual(shoes['piece']['name'], 'Burgundy sneakers')
        self.assertLess(shoes['bounds']['top'], 330 / 950)
        self.assertGreater(shoes['bounds']['bottom'], 618 / 950)
        self.assertEqual(len(list(scan.components(photo(shoes['piece'])[:, :, 3] > 127))), 2)

    def test_dissimilar_or_distant_shoes_stay_separate(self):
        props = dict(category='Shoes', name='Black boots', visual=[1, 0])
        one = scan.Detection((0, 0, 60, 100), Image.new('RGBA', (60, 100)), props)
        far = one._replace(bounds=(190, 0, 250, 100))
        other = one._replace(bounds=(80, 0, 140, 100), piece=dict(props, visual=[0, 1]))
        for item in (far, other):
            self.assertIsNone(scan.shoe_pair(one, item, None))

    def test_sparse_transparency_does_not_skip_segmentation(self):
        image = Image.new('RGBA', (320, 320), 'white')
        image.putpixel((150, 150), (255, 0, 0, 0))
        segmenter = Mock()
        mask = np.zeros((320, 320), dtype='float32')
        mask[40:280, 40:280] = 1
        segmenter.run.return_value = [mask]
        clean = predict.cutout(image, segmenter)
        segmenter.run.assert_called_once()
        self.assertEqual(clean.getchannel('A').getbbox(), (40, 40, 280, 280))
        self.assertEqual(clean.getpixel((150, 150))[3], 0)

    def test_failed_matte_cannot_silently_save_a_whole_photo(self):
        image = Image.new('RGBA', (500, 500), 'white')
        place(image, 'items/knit', 250, 250, 410)
        with patch.object(predict, 'cutout', return_value=image):
            with self.assertRaisesRegex(ValueError, 'No clear garment'):
                predict.analyze(frame(image))


if __name__ == '__main__':
    unittest.main()
