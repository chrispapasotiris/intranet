import zlib, struct, math, os

BG = (4, 164, 192)
DARK = (22, 24, 26)
HUB = (0.46, 0.52)

def cubic(p0, p1, p2, p3, n=26):
    pts = []
    for i in range(n + 1):
        t = i / n
        a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3
        pts.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
                    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return pts

def polyline(pts, w, col=DARK):
    return [(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, col) for i in range(len(pts) - 1)]

CABLES = []
NODES = []
exits = [
    ((0.30, 0.34), (0.22, 0.20), (-0.06, 0.10)),
    ((0.62, 0.28), (0.70, 0.12), (0.78, -0.06)),
    ((0.72, 0.55), (0.90, 0.58), (1.06, 0.64)),
    ((0.55, 0.72), (0.58, 0.90), (0.62, 1.06)),
    ((0.28, 0.66), (0.12, 0.74), (-0.06, 0.82)),
]
for node, ctrl, out in exits:
    CABLES += polyline(cubic(HUB, (HUB[0] + (node[0] - HUB[0]) * 0.4, HUB[1] + (node[1] - HUB[1]) * 0.5 + 0.03), node, node), 0.009)
    CABLES += polyline(cubic(node, ctrl, ctrl, out), 0.008)
    NODES.append((node[0], node[1], 0.016))
cross = [((0.30, 0.34), (0.62, 0.28), 0.06), ((0.72, 0.55), (0.55, 0.72), 0.05),
         ((0.28, 0.66), (0.30, 0.34), -0.05), ((0.62, 0.28), (0.72, 0.55), -0.04)]
for a, b, sag in cross:
    mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag)
    CABLES += polyline(cubic(a, mid, mid, b), 0.007)
sp = []
for i in range(61):
    t = i / 60
    r = 0.014 + 0.052 * t
    ang = t * 4.2 * math.pi
    sp.append((HUB[0] + r * math.cos(ang), HUB[1] + r * math.sin(ang)))
CABLES += polyline(sp, 0.010)

FILES = [
    dict(t='folder', cx=0.36, cy=0.44, rot=0.42, s=0.075, shade=(176, 176, 176)),
    dict(t='doc',    cx=0.58, cy=0.40, rot=-0.35, s=0.070, shade=(182, 182, 182)),
    dict(t='image',  cx=0.50, cy=0.63, rot=0.26, s=0.065, shade=(172, 172, 172)),
    dict(t='video',  cx=0.66, cy=0.62, rot=-0.21, s=0.060, shade=(178, 178, 178)),
    dict(t='folder', cx=0.18, cy=0.78, rot=-0.24, s=0.130, shade=(208, 208, 208)),
    dict(t='code',   cx=0.62, cy=0.87, rot=0.14, s=0.120, shade=(214, 214, 214)),
    dict(t='image',  cx=0.80, cy=0.16, rot=0.17, s=0.170, shade=(226, 226, 226)),
    dict(t='video',  cx=0.84, cy=0.80, rot=0.10, s=0.180, shade=(230, 230, 230)),
    dict(t='doc',    cx=0.16, cy=0.20, rot=-0.14, s=0.190, shade=(234, 234, 234)),
]
for f in FILES:
    mid = ((f['cx'] + HUB[0]) / 2 + 0.03, (f['cy'] + HUB[1]) / 2 + 0.05)
    CABLES += polyline(cubic((f['cx'], f['cy']), mid, mid, HUB), 0.0055)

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

def local(f, u, v):
    dx, dy = u - f['cx'], v - f['cy']
    c, s = math.cos(f['rot']), math.sin(f['rot'])
    return dx * c + dy * s, -dx * s + dy * c

def file_hit(f, lx, ly):
    s = f['s']
    h = s * (0.85 if f['t'] == 'folder' else 1.25)
    if f['t'] == 'folder':
        return (abs(lx) < s / 2 and abs(ly) < h / 2) or \
               (-s / 2 < lx < -s / 2 + 0.42 * s and -h / 2 - 0.16 * s < ly < -h / 2)
    if abs(lx) < s / 2 and abs(ly) < h / 2:
        if f['t'] == 'doc' and lx > s / 2 - 0.22 * s and ly < -h / 2 + 0.22 * s:
            return False
        return True
    return False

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
    return False

def render(N, fg=False, round_mask=False):
    px = bytearray(N * N * 4)
    if not fg:
        px[:] = bytes((BG[0], BG[1], BG[2], 255)) * (N * N)
    scale = 0.62 if fg else 1.0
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
        cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
        rad = math.hypot(x2 - x1, y2 - y1) / 2 + r
        X0, X1, Y0, Y1 = bbox(cx, cy, rad)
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
    for f in FILES:
        s = f['s']
        h = s * (0.85 if f['t'] == 'folder' else 1.25)
        rad = math.hypot(s, h) / 2 + 0.16 * s
        X0, X1, Y0, Y1 = bbox(f['cx'], f['cy'], rad)
        for y in range(Y0, Y1):
            for x in range(X0, X1):
                u, v = uv(x, y)
                lx, ly = local(f, u, v)
                if file_hit(f, lx, ly):
                    put(x, y, DARK if glyph_hit(f, lx, ly) else f['shade'])
    if round_mask:
        for y in range(N):
            v0 = (y + 0.5) / N
            for x in range(N):
                u0 = (x + 0.5) / N
                if math.hypot(u0 - 0.5, v0 - 0.5) > 0.5:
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
print('OK icons rendered v3 (fast stamp rasterizer)')
