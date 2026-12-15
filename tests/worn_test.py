"""Garment masks and automatic routing. No photographs of people are stored here."""
import base64
import io
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'vision'))
import worn


def logits(labels):
    return np.eye(18, dtype=np.float32)[labels].transpose(2, 0, 1) * 8


class WornTest(unittest.TestCase):
    def setUp(self):
        self.photo = Image.new('RGBA', (384, 384), (150, 100, 70, 255))
        self.labels = np.zeros((96, 96), dtype=int)
        self.labels[7:20, 42:54] = 11  # face
        self.labels[19:45, 22:74] = 4  # top
        self.labels[25:36, 36:41] = 14  # arm crosses the top
        self.labels[45:84, 37:59] = 6  # pants
        self.labels[84:90, 29:44] = 9  # left shoe
        self.labels[84:90, 52:67] = 10  # right shoe
        self.labels[53:64, 15:23] = 9  # handheld object mistaken for a shoe
        self.labels[85:87, 2:5] = 10  # detached noise near the ground

    def test_mask_excludes_body_and_cleans_hidden_pixels(self):
        def guess(*_):
            return dict(name='Tan bag', color='Tan', category='Bags',
                        style='Casual', material='Leather', tagSuggestion={}, buttonFront=True)

        with (patch.object(worn, 'parse', return_value=logits(self.labels)),
              patch.object(worn, 'session'), patch.object(worn, 'describe', side_effect=guess)):
            pieces = worn.extract(self.photo)
        self.assertEqual([r['piece']['category'] for r in pieces], ['Tops', 'Bottoms', 'Shoes'])
        for record in pieces:
            self.assertNotIn('image', record)
            self.assertNotIn('tagSuggestion', record['piece'])
            self.assertNotIn('buttonFront', record['piece'])
        top, _, shoes = pieces
        image = Image.open(io.BytesIO(base64.b64decode(top['piece']['photo'])))
        left = round(384 * top['bounds']['left'])
        upper = round(384 * top['bounds']['top'])
        self.assertEqual(image.getpixel((38*4 - left, 30*4 - upper)), (0, 0, 0, 0))
        self.assertEqual(image.getpixel((45*4 - left, 30*4 - upper)), (150, 100, 70, 255))
        # Both shoes form one item. Neither the object in hand nor the
        # detached patch should inflate the box around them.
        self.assertGreater(shoes['bounds']['top'], .85)
        self.assertAlmostEqual(shoes['bounds']['left'], 29/96, delta=.01)
        self.assertAlmostEqual(shoes['bounds']['right'], 67/96, delta=.01)

    def test_no_garments_on_person_never_falls_back_to_whole_subject(self):
        labels = np.zeros_like(self.labels)
        labels[10:55, 24:72] = 11
        with (patch.object(worn, 'read_photo', return_value=self.photo),
              patch.object(worn, 'parse', return_value=logits(labels)),
              patch.object(worn, 'analyze') as single):
            self.assertEqual(worn.auto_detect(io.BytesIO()), {'outfit': []})
            single.assert_not_called()

    def test_small_subject_bounds_stay_relative_to_full_frame(self):
        small = np.zeros_like(self.labels)
        small[5:91, 60:85] = self.labels[5:91, 10:85:3]
        small[3:7, 69:77] = 2  # hair
        with (patch.object(worn, 'parse', side_effect=[logits(small), logits(self.labels)]),
              patch.object(worn, 'session'), patch.object(worn, 'describe',
              side_effect=lambda *_: dict(name='Top', color='Red', category='Tops'))):
            result = worn.extract(self.photo)
        self.assertEqual(len(result), 3)
        for record in result:
            self.assertGreater(record['bounds']['left'], .55)
            self.assertLess(record['bounds']['right'], .95)

    def test_nested_graphics_are_not_a_second_garment(self):
        with open(ROOT / 'assets/brand/icon.png', 'rb') as file:
            with self.assertRaises(ValueError):
                worn.auto_detect(file)

    def test_auto_routes_flat_lay_and_single_product(self):
        with open(ROOT / 'assets/scan-example.jpg', 'rb') as file:
            group = worn.auto_detect(file)['outfit']
        self.assertEqual(len(group), 5)
        self.assertTrue(all('image' not in row for row in group))
        with open(ROOT / 'assets/items/tee.webp', 'rb') as file:
            self.assertEqual(worn.auto_detect(file)['name'], 'White T-shirt')


if __name__ == '__main__':
    unittest.main()
