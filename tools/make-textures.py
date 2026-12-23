"""Matières des chevalets (tex/*.webp), calculées puis éclairées. À lancer à la main : python3 tools/make-textures.py
Chaque image est raccordable en largeur."""
import numpy as np, os
from numpy.fft import fft2, ifft2, fftfreq
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
from PIL import Image
W, H = 800, 200
Y, X = np.mgrid[0:H, 0:W].astype(float)
OUT = os.path.join(os.path.dirname(__file__), '..', 'tex')

def noise(seed, sx, sy):
    """bruit lisse et raccordable ; sx, sy = taille des taches en pixels"""
    r = np.random.default_rng(seed).standard_normal((H, W))
    kx, ky = fftfreq(W)[None, :], fftfreq(H)[:, None]
    n = np.real(ifft2(fft2(r) * np.exp(-2 * (np.pi ** 2) * ((kx * sx) ** 2 + (ky * sy) ** 2))))
    return (n - n.mean()) / n.std()
def hexa(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
def mix(a, b, t): t = np.clip(t, 0, 1)[..., None]; return a * (1 - t) + b * t
def ramp(t, stops):
    t = np.clip(t, 0, 1); xs = [s[0] for s in stops]; cs = np.array([hexa(s[1]) for s in stops])
    return np.stack([np.interp(t, xs, cs[:, k]) for k in range(3)], -1)
def light(h, k, spec=0, p=24):
    """éclairage rasant venu d'en haut à gauche"""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = np.gradient(h, axis=0) * 2 * k
    n = np.stack([-gx, -gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    l = np.array([-.42, -.62, .66]); l /= np.linalg.norm(l)
    d = np.clip((n * l).sum(-1), 0, 1); hv = l + np.array([0, 0, 1]); hv /= np.linalg.norm(hv)
    return d / l[2], spec * np.clip((n * hv).sum(-1), 0, 1) ** p
def save(name, rgb, q=82):
    Image.fromarray(np.clip(rgb, 0, 255).astype('uint8')).save(os.path.join(OUT, name + '.webp'), quality=q, method=6)
def voronoi(seed, n, stretch=1.0):
    r = np.random.default_rng(seed); P = np.c_[r.uniform(0, W, n), r.uniform(-20, H + 20, n)]
    A = np.concatenate([P, P + [W, 0], P - [W, 0]]); t = cKDTree(A * [1, stretch])
    d, i = t.query(np.c_[X.ravel(), Y.ravel() * stretch], k=2)
    return d[:, 0].reshape(H, W), d[:, 1].reshape(H, W), (i[:, 0] % n).reshape(H, W)

def wood(name, seed, stops, rings, pore, knot=None):
    warp = noise(seed, 120, 22) * 13 + noise(seed + 1, 40, 9) * 3
    v = Y + warp
    if knot:
        for (cx, cy, s) in knot:
            dx = (X - cx + W / 2) % W - W / 2
            v += s * np.exp(-(dx / 95) ** 2 - ((Y - cy) / 40) ** 2) * np.sign(Y - cy + .01) * -1
    g = .5 + .5 * np.sin(v / rings * 2 * np.pi); g = g ** 1.6
    fib = noise(seed + 2, 46, .8) * .13 + noise(seed + 3, 12, .7) * .07
    c = ramp(.18 + g * .62 + fib + noise(seed + 4, 160, 40) * .07, stops)
    po = np.clip(noise(seed + 5, 11, .7) - 1.35, 0, 1) * pore
    c *= (1 - po[..., None] * .75)
    d, s = light(-po * .8 + fib * .7, .7, 12)
    save(name, c * d[..., None] + s[..., None])

wood('chene', 3, [(0, '#8e5f31'), (.35, '#b98549'), (.7, '#d8ab6c'), (1, '#ecca92')], 23, .5, [(210, 90, 46), (640, 130, 34)])
wood('noyer', 21, [(0, '#1f110a'), (.35, '#42261a'), (.7, '#6d432a'), (1, '#94643f')], 19, .7, [(330, 70, 52), (720, 150, 40)])

# Formica : placage très graphique, veines franches et panneaux tête-bêche, esprit design italien des années 70-80
c = np.zeros((H, W, 3)); pw = 200
for k in range(4):
    x0 = k * pw; xx = (X - x0); m = (xx >= 0) & (xx < pw)
    u = (xx - pw / 2) * (1 if k % 2 else -1); yy = Y - (70 if k % 2 else 130)
    n1 = noise(50 + k, 34, 26); n2 = noise(60 + k, 9, 5)
    r = np.sqrt((yy * 1.0) ** 2 + (u * .52) ** 2 + 60) + n1 * 7 + n2 * .7
    s = np.sin(r / 13.5 * 2 * np.pi)
    thin = np.sin(r / 13.5 * 2 * np.pi + 1.9)
    base = ramp(.5 + noise(70 + k, 30, 3) * .12 + noise(75 + k, 5, 1) * .06, [(0, '#c9541a'), (.5, '#e87427'), (1, '#f59a47')]) if k % 2 == 0 else ramp(.5 + noise(80 + k, 30, 3) * .12 + noise(85 + k, 5, 1) * .06, [(0, '#dfa92f'), (.5, '#f2c65a'), (1, '#fbdd8b')])
    ink = hexa('#2b130c') if k % 2 == 0 else hexa('#7a2413')
    t = np.clip((s - .12) * 3.2 + .5, 0, 1); q = mix(base, ink, t)
    q = mix(q, hexa('#fff0cf'), np.clip((thin - .86) * 9, 0, 1) * .85 * (1 - t))
    c[m] = q[m]
seam = np.minimum(X % pw, pw - X % pw); c *= (1 - .5 * np.exp(-(seam / 1.4) ** 2))[..., None]
gl = np.exp(-((((X * .35 + Y) % 280) - 90) / 34) ** 2) * 26 + noise(99, 3, 3) * 1.5
save('formica', c + gl[..., None])

# Liège aggloméré : granulés, joints sombres, éclats d'écorce
d1, d2, i = voronoi(7, 2300, 1.15); r = np.random.default_rng(8); tone = r.normal(.56, .17, 2300); tone[r.random(2300) < .1] = .12
edge = np.clip((d2 - d1) / 3.2, 0, 1); g = tone[i] + noise(9, 2.2, 2.2) * .07 + noise(10, .8, .8) * .05
c = ramp(g, [(0, '#4a2a14'), (.3, '#9a6433'), (.6, '#c98f52'), (1, '#edc48b')]) * (.68 + .32 * edge)[..., None]
h = edge * 1.5 + noise(11, 1.6, 1.6) * .32 + tone[i] * 1.4; pit = np.clip(noise(12, 2.4, 2) - 1.75, 0, 1); h -= pit * 5; c *= (1 - pit * .75)[..., None]
d, s = light(h, .3, 6); save('liege', c * d[..., None] + s[..., None], 80)

# Skaï capitonné : grain du cuir, plis en losange, boutons de laiton
px, py = 100., 100.; a = (X / px + Y / py); b = (X / px - Y / py)
da, db = np.abs(a - np.round(a)), np.abs(b - np.round(b)); fold = np.minimum(da, db)
puff = (np.sin(np.pi * np.clip(da * 2, 0, 1) / 2) * np.sin(np.pi * np.clip(db * 2, 0, 1) / 2)) ** .55
v1, v2, vi = voronoi(31, 9000); grain = np.clip((v2 - v1) / 2.2, 0, 1)
h = puff * 34 + grain * .9 + noise(33, 7, 7) * .5 - np.exp(-(fold / .012) ** 2) * 3
c = ramp(.36 + puff * .34 + noise(34, 30, 30) * .05, [(0, '#2b1006'), (.4, '#7a3a17'), (.7, '#a9581f'), (1, '#cd7d3c')]) * (.72 + .28 * grain)[..., None]
d, s = light(h, .2, 66, 26); c = c * (.35 + .72 * d)[..., None] + s[..., None] * np.array([1, .9, .76])
for gx in np.arange(0, W + 1, 50):
    for gy in np.arange(0, H + 1, 50):
        if (round(gx / 50) + round(gy / 50)) % 2: continue
        rr = np.hypot((X - gx + W / 2) % W - W / 2, Y - gy)
        c *= (1 - .55 * np.exp(-(rr / 11) ** 2))[..., None]
        bt = np.clip(6.4 - rr, 0, 1); sh = np.clip(1 - np.hypot((X - gx + 2 + W / 2) % W - W / 2, Y - gy + 2.4) / 8.5, 0, 1)
        c = c * (1 - bt[..., None]) + ramp(sh, [(0, '#5d3808'), (.45, '#c48f34'), (.8, '#f8dd8c'), (1, '#fffbe2')]) * bt[..., None]
save('skai', c)

# Chrome cannelé, façon juke-box : chaque cannelure reflète le ciel, l'horizon et le sol
fl = 25.; t = (Y % fl) / fl; ang = (t - .5) * 2 + noise(41, 90, 60) * .035 + noise(42, 260, 200) * .06
env = ramp((ang + 1) / 2, [(0, '#5f7f99'), (.1, '#dbe9f2'), (.26, '#ffffff'), (.4, '#b9ccd8'), (.485, '#7d93a1'), (.5, '#171b20'), (.6, '#3f3a38'), (.72, '#8f8781'), (.86, '#e9e2d8'), (.95, '#a39c97'), (1, '#2b2c30')])
sp = np.exp(-((X - 170) / 34) ** 2) + .7 * np.exp(-((X - 560) / 60) ** 2) + .4 * np.exp(-((X - 640) / 14) ** 2)
c = env * (.9 + .1 * np.sin(X / W * 4 * np.pi))[..., None] + (sp * 42 * (1 - np.abs(ang)))[..., None]
c *= (1 - .55 * np.exp(-((np.minimum(t, 1 - t)) / .045) ** 2))[..., None]; save('chrome', c, 86)

# Velours drapé : plis de rideau, lumière accrochée sur l'arête, poil visible
ph = X / W * 2 * np.pi; fo = .5 + .5 * np.sin(9 * ph + 1.1 * np.sin(2 * ph) + Y / H * .5 + noise(51, 70, 120) * .22)
fo2 = .5 + .5 * np.sin(21 * ph + 1.7 * np.sin(3 * ph + 1) + Y / H * .3)
hh = fo * .78 + fo2 * .22; g = np.gradient(hh, axis=1) * 26
sheen = np.clip(.5 + g * .62, 0, 1) ** 2.2; pile = noise(52, .7, 1.7) * .055 + noise(53, 9, 14) * .035
c = ramp(.06 + hh * .34 + sheen * .5 + pile, [(0, '#1d0006'), (.28, '#65061a'), (.55, '#a80f2c'), (.8, '#dc3350'), (1, '#ff8f9c')]); save('velours', c, 84)

# Néon : mur de briques noires, éclairé en rose par le haut et en bleu par le bas
bh, bw = 28, 80; row = np.floor(Y / bh); bx = (X + (row % 2) * bw / 2) % bw; by = Y % bh
e = np.minimum(np.minimum(bx, bw - bx), np.minimum(by, bh - by)); br = np.clip((e - 1.6) / 2.6, 0, 1)
bid = (np.floor((X + (row % 2) * bw / 2) / bw) % (W / bw) + row * 17).astype(int); rt = np.random.default_rng(5).uniform(-.2, .2, 400)[bid % 400]
h = br * 3.2 + noise(61, 1.4, 1.4) * .42 + noise(62, 5, 4) * .5; d, s = light(h, .7, 26, 14)
c = ramp(.42 + rt + noise(63, 3, 3) * .06, [(0, '#0d0914'), (.5, '#2a2036'), (1, '#4a3b58')]) * (.45 + .55 * br)[..., None] * d[..., None] + s[..., None] * .5
top = np.exp(-(Y / 62) ** 2); bot = np.exp(-((H - 1 - Y) / 58) ** 2); wv = .8 + .2 * np.sin(ph * 2)
c = c * (.6 + top[..., None] * wv[..., None] * np.array([3.6, .8, 2.0]) + bot[..., None] * np.array([.35, 1.9, 2.9])); save('neon', c, 82)

# Ardoise, feutrine, laiton
h = np.zeros((H, W)); lay = noise(71, 90, 14) * 2.2 + noise(72, 24, 5)
h = np.floor(lay * 2.2) * 1.5 + noise(73, 2.4, 1.2) * .55 + noise(74, .8, .8) * .2; d, s = light(gaussian_filter(h, .7, mode='wrap'), .3, 14)
save('ardoise', ramp(.5 + noise(75, 60, 20) * .13 + noise(76, 3, 1) * .05, [(0, '#2c353b'), (.5, '#4d5a61'), (1, '#77868c')]) * (.3 + .72 * d)[..., None] + s[..., None])
fz = sum(np.abs(noise(80 + k, *z)) for k, z in enumerate([(7, .8), (.8, 7), (4, 1.2), (1.2, 4)])) / 4
d, s = light(fz * .9 + noise(86, 1, 1) * .15, .42); save('feutre', ramp(.28 + fz * .36 + noise(87, 40, 40) * .05, [(0, '#0f3a25'), (.5, '#2a7550'), (1, '#64b585')]) * d[..., None], 74)
br = noise(91, 90, .7) * .1 + noise(92, 30, .6) * .06; sw = .5 + .5 * np.sin(ph * 2 + .6) * .8
save('laiton', ramp(.34 + sw * .34 + br + noise(93, 60, 60) * .04, [(0, '#5e3f0e'), (.35, '#a97a24'), (.65, '#dcb455'), (1, '#fff0b8')]), 80)
