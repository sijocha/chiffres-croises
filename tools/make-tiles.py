"""Jetons (tex/j-*.webp) : un relief calculé puis éclairé, chiffre non compris. À lancer à la main : python3 tools/make-tiles.py"""
import numpy as np, os
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, map_coordinates
from PIL import Image
W, H, F = 400, 432, 2                       # rendu ; F = réduction finale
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
T = 34                                      # épaisseur visible sous le jeton
FACE = rbox(0, 0, W, H - T, 80); BODY = rbox(0, 0, W, H, 80)
def save(name, rgb, d=BODY, q=88):
    a = np.clip(.5 - d, 0, 1) * 255; im = np.dstack([np.clip(rgb, 0, 255), a]).astype(np.uint8)
    Image.fromarray(im, 'RGBA').resize((W // F, H // F), Image.LANCZOS).save(os.path.join(OUT, 'j-' + name + '.webp'), quality=q, method=6)

# ---------- or : cadre poli en relief, fond martelé ----------
GOLD = [(0, '#2e1802'), (.16, '#6b4207'), (.34, '#a9741a'), (.5, '#d6a336'), (.64, '#efc65c'), (.78, '#fbe08c'), (.9, '#fff3bf'), (1, '#fffdf0')]
for v in range(3):
    pts = np.random.default_rng(40 + v).uniform(-20, 460, (2300, 2)); d, _ = cKDTree(pts).query(np.stack([X + 3 * noise(50 + v, 5), Y + 3 * noise(60 + v, 5)], -1), k=2)
    peb = gaussian_filter(np.clip((d[..., 1] - d[..., 0]) / 6, 0, 1), 1.3)
    h = 11 * sm(0, 15, -FACE)                                    # arête extérieure adoucie
    h -= 9 * sm(27, 37, -FACE)                                   # creux du fond, derrière le cadre
    h += 3.1 * peb * sm(37, 44, -FACE) + .5 * noise(70 + v, 1.2) * sm(37, 44, -FACE)
    n = normal(gaussian_filter(h, 1.1)); sweep = (X / W * .5 + Y / H * .9)
    env = .54 - .52 * n[..., 1] - .4 * n[..., 0] + .09 * np.sin(sweep * 5.2 + v * 1.3 + 2.2) - .05 * sweep
    top = ramp(env, GOLD)
    edge = .5 + .1 * np.sin(X / W * 9 + v) + .16 * np.cos((Y - H + T) / T * 5) ; side = ramp(edge * .78, GOLD)
    img = mix(side, top, np.clip(.5 - FACE, 0, 1)); img *= (1 - .45 * sm(5, 0, np.abs(FACE)) * (FACE > -3))[..., None]
    save('or%d' % v, img)

# ---------- raku : émail craquelé enfumé, bord de terre noire ----------
GL = [('#f4efe2', '#d9d2bf'), ('#2f9c97', '#0f5f66'), ('#c8693a', '#7a2f22')]
for v in range(3):
    wx, wy = X + 6 * noise(80 + v, 24), Y + 6 * noise(90 + v, 24); rng = np.random.default_rng(100 + v)
    def crack(nb, w):
        d, _ = cKDTree(rng.uniform(-60, 500, (nb, 2))).query(np.stack([wx, wy], -1), k=2); return 1 - sm(0, w, d[..., 1] - d[..., 0])
    c = np.maximum(crack(20, 3.4), .5 * crack(75, 2.2)); halo = gaussian_filter(c, 5)
    lip = -FACE + 5 * noise(110 + v, 20)                         # l'émail s'arrête avant le bord, irrégulier
    gl = sm(15, 21, lip); h = 12 * sm(0, 26, -FACE) + 5 * gl * (1 - .5 * sm(21, 60, lip)) - 1.1 * c * gl + .8 * noise(120 + v, 34)
    n = normal(gaussian_filter(h, 1.4)); a, b = map(hexa, GL[v]); t = .5 + .28 * noise(130 + v, 46) + .1 * noise(140 + v, 14)
    col = mix(np.broadcast_to(a, (H, W, 3)), np.broadcast_to(b, (H, W, 3)), t * (.55 if v == 0 else .95))
    if v: lus = sm(.75, 2.0, noise(150 + v, 38)); col = mix(col, np.broadcast_to(hexa('#d98a4a' if v == 1 else '#37a59c'), (H, W, 3)), lus * .75)
    col = mix(col, np.broadcast_to(hexa('#17120f'), (H, W, 3)), c * .72 + halo * .22)
    clay = hexa('#2b2522') * (1 + .16 * noise(160 + v, 1.6))[..., None]
    img = mix(clay, col, gl) * (.42 + .6 * dif(n))[..., None] + 255 * (.75 * spc(n, 60) + .12 * spc(n, 9))[..., None] * gl[..., None]
    side = clay * (.62 - .3 * np.clip((Y - H + T) / T, 0, 1))[..., None]
    save('raku%d' % v, mix(side, img, np.clip(.5 - FACE, 0, 1)))

# ---------- bois noir : fil fin, arêtes satinées ----------
for v in range(2):
    wob = X + 14 * noise(170 + v, 60, 120); g = np.sin(wob / 7.5 + 3 * noise(180 + v, 12, 200)) * .5 + noise(190 + v, 1.1, 60) * .8 + noise(195 + v, 3, 110) * .7
    h = 13 * sm(0, 24, -FACE) + .35 * g; n = normal(gaussian_filter(h, .9))
    col = ramp(.42 + .16 * g, [(0, '#0d0a09'), (.4, '#1f1916'), (.75, '#352a24'), (1, '#54423a')])
    img = col * (.45 + .62 * dif(n))[..., None] + np.array([255, 236, 214]) * (.34 * spc(n, 14) * (.7 + .3 * sm(-1, 1, g)))[..., None] * .55
    side = col * (.7 - .4 * np.clip((Y - H + T) / T, 0, 1))[..., None]
    save('ebene%d' % v, mix(side, img, np.clip(.5 - FACE, 0, 1)))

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

# ---------- laque sombre pour chiffres métalliques ----------
h = 13 * sm(0, 30, -FACE); n = normal(gaussian_filter(h, 2)); c = mix(np.broadcast_to(hexa('#1c3d4a'), (H, W, 3)), np.broadcast_to(hexa('#0c1f2b'), (H, W, 3)), Y / H)
img = c * (.5 + .55 * dif(n))[..., None] * (1 + .03 * noise(210, .7))[..., None] + 255 * (.5 * spc(n, 26))[..., None] * .5
save('laque', mix(c * .5, img, np.clip(.5 - FACE, 0, 1)))

# ---------- verre fumé pour chiffres lumineux ----------
h = 16 * sm(0, 34, -FACE); n = normal(gaussian_filter(h, 2)); c = np.broadcast_to(hexa('#15131a'), (H, W, 3))
gl = np.exp(-(((X - W / 2) / 120) ** 2 + ((Y - 200) / 120) ** 2)); rimL = np.exp(-((FACE + 10) / 7) ** 2)
img = c + np.array([255, 128, 40]) * (.2 * gl + .3 * rimL * sm(120, 380, Y))[..., None] + 255 * (.42 * spc(n, 30) + .07 * sm(170, 60, Y + .35 * X) * sm(18, 24, -FACE))[..., None]
save('lueur', mix(np.array([70, 30, 12]) * (1.3 - np.clip((Y - H + T) / T, 0, 1))[..., None], img, np.clip(.5 - FACE, 0, 1)))

# ---------- gomme : dôme souple et translucide ----------
G = rbox(0, 0, W, H, 128); r = np.clip(-G / 150, 0, 1); h = 92 * np.sqrt(np.clip(1 - (1 - r) ** 2, 0, 1)); n = normal(gaussian_filter(h, 3))
for v, (a, b) in enumerate((('#ff7f9d', '#e23a6c'), ('#5fd0c0', '#1b9a94'), ('#ffc14d', '#f08a1c'))):
    img = mix(np.broadcast_to(hexa(a), (H, W, 3)), np.broadcast_to(hexa(b), (H, W, 3)), sm(.15, 1, (1 - r) ** 1.6 + .12)) * (.72 + .3 * dif(n))[..., None]
    img += 255 * (.85 * spc(n, 90) + .1 * spc(n, 8))[..., None] + hexa(a) * (.4 * sm(.0, 1, Y / H) ** 3 * (1 - r) ** 2)[..., None]
    save('gomme%d' % v, img, G)
