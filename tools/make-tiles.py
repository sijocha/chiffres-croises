"""Jetons (tex/j-*.webp) : un relief calculé puis éclairé, chiffre non compris. À lancer à la main : python3 tools/make-tiles.py"""
import numpy as np, os
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, map_coordinates
from PIL import Image
W, H, F = 400, 400, 2                       # rendu ; F = réduction finale
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tex')
Y, X = np.mgrid[0:H, 0:W].astype(float) + .5
hexa = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a * (1 - np.clip(t, 0, 1)[..., None]) + b * np.clip(t, 0, 1)[..., None]
def ramp(t, stops):
    t = np.clip(t, 0, 1); xs = [s[0] for s in stops]; cs = np.array([hexa(s[1]) for s in stops])
    return np.stack([np.interp(t, xs, cs[:, k]) for k in range(3)], -1)
def rbox(x0, y0, x1, y1, r):                # distance signée à un rectangle arrondi (négative dedans)
    qx, qy = np.abs(X - (x0 + x1) / 2) - (x1 - x0) / 2 + r, np.abs(Y - (y0 + y1) / 2) - (y1 - y0) / 2 + r
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
def noise(seed, s, sy=None):
    n = gaussian_filter(np.random.default_rng(seed).standard_normal((H, W)), (sy or s, s), mode='wrap'); return (n - n.mean()) / n.std()
def normal(h):
    gy, gx = np.gradient(h); n = np.stack([-gx, -gy, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
L = np.array([-.45, -.65, .62]); L /= np.linalg.norm(L); HV = (L + [0, 0, 1]) / np.linalg.norm(L + [0, 0, 1])
dif = lambda n: np.clip((n * L).sum(-1), 0, 1) / L[2]
spc = lambda n, p: np.clip((n * HV).sum(-1), 0, 1) ** p
T = 0                                       # vus strictement de dessus : aucune épaisseur
FACE = rbox(0, 0, W, H - T, 80); BODY = rbox(0, 0, W, H, 80)
def save(name, rgb, d=BODY, q=88):
    # carré plein : c'est le CSS qui arrondit, au même rayon que la case
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), 'RGB').resize((W // F, H // F), Image.LANCZOS).save(os.path.join(OUT, 'j-' + name + '.webp'), quality=q, method=6)

# ---------- or, vu de dessus : liseré net, fond martelé discret, lumière égale ----------
GOLD = [(0, '#8a5a10'), (.3, '#c08a22'), (.5, '#deae3f'), (.7, '#f0c95f'), (.88, '#fbe392'), (1, '#fff4c4')]
for v in range(3):
    pts = np.random.default_rng(40 + v).uniform(-20, 420, (1500, 2)); d, _ = cKDTree(pts).query(np.stack([X + 3 * noise(50 + v, 5), Y + 3 * noise(60 + v, 5)], -1), k=2)
    h = 1.5 * gaussian_filter(np.clip((d[..., 1] - d[..., 0]) / 7, 0, 1), 1.6); n = normal(gaussian_filter(h, 1.2))
    field = ramp(.6 - .5 * n[..., 1] - .4 * n[..., 0], GOLD)
    rim = np.broadcast_to(hexa('#f3cf6b'), (H, W, 3)) * (1 + .05 * (1 - 2 * Y / H))[..., None]
    img = mix(rim, field, sm(27, 30, -FACE))
    for at, w, c, k in ((28, 2.6, '#9a6714', .85), (0, 4, '#9a6714', .8)):
        img = mix(img, np.broadcast_to(hexa(c), (H, W, 3)), k * np.exp(-((FACE + at) / w) ** 2))
    save('or%d' % v, img)

# ---------- bois noir : fil fin, arêtes satinées ----------
for v in range(2):
    wob = X + 14 * noise(170 + v, 60, 120); g = np.sin(wob / 7.5 + 3 * noise(180 + v, 12, 200)) * .5 + noise(190 + v, 1.1, 60) * .8 + noise(195 + v, 3, 110) * .7
    h = 13 * sm(0, 24, -FACE) + .35 * g; n = normal(gaussian_filter(h, .9))
    col = ramp(.42 + .16 * g, [(0, '#0d0a09'), (.4, '#1f1916'), (.75, '#352a24'), (1, '#54423a')])
    img = col * (.45 + .62 * dif(n))[..., None] + np.array([255, 236, 214]) * (.34 * spc(n, 14) * (.7 + .3 * sm(-1, 1, g)))[..., None] * .55
    
    save('ebene%d' % v, img)

# ---------- touche de clavier : jupe en pente, dessus creusé ----------
top = rbox(44, 16, W - 44, H - 100, 52); k = np.clip(-BODY / np.maximum(-BODY + np.maximum(top, 0), 1e-3), 0, 1)
for name, base in (('clavier0', '#ece5d3'), ('clavier1', '#e2744f')):
    b = hexa(base); g = .9 + 0 * X
    ang = np.arctan2(Y - 170, X - W / 2); sk = .8 + .15 * np.cos(ang + 2.25)      # chaque flanc prend la lumière différemment
    sk = gaussian_filter(sk, 7) * (.8 + .22 * k)
    dish = 1.0 + .085 * np.cos((X - W / 2) / (W / 2 - 44) * 2.6 + .9) * -1 + .05 * (Y - 170) / 170
    rim = .3 * np.exp(-((top + 4) / 3.2) ** 2) * (.5 - .5 * (Y - 170) / 170)
    f = np.where(top < 0, dish + rim, sk); m = sm(-1.5, 1.5, -top); f = sk * (1 - m) + (dish + rim) * m
    f *= 1 + .012 * noise(200, .8); f *= 1 - .3 * sm(7, 0, -BODY)
    save(name, b * f[..., None])

# ---------- verre fumé pour chiffres lumineux ----------
h = 16 * sm(0, 34, -FACE); n = normal(gaussian_filter(h, 2)); c = np.broadcast_to(hexa('#15131a'), (H, W, 3))
gl = np.exp(-(((X - W / 2) / 120) ** 2 + ((Y - 200) / 120) ** 2)); rimL = np.exp(-((FACE + 10) / 7) ** 2)
img = c + np.array([255, 128, 40]) * (.2 * gl + .3 * rimL * sm(120, 380, Y))[..., None] + 255 * (.42 * spc(n, 30) + .07 * sm(170, 60, Y + .35 * X) * sm(18, 24, -FACE))[..., None]
save('lueur', img)

