"""One private image per frame, with no model imports or persistent files."""
import io
import struct
import sys
import warnings

from PIL import Image, ImageOps, PngImagePlugin


def thumbnail(raw):
    with Image.open(io.BytesIO(raw), formats=('PNG', 'JPEG')) as source:
        if (max(source.size) > 2048 or source.width * source.height > 2_000_000
                or getattr(source, 'is_animated', False)):
            return b''
        # Expand palette transparency before resizing. Pillow resamples RGBA
        # with premultiplied alpha so hidden background colors cannot bleed.
        image = ImageOps.exif_transpose(source).convert('RGBA')
    image.info.clear()
    image.thumbnail((320, 320), Image.Resampling.LANCZOS)
    image.paste((0, 0, 0, 0), mask=image.getchannel('A').point(lambda a: 0 if a else 255))
    output = io.BytesIO()
    image.save(output, 'WEBP', quality=82, method=2)
    if output.tell() >= len(raw) or output.tell() > 256 * 1024:
        return b''
    return output.getvalue()


def handle(source, target):
    # A framing error ends the stream. A bad photo only affects its own reply.
    header = source.read(4)
    if len(header) != 4:
        return False
    size, = struct.unpack('>I', header)
    if not 0 < size <= 6 * 1024 * 1024:
        return False
    raw = source.read(size)
    if len(raw) != size:
        return False
    try:
        result = thumbnail(raw)
    except (OSError, ValueError, EOFError, SyntaxError, struct.error,
            Image.DecompressionBombError, Warning):
        result = b''
    target.write(struct.pack('>I', len(result)))
    target.write(result)
    target.flush()
    return True


if __name__ == '__main__':
    # Reject malformed metadata quietly and bound compressed PNG text before
    # opening the pixel buffer. The caller falls back to the original image.
    warnings.simplefilter('error')
    PngImagePlugin.MAX_TEXT_CHUNK = PngImagePlugin.MAX_TEXT_MEMORY = 256 * 1024
    while handle(sys.stdin.buffer, sys.stdout.buffer):
        pass
