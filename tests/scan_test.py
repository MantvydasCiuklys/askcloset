"""Run with .venv/bin/python tests/scan_test.py and the local recognition models."""
import base64
import io
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps, UnidentifiedImageError

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'vision'))
import predict
import scan

# Each item is positioned independently. Include the lighting gradient, shadows
# and slight sensor noise common to opaque photos captured on a phone.
FAVORITES = [
    ('shirt', 310, 316, 526, 515, -5),
    ('jeans', 904, 532, 493, 941, 4),
    ('sneakers', 320, 821, 443, 307, 7),
    ('knit', 1480, 285, 455, 446, 5),
    ('blackbag', 1463, 763, 410, 404, -6),
]


def scene(count=3, background=(231, 221, 204), placements=FAVORITES):
    width, height = (1780 if count > 3 else 1220), 1088
    yy, xx = np.mgrid[:height, :width]
    noise = np.random.default_rng(42).normal(0, 1.6, (height, width))
    shading = (12 * xx / width) - (15 * yy / height) + noise
    pixels = np.clip(np.array(background) + shading[:, :, None], 0, 255)
    result = Image.fromarray(pixels.astype('uint8')).convert('RGBA')
    for item, x, y, w, h, angle in placements[:count]:
        with Image.open(ROOT / f'assets/items/{item}.webp') as source:
            piece = ImageOps.contain(source, (w, h)).rotate(angle, Image.Resampling.BICUBIC,
                                                             expand=True)
        origin = x - piece.width // 2, y - piece.height // 2
        shadow = Image.new('L', result.size)
        shadow.paste(piece.getchannel('A'), (origin[0] + 8, origin[1] + 10))
        shadow = shadow.filter(ImageFilter.GaussianBlur(10)).point(lambda a: a * .15)
        result.paste((50, 33, 25, 255), mask=shadow)
        result.alpha_composite(piece, origin)
    output = io.BytesIO()
    result.convert('RGB').save(output, 'JPEG', quality=89)
    output.seek(0)
    return output


def png(image):
    output = io.BytesIO()
    image.save(output, 'PNG')
    output.seek(0)
    return output


class ScanTest(unittest.TestCase):
    def test_plain_tee_and_collared_shirt(self):
        expected = ['White T-shirt', 'Light blue striped button-down shirt']
        model = predict.session('vision.onnx')
        for item, name in zip(('tee', 'shirt'), expected):
            photo = ROOT / f'assets/items/{item}.webp'
            self.assertEqual(predict.analyze(photo, model)['name'], name)

        # Also check the shared classifier after segmentation on a JPEG.
        pair = [('tee', 308, 526, 560, 550, -4), ('shirt', 910, 540, 545, 648, 5)]
        results = scan.scan(scene(2, placements=pair))
        self.assertCountEqual([row['piece']['name'] for row in results], expected)

    def test_outerwear_and_dark_colors(self):
        for file, expected in (
            ('shopping/olive', 'Olive handbag'),
            ('shopping/bomber', 'Brown bomber jacket'),
            ('items/utility', 'Olive jacket'),
            ('items/trench', 'Beige trench coat'),
            ('items/blazer', 'Gray blazer'),
            ('items/blackbag', 'Black handbag'),
        ):
            with self.subTest(file=file):
                photo = ROOT / f'assets/{file}.webp'
                self.assertEqual(predict.analyze(photo)['name'], expected)
                # Sending a JPEG with a neutral background should preserve the
                # label after segmentation, resizing and compression.
                with Image.open(photo) as original:
                    garment = ImageOps.contain(original.convert('RGBA'), (640, 695))
                canvas = Image.new('RGB', (800, 850), (235, 232, 225))
                canvas.paste(garment, ((800-garment.width)//2, (850-garment.height)//2), garment)
                frame = io.BytesIO()
                canvas.save(frame, 'JPEG', quality=84)
                frame.seek(0)
                self.assertEqual(predict.analyze(frame)['name'], expected)

    def test_multiple_photo_crops_and_tags(self):
        frame = scene(5)
        with patch.object(scan, 'session', wraps=scan.session) as load:
            results = scan.scan(frame)
            self.assertEqual([call.args[0] for call in load.call_args_list],
                             ['u2netp.onnx', 'vision.onnx'])
        self.assertEqual(len(results), 5)
        self.assertCountEqual([row['piece']['category'] for row in results],
                              ['Tops', 'Bottoms', 'Shoes', 'Tops', 'Bags'])
        self.assertEqual(len({row['image'] for row in results}), 5)
        for result in results:
            box, piece = result['bounds'], result['piece']
            self.assertTrue(all(0 <= value <= 1 for value in box.values()))
            centers = [name for name, x, y, *_ in FAVORITES
                       if box['left'] < x / 1780 < box['right']
                       and box['top'] < y / 1088 < box['bottom']]
            self.assertEqual(len(centers), 1)
            self.assertTrue(all(piece[field] for field in ('name', 'style', 'material', 'color')))
            self.assertEqual(len(piece['visual']), 512)
            with Image.open(io.BytesIO(base64.b64decode(piece['photo']))) as cutout:
                self.assertEqual(cutout.format, 'PNG')
                self.assertLessEqual(max(cutout.size), 560)
                self.assertEqual(cutout.getchannel('A').getextrema(), (0, 255))
            self.assertTrue(result['image'].startswith('data:image/jpeg;base64,'))
            with Image.open(io.BytesIO(base64.b64decode(result['image'].split(',')[1]))) as crop:
                self.assertLessEqual(max(crop.size), 560)

    def test_transparent_single_item(self):
        with (ROOT / 'assets/items/shirt.webp').open('rb') as frame:
            results = scan.scan(frame)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['piece']['category'], 'Tops')
        self.assertTrue(results[0]['image'].startswith('data:image/png;base64,'))

    def test_one_unknown_object_can_be_corrected_without_losing_the_rest(self):
        frame = Image.open(scene(1)).convert('RGBA')
        ImageDraw.Draw(frame).rectangle((660, 150, 1080, 575), fill='red')
        results = scan.scan(png(frame))
        self.assertEqual(len(results), 2)
        self.assertEqual(results[0]['piece']['category'], 'Tops')
        self.assertIsNone(results[1]['piece'])
        self.assertTrue(results[1]['image'].startswith('data:image/jpeg;base64,'))

    def test_blank_or_invalid(self):
        self.assertEqual(scan.scan(scene(0)), [])
        self.assertEqual(scan.scan(png(Image.new('RGBA', (300, 400)))), [])
        self.assertEqual(scan.scan(png(Image.new('RGB', (400, 300), 'white'))), [])
        with self.assertRaises(UnidentifiedImageError):
            scan.scan(io.BytesIO(b'invalid image'))

    def test_processing_limit(self):
        # Limit the number of per-item model calls before extracting cutouts.
        image = Image.new('RGBA', (800, 400))
        draw = ImageDraw.Draw(image)
        for x in range(40, 800, 200):
            for y in range(40, 400, 200):
                draw.rectangle((x, y, x + 120, y + 120), fill='red')
        self.assertEqual(len(list(scan.regions(image, None))), 6)


if __name__ == '__main__':
    unittest.main()
