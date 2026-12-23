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


wood('chene', 3, [(0, '#b98a54'), (.5, '#cfa46b'), (1, '#dfba85')], 46, .22)
wood('noyer', 21, [(0, '#4a2c1c'), (.5, '#633f29'), (1, '#7b5238')], 40, .25)
def brushed(name, a, b, c, seed):
    v = .5 + noise(seed, 110, .6) * .11 + noise(seed + 1, 40, .5) * .07 + noise(seed + 2, 90, 60) * .05
    save(name, ramp(v, [(0, a), (.5, b), (1, c)]), 78)
brushed('chrome', '#8f9598', '#bcc1c2', '#e2e5e4', 41); brushed('laiton', '#a5823c', '#cbaa62', '#e6cd92', 91)
def matte(name, a, b, c, seed, sx=.7, sy=.7, amt=.13, k=.1):
    n = noise(seed, sx, sy); d, s = light(n * .5 + noise(seed + 1, 1.6, 1.6) * .4, k)
    save(name, ramp(.5 + n * amt + noise(seed + 2, 40, 40) * .04, [(0, a), (.5, b), (1, c)]) * d[..., None], 72)
matte('ardoise', '#2b3236', '#3c454a', '#525d62', 71, 2.5, .8); matte('feutre', '#1c5238', '#2a6b4a', '#3f8562', 80, 1.6, .7, .16)
matte('velours', '#5c0d1e', '#7c162b', '#9c2a41', 52, .7, 1.6, .16); matte('skai', '#7c4523', '#96582f', '#ad6d40', 33, 1.5, 1.5, .1, .16)
d1, d2, i = voronoi(7, 5200, 1.1); r = np.random.default_rng(8); tone = r.normal(.55, .13, 5200); tone[r.random(5200) < .07] = .05
save('liege', ramp(tone[i] + noise(9, 1, 1) * .05, [(0, '#8a5a30'), (.35, '#bd8a55'), (.65, '#cfa06b'), (1, '#e2bd8c')]), 72)
