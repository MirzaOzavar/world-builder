"""Makes the application's icons from logo.png.

    python3 make-icons.py          (needs Pillow)

Windows and Linux get the logo alone on a transparent ground. macOS puts every
icon that is not a rounded square on a gray plate of its own and makes it
smaller, so the macOS icon has its own plate.
"""
import io, struct, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

here = Path(__file__).resolve().parent
out = Path(sys.argv[1]) if len(sys.argv) > 1 else here.parent

logo = Image.open(here / "logo.png").convert("RGBA")
logo.putalpha(logo.getchannel("A").point(lambda a: 0 if a < 20 else 255 if a > 235 else a))
logo = logo.crop(logo.getchannel("A").getbbox())


def scaled(image, width):
    height = round(image.height * width / image.width)
    # "RGBa" keeps the colour of transparent pixels out of the edges.
    small = image.convert("RGBa").resize((width, height), Image.LANCZOS).convert("RGBA")
    if width <= 64:
        alpha = small.getchannel("A")
        small = small.filter(ImageFilter.UnsharpMask(0.6, 60, 0))
        small.putalpha(alpha)
    return small


def plain(size):
    margin = 0 if size <= 48 else round(size * 0.02)
    mark = scaled(logo, size - 2 * margin)
    icon = Image.new("RGBA", (size, size))
    icon.alpha_composite(mark, (margin, (size - mark.height) // 2))
    return icon


def plated(size, top=(14, 24, 44), bottom=(26, 44, 78)):
    big = 1024
    ground = Image.new("RGBA", (big, big))
    draw = ImageDraw.Draw(ground)
    for y in range(big):
        t = min(max((y - 100) / 824, 0), 1)
        draw.line([(0, y), (big, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)) + (255,))
    shape = Image.new("L", (big * 4, big * 4))
    ImageDraw.Draw(shape).rounded_rectangle([400, 400, 3695, 3695], 740, fill=255)
    ground.putalpha(shape.resize((big, big), Image.LANCZOS))
    icon = ground.convert("RGBa").resize((size, size), Image.LANCZOS).convert("RGBA")
    mark = scaled(logo, round(size * 0.70))
    icon.alpha_composite(mark, (round((size - mark.width) / 2), round((size - mark.height) / 2 - size * 0.01)))
    return icon


def png(image):
    data = io.BytesIO()
    image.save(data, "PNG", optimize=True)
    return data.getvalue()


def part(kind, data):
    return kind.encode() + struct.pack(">I", len(data) + 8) + data


def literal(data):
    """The packing of the two smallest macOS pictures, without packing anything."""
    return b"".join(bytes([len(data[i:i + 128]) - 1]) + data[i:i + 128] for i in range(0, len(data), 128))


def main():
    plain(32).save(out / "32x32.png", optimize=True)
    plain(128).save(out / "128x128.png", optimize=True)

    # Tauri takes the first picture of the .ico for the window: 32 pixels.
    sizes = [32, 16, 20, 24, 40, 48, 64, 128, 256]
    pictures = [png(plain(size)) for size in sizes]
    head, offset = struct.pack("<HHH", 0, 1, len(sizes)), 6 + 16 * len(sizes)
    for size, data in zip(sizes, pictures):
        head += struct.pack("<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(data), offset)
        offset += len(data)
    (out / "icon.ico").write_bytes(head + b"".join(pictures))

    body = b""
    for colors, mask, size in [("is32", "s8mk", 16), ("il32", "l8mk", 32)]:
        red, green, blue, alpha = plated(size).split()
        packed = b"".join(literal(band.tobytes()) for band in (red, green, blue))
        body += part(colors, packed) + part(mask, alpha.tobytes())
    for kind, size in [("ic11", 32), ("ic12", 64), ("ic07", 128), ("ic13", 256),
                       ("ic08", 256), ("ic14", 512), ("ic09", 512), ("ic10", 1024)]:
        body += part(kind, png(plated(size)))
    (out / "icon.icns").write_bytes(part("icns", body))


if __name__ == "__main__":
    main()
