"""Exercise the private thumbnail protocol with in-memory test images."""
import io
from pathlib import Path
import struct
import subprocess
import sys
import unittest

from PIL import Image, PngImagePlugin

WORKER = Path(__file__).resolve().parents[1] / 'vision' / 'thumbnail.py'


def encode(image, fmt='PNG', **options):
    output = io.BytesIO()
    image.save(output, fmt, **options)
    return output.getvalue()


def frame(data):
    return struct.pack('>I', len(data)) + data


class ThumbnailTest(unittest.TestCase):
    def run_worker(self, frames):
        child = subprocess.run([sys.executable, str(WORKER)], input=frames,
                               capture_output=True, check=True, timeout=10)
        self.assertEqual(child.stderr, b'')
        return child.stdout

    def render(self, *inputs):
        responses = io.BytesIO(self.run_worker(b''.join(map(frame, inputs))))
        results = []
        for original in inputs:
            size, = struct.unpack('>I', responses.read(4))
            self.assertLess(size, len(original))
            self.assertLessEqual(size, 256 * 1024)
            results.append(responses.read(size))
            self.assertEqual(len(results[-1]), size)
        self.assertEqual(responses.read(), b'')
        return results

    def test_cutout_keeps_alpha_without_private_metadata_or_hidden_rgb(self):
        info = PngImagePlugin.PngInfo()
        info.add_text('Comment', 'private metadata' * 100)

        def cutout(hidden):
            image = Image.new('RGBA', (140, 90), hidden)
            image.paste((10, 70, 110, 255), (20, 10, 120, 60))
            image.paste((10, 70, 110, 96), (20, 60, 120, 80))
            return encode(image, pnginfo=info, icc_profile=b'private profile')

        a, b = self.render(cutout((255, 0, 0, 0)), cutout((0, 255, 0, 0)))
        self.assertEqual(a, b)
        self.assertNotIn(b'private', a)
        with Image.open(io.BytesIO(a)) as result:
            self.assertEqual(result.format, 'WEBP')
            self.assertEqual(result.size, (140, 90))
            self.assertEqual([result.getpixel((45, y))[3] for y in (0, 35, 72)], [0, 255, 96])

    def test_jpeg_orientation_and_resize_follow_bad_frames(self):
        source = Image.new('RGB', (640, 320), 'red')
        source.paste('blue', (320, 0, 640, 320))
        exif = Image.Exif()
        exif[274] = 6
        exif[270] = 'private description'
        photo = encode(source, 'JPEG', exif=exif)
        animated = encode(source, save_all=True, append_images=[Image.new('RGB', source.size)])
        invalid = [b'bad photo', photo[:50], animated, encode(source, 'WEBP'),
                   encode(Image.new('L', (2049, 200))), encode(Image.new('L', (1500, 1400)))]
        *failed, good = self.render(*invalid, photo)
        self.assertEqual(failed, [b''] * len(invalid))
        with Image.open(io.BytesIO(good)) as result:
            self.assertEqual(result.format, 'WEBP')
            self.assertEqual(result.size, (160, 320))
            self.assertFalse(result.getexif())
            self.assertGreater(result.getpixel((80, 40))[0], 230)
            self.assertGreater(result.getpixel((80, 280))[2], 230)

    def test_truncated_and_unbounded_input_ends_stream(self):
        for bad in [b'xx', frame(b'a')[:-1], frame(b''), struct.pack('>I', 6 * 1024 * 1024 + 1)]:
            self.assertEqual(self.run_worker(bad), b'')

    def test_skip_larger_output_and_excessive_compressed_metadata(self):
        # A repeated gradient compresses better in PNG than in lossy WebP.
        pixels = bytes(channel for y in range(32) for x in range(32)
                       for channel in (x * 51 % 256, y * 33 % 256, x + y, 127))
        tiny = encode(Image.frombytes('RGBA', (32, 32), pixels))
        info = PngImagePlugin.PngInfo()
        info.add_text('Comment', 'x' * (256 * 1024 + 1), zip=True)
        metadata = encode(Image.new('RGB', (512, 512)), pnginfo=info)
        self.assertEqual(self.render(tiny, metadata), [b'', b''])


if __name__ == '__main__':
    unittest.main()
