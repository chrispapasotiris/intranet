import zlib, struct, math, os

BG = (4, 164, 192)
DARK = (20, 22, 24)
HUB = (0.47, 0.53)

def cubic(p0, p1, p2, p3, n=24):
    pts = []
    for i in range(n + 1):
        t = i / n
        a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3
        pts.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
                    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return pts

def polyline(pts, w, col=DARK):
    return [(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, col) for i in range(len(pts) - 1)]

def norm(x, y):
    L = math.hypot(x, y) or 1.0
    return x / L, y / L

CABLES, NODES = [], []
nodes = [(0.30, 0.32), (0.66, 0.26), (0.76, 0.56), (0.56, 0.76), (0.24, 0.68)]
for i, n in enumerate(nodes):
    sag = 0.05 if i % 2 else -0.04
    ctrl = ((HUB[0] + n[0]) / 2 + sag, (HUB[1] + n[1]) / 2 + sag)
    CABLES += polyline(cubic(HUB, ctrl, ctrl, n), 0.024)
    NODES.append((n[0], n[1], 0.030))
for a, b, sag in [(nodes[0], nodes[1], 0.07), (nodes[2], nodes[3], 0.06), (nodes[4], nodes[0], -0.06)]:
    mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag)
    CABLES += polyline(cubic(a, mid, mid, b), 0.016)
sp = []
for i in range(72):
    t = i / 71
    r = 0.020 + 0.085 * t
    ang = t * 4.6 * math.pi
    sp.append((HUB[0] + r * math.cos(ang), HUB[1] + r * math.sin(ang)))
CABLES += polyline(sp, 0.020)
CABLES += polyline(cubic(nodes[0], (0.18, 0.18), (0.10, 0.10), (-0.06, 0.04)), 0.016)
CABLES += polyline(cubic(nodes[3], (0.58, 0.90), (0.60, 0.98), (0.62, 1.06)), 0.016)

FILES = [
    dict(t='folder', cx=0.36, cy=0.42, s=0.090, shade=(176, 176, 176), j=0.30),
    dict(t='doc',    cx=0.60, cy=0.40, s=0.085, shade=(182, 182, 182), j=-0.26),
    dict(t='image',  cx=0.52, cy=0.66, s=0.080, shade=(172, 172, 172), j=0.22),
    dict(t='folder', cx=0.12, cy=0.86, s=0.150, shade=(208, 208, 208), j=-0.18),
    dict(t='code',   cx=0.60, cy=0.90, s=0.140, shade=(214, 214, 214), j=0.12),
    dict(t='image',  cx=0.86, cy=0.14, s=0.190, shade=(226, 226, 226), j=0.16),
    dict(t='video',  cx=0.88, cy=0.82, s=0.210, shade=(230, 230, 230), j=0.10),
    dict(t='doc',    cx=0.14, cy=0.18, s=0.200, shade=(234, 234, 234), j=-0.12),
]
GRAB = [(nodes[1], FILES[5]), (nodes[4], FILES[3]), (nodes[2], FILES[6])]
for n, f in GRAB:
    d = norm(f['cx'] - n[0], f['cy'] - n[1])
    mid = ((n[0] + f['cx']) / 2 - d[1] * 0.05, (n[1] + f['cy']) / 2 + d[0] * 0.05)
    CABLES += polyline(cubic(n, mid, mid, (f['cx'], f['cy'])), 0.018)
    for sgn in (-1, 1):
        a = math.atan2(d[1], d[0]) + sgn * 0.6
        CABLES += polyline([(f['cx'], f['cy']), (f['cx'] + 0.035 * math.cos(a), f['cy'] + 0.035 * math.sin(a))], 0.014)

def poly_of(f):
    dx, dy = norm(HUB[0] - f['cx'], HUB[1] - f['cy'])
    px, py = -dy, dx
    w, h = f['s'], f['s'] * 1.25
    far = (f['cx'] - dx * h / 2, f['cy'] - dy * h / 2)
    pts = [(far[0] + px * w / 2, far[1] + py * w / 2),
           (far[0] - px * w / 2, far[1] - py * w / 2),
           (f['cx'] + dx * h / 2 * 1.65 - px * w / 2 * 0.55, f['cy'] + dy * h / 2 * 1.65 - py * w / 2 * 0.55),
           (f['cx'] + dx * h / 2 * 1.65 + px * w / 2 * 0.55, f['cy'] + dy * h / 2 * 1.65 + py * w / 2 * 0.55)]
    c, s = math.cos(f['j']), math.sin(f['j'])
    out = []
    for x, y in pts:
        ax, ay = x - f['cx'], y - f['cy']
        out.append((f['cx'] + ax * c - ay * s, f['cy'] + ax * s + ay * c))
    return out, (dx, dy, px, py)

POLYS = [(f, *poly_of(f)) for f in FILES]

def dseg(u, v, s):
    x1, y1, x2, y2 = s[0], s[1], s[2], s[3]
    dx, dy = x2 - x1, y2 - y1
    L = dx * dx + dy * dy
    t = 0.0 if L == 0 else max(0.0, min(1.0, ((u - x1) * dx + (v - y1) * dy) / L))
    return math.hypot(u - (x1 + t * dx), v - (y1 + t * dy))

def intri(px, py, a, b, c):
    d1 = (px - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (py - b[1])
    d2 = (px - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (py - c[1])
    d3 = (px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])
    return not (((d1 < 0) or (d2 < 0) or (d3 < 0)) and ((d1 > 0) or (d2 > 0) or (d3 > 0)))

def inquad(u, v, p):
    return intri(u, v, p[0], p[1], p[2]) or intri(u, v, p[0], p[2], p[3])

def glyph_hit(f, lx, ly):
    s = f['s']; h = s * 1.25; t = f['t']
    if t == 'doc':
        return any(abs(ly - yy) < 0.030 * s and -0.30 * s < lx < 0.30 * s for yy in (-0.12 * h, 0.02 * h, 0.16 * h))
    if t == 'image':
        return intri(lx, ly, (-0.34 * s, 0.30 * h), (-0.04 * s, -0.06 * h), (0.16 * s, 0.30 * h)) or \
               intri(lx, ly, (0.04 * s, 0.30 * h), (0.24 * s, 0.02 * h), (0.40 * s, 0.30 * h)) or \
               math.hypot(lx - 0.22 * s, ly + 0.24 * h) < 0.085 * s
    if t == 'video':
        return intri(lx, ly, (-0.12 * s, -0.20 * h), (-0.12 * s, 0.20 * h), (0.24 * s, 0.0))
    if t == 'code':
        for sgn in (-1, 1):
            a = (sgn * 0.10 * s, -0.16 * h); b = (sgn * 0.28 * s, 0.0); c = (sgn * 0.10 * s, 0.16 * h)
            if dseg(lx, ly, (a[0], a[1], b[0], b[1], 0, 0)) < 0.028 * s or \
               dseg(lx, ly, (b[0], b[1], c[0], c[1], 0, 0)) < 0.028 * s:
                return True
    if t == 'folder':
        return abs(ly + h / 2 - 0.10 * s) < 0.020 * s and -0.40 * s < lx < 0.40 * s
    return False

def render(N, fg=False, round_mask=False):
    px = bytearray(N * N * 4)
    if not fg:
        px[:] = bytes((BG[0], BG[1], BG[2], 255)) * (N * N)
    scale = 0.80 if fg else 1.0
    def uv(x, y):
        u0, v0 = (x + 0.5) / N, (y + 0.5) / N
        return (0.5 + (u0 - 0.5) / scale, 0.5 + (v0 - 0.5) / scale) if fg else (u0, v0)
    def put(x, y, col):
        if 0 <= x < N and 0 <= y < N:
            i = (y * N + x) * 4
            px[i], px[i + 1], px[i + 2], px[i + 3] = col[0], col[1], col[2], 255
    def bbox(cx, cy, rad):
        return (max(0, int((cx - rad) * N) - 1), min(N, int((cx + rad) * N) + 2),
                max(0, int((cy - rad) * N) - 1), min(N, int((cy + rad) * N) + 2))
    for s in CABLES:
        x1, y1, x2, y2, w, col = s
        r = w / 2
        rad = math.hypot(x2 - x1, y2 - y1) / 2 + r
        X0, X1, Y0, Y1 = bbox((x1 + x2) / 2, (y1 + y2) / 2, rad)
        for y in range(Y0, Y1):
            for x in range(X0, X1):
                u, v = uv(x, y)
                if dseg(u, v, s) < r:
                    put(x, y, col)
    for nx, ny, r in NODES:
        X0, X1, Y0, Y1 = bbox(nx, ny, r)
        for y in range(Y0, Y1):
            for x in range(X0, X1):
                u, v = uv(x, y)
                if math.hypot(u - nx, v - ny) < r:
                    put(x, y, DARK)
    for f, poly, axes in POLYS:
        dx, dy, pxv, pyv = axes
        rad = max(math.hypot(p[0] - f['cx'], p[1] - f['cy']) for p in poly) + 0.01
        X0, X1, Y0, Y1 = bbox(f['cx'], f['cy'], rad)
        c, s = math.cos(-f['j']), math.sin(-f['j'])
        for y in range(Y0, Y1):
            for x in range(X0, X1):
                u, v = uv(x, y)
                if not inquad(u, v, poly):
                    continue
                ax, ay = u - f['cx'], v - f['cy']
                rx, ry = ax * c - ay * s, ax * s + ay * c
                lx, ly = rx * pxv + ry * pyv, rx * dx + ry * dy
                put(x, y, DARK if glyph_hit(f, lx, ly) else f['shade'])
    if round_mask:
        for y in range(N):
            v0 = (y + 0.5) / N
            for x in range(N):
                if math.hypot((x + 0.5) / N - 0.5, v0 - 0.5) > 0.5:
                    px[(y * N + x) * 4 + 3] = 0
    return px

def resize(px, w, h, dw, dh):
    out = bytearray(dw * dh * 4)
    for y in range(dh):
        sy0, sy1 = y * h // dh, max(y * h // dh + 1, (y + 1) * h // dh)
        for x in range(dw):
            sx0, sx1 = x * w // dw, max(x * w // dw + 1, (x + 1) * w // dw)
            r = g = b = a = n = 0
            for sy in range(sy0, sy1):
                for sx in range(sx0, sx1):
                    i = (sy * w + sx) * 4
                    r += px[i]; g += px[i + 1]; b += px[i + 2]; a += px[i + 3]; n += 1
            j = (y * dw + x) * 4
            out[j], out[j + 1], out[j + 2], out[j + 3] = r // n, g // n, b // n, a // n
    return out

def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

def write_png(path, w, h, px):
    raw = b''.join(b'\x00' + bytes(px[y * w * 4:(y + 1) * w * 4]) for y in range(h))
    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9))
    png += chunk(b'IEND', b'')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(png)

full = resize(render(1024), 1024, 1024, 512, 512)
fg = resize(render(1024, fg=True), 1024, 1024, 512, 512)
rnd = resize(render(1024, round_mask=True), 1024, 1024, 512, 512)
write_png('ui/icon-512.png', 512, 512, full)
write_png('ui/icon-192.png', 192, 192, resize(full, 512, 512, 192, 192))
for d, s in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
    base = f'android/app/src/main/res/mipmap-{d}'
    write_png(f'{base}/ic_launcher.png', s, s, resize(full, 512, 512, s, s))
    write_png(f'{base}/ic_launcher_round.png', s, s, resize(rnd, 512, 512, s, s))
for d, s in [('mdpi', 108), ('hdpi', 162), ('xhdpi', 216), ('xxhdpi', 324), ('xxxhdpi', 432)]:
    write_png(f'android/app/src/main/res/mipmap-{d}/ic_launcher_foreground.png', s, s, resize(fg, 512, 512, s, s))
print('OK icons rendered v4 (visible web, grab cables, stretched files)')
