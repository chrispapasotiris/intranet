import zlib, struct, math, os

BG = (4, 164, 192)
ASH = (151, 151, 151)
WIRE = (143, 143, 143)
FILE = (210, 210, 210)
STREAK = (181, 181, 181)

def segs():
    S = []
    nodes = []
    for k in range(8):
        a = k * math.pi / 4
        nx, ny = 0.5 + 0.30 * math.cos(a), 0.5 + 0.30 * math.sin(a)
        nodes.append((nx, ny))
        S.append((0.5 + 0.13 * math.cos(a), 0.5 + 0.13 * math.sin(a), nx, ny, 0.012, WIRE))
    for k in range(8):
        x1, y1 = nodes[k]; x2, y2 = nodes[(k + 2) % 8]
        S.append((x1, y1, x2, y2, 0.007, WIRE))
    return S, nodes

SEGS, NODES = segs()
FILES = []
STREAKS = []
for i, deg in enumerate([20, 80, 140, 200, 260, 320]):
    a = math.radians(deg)
    cx, cy = 0.5 + 0.40 * math.cos(a), 0.5 + 0.40 * math.sin(a)
    rot = math.atan2(0.5 - cy, 0.5 - cx) + math.pi / 2 + (0.35 if i % 2 else -0.3)
    FILES.append((cx, cy, rot, 0.085, 0.115))
    dx, dy = math.cos(a), math.sin(a)
    px, py = -dy, dx
    for off in (-0.022, 0.022):
        STREAKS.append((cx + dx * 0.085 + px * off, cy + dy * 0.085 + py * off,
                        cx + dx * 0.145 + px * off, cy + dy * 0.145 + py * off, 0.007, STREAK))

def dseg(u, v, s):
    x1, y1, x2, y2 = s[0], s[1], s[2], s[3]
    dx, dy = x2 - x1, y2 - y1
    t = max(0.0, min(1.0, ((u - x1) * dx + (v - y1) * dy) / (dx * dx + dy * dy)))
    return math.hypot(u - (x1 + t * dx), v - (y1 + t * dy))

def sample(u, v):
    for s in SEGS + STREAKS:
        if dseg(u, v, s) < s[4] / 2:
            return s[5]
    d = math.hypot(u - 0.5, v - 0.5)
    if abs(d - 0.13) < 0.011 or d < 0.05:
        return ASH
    for nx, ny in NODES:
        if math.hypot(u - nx, v - ny) < 0.021:
            return WIRE
    for cx, cy, rot, w, h in FILES:
        dx, dy = u - cx, v - cy
        c, s = math.cos(rot), math.sin(rot)
        lx, ly = dx * c + dy * s, -dx * s + dy * c
        if abs(lx) < w / 2 and abs(ly) < h / 2:
            if lx > w / 2 - 0.028 and ly < -h / 2 + 0.028:
                continue
            return FILE
    return None

def render(N, fg=False, round_mask=False):
    px = bytearray(N * N * 4)
    for y in range(N):
        v0 = (y + 0.5) / N
        for x in range(N):
            u0 = (x + 0.5) / N
            u, v = (0.5 + (u0 - 0.5) / 0.62, 0.5 + (v0 - 0.5) / 0.62) if fg else (u0, v0)
            col = sample(u, v)
            i = (y * N + x) * 4
            if col:
                px[i], px[i + 1], px[i + 2], px[i + 3] = col[0], col[1], col[2], 255
            elif not fg:
                px[i], px[i + 1], px[i + 2], px[i + 3] = BG[0], BG[1], BG[2], 255
            if round_mask and math.hypot(u0 - 0.5, v0 - 0.5) > 0.5:
                px[i + 3] = 0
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

full = render(512)
fg = render(512, fg=True)
rnd = render(512, round_mask=True)
write_png('ui/icon-512.png', 512, 512, full)
write_png('ui/icon-192.png', 192, 192, resize(full, 512, 512, 192, 192))
for d, s in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
    base = f'android/app/src/main/res/mipmap-{d}'
    write_png(f'{base}/ic_launcher.png', s, s, resize(full, 512, 512, s, s))
    write_png(f'{base}/ic_launcher_round.png', s, s, resize(rnd, 512, 512, s, s))
for d, s in [('mdpi', 108), ('hdpi', 162), ('xhdpi', 216), ('xxhdpi', 324), ('xxxhdpi', 432)]:
    write_png(f'android/app/src/main/res/mipmap-{d}/ic_launcher_foreground.png', s, s, resize(fg, 512, 512, s, s))
print('OK icons rendered')
