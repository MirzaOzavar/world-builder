"""Makes the surfaces of the 3D map: stone, tiles, wood, leaves and so on.

    pip install numpy scipy pillow
    python app/surfaces/make.py

Each surface is a square that repeats without a seam. The result is two pictures in
app/src/surfaces, with all squares below each other:

  color.webp   how much lighter or darker each point is than the color of its part.
               128 is as light as that color.
  relief.webp  red and green are the slope of the surface, blue is how rough it is.
               For leaves, blue is where there is a leaf.

The order is the one of SURFACES in app/src/surfaces.ts.
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

SIZE, FINER = 256, 3
N = SIZE * FINER
Y, X = np.mgrid[0:N, 0:N] / N
rng = np.random.default_rng(7)


def noise(low, high, stretch=(1, 1), slope=1.0):
    """Repeating noise with waves between `low` and `high` per square, from 0 to 1."""
    fy, fx = np.meshgrid(np.fft.fftfreq(N) * N * stretch[1], np.fft.fftfreq(N) * N * stretch[0], indexing="ij")
    f = np.hypot(fx, fy)
    keep = np.where((f >= low) & (f <= high), 1 / np.maximum(f, 1) ** slope, 0)
    out = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * keep).real
    return np.clip(0.5 + out / out.std() / 5, 0, 1)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cells(count, squash=1.0, jitter=1.0):
    """Stones of any shape: distance to the nearest edge, and a number for each."""
    side = int(np.sqrt(count))
    gy, gx = np.mgrid[0:side, 0:side]
    points = np.stack([gx.ravel(), gy.ravel()], 1) + 0.5 + (rng.random((side * side, 2)) - 0.5) * jitter
    points[:, 0] += 0.5 * (gy.ravel() % 2)
    points = points / side % 1
    around = np.concatenate([points + [a, b] for a in (-1, 0, 1) for b in (-1, 0, 1)])
    ident = np.tile(np.arange(len(points)), 9)
    wobble = (noise(3, 12) - 0.5) * 0.03, (noise(3, 12) - 0.5) * 0.03
    at = np.stack([(X + wobble[0]).ravel(), (Y + wobble[1]).ravel() / squash], 1)
    around[:, 1] /= squash
    d, i = cKDTree(around).query(at, k=2)
    a, b = around[i[:, 0]], around[i[:, 1]]
    edge = ((b - a) * ((a + b) / 2 - at)).sum(1) / np.maximum(np.linalg.norm(b - a, axis=1), 1e-9)
    return edge.reshape(N, N) * side, ident[i[:, 0]].reshape(N, N)


def rows(count, across, shift=0.5, uneven=0.25, round_=0.0):
    """Bricks or planks: distances to the sides of each, its place in itself, a number."""
    wob = (noise(2, 9) - 0.5) * 0.006
    y = (Y + wob) % 1 * count
    row = np.floor(y).astype(int) % count
    fy = y % 1
    edges = []
    for r in range(count):
        cuts = (np.arange(across) + shift * (r % 2) + (rng.random(across) - 0.5) * uneven) / across
        edges.append(np.sort(cuts % 1))
    edges = np.array(edges)
    x = (X + wob) % 1
    all_ = edges[row]
    n = (x[..., None] >= all_).sum(-1)
    left = np.where(n > 0, np.take_along_axis(all_, np.maximum(n - 1, 0)[..., None], -1)[..., 0], all_[..., -1] - 1)
    right = np.where(n < across, np.take_along_axis(all_, np.minimum(n, across - 1)[..., None], -1)[..., 0], all_[..., 0] + 1)
    dx = np.minimum(x - left, right - x) * count
    dy = np.minimum(fy, 1 - fy)
    if round_:
        q = np.maximum(round_ - np.stack([dx, dy]), 0)
        d = np.where((dx < round_) & (dy < round_), round_ - np.hypot(*q), np.minimum(dx, dy))
    else:
        d = np.minimum(dx, dy)
    return d, fy, (x - left) / (right - left), row * across + n % across


def each(ident, low, high):
    return (low + (high - low) * rng.random(int(ident.max()) + 1))[ident]


def grey(v, tint=(1, 1, 1)):
    return np.stack([v * t for t in tint], -1)


def warm(v, ident, much):
    """A little more yellow or blue for each stone."""
    t = each(ident, -much, much)
    return np.stack([v * (1 + t), v, v * (1 - t)], -1)


# ---- the surfaces: height, color, roughness, and how steep the height is ----------------


def plain():
    n = noise(4, 60)
    return n, grey(0.94 + 0.12 * n), 0.75 + 0.1 * n, 0.15


def plaster():
    big, small = noise(1, 6, slope=0.8), noise(10, 90, slope=0.6)
    cracks, _ = cells(30)
    crack = step(0.03, 0.0, cracks) * step(0.55, 0.75, noise(1, 5))
    c = 0.8 + 0.3 * big + 0.12 * small - 0.25 * crack
    return small * 0.4 + big * 0.5 - crack * 0.4, np.stack([c, c * (0.98 + 0.02 * big), c * (0.93 + 0.08 * big)], -1), 0.9 + 0 * big, 0.5


def masonry():
    d, _, _, i = rows(6, 4, uneven=0.45, round_=0.2)
    top = step(0.02, 0.16, d)
    n = noise(6, 80, slope=0.8)
    pits = step(0.72, 0.85, noise(20, 60, slope=0.2))
    h = top * (0.75 + each(i, -0.12, 0.12)) + 0.22 * n - 0.15 * pits * top
    c = (0.42 + 0.62 * top) * each(i, 0.78, 1.18) * (0.85 + 0.3 * n) * (1 - 0.2 * pits)
    return h, warm(c, i, 0.045), 0.95 - 0.15 * top, 1.0


def rubble():
    d, i = cells(64, squash=0.72)
    top = step(0.02, 0.32, d) ** 0.6
    n = noise(6, 80, slope=0.8)
    c = (0.38 + 0.68 * top) * each(i, 0.7, 1.25) * (0.85 + 0.3 * n)
    return top + 0.2 * n, warm(c, i, 0.06), 0.95 - 0.15 * top, 1.1


def brick():
    d, _, _, i = rows(10, 5, uneven=0.08, round_=0.1)
    top = step(0.05, 0.16, d)
    n = noise(8, 90, slope=0.7)
    c = np.where(top[..., None] > 0.5, warm(each(i, 0.72, 1.2) * (0.85 + 0.3 * n), i, 0.08), grey(1.05 * (0.8 + 0.3 * n)))
    return top * 0.8 + 0.2 * n, c * (0.7 + 0.3 * step(0.0, 0.12, d) + 0)[..., None], 0.95 - 0.1 * top, 0.9


def tiles():
    """Round clay tiles, each row over the one below. The top of the square is uphill."""
    count, across = 7, 9
    y, x = Y * count, X * across
    row, col = np.floor(y).astype(int), np.floor(x).astype(int)
    fy, fx = y % 1, x % 1
    hump = np.sqrt(np.maximum(0, 1 - (2 * fx - 1) ** 2))
    i = row * across + col
    fy = np.clip(fy + each(i, -0.05, 0.05), 0, 1)
    h = 0.75 * hump + 0.55 * fy
    n = noise(5, 70)
    edge = step(0.0, 0.16, fy)
    c = (0.5 + 0.5 * hump**0.7) * (0.45 + 0.55 * edge) * each(i, 0.72, 1.22) * (0.8 + 0.4 * n) * (0.9 + 0.18 * fy)
    return h, warm(c, i, 0.04), 0.85 - 0.12 * hump, 1.1


def slate():
    count, across = 8, 7
    d, fy, fx, i = rows(count, across, uneven=0.25)
    n = noise(5, 80, stretch=(1, 0.4), slope=0.8)
    side = step(0.0, 0.07, np.minimum(fx, 1 - fx))
    edge = step(0.0, 0.12, fy)
    h = 0.55 * fy + 0.35 * side + 0.15 * n + each(i, 0, 0.12)
    c = (0.5 + 0.5 * side) * (0.4 + 0.6 * edge) * each(i, 0.72, 1.28) * (0.8 + 0.4 * n)
    return h, warm(c, i, 0.05), 0.62 + 0.2 * n, 0.9


def planks():
    d, fy, _, i = rows(5, 2, uneven=0.6)
    grain = noise(3, 130, stretch=(9, 1), slope=0.6)
    long = noise(1, 20, stretch=(14, 1))
    top = step(0.0, 0.07, d)
    c = (0.4 + 0.6 * top) * each(i, 0.75, 1.2) * (0.62 + 0.45 * grain + 0.3 * long)
    return top * 0.8 + 0.35 * grain, warm(c, i, 0.05), 0.85 + 0.1 * grain, 0.7


def bark():
    ridges = np.abs(noise(3, 40, stretch=(5, 1), slope=0.9) - 0.5) * 2
    fine = noise(10, 120, stretch=(6, 1), slope=0.5)
    h = ridges**0.6 + 0.3 * fine
    return h, grey(0.5 + 0.6 * ridges**0.5 + 0.3 * (fine - 0.3), (1.02, 1, 0.96)), 0.95 + 0 * h, 1.0


def thatch():
    straw = noise(4, 160, stretch=(1, 9), slope=0.35)
    y = Y * 4 + (noise(3, 24, stretch=(1, 3)) - 0.5) * 0.35
    fy = y % 1
    h = straw * 0.7 + 0.5 * fy
    c = (0.45 + 0.55 * step(0.0, 0.3, fy)) * (0.55 + 0.9 * straw) * (0.85 + 0.3 * noise(1, 5))
    return h, grey(c, (1.03, 1, 0.92)), 0.95 + 0 * h, 0.8


def rock():
    a = 1 - np.abs(noise(2, 40, slope=1.3) - 0.5) * 2
    b = 1 - np.abs(noise(3, 90, slope=1.1) - 0.5) * 2
    d, i = cells(16, squash=0.8)
    crack = step(0.12, 0.0, d + (noise(4, 30) - 0.5) * 0.25)
    n = noise(14, 120, slope=0.5)
    h = each(i, 0, 0.35) + 0.8 * a + 0.5 * b - 0.4 * crack + 0.12 * n
    c = 0.45 + 0.3 * a + 0.28 * b + 0.2 * n + each(i, -0.08, 0.08) - 0.22 * crack
    return h, np.stack([c * 1.02, c, c * 0.97], -1), 0.92 + 0 * h, 1.3


def cloth():
    weave = 0.5 + 0.25 * (np.sin(X * 2 * np.pi * 64) + np.sin(Y * 2 * np.pi * 64))
    folds = noise(1, 6, stretch=(1, 3), slope=1.2)
    c = 0.86 + 0.1 * weave + 0.25 * (folds - 0.5)
    return folds * 2 + 0.06 * weave, grey(c), 0.95 + 0 * c, 0.5


def metal():
    scratch = noise(4, 120, stretch=(1, 10), slope=0.5)
    big = noise(1, 10, slope=0.9)
    c = 0.72 + 0.3 * big + 0.2 * scratch
    return scratch * 0.2 + big * 0.4, grey(c), 0.28 + 0.35 * big, 0.3


def cobble():
    d, i = cells(144)
    top = step(0.0, 0.42, d) ** 0.7
    n = noise(6, 80)
    c = (0.42 + 0.62 * top) * each(i, 0.75, 1.22) * (0.8 + 0.4 * n)
    return top + 0.15 * n, warm(c, i, 0.05), 0.9 - 0.2 * top, 1.0


def dirt():
    n, big = noise(6, 100, slope=0.6), noise(1, 8)
    d, i = cells(400)
    stone = step(0.15, 0.4, d) * (each(i, 0, 1) > 0.8)
    c = 0.62 + 0.35 * n + 0.35 * big + 0.25 * stone * (n - 0.2)
    return n * 0.5 + big * 0.5 + stone * 0.5, grey(c, (1.02, 1, 0.97)), 0.98 + 0 * c, 0.9


def grass():
    """Seen from above: tufts of many small blades."""
    h = np.zeros((N, N))
    c = np.zeros((N, N))
    for _ in range(9000):
        x, y, a = rng.random(3)
        length, wide = 0.02 + 0.03 * rng.random(), 0.0022
        a *= 2 * np.pi
        t = np.linspace(0, 1, 26)
        bend = (rng.random() - 0.5) * 0.8
        px = x + np.cos(a + bend * t) * length * t
        py = y + np.sin(a + bend * t) * length * t
        level, light = rng.random(), 0.72 + 0.55 * rng.random()
        for ox in (-1, 0, 1):
            ix, iy = (px * N + ox).astype(int) % N, (py * N).astype(int) % N
            v = level + t * 0.4
            m = v > h[iy, ix]
            h[iy[m], ix[m]] = v[m]
            c[iy[m], ix[m]] = (light * (0.6 + 0.5 * t))[m]
    h, c = ndimage.gaussian_filter(h, 0.8, mode="wrap"), ndimage.gaussian_filter(c, 0.7, mode="wrap")
    c = np.where(c < 0.3, 0.3, c) * (0.75 + 0.5 * noise(1, 7))
    return h, np.stack([c * (0.94 + 0.12 * noise(1, 9)), c, c * 0.9], -1), 0.95 + 0 * c, 0.8


def sand():
    n = noise(20, 120, slope=0.1)
    wave = 0.5 + 0.5 * np.sin(2 * np.pi * (Y * 9 + (noise(1, 5) - 0.5) * 2.2))
    c = 0.85 + 0.15 * n + 0.12 * wave
    return 0.8 * wave + 0.2 * n, grey(c), 0.95 + 0 * c, 0.45


def ripples():
    a, b = noise(3, 14, stretch=(1, 1.6), slope=1.0), noise(9, 45, slope=1.1)
    h = 1.2 * a + 0.7 * b
    return h, grey(0.9 + 0.2 * a), 0.1 + 0 * h, 1.0


def glass():
    """The outside of a modern building: windows between narrow bars."""
    y, x = Y * 8, X * 8
    d = np.minimum(np.minimum(x % 1, 1 - x % 1), np.minimum(y % 1, 1 - y % 1))
    i = np.floor(y).astype(int) * 8 + np.floor(x).astype(int)
    pane = step(0.07, 0.11, d)
    c = np.where(pane > 0.5, each(i, 0.45, 1.15) * (0.75 + 0.4 * (y % 1)), 1.35)
    return -0.4 * pane + 0.05 * noise(1, 6), grey(c), np.where(pane > 0.5, 0.12, 0.7), 0.5


def crops():
    furrow = np.abs(np.sin(np.pi * X * 9 + (noise(2, 10) - 0.5) * 0.6))
    n = noise(12, 110, slope=0.3)
    h = furrow**0.6 + 0.7 * n
    c = (0.42 + 0.6 * furrow**0.8) * (0.6 + 0.8 * n)
    return h, grey(c, (1, 1, 0.92)), 0.95 + 0 * h, 1.1


def drawing(paint):
    """Leaves painted from the back to the front: height, color, and where they are."""
    h, c, a = np.zeros((N, N)), np.full((N, N), 0.75), np.zeros((N, N))
    paint(h, c, a)
    return h, c, a


def blade(h, c, a, x, y, angle, length, wide, level, light, wrap=False):
    """One pointed leaf."""
    r = int(length * N) + 3
    cx, cy = int(x * N), int(y * N)
    yy, xx = np.mgrid[cy - r : cy + r + 1, cx - r : cx + r + 1]
    dx, dy = xx / N - x, yy / N - y
    t = (dx * np.cos(angle) + dy * np.sin(angle)) / length
    s = (-dx * np.sin(angle) + dy * np.cos(angle)) / wide
    body = 4 * t * (1 - t)
    inside = (t > 0) & (t < 1) & (np.abs(s) < np.maximum(body, 0) ** 0.75)
    if wrap:
        xx = xx % N
    ok = inside & (xx >= 0) & (xx < N) & (yy >= 0) & (yy < N)
    yy, xx = yy[ok], xx[ok]
    h[yy, xx] = level + 0.25 * (1 - np.abs(s[ok]))
    c[yy, xx] = light * (0.78 + 0.3 * t[ok]) * np.where(np.abs(s[ok]) < 0.16, 0.82, 1)
    a[yy, xx] = 1


def fir():
    """Branches that hang from the top of the square, and repeat sideways."""

    def paint(h, c, a):
        inner = step(0.34, 0.24, Y + 0.14 * noise(3, 12))
        a[inner > 0.5] = 1
        c[inner > 0.5] = 0.34
        branches = 9
        for b in rng.permutation(np.arange(branches)):
            x0 = (b + 0.5 + 0.35 * (rng.random() - 0.5)) / branches
            long = (0.97 if b % 2 else 0.74) * (0.88 + 0.12 * rng.random())
            lean = (rng.random() - 0.5) * 0.14
            level, light = rng.random(), 0.8 + 0.35 * rng.random()
            for t in np.linspace(0.02, 1, 40):
                y = 0.02 + long * t * 0.93
                x = x0 + lean * t
                reach = 0.105 * (1 - t) ** 0.6 + 0.022
                for side in (-1, 1):
                    angle = np.pi / 2 + side * (1.0 - 0.45 * t) + (rng.random() - 0.5) * 0.3
                    blade(h, c, a, x % 1, y, angle, min(reach, max(0.012, 0.985 - y)), 0.0072, level + 0.3 * rng.random(), light * (0.42 + 0.85 * t) * (0.75 + 0.5 * rng.random()), wrap=True)

    h, c, a = drawing(paint)
    return h, np.stack([c * (0.94 + 0.1 * c), c, c * 0.86], -1), a, 0.6


def leaves():
    """A loose bunch of leaves in the middle of the square."""

    def paint(h, c, a):
        twigs = [(rng.random() * 2 * np.pi, 0.14 + 0.2 * np.sqrt(rng.random())) for _ in range(26)]
        for k in range(330):
            level = k / 330
            turn, far = twigs[k % 26]
            r = np.abs(rng.normal(0, 0.055))
            t = rng.random() * 2 * np.pi
            x = 0.5 + far * np.cos(turn) + r * np.cos(t)
            y = 0.5 + far * np.sin(turn) + r * np.sin(t)
            angle = turn + (rng.random() - 0.5) * 2.4
            blade(h, c, a, x, y, angle, 0.072 + 0.04 * rng.random(), 0.021, level, (0.36 + 0.85 * level) * (0.75 + 0.5 * rng.random()))

    h, c, a = drawing(paint)
    return h, np.stack([c * (0.96 + 0.1 * c), c, c * 0.82], -1), a, 0.6


def frond():
    """One leaf of a palm. It grows from the top of the square to its foot."""

    def paint(h, c, a):
        for t in np.linspace(0.02, 0.97, 44):
            for side in (-1, 1):
                reach = 0.46 * np.sin(np.pi * min(1, t * 0.8 + 0.18)) ** 0.8
                blade(h, c, a, 0.5, t * 0.93, np.pi / 2 + side * (1.15 - 0.55 * t), max(0.03, min(reach, (0.99 - t * 0.93) / max(0.2, np.cos(1.15 - 0.55 * t)))), 0.017, rng.random(), 0.75 + 0.5 * rng.random())
        a[:, int(0.485 * N) : int(0.515 * N)][Y[:, int(0.485 * N) : int(0.515 * N)] < 0.93] = 1

    h, c, a = drawing(paint)
    return h, np.stack([c, c, c * 0.85], -1), a, 0.6


ALL = [plain, plaster, masonry, rubble, brick, tiles, slate, planks, bark, thatch, rock, cloth, metal, cobble, dirt, grass, sand, ripples, glass, crops, fir, leaves, frond]
LEAVES = (fir, leaves, frond)


def small(a):
    return a.reshape(SIZE, FINER, SIZE, FINER, -1).mean((1, 3))


def main():
    colors, reliefs = [], []
    for make in ALL:
        height, color, last, steep = make()
        if make in LEAVES:
            # What lies beside a leaf has its color too, or the edges get dark.
            near = ndimage.distance_transform_edt(last < 0.5, return_distances=False, return_indices=True)
            color = color[near[0], near[1]]
        color = color / color.mean()
        height = ndimage.gaussian_filter(height, 1.0, mode="wrap")
        k = steep * N / 60
        dx = (np.roll(height, 1, 1) - np.roll(height, -1, 1)) * k
        dy = (np.roll(height, 1, 0) - np.roll(height, -1, 0)) * k
        up = 1 / np.sqrt(dx**2 + dy**2 + 1)
        colors.append(small(color) * 128)
        reliefs.append(small(np.stack([dx * up * 127 + 128, dy * up * 127 + 128, np.broadcast_to(last, (N, N)) * 255], -1)))
        print(make.__name__)
    to = Path(__file__).parent.parent / "src" / "surfaces"
    to.mkdir(exist_ok=True)
    for name, squares, quality in (("color", colors, 88), ("relief", reliefs, 90)):
        picture = np.clip(np.concatenate(squares) + 0.5, 0, 255).astype(np.uint8)
        Image.fromarray(picture).save(to / f"{name}.webp", quality=quality, method=6)


main()
