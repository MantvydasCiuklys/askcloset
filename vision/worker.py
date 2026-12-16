"""Private, sequential photo requests from the API over stdin/stdout."""
import io
import json
import struct
import sys

from PIL import Image

from predict import analyze
from reconstruct import reconstruct
from scan import scan
from worn import outfit, auto_detect


def handle(source, target):
    # The API sends a photo mode and a big-endian byte count, then the image.
    # No read-ahead or pending jobs. Returning releases the current image.
    header = source.read(5)
    if not header:
        return False
    mode, size = struct.unpack('>BI', header)
    if mode not in (0, 1, 2, 3, 4) or not 0 < size <= 8 * 1024 * 1024:
        raise ValueError('Invalid photo frame')
    raw = source.read(size)
    if len(raw) != size:
        raise EOFError('Short photo frame')

    try:
        with io.BytesIO(raw) as image:
            result = (analyze, scan, outfit, auto_detect, reconstruct)[mode](image)
        payload = json.dumps(result, allow_nan=False).encode()
    except (ValueError, OSError, SyntaxError, EOFError, Image.DecompressionBombError):
        # Bad or unrecognizable images are normal and do not poison the stream.
        payload = b''
    target.write(struct.pack('>I', len(payload)))
    target.write(payload)
    target.flush()
    return True


if __name__ == '__main__':
    while handle(sys.stdin.buffer, sys.stdout.buffer):
        pass
