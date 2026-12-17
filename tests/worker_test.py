"""Run with .venv/bin/python tests/worker_test.py after vision/setup.py."""
import io
import json
from pathlib import Path
import struct
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'vision'))
import predict
import worker


def frame(photo, scan=False):
    return struct.pack('>BI', int(scan), len(photo)) + photo


def response(output):
    size, = struct.unpack('>I', output.read(4))
    return json.loads(output.read(size)) if size else None


class WorkerTest(unittest.TestCase):
    def test_isolated_results_and_model_reuse(self):
        # Even when one image is malformed, the following caller gets exactly
        # its own result, with no additional session initialization.
        first = (ROOT / 'assets/items/tee.webp').read_bytes()
        second = (ROOT / 'assets/items/jeans.webp').read_bytes()
        input_stream = io.BytesIO(frame(first) + frame(b'bad image') +
                                  frame(second, scan=True) + frame(first))
        output = io.BytesIO()
        predict.session.cache_clear()
        # All three images already have an alpha channel. Only the CLIP,
        # FashionSigLIP and DINO encoders should be needed, once each.
        for _ in range(4):
            self.assertTrue(worker.handle(input_stream, output))
            self.assertEqual(predict.session.cache_info().misses, 3)
        self.assertFalse(worker.handle(input_stream, output))
        output.seek(0)
        tee = response(output)
        self.assertEqual(tee['name'], 'White T-shirt')
        self.assertIsNone(response(output))
        jeans, = response(output)
        self.assertEqual(jeans['piece']['name'], 'Blue jeans')
        self.assertEqual(response(output), tee)
        self.assertEqual(output.read(), b'')

    def test_bad_frame_ends_exchange(self):
        for bad in (frame(b''), frame(b'X')[:-1], struct.pack('>BI', 1, 0x7fffffff)):
            output = io.BytesIO()
            with self.assertRaises((ValueError, EOFError)):
                worker.handle(io.BytesIO(bad), output)
            self.assertEqual(output.getvalue(), b'')


if __name__ == '__main__':
    unittest.main()
