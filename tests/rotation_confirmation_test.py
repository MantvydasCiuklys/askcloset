"""Check rotated products through the same local auto-detection path as shopping."""
import io
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'vision'))
import appearance
import predict
import worn


def rotated_product(name, turns, quality=84):
    # A JPEG on a neutral surface does not have the original product alpha.
    with Image.open(ROOT / f'assets/{name}.webp') as source:
        item = ImageOps.contain(source.convert('RGBA'), (615, 650)).rotate(90 * turns, expand=True)
    frame = Image.new('RGB', (800, 850), (235, 232, 225))
    frame.paste(item, (400 - item.width // 2, 425 - item.height // 2), item)
    output = io.BytesIO()
    frame.save(output, 'JPEG', quality=quality)
    output.seek(0)
    return output


class RotationConfirmationTest(unittest.TestCase):
    def test_half_turn_needs_an_independent_upright_confirmation(self):
        tentative, upright, inverted, unclear = np.eye(4)
        weights = np.zeros((4, 5))
        weights[2, 0] = np.log(9)  # 75% for the half-turn, below the automatic threshold.
        weights[0, 1] = weights[2, 2] = 9
        scene = np.zeros(1)
        check = Mock()

        def turn(features):
            return appearance._orientation(features, scene, weights, np.zeros(4), half_turn=check)

        self.assertIsNone(turn(upright))
        self.assertIsNone(turn(unclear))
        self.assertEqual(turn(inverted), 2)
        check.assert_not_called()
        for verification in (None, (inverted, scene), (unclear, scene)):
            check.return_value = verification
            self.assertIsNone(turn(tentative))
        check.return_value = (upright, scene)
        self.assertEqual(turn(tentative), 2)

    def test_inverted_dress_jpeg_keeps_the_original_cutout_and_signatures(self):
        with patch.object(predict, 'appearance', wraps=predict.appearance) as describe:
            piece = worn.auto_detect(rotated_product('items/dress', 2))
        self.assertEqual(piece['name'], 'Black dress')
        self.assertEqual(piece['category'], 'Dresses')
        self.assertEqual(piece['upright'], 2)
        self.assertNotIn('tagSuggestion', piece)
        original = describe.call_args.args[0]
        self.assertEqual(piece['photo'], predict.encode_cutout(original))
        reference = predict.describe(original, predict.session('vision.onnx'))
        for field in ('visual', 'appearance'):
            self.assertEqual(piece[field], reference[field])

    def test_recompression_can_change_the_runner_up_without_changing_the_dress(self):
        for quality in (74, 90):
            with self.subTest(quality=quality):
                piece = worn.auto_detect(rotated_product('items/dress', 2, quality))
                self.assertEqual((piece['name'], piece.get('upright')), ('Black dress', 2))

    def test_uncertain_or_disagreeing_labels_cannot_override_a_shoe(self):
        names = list(predict.kind)
        # Orthogonal labels let each model's scores vary independently.
        basis = np.eye(len(names) + 1, dtype='float32')
        votes = dict(zip(names, basis))
        terms = dict(kind=basis[:-1], style=basis[:1], fabric=basis[:1],
                     color=basis[:len(predict.palette)], background=basis[-1:])
        ambiguous = .501 * votes['boots'] + .499 * votes['skirt']
        close = .501 * votes['dress'] + .499 * votes['skirt']

        def verify(image, *args, check_half, **kwargs):
            checked = check_half(image.transpose(Image.Transpose.ROTATE_180))
            return {} if checked is None else {'upright': 2}

        image = Image.new('RGBA', (64, 128), '#232323')
        for reason, general, fashion, calls in (
                ('disagreement', votes['T-shirt'], votes['dress'], 2),
                ('close call', votes['dress'], close, 2),
                ('non-clothing', votes['boots'], votes['dress'], 1),
                ('background', .6 * votes['dress'] + .8 * basis[-1], votes['dress'], 1),
                ('weak general', .2 * votes['dress'], votes['dress'], 1)):
            with (self.subTest(reason=reason), patch.object(predict, 'vocabulary', return_value=terms),
                  patch.object(predict, 'visual_features', side_effect=[votes['boots'], general]),
                  patch.object(predict, 'fashion_features', side_effect=[ambiguous, fashion]) as model,
                  patch.object(predict, 'appearance', side_effect=verify) as check):
                result = predict.describe(image, None, suggest_turn=True)
                check.assert_called_once()
                self.assertEqual(model.call_count, calls)
                self.assertEqual(result['category'], 'Shoes')
                self.assertNotIn('upright', result)

    def test_an_actual_pair_of_boots_is_not_relabelled(self):
        piece = worn.auto_detect(rotated_product('shopping/boots', 2))
        self.assertEqual(piece['name'], 'Black boots')
        self.assertNotIn('upright', piece)

    def test_products_that_resemble_limbs_are_not_mistaken_for_a_person(self):
        for name, turns, quality, expected in [('items/heels', 1, 84, 'Beige heels'),
                                               ('items/trench', 2, 84, 'Beige trench coat'),
                                               ('items/trench', 2, 88, 'Beige trench coat')]:
            with self.subTest(name=name, quality=quality):
                self.assertEqual(worn.auto_detect(rotated_product(name, turns, quality)).get('name'), expected)

    def test_body_confidence_and_independent_crops_preserve_real_outfits(self):
        image = Image.new('RGBA', (384, 384), '#a68563')
        labels = np.zeros((96, 96), dtype=int)
        labels[20:45, 22:74] = 4
        labels[45:84, 37:59] = 6
        labels[26:42, 5:21] = 14
        scores = np.eye(18, dtype='float32')[labels].transpose(2, 0, 1)

        def detect(strength, first, automatic=True):
            pieces = [dict(name='Top', color='Tan', category=first),
                      dict(name='Bag', color='Tan', category='Bags')]
            with (patch.object(worn, 'parse', return_value=scores * strength),
                  patch.object(worn, '_scene', return_value=None),
                  patch.object(worn, 'session'), patch.object(worn, 'describe', side_effect=pieces)):
                return worn.extract(image, automatic=automatic)

        self.assertEqual(detect(1, 'Bags'), [])
        # One agreeing garment, confident body evidence, or the user's
        # explicit outfit choice each preserves the existing cutout path.
        for items in (detect(1, 'Tops'), detect(6, 'Bags'), detect(1, 'Bags', False)):
            self.assertEqual([row['piece']['category'] for row in items], ['Tops', 'Bottoms'])
            self.assertTrue(all('image' not in row for row in items))


if __name__ == '__main__':
    unittest.main()
