"""Telling people from products, and how the clothing parser uses that answer."""
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'vision'))
import person
import worn


def cues(difference):
    return np.zeros(3), .2 + difference, .2


def model(labels):
    """A parser that returns these labels at the size of its input."""
    scores = np.eye(18, dtype='float32')[labels].transpose(2, 0, 1) * 8
    enlarged = scores.repeat(worn.CELL, axis=1).repeat(worn.CELL, axis=2)
    return Mock(run=Mock(return_value=[enlarged[None]]))


class PersonTest(unittest.TestCase):
    def answer(self, score, box=(300, 200, 200, 300), difference=0., chosen=False):
        photo = Image.new('RGB', (600, 400), '#a68563')
        with (patch.object(person, '_detect', return_value=(score, box)),
              patch.object(person, 'scene', return_value=cues(difference)) as scene):
            return person.shows_person(photo, chosen), scene

    def test_a_clear_person_needs_no_second_opinion(self):
        shown, scene = self.answer(.99, difference=-.05)
        self.assertTrue(shown)
        scene.assert_not_called()

    def test_a_likely_person_is_checked_in_the_detected_area_only(self):
        for difference, expected in ((.01, True), (-.03, False)):
            with self.subTest(difference=difference):
                shown, scene = self.answer(.8, difference=difference)
                self.assertEqual(shown, expected)
                area = scene.call_args_list[0].args[0]
                self.assertEqual(area.size, (233, 349))

    def test_a_weak_detection_is_not_a_person(self):
        # The scene of a flat lay can resemble an outfit.
        self.assertFalse(self.answer(.4, difference=.05)[0])

    def test_an_outfit_photo_chosen_by_the_user_only_needs_the_scene(self):
        self.assertTrue(self.answer(.01, difference=.01, chosen=True)[0])
        self.assertFalse(self.answer(.01, difference=-.01, chosen=True)[0])

    def test_a_tiny_passer_by_does_not_hide_the_wearer(self):
        logits = np.zeros((1, 2, 92), dtype='float32')
        logits[0, 0, person.PERSON] = 12
        logits[0, 1, person.PERSON] = 9
        boxes = np.array([[[.95, .05, .05, .1], [.5, .5, .8, .9]]], dtype='float32')
        detector = Mock(run=Mock(return_value=[logits, boxes]))
        with patch.object(person, 'session', return_value=detector):
            score, box = person._detect(Image.new('RGB', (600, 400)))
            self.assertGreater(score, .97)
            np.testing.assert_allclose(box, (300, 200, 480, 360), rtol=1e-5)
            boxes[0, 1] = boxes[0, 0]
            self.assertEqual(person._detect(Image.new('RGB', (600, 400)))[0], 0)

    def test_models_agree_on_a_portrait_and_a_shoe(self):
        for file, expected in (('assets/avatar.jpg', True), ('assets/items/sneakers.webp', False)):
            with self.subTest(file=file), Image.open(ROOT / file) as source:
                photo = Image.new('RGB', source.size, 'white')
                rgba = source.convert('RGBA')
                photo.paste(rgba, mask=rgba.getchannel('A'))
                self.assertEqual(person.shows_person(photo), expected)


class ParserTest(unittest.TestCase):
    def setUp(self):
        self.labels = np.zeros((worn.GRID, worn.GRID), dtype=int)
        self.labels[30:60, 40:90] = 4  # top
        self.labels[60:80, 50:70] = 11  # face

    def parse(self, image, shown):
        parser = model(self.labels)
        with (patch.object(worn, 'garment_model', return_value=parser),
              patch.object(worn, 'shows_person', return_value=shown) as check):
            return worn.parse(image).argmax(axis=0), parser, check

    def test_body_pixels_count_only_when_the_photo_shows_a_person(self):
        photo = Image.new('RGBA', (300, 300), '#a68563')
        self.assertTrue((self.parse(photo, True)[0] == 11).any())
        found = self.parse(photo, False)[0]
        self.assertFalse(np.isin(found, worn.BODY).any())
        self.assertTrue((found == 4).any())

    def test_products_without_body_pixels_skip_the_person_check(self):
        self.labels[self.labels == 11] = 0
        self.parse(Image.new('RGBA', (300, 300), '#a68563'), True)[2].assert_not_called()

    def test_a_known_person_is_not_checked_again(self):
        parser = model(self.labels)
        with (patch.object(worn, 'garment_model', return_value=parser),
              patch.object(worn, 'shows_person') as check):
            found = worn.parse(Image.new('RGBA', (300, 300), '#a68563'), known=True).argmax(axis=0)
        check.assert_not_called()
        self.assertTrue((found == 11).any())

    def test_the_grid_keeps_the_proportions_of_the_photo(self):
        for size, shape in (((600, 300), (64, 128)), ((300, 600), (128, 64)), ((900, 3), (1, 128))):
            with self.subTest(size=size):
                self.assertEqual(self.parse(Image.new('RGBA', size, 'red'), True)[0].shape, shape)

    def test_colors_reach_the_model_in_the_order_it_was_trained_on(self):
        _, parser, _ = self.parse(Image.new('RGBA', (300, 300), (255, 0, 0, 255)), True)
        blue, green, red = parser.run.call_args.args[1]['pixel_values'][0, :, 256, 256]
        self.assertGreater(red, 2)
        self.assertLess(max(blue, green), -1.7)


if __name__ == '__main__':
    unittest.main()
