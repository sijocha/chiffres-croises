"""Met une illustration 9:16 (tools/art-src/<thème>.jpg) aux formats du jeu : fond, boîte de l'accueil et vignette.
Le ciel est prolongé vers le haut et l'astre déplacé là où le plateau ne le cache pas."""
import os, sys, numpy as np, cv2
D = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(D, '..', 'art'); S = 2.6
# astre : centre et rayon (fractions de la largeur, de la hauteur, de la largeur) ; place dans le fond et sur la boîte (en px, écran de 390)
T = dict(papier=dict(sun=(.790, .1288, .0735), bg=(352, 194, 27), box=(187, 42, 25), peak=.586, top=46))
for n in sys.argv[1:] or T:
    t = T[n]; im = cv2.imread(os.path.join(D, 'art-src', n + '.jpg')); W = round(390 * S)
    im = cv2.resize(im, (W, round(im.shape[0] * W / im.shape[1])), interpolation=cv2.INTER_AREA); h = im.shape[0]
    cx, cy, r = round(t['sun'][0] * W), round(t['sun'][1] * h), round(t['sun'][2] * W); R = r + 8
    sun = im[cy - R:cy + R, cx - R:cx + R].copy(); g = np.hypot(*np.mgrid[-R:R, -R:R] + .5); m = np.clip((r + 3 - g) / 2.5, 0, 1).astype(np.float32)
    # le papier pris juste en dessous rebouche la place de l'astre
    pt = im[cy + 2 * R:cy + 4 * R, cx - R:cx + R].astype(np.float32); f = np.clip((R - g) / 5, 0, 1)[..., None]; q = im[cy - R:cy + R, cx - R:cx + R]; q[:] = pt * f + q * (1 - f)
    H = round(844 * S); add = H - h; sky = im[:add + 40][::-1]; bg = np.vstack([sky[:add], im]) if add > 0 else im[-H:]
    def put(a, x, y, rr):
        k = rr * S / r; z = cv2.resize(sun, None, fx=k, fy=k, interpolation=cv2.INTER_AREA).astype(np.float32); mm = cv2.resize(m, (z.shape[1], z.shape[0]))[..., None]
        x0, y0 = round(x * S - z.shape[1] / 2), round(y * S - z.shape[0] / 2); c = max(0, -y0); d = a[y0 + c:y0 + z.shape[0], x0:x0 + z.shape[1]]; d[:] = d * (1 - mm[c:]) + z[c:] * mm[c:]
    y0 = round(t['peak'] * h) - round(t['top'] * S); box = im[y0:y0 + round(330 * S)].copy(); put(bg, *t['bg']); put(box, *t['box'])
    w = lambda a, s, q: cv2.imwrite(os.path.join(OUT, n + s + '.webp'), a, [cv2.IMWRITE_WEBP_QUALITY, q])
    w(bg, '', 74); w(box, '-titre', 76); w(cv2.resize(box[:round(165 * S)], (444, 188), interpolation=cv2.INTER_AREA), '-mini', 74)
    print(n, h, add, 'papier', '#%02x%02x%02x' % tuple(int(v) for v in np.median(bg[:300].reshape(-1, 3), 0)[::-1]))
