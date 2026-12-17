"""Verify automatic shopping and wardrobe imports with local fixtures."""
import base64
import io
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'vision'))
import appearance
import predict
import scan
import worn
from extraction_test import flat_lay, frame, place


class PhotoImportTest(unittest.TestCase):
    def test_transparent_board_is_split_without_losing_the_original_alignment(self):
        board = Image.new('RGBA', (900, 600))
        place(board, 'items/knit', 180, 300, 290)
        place(board, 'items/jeans', 450, 300, 510)
        place(board, 'shopping/boots', 720, 300, 290)
        result = worn.auto_detect(frame(board))
        pieces = result['outfit']
        self.assertEqual([r['piece']['name'] for r in pieces], [
            'Red sweater', 'Blue jeans', 'Black boots'])
        for entry, x in zip(pieces, (180, 450, 720)):
            self.assertLess(entry['bounds']['left'], x / board.width)
            self.assertGreater(entry['bounds']['right'], x / board.width)
            self.assertNotIn('image', entry)
            self.assertNotIn('reviewCrop', entry)

    def test_automatic_flat_lay_with_a_textured_border(self):
        pieces = worn.auto_detect(flat_lay(True))['outfit']
        self.assertCountEqual([row['piece']['category'] for row in pieces], [
            'Tops', 'Bottoms', 'Tops', 'Shoes', 'Bags'])
        # A low-contrast heel can be absent in the first foreground map.
        shoes = next(row for row in pieces if row['piece']['category'] == 'Shoes')
        self.assertLess(shoes['bounds']['top'], .62)
        self.assertGreater(shoes['bounds']['bottom'], .86)

    def test_a_store_screenshot_keeps_both_shoes_without_the_controls(self):
        screen = Image.new('RGBA', (650, 1170), 'white')
        draw = ImageDraw.Draw(screen)
        draw.rectangle((0, 109, 649, 835), fill='#eaebec')
        draw.rectangle((25, 980, 626, 1065), fill='#141c21')
        draw.ellipse((25, 25, 85, 85), fill='#141c21')
        draw.ellipse((570, 25, 630, 85), fill='#141c21')
        draw.text((325, 55), 'Shop online', anchor='mm', fill='black', font_size=28)
        draw.text((25, 850), 'Fashion collection', fill='black', font_size=26)
        draw.text((25, 897), '€29.99', fill='black', font_size=24)
        draw.text((325, 1025), 'Add to cart', anchor='mm', fill='white', font_size=32)
        truth = Image.new('RGBA', screen.size)
        place(truth, 'items/burgundy', 325, 470, 650)
        screen.alpha_composite(truth)
        with patch.object(worn, 'analyze', wraps=worn.analyze) as full:
            piece = worn.auto_detect(frame(screen.convert('RGB'), 'JPEG'))
        self.assertEqual(piece['name'], 'Burgundy sneakers')
        full.assert_not_called()
        area = piece['isolation']
        self.assertGreater(area['top'], .09)
        self.assertLess(area['bottom'], .71)
        alpha = Image.open(io.BytesIO(base64.b64decode(piece['photo']))).getchannel('A')
        restored = Image.new('L', screen.size)
        box = tuple(round(area[key] * side) for key, side in zip(
            ('left', 'top', 'right', 'bottom'), screen.size * 2))
        restored.paste(alpha.resize((box[2] - box[0], box[3] - box[1])), box)
        target = np.asarray(truth.getchannel('A')) > 127
        mask = np.asarray(restored) > 127
        self.assertGreater((target & mask).sum() / (target | mask).sum(), .975)

    def test_transparency_does_not_skip_the_person_check(self):
        image = Image.new('RGBA', (256, 256))
        place(image, 'items/tee', 128, 128, 180)
        logits = np.zeros((18, 96, 96), dtype='float32')
        logits[11, 12:45, 28:68] = 9
        with (patch.object(worn, 'parse', return_value=logits),
              patch.object(worn, 'scan_pieces') as flat):
            self.assertEqual(worn.auto_detect(frame(image)), {'outfit': []})
            flat.assert_not_called()

    def test_open_gap_is_preserved_and_interior_print_uses_the_model(self):
        # The coarse neural mask bridges the narrow gap between trousers.
        crop = Image.new('RGBA', (160, 240), 'white')
        region = Image.new('L', crop.size)
        ImageDraw.Draw(region).rectangle((26, 22, 133, 217), fill=255)
        crop.paste('#202122', mask=region)
        draw = ImageDraw.Draw(crop)
        draw.rectangle((77, 116, 82, 217), fill='white')
        alpha = scan.contrast_matte(crop, region)
        self.assertIsNotNone(alpha)
        self.assertEqual(alpha.getpixel((79, 163)), 0)
        self.assertEqual(alpha.getpixel((91, 163)), 255)
        draw.rectangle((55, 60, 67, 75), fill='white')
        self.assertIsNone(scan.contrast_matte(crop, region))

    def test_plain_product_reuses_the_existing_clothing_outline(self):
        photo = Image.new('RGBA', (384, 384), 'white')
        ImageDraw.Draw(photo).rectangle((76, 80, 307, 303), fill='#292525')
        logits = np.zeros((18, 96, 96), dtype='float32')
        logits[4, 20:76, 19:77] = 9
        with patch.object(worn, 'cutout') as refine:
            clean = worn.product_cutout(photo, logits)
            refine.assert_not_called()
            self.assertEqual(clean.getchannel('A').getbbox(), (76, 80, 308, 304))
            self.assertEqual(photo.getchannel('A').getextrema(), (255, 255))
            # An ambiguous model-predicted body region vetoes this shortcut.
            logits[11, 10:11, 30:31] = 9
            worn.product_cutout(photo, logits)
            refine.assert_called_once()

    def test_only_ambiguous_sideways_photos_get_a_second_orientation_check(self):
        sides, upright, inverted, uncertain = np.eye(4)
        scene = np.zeros(1)
        weights = np.zeros((4, 5))
        weights[1, 0] = weights[3, 0] = 9
        weights[0, 1] = weights[2, 2] = 9
        check = Mock()

        def turn(features):
            return appearance._orientation(features, scene, weights, np.zeros(4), check)

        self.assertIsNone(turn(upright))
        self.assertIsNone(turn(uncertain))
        self.assertEqual(turn(inverted), 2)
        check.assert_not_called()
        for rotated, expected in ((upright, 1), (inverted, 3), (uncertain, None)):
            check.return_value = (rotated, scene)
            self.assertEqual(turn(sides), expected)
        self.assertEqual(check.call_count, 3)

    def test_sideways_shirt_suggests_the_right_turn_without_changing_the_photo(self):
        shirt = predict.read_photo(ROOT / 'assets/items/shirt.webp', 1200)
        sideways = shirt.transpose(Image.Transpose.ROTATE_270)
        before = sideways.tobytes()
        piece = predict.analyze(sideways)
        self.assertEqual(piece['upright'], 3)
        self.assertEqual(piece['name'], 'Light blue striped button-down shirt')
        self.assertEqual(sideways.tobytes(), before)
        saved = Image.open(io.BytesIO(base64.b64decode(piece['photo'])))
        original = sideways.crop(predict.visible_box(sideways))
        self.assertEqual(saved.size, original.size)
        signature = predict.describe(original, predict.session('vision.onnx'))
        self.assertEqual(piece['appearance'], signature['appearance'])
        self.assertEqual(piece['visual'], signature['visual'])

    def test_upside_down_dress_is_distinct_from_a_pair_of_boots(self):
        dress = predict.read_photo(ROOT / 'assets/items/dress.webp', 1200)
        detected = predict.analyze(dress.transpose(Image.Transpose.ROTATE_180))
        self.assertEqual(detected['upright'], 2)
        self.assertEqual(detected['name'], 'Black dress')
        boots = predict.analyze(ROOT / 'assets/shopping/boots.webp')
        self.assertEqual(boots['name'], 'Black boots')
        self.assertNotIn('upright', boots)

    def test_cropped_product_maps_to_original_and_detects_a_clipped_edge(self):
        image = Image.new('RGBA', (800, 1000), 'white')
        crop = Image.new('RGBA', (200, 300))
        ImageDraw.Draw(crop).rectangle((20, 0, 179, 259), fill='red')
        candidate = scan.Detection((100, 100, 500, 700), crop, {'name': 'Red sweater'})
        self.assertEqual(scan.original_placement(candidate, image),
                         dict(left=.175, top=.1, right=.575, bottom=.62))
        self.assertTrue(scan.review(candidate, image, cutout_only=True)['reviewCrop'])
        # An original cropped tightly at the source should not be flagged.
        source = candidate._replace(bounds=(100, 0, 500, 600))
        self.assertNotIn('reviewCrop', scan.review(source, image, cutout_only=True))

    def test_apply_rotation_before_discarding_metadata_and_hidden_pixels(self):
        sample = Image.new('RGBA', (160, 200), (18, 24, 64, 0))
        ImageDraw.Draw(sample).rectangle((10, 5, 85, 125), fill='red')
        metadata = Image.Exif()
        metadata[0x112] = 6  # Rotate 90 degrees clockwise.
        metadata[0x10e] = 'private description'
        file = io.BytesIO()
        sample.save(file, 'PNG', exif=metadata, icc_profile=b'private profile')
        photo = predict.read_photo(file, 1200)
        self.assertEqual(photo.size, (200, 160))
        self.assertEqual(photo.getpixel((180, 20)), (255, 0, 0, 255))
        item = scan.Detection((0, 0, 200, 160), photo, None)
        review = scan.review(item, photo)['image'].split(',')[1]
        for encoded in (review, predict.encode_cutout(photo)):
            result = Image.open(io.BytesIO(base64.b64decode(encoded)))
            self.assertNotIn('exif', result.info)
            self.assertNotIn('icc_profile', result.info)
            self.assertEqual(result.getpixel((12, 12)), (0, 0, 0, 0))


if __name__ == '__main__':
    unittest.main()
