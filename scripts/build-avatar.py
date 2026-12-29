"""Gera public/avatar.bin: corpo-base de 175 cm (cm, y para cima, z para a frente) e o short.
O corpo é um campo de distância com uniões suaves, convertido em malha. O app deforma essa malha em tempo real.
Uso: python3 scripts/build-avatar.py public/avatar.bin   (precisa de numpy e scikit-image)"""
import struct, sys
import numpy as np
from skimage.measure import marching_cubes

S = 0.8
X, Y, Z = np.meshgrid(np.arange(0, 45, S, np.float32), np.arange(-1.4, 178, S, np.float32), np.arange(-17.5, 19, S, np.float32), indexing="ij")

def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def ell(c, r):
    x, y, z = (X - c[0]) / r[0], (Y - c[1]) / r[1], (Z - c[2]) / r[2]
    k0 = np.sqrt(x * x + y * y + z * z) + 1e-6
    k1 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2) + 1e-6
    return k0 * (k0 - 1) / k1
def bone(a, b, ts, rs):
    a, b = np.array(a, float), np.array(b, float); v = b - a; L = v @ v
    t = np.clip(((X - a[0]) * v[0] + (Y - a[1]) * v[1] + (Z - a[2]) * v[2]) / L, 0, 1)
    d = np.sqrt((X - a[0] - t * v[0]) ** 2 + (Y - a[1] - t * v[1]) ** 2 + (Z - a[2] - t * v[2]) ** 2)
    return d - np.interp(t, ts, rs)
g = lambda v, c, s: np.exp(-((v - c) / s) ** 2)
step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

# ── Tronco: seções superelípticas ao longo da altura ──
P = np.array([[82, 14.6, 9.0, -.6], [88, 16.8, 10.2, -.7], [93, 16.6, 10.3, -.4], [99, 15.2, 9.7, .1], [104, 14.2, 9.4, .4], [109, 13.7, 9.2, .4], [116, 14.6, 9.9, .1],
              [123, 15.9, 10.7, -.3], [130, 16.6, 10.9, -.6], [136, 15.6, 9.4, -1.2], [141, 12, 7.4, -1.9], [146, 7.4, 6.2, -1.7], [150, 5.6, 5.6, -1.2]])
yc = np.clip(Y, P[0, 0], P[-1, 0]); a, b, c = (np.interp(yc, P[:, 0], P[:, i]) for i in (1, 2, 3))
# suaviza os vértices da interpolação linear
a, b, c = ((np.interp(np.clip(yc - 2.5, 82, 150), P[:, 0], P[:, i]) + 2 * v + np.interp(np.clip(yc + 2.5, 82, 150), P[:, 0], P[:, i])) / 4 for i, v in ((1, a), (2, b), (3, c)))
zz = Z - c; k = ((X / a) ** 2.3 + (np.abs(zz) / b) ** 2.3) ** (1 / 2.3) + 1e-6
dr = np.sqrt(X * X + zz * zz) * (1 - 1 / k); dr = np.where(k < .3, -np.minimum(a, b) * .7, dr)
torso = np.where(np.abs(Y - yc) > 0, np.sqrt(np.maximum(dr, 0) ** 2 + (Y - yc) ** 2), dr)
torso = smin(torso, bone((2, 151, -2.6), (15.5, 142.3, -2.2), [0, 1], [3.6, 3.2]), 4)          # trapézio
torso = smin(torso, ell((12.6, 124.5, -4.2), (4.4, 15, 5.6)), 6)                                   # dorsal
torso = smin(torso, ell((7.9, 130.6, 7.0), (8.2, 5.6, 3.6)), 3)                              # peitoral
torso = smin(torso, bone((1.5, 143.4, 4.2), (16, 143.6, .5), [0, 1], [1.2, 1.3]), 2.5)         # clavícula
torso = smin(torso, ell((7.6, 86.8, -6.6), (7.9, 8.2, 6.6)), 3.2)                              # glúteo
front, back = step(0, 5, Z), step(0, 5, -Z)
mid = step(97, 102, Y) * (1 - step(120, 126, Y))
torso += front * (.4 * g(X, 0, 1.1) * step(97, 101, Y) * (1 - step(138, 142, Y)) + mid * (.32 * g(X, 7.1, 1.5) + .3 * (g(Y + X * .12, 107.0, 1.2) + g(Y - X * .05, 112.7, 1.2) + g(Y - X * .22, 118.2, 1.2)) * (1 - step(3.5, 7, X))))
torso += front * .4 * np.exp(-((Y - (88 + X * .72)) / 1.1) ** 2) * step(4, 7, X) * (1 - step(12, 15, X))
torso += back * 1.0 * g(X, 0, 1.3) * step(92, 98, Y) * (1 - step(136, 144, Y))

# ── Braço ──
SH, EL, WR = (16.4, 140.0, -1.2), (26.4, 112.4, -1.6), (34.2, 89.0, 1.6)
upper = bone(SH, EL, [0, .3, .55, .85, 1], [4.7, 4.5, 4.3, 3.8, 3.7])
arm = smin(upper, ell((17.6, 138.4, -1.0), (5.0, 7.6, 5.9)), 3)                                # deltoide
arm = smin(arm, ell((22.0, 125.2, 1.0), (3.4, 7.6, 3.1)), 2)                                   # bíceps
arm = smin(arm, ell((22.4, 126.6, -3.8), (3.3, 8.4, 3.0)), 2)                                  # tríceps
fore = bone(EL, WR, [0, .18, .3, .55, .8, 1], [3.6, 4.15, 4.1, 3.3, 2.6, 2.45])
fore = smin(fore, ell((28.0, 106.5, .9), (2.9, 6.6, 2.9)), 2)
arm = smin(arm, fore, 1.8)
D = np.array(WR) - np.array(EL); D /= np.linalg.norm(D)
at = lambda u, z=0, m=0: (WR[0] + D[0] * u - m, WR[1] + D[1] * u - m * .3, WR[2] + D[2] * u * .6 + z)
hand = smin(bone(at(1), at(7.6, 1.9), [0, 1], [2.0, 1.7]), bone(at(1), at(7.6, -1.7), [0, 1], [2.0, 1.6]), 1.6)
for z, l, m in ((3.1, 7.6, 1.6), (1.05, 8.5, 1.8), (-.95, 7.9, 2.0), (-2.8, 6.1, 1.9)):
    f = smin(bone(at(7.2, z * .93), at(7.2 + l * .5, z, m * .3), [0, 1], [.98, .9]), bone(at(7.2 + l * .5, z, m * .3), at(7.2 + l, z * .95, m), [0, 1], [.9, .72]), .35)
    hand = smin(hand, f, .5)
hand = smin(hand, smin(bone(at(1.5, 1.8), at(4.8, 4.5, .6), [0, 1], [1.4, 1.15]), bone(at(4.8, 4.5, .6), at(8.0, 5.2, 1.0), [0, 1], [1.1, .85]), .5), 1.1)
arm = smin(arm, hand, 1.6)

# ── Perna ──
HP, KN, AN = (9.2, 86.0, -.4), (10.2, 48.0, .2), (10.7, 9.0, -2.4)
leg = bone(HP, KN, [0, .2, .45, .75, .92, 1], [9.2, 9.2, 8.6, 6.8, 5.4, 5.0])
leg = smin(leg, ell((10.4, 68, 3.0), (6, 14, 4.8)), 3)
leg = smin(leg, ell((13.6, 60, 1.8), (3.4, 10.5, 4.0)), 2.6)
leg = smin(leg, ell((7.3, 54.6, 2.6), (2.7, 5.2, 2.8)), 2)
leg = smin(leg, ell((9.6, 66, -4.0), (5, 13, 3.8)), 3)
leg = smin(leg, ell((10.2, 49.2, 3.8), (2.7, 3.4, 2.0)), 1.6)
shin = bone(KN, AN, [0, .2, .45, .75, .92, 1], [4.9, 5.0, 4.5, 3.2, 2.8, 2.9])
shin = smin(shin, ell((8.4, 37.0, -3.2), (3.3, 8.6, 3.3)), 2)
shin = smin(shin, ell((12.6, 38.6, -2.8), (2.9, 8.4, 3.2)), 2)
leg = smin(leg, shin, 2)
foot = smin(ell((10.7, 4.0, -4.6), (3.0, 4.2, 3.6)), ell((11.0, 5.2, 1.5), (3.3, 4.2, 6.4)), 2.5)
foot = smin(foot, ell((11.6, 2.5, 7.4), (4.5, 2.5, 6.6)), 2.4)
for x, z, r in ((8.6, 13.2, 1.45), (10.7, 13.6, 1.05), (12.4, 12.9, .98), (13.8, 11.9, .92), (15.0, 10.6, .88)): foot = smin(foot, ell((x, 1.35, z), (r, 1.25, 2.2)), .8)
leg = smax(smin(leg, foot, 2), -Y, .8)

# ── Cabeça ──
neck = smin(bone((0, 144, -2.6), (0, 158, -.6), [0, 1], [5.7, 5.2]), bone((2.0, 144.5, 3.0), (5.6, 159.5, -2), [0, 1], [1.0, 1.2]), 2)
head = smin(ell((0, 166, -1.0), (7.4, 9.0, 9.3)), ell((0, 158.6, 2.6), (5.7, 6.4, 6.2)), 3.4)
head = smin(head, ell((0, 154.4, 6.4), (2.7, 2.2, 2.4)), 2)
head = smin(head, ell((3.0, 167.6, 6.6), (3.4, 1.0, 1.6)), 1.8)
head = smin(head, ell((4.3, 161.4, 4.8), (2.2, 1.7, 2.2)), 2.4)
head = smax(head, -ell((3.1, 164.9, 9.6), (2.2, 1.25, 1.9)), 1.4)
head = smin(head, ell((3.0, 164.7, 6.5), (1.7, 1.25, 1.55)), .4)
head = smin(head, smin(bone((0, 166.4, 7.8), (0, 161.8, 10.0), [0, 1], [.75, 1.15]), ell((1.0, 161.2, 8.6), (.95, .8, 1.1)), .8), .9)
head = smin(head, smin(ell((0, 158.5, 7.9), (2.3, .62, 1.05)), ell((0, 157.2, 7.8), (2.0, .72, 1.0)), .25), .7)
head = smin(head, smax(ell((7.5, 163.4, -1.2), (.95, 3.1, 1.9)), -ell((8.6, 163.6, -.6), (.7, 1.9, 1.0)), .4), .7)
hair_line = (166.9 + 2.2 * step(2, 8, Z) + 1.5 * step(6, 2, X) * step(3, 7, Z)) - 9.5 * step(1.5, -4.5, Z)
hair = smax(ell((0, 166.3, -1.2), (8.1, 9.9, 10.05)), hair_line - Y, .5)

body = smin(torso, neck, 3)
armpit = smin(body, arm, 2.4)
body = smin(smin(armpit, leg, 3.2), head, 1.8)
body = np.minimum(body, hair)

# ── Short: tecido liso, com folga e barra reta ──
cloth = smin(smin(torso, ell((0, 84, 2.2), (11, 9, 8.2)), 5), bone(HP, KN, [0, .2, .5, 1], [9.4, 9.4, 9.1, 8.9]), 6)
cloth = smax(smax(cloth - .75, Y - 97.0, .5), 63.0 - Y, .5)

def mesh(d):
    full = np.concatenate([d[:0:-1], d], 0)
    v, f, _, _ = marching_cubes(full, 0, spacing=(S, S, S)); v += np.array([X[-1, 0, 0] * -1, Y.min(), Z.min()])
    # relaxa a malha sem encolher (Taubin)
    n = len(v); e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); deg = np.bincount(e.ravel(), minlength=n)[:, None]
    for it in range(8):
        s = np.zeros_like(v)
        for i in range(3): s[:, i] = np.bincount(e[:, 0], v[e[:, 1], i], n) + np.bincount(e[:, 1], v[e[:, 0], i], n)
        v = v + (.5 if it % 2 == 0 else -.52) * (s / deg - v)
    return v, f
def sample(field, v):
    from scipy.ndimage import map_coordinates
    q = np.stack([np.abs(v[:, 0]) / S, (v[:, 1] - Y.min()) / S, (v[:, 2] - Z.min()) / S]); return map_coordinates(field, q, order=1, mode="nearest")
def pack(v, f, colour):
    dT, dA = sample(smin(torso, neck, 3), v), sample(arm, v)
    w = step(-2.0, 3.2, dT - dA) * (1 - step(2, 5, dA)) * (v[:, 1] < 150)
    return struct.pack("<II", len(v), len(f)) + np.round(v * 100).astype("<i2").tobytes() + np.round(w * 255).astype("u1").tobytes() + colour.astype("u1").tobytes() + b"\0" * (-(8 * len(v)) % 4) + f.astype("<u2").tobytes() + b"\0" * (-(6 * len(f)) % 4)

v, f = mesh(body); dark = (1 - step(.05, .75, sample(hair, v))) * (v[:, 1] > 154) * 255
cover = (v[:, 1] < 95) & (v[:, 1] > 65.5) & (sample(arm, v) > 1.5)
f = f[~cover[f].all(1)]                                                                        # sob o short não há corpo
used = np.unique(f); m = np.full(len(v), -1); m[used] = np.arange(len(used)); v, f, dark = v[used], m[f], dark[used]
sv, sf = mesh(cloth); assert max(len(v), len(sv)) < 65536
open(sys.argv[1], "wb").write(b"FAV1" + pack(v, f, dark) + pack(sv, sf, np.zeros(len(sv))))
print("corpo", v.shape, f.shape, "short", sv.shape, sf.shape, v.min(0).round(1), v.max(0).round(1))
