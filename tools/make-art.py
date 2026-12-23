"""Compositions géométriques des thèmes (art/*.webp), esprit Bauhaus : grands aplats, encres superposées, grain de sérigraphie.
À lancer à la main : python3 tools/make-art.py [thème ...]"""
import sys, os, math, numpy as np, cv2
try: import cairo
except ImportError: import cairocffi as cairo
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art'); S = 2.4
hexa = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
def path(c, k, a):
    c.new_path(); d = math.radians
    if k == 'disc': c.arc(a[0], a[1], a[2], 0, 2 * math.pi)
    elif k == 'half': c.arc(a[0], a[1], a[2], d(a[3]), d(a[3] + 180)); c.close_path()              # a[3] : début de l'arc (0 = bas, 180 = haut)
    elif k == 'quart': c.move_to(a[0], a[1]); c.arc(a[0], a[1], a[2], d(a[3]), d(a[3] + 90)); c.close_path()
    elif k == 'ring': c.arc(a[0], a[1], a[2], d(a[4]), d(a[5])); c.arc_negative(a[0], a[1], a[3], d(a[5]), d(a[4])); c.close_path()
    elif k == 'rect': c.rectangle(*a)
    elif k == 'poly': c.move_to(*a[0]); [c.line_to(*p) for p in a[1:]]; c.close_path()
    elif k == 'bar':                                                                                # x0, y0, x1, y1, épaisseur
        x0, y0, x1, y1, w = a; l = math.hypot(x1 - x0, y1 - y0); nx, ny = -(y1 - y0) / l * w / 2, (x1 - x0) / l * w / 2
        c.move_to(x0 + nx, y0 + ny); c.line_to(x1 + nx, y1 + ny); c.line_to(x1 - nx, y1 - ny); c.line_to(x0 - nx, y0 - ny); c.close_path()
def render(name, W, H, paper, inks, shapes, mult, seed, q, grad=None):
    w, h = round(W * S), round(H * S); r = np.random.default_rng(seed)
    def nz(sig): a = r.standard_normal((h, w)).astype(np.float32); a = cv2.GaussianBlur(a, (0, 0), sig) if sig else a; return a / a.std()
    lo = cv2.resize(cv2.GaussianBlur(r.standard_normal((h // 8 + 1, w // 8 + 1)).astype(np.float32), (0, 0), 6), (w, h), interpolation=cv2.INTER_CUBIC); lo /= lo.std()
    out = np.ones((h, w, 3), np.float32) * hexa(paper) + (nz(1.2) * 1.3 + nz(0) * 1.0 + lo * .7)[..., None]
    fx, fy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32)); ex, ey = nz(1.6) * .24, nz(1.6) * .24
    for i, (ink, col) in enumerate(inks.items()):
        sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h); c = cairo.Context(sf); c.scale(S, S)
        for s in shapes:
            if s[0].lstrip('-') != ink: continue
            c.set_operator(cairo.OPERATOR_CLEAR if s[0][0] == '-' else cairo.OPERATOR_OVER); c.set_source_rgba(1, 1, 1, 1); path(c, s[1], s[2:] if s[1] != 'poly' else s[2]); c.fill()
        sf.flush(); m = np.frombuffer(bytes(sf.get_data()), np.uint8).reshape(h, sf.get_stride() // 4, 4)[:, :w, 3].astype(np.float32) / 255
        off = (.5 * (-1) ** i, .35 * (i % 2)); m = cv2.remap(m, fx + ex - off[0] * S, fy + ey - off[1] * S, cv2.INTER_LINEAR)
        void = np.clip((nz(.8) + lo * .35 - 1.95) * 2.2, 0, 1) * .75; m = (m * (1 - void) * (.985 + .015 * nz(2)))[..., None]
        k = np.ones((h, w, 3), np.float32) * hexa(col)
        if grad and ink in grad:                                                                    # dégradé rendu en grain : réservé à Crépuscule
            y0, y1, c1 = grad[ink]; t = np.clip((np.arange(h)[:, None] / S - y0) / (y1 - y0) + nz(.7) * .13, 0, 1)[..., None]; k = k * (1 - t) + hexa(c1) * t
        k = k + nz(1.2)[..., None] * 1.8
        out = out * (1 - m) + (out * k / 255 * 1.06 if mult else k) * m
    im = np.clip(out, 0, 255).astype(np.uint8)[..., ::-1]; cv2.imwrite(os.path.join(OUT, name + '.webp'), im, [cv2.IMWRITE_WEBP_QUALITY, q]); return im
# Fond : 390×844, le plateau couvre à peu près y 230-568, le chevalet y 690-750.  Boîte : 390×330, le titre commence à y 118.
T = dict(
    papier=('#f2ead8', dict(j='#f3bd48', r='#e8644a', v='#4f9482'), True, [
        ('r', 'disc', 286, 668, 128), ('v', 'half', 104, 668, 104, 0), ('j', 'half', 104, 668, 104, 180), ('v', 'rect', 0, 666, 390, 5),
        ('j', 'quart', 390, 0, 176, 90), ('v', 'disc', 30, 200, 17), ('r', 'rect', 60, 183, 34, 34)], [
        ('r', 'disc', 262, 118, 96), ('v', 'half', 104, 118, 84, 180), ('j', 'rect', 188, 0, 74, 118), ('v', 'rect', 0, 116, 390, 5), ('j', 'half', 104, 121, 84, 0), ('r', 'disc', 104, 88, 15), ('v', 'quart', 390, 330, 150, 180)]),
    encre=('#1b4636', dict(v='#2f7257', c='#f1e2bd', o='#ee8a3c'), False, [
        ('v', 'disc', 0, 844, 318), ('-v', 'disc', 0, 844, 262), ('v', 'disc', 0, 844, 206), ('o', 'half', 292, 652, 70, 180), ('c', 'half', 292, 656, 70, 0), ('v', 'poly', [(390, 60), (390, 240), (210, 240)]), ('o', 'disc', 34, 200, 17), ('c', 'rect', 66, 197, 60, 6)], [
        ('v', 'disc', 0, 170, 168), ('-v', 'disc', 0, 170, 134), ('v', 'disc', 0, 170, 100), ('o', 'half', 268, 72, 54, 180), ('c', 'half', 268, 75, 54, 0), ('v', 'poly', [(390, 20), (390, 330), (170, 330)]), ('c', 'rect', 172, 30, 6, 88)]),
    beton=('#ccd6d2', dict(b='#f4f6f1', t='#3d8f84', r='#ec7a5c'), False, [
        ('b', 'disc', 128, 676, 142), ('t', 'rect', 214, 580, 176, 96), ('r', 'half', 302, 676, 88, 0), ('t', 'quart', 128, 676, 96, 90), ('t', 'rect', 0, 186, 22, 34), ('t', 'rect', 30, 186, 22, 34), ('r', 'rect', 60, 186, 22, 34), ('b', 'quart', 390, 0, 190, 90)], [
        ('b', 'disc', 128, 104, 92), ('t', 'rect', 220, 26, 170, 78), ('r', 'half', 305, 104, 74, 0), ('t', 'quart', 128, 104, 60, 180), ('r', 'disc', 252, 58, 14), ('t', 'rect', 0, 250, 390, 80)]),
    chantier=('#f2c04a', dict(c='#fbeec9', r='#d24a26', m='#6d3516'), False, [
        ('r', 'half', 78, 652, 78, 180), ('m', 'half', 78, 656, 78, 0), ('c', 'half', 234, 652, 78, 0), ('r', 'disc', 234, 612, 26), ('m', 'half', 390, 652, 78, 180), ('r', 'half', 390, 656, 78, 0), ('c', 'disc', 352, 196, 27), ('r', 'half', 352, 196, 27, 90), ('m', 'rect', 0, 194, 72, 6)], [
        ('r', 'half', 84, 104, 74, 180), ('m', 'half', 84, 108, 74, 0), ('c', 'half', 232, 24, 74, 0), ('m', 'disc', 232, 46, 15), ('m', 'half', 380, 104, 74, 180), ('r', 'half', 380, 108, 74, 0), ('c', 'rect', 158, 108, 148, 222)]),
    plan=('#1d4069', dict(b='#3f78a8', c='#e9f0ea', a='#f2a65e'), False, [
        ('b', 'poly', [(0, 844), (0, 640), (204, 844)]), ('b', 'bar', -20, 560, 290, 870, 34), ('c', 'bar', 60, 560, 370, 870, 7), ('a', 'disc', 300, 640, 58), ('b', 'quart', 390, 844, 130, 180), ('c', 'half', 38, 204, 26, 135), ('b', 'poly', [(390, 0), (390, 150), (240, 0)])], [
        ('b', 'bar', -30, 40, 260, 330, 40), ('b', 'bar', 50, -30, 390, 310, 14), ('c', 'bar', 100, -30, 440, 310, 6), ('a', 'disc', 300, 66, 48), ('c', 'half', 72, 54, 34, 135)]),
    vice=('#3b1a6b', dict(p='#8b2a94', o='#ff5f8f', j='#ffc65c'), False, [
        ('o', 'disc', 195, 640, 138), *[('-o', 'rect', 0, 628 + i * 19, 390, 2 + i * 1.9) for i in range(8)], ('p', 'half', 0, 700, 92, 270), ('p', 'half', 390, 700, 92, 90), ('p', 'quart', 390, 0, 180, 90), ('j', 'disc', 32, 200, 17), ('o', 'rect', 60, 183, 34, 34), ('p', 'rect', 0, 796, 390, 48)], [
        ('p', 'rect', 0, 0, 78, 330), ('p', 'rect', 312, 0, 78, 330), ('o', 'disc', 195, 118, 98), *[('-o', 'rect', 78, 74 + i * 13, 234, 1.6 + i * 1.5) for i in range(9)], ('j', 'half', 39, 66, 39, 180), ('j', 'half', 351, 66, 39, 0)]))
GR = dict(vice=({'o': (520, 760, '#ffc65c')}, {'o': (24, 190, '#ffc65c')}))
if __name__ == '__main__':
    for i, n in enumerate(sys.argv[1:] or T):
        paper, inks, mult, bg, box = T[n]; g = GR.get(n, (None, None))
        render(n, 390, 844, paper, inks, bg, mult, 11 + i, 72, g[0]); im = render(n + '-titre', 390, 330, paper, inks, box, mult, 31 + i, 74, g[1])
        cv2.imwrite(os.path.join(OUT, n + '-mini.webp'), cv2.resize(im[:round(165 * S)], (444, 188), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 74])
