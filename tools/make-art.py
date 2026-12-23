"""Illustrations imprimées des thèmes (art/*.webp) : dessin au trait, hachures gravées, encres usées et repérage décalé.
À lancer à la main : python3 tools/make-art.py [thème ...]"""
import sys, os, math, numpy as np, cv2
try: import cairo
except ImportError: import cairocffi as cairo
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art'); os.makedirs(OUT, exist_ok=True)
S = 2
def hexa(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
class N1:                                   # bruit lisse à une dimension
    def __init__(s, r): s.v = r.standard_normal(512)
    def __call__(s, x): i = math.floor(x); f = x - i; f = f * f * (3 - 2 * f); return s.v[i & 511] * (1 - f) + s.v[(i + 1) & 511] * f
class Print:
    def __init__(s, W, H, seed, inks):
        s.W, s.H = W, H; s.r = np.random.default_rng(seed); s.n = N1(s.r); s.k = 0; s.inks = inks; s.L = {}
        for name in inks:
            sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W * S, H * S); c = cairo.Context(sf); c.scale(S, S)
            c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_source_rgba(1, 1, 1, 1); s.L[name] = (sf, c)
    def poly(s, c, P, close=True):
        c.new_path(); c.move_to(*P[0]); [c.line_to(*p) for p in P[1:]]
        if close: c.close_path()
    def knock(s, P):                         # réserve le papier : ce qui est devant cache ce qui est derrière
        for _, c in s.L.values(): c.save(); c.set_operator(cairo.OPERATOR_CLEAR); s.poly(c, P); c.fill(); c.restore()
    def flat(s, ink, P, a=1): c = s.L[ink][1]; c.save(); c.set_source_rgba(1, 1, 1, a); s.poly(c, P); c.fill(); c.restore()
    def disc(s, ink, x, y, r, a=1): s.flat(ink, [(x + (r + .5 * s.n(t * .4)) * math.cos(t * math.pi / 60), y + (r + .5 * s.n(t * .4)) * math.sin(t * math.pi / 60)) for t in range(120)], a)
    def line(s, ink, P, w=1.2, wob=.5, taper=False):   # trait de plume : léger tremblé, épaisseur vivante
        c = s.L[ink][1]; s.k += 37.7; Q = []; d = 0
        for (x0, y0), (x1, y1) in zip(P, P[1:]):
            l = math.hypot(x1 - x0, y1 - y0); m = max(1, int(l / 2.5))
            for i in range(m): t = i / m; Q.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, d + l * t))
            d += l
        Q.append((*P[-1], d)); Q = [(x + wob * s.n(s.k + e * .07), y + wob * s.n(s.k + 99 + e * .07), e) for x, y, e in Q]
        for a, b in zip(Q, Q[1:]):
            u = a[2] / max(d, 1); ww = w * (.78 + .3 * s.n(s.k + 200 + a[2] * .05)) * ((1 - u) ** .7 if taper else 1)
            if ww < .16: continue
            c.set_line_width(max(.25, ww)); c.move_to(a[0], a[1]); c.line_to(b[0], b[1]); c.stroke()
    def hatch(s, ink, P, ang, gap, w, tone, bend=0):   # hachures gravées : le trait s'épaissit avec l'ombre
        c = s.L[ink][1]; c.save(); s.poly(c, P); c.clip(); A = np.array(P, float); cx, cy = A.mean(0); R = np.hypot(*(A - [cx, cy]).T).max() + 4
        dx, dy = math.cos(ang), math.sin(ang); o = -R
        while o < R:
            s.k += 13.3; t = -R; g = o + gap * .22 * s.n(s.k); prev = None
            while t < R:
                bb = bend * (t / R) ** 2 * R; x = cx + dx * t - dy * (g + bb) + .35 * s.n(s.k + t * .06); y = cy + dy * t + dx * (g + bb) + .35 * s.n(s.k + 50 + t * .06)
                T = tone(x, y) + .16 * s.n(s.k + 80 + t * .045)
                if prev and T > .1: c.set_line_width(min(gap * .92, w * T * 1.25)); c.move_to(*prev); c.line_to(x, y); c.stroke()
                prev = (x, y); t += 3
            o += gap
        c.restore()
    def scrub(s, ink, x0, x1, y0, y1, n, w, ln, up=1.1, tone=None):   # herbes et caillasse
        for _ in range(n):
            x = s.r.uniform(x0, x1); y = y0 + (y1 - y0) * s.r.random() ** 1.0
            if tone and s.r.random() > tone(x, y): continue
            a = -up + s.r.normal(0, .5); l = ln * s.r.uniform(.4, 1.3); s.line(ink, [(x, y), (x + math.cos(a) * l, y + math.sin(a) * l)], w * s.r.uniform(.6, 1.3), .2, True)
    def done(s, paper, name, q=60, fleck=.5):
        h, w = s.H * S, s.W * S; r = s.r
        def nz(sig): a = r.standard_normal((h, w)).astype(np.float32); a = cv2.GaussianBlur(a, (0, 0), sig) if sig else a; return (a - a.mean()) / a.std()
        lo = cv2.resize(cv2.GaussianBlur(r.standard_normal((h // 8 + 1, w // 8 + 1)).astype(np.float32), (0, 0), 5), (w, h), interpolation=cv2.INTER_CUBIC); lo /= lo.std()
        out = np.ones((h, w, 3), np.float32) * hexa(paper if isinstance(paper, str) else paper[0][1])
        if not isinstance(paper, str):       # ciel dégradé, rendu en grain (Crépuscule)
            y = np.linspace(0, 1, h)[:, None] * s.H + nz(.8) * 9; out = np.stack([np.interp(y, [q[0] if q[0] <= 0 else s.hz + q[0] - 1000 for q in paper], [hexa(q[1])[k] for q in paper]) for k in range(3)], -1).astype(np.float32)
            out += (nz(1.1) * 1.5 + nz(0) * 1.1 + lo * .9)[..., None]
        fx, fy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32)); wx, wy = nz(1.5) * .75, nz(1.5) * .75
        for ink, (col, wear, off, al) in s.inks.items():
            sf = s.L[ink][0]; sf.flush(); st = sf.get_stride() // 4; m = np.frombuffer(bytes(sf.get_data()), np.uint8).reshape(h, st, 4)[:, :w, 3].astype(np.float32) / 255
            m = cv2.remap(m, fx + wx - off[0] * S, fy + wy - off[1] * S, cv2.INTER_LINEAR)
            grain = nz(.85); thr = 1 - wear; void = np.clip((grain + lo * .28 - (2.1 - wear * 5.2)) * 2.6, 0, 1)      # l'encre n'a pas pris partout
            m = np.clip((m - .5) * 1.7 + .5, 0, 1) if al >= 1 else m
            # demi-teintes : jamais de voile uni, toujours des points
            part = (m > .04) & (m < .8); dots = (nz(.75) * .5 + .5 < (m * 2.4 - .7)).astype(np.float32); m = np.where(part & (cv2.GaussianBlur(m, (0, 0), 3) < .8) & s.stip, dots, m) if s.stip is not None else m
            m = m * (1 - void) * min(al, 1); out = out * (1 - m[..., None]) + (hexa(col) + nz(1.2)[..., None] * 2.2) * m[..., None]
        im = np.clip(out, 0, 255).astype(np.uint8)[..., ::-1]; cv2.imwrite(os.path.join(OUT, name + '.webp'), im, [cv2.IMWRITE_WEBP_QUALITY, q]); return im
    stip = None

def ridge(p, x0, y0, x1, y1, amp, n=16):
    k = p.r.uniform(0, 400); return [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n + (amp * p.n(k + i * .9) if 0 < i < n else 0)) for i in range(n + 1)]
def mountain(p, px, py, bl, br, by, col='a', gap=2.7, dark=.95, light=.34, fade=.55):
    L = ridge(p, px, py, bl, by, 2.6); Rr = ridge(p, px, py, br, by, 2.6); H = by - py
    sx = px + (br - bl) * .06; spine = [(px, py)]; x = px
    for i in range(1, 9): x = px + (sx - px) * i / 8 + (3.2 if i % 2 else -2.6) * (i / 5); spine.append((x, py + H * i / 8))
    whole = L[::-1] + Rr[1:]; p.knock(whole)
    f = lambda y: np.clip((py + H * (fade + .42) - y) / (H * .42), 0, 1)
    lf = L[::-1] + spine[1:]; rf = spine[::-1] + Rr[1:]
    al = math.atan2(by - py, bl - px); ar = math.atan2(by - py, br - px)
    p.hatch(col, lf, al + .10, gap, 2.2, lambda x, y: dark * f(y) * (.82 + .18 * math.sin(x * .09 + y * .05)))
    p.hatch(col, lf, al - .75, gap * 1.9, 1.1, lambda x, y: .8 * f(y) * (x > bl + (px - bl) * .45))
    p.hatch(col, rf, ar - .06, gap * 1.45, 1.3, lambda x, y: light * f(y) + .5 * f(y) * math.exp(-((x - px) / (.16 * (br - px))) ** 2))
    for t, l in ((.26, .3), (.46, .36), (.64, .3)):       # contreforts
        a = (px + (br - px) * t * .8, py + H * t * .86 + 2); b = (a[0] - (br - px) * .04, a[1] + H * l); g = (a[0] + (br - px) * .13, b[1])
        p.hatch(col, [a, b, g], ar + .12, gap, 1.9, lambda x, y, a=a, g=g: .95 * f(y) * np.clip((g[1] - y) / (.75 * (g[1] - a[1])), 0, 1))
    p.line('k', L[:int(17 * min(1, fade + .32))], 1.5, .4); p.line('k', Rr[:int(17 * min(1, fade + .32))], 1.5, .4); p.line('k', spine[:6], .9, .5, True)

def fir(p, x, y, h, col='a', k=True):
    w = h * .23; P = [(x, y - h)]; n = 9
    for i in range(1, n + 1): t = i / n; P += [(x + w * t ** .85, y - h + h * t * .95), (x + w * t ** .85 * .62, y - h + h * t * .95 - h * .012)]
    P += [(2 * x - a, b) for a, b in P[:0:-1]]; p.knock(P); p.flat(col, P, .999)
    for i in range(int(h * .55)):
        t = .06 + .92 * i / (h * .55); yy = y - h + h * t * .95; l = w * t ** .85 * p.r.uniform(.72, 1.16)
        for sg in (-1, 1):
            p.line('k', [(x + sg * l * .06, yy - l * .16), (x + sg * l * .6, yy + l * .10), (x + sg * l, yy + l * .26)], 1.15 if sg < 0 else .55, .3, True)
    p.line('k', [(x, y - h * 1.03), (x, y + h * .05)], 1.2, .2)

def palm(p, x, y, h, lean, s=1, seed=0):
    tx, ty = x + lean, y - h; q = lambda t: (x + lean * t ** 1.7, y - h * t)
    w = lambda t: s * (5.2 - 2.6 * t + 2.2 * max(0, .1 - t) * 10)
    P = [(q(t)[0] - w(t), q(t)[1]) for t in np.linspace(0, 1, 26)] + [(q(t)[0] + w(t), q(t)[1]) for t in np.linspace(1, 0, 26)]; p.knock(P); p.flat('k', P)
    for t in np.linspace(.02, .98, int(h / 7)): a = q(t); p.L['k'][1].save(); c = p.L['k'][1]; c.set_operator(cairo.OPERATOR_CLEAR); c.set_line_width(.9); c.move_to(a[0] - w(t) * .1, a[1] + 1.4); c.line_to(a[0] + w(t), a[1] - .8); c.stroke(); c.restore()
    for i, a in enumerate((-176, -146, -114, -72, -38, -8)):
        a = math.radians(a + p.r.normal(0, 4)); l = s * p.r.uniform(58, 72); C = []
        for t in np.linspace(0, 1, 22): C.append((tx + math.cos(a) * l * t, ty + math.sin(a) * l * t * .82 + l * .62 * t * t))
        p.line('k', C, 1.8 * s, .2, True)
        for j, (x0, y0) in enumerate(C[1:], 1):
            t = j / 21; X, Y = C[j - 1]; d = math.atan2(y0 - Y, x0 - X); ll = s * 21 * math.sin(math.pi * min(1, .16 + t * .84)) ** .7
            for sg in (-1, 1):
                for e in (0,): dd = d + sg * (.95 - .35 * t); xx, yy = X + (x0 - X) * e, Y + (y0 - Y) * e; p.line('k', [(xx, yy), (xx + math.cos(dd) * ll * .6, yy + math.sin(dd) * ll * .6 + 1), (xx + math.cos(dd) * ll * .95, yy + math.sin(dd) * ll + ll * .34)], 1.25 * s, .2, True)
    for d in (-4, 1, 5): p.disc('b' if 'b' in p.L else 'k', tx + d * s, ty + 5 * s, 3.1 * s); 

# u : largeur de référence ; hz : ligne d'horizon ; les deux formats partagent la même scène
def craie(p, W, H, hz):
    u = W / 390; p.disc('b', *(p.sun or (W * .735, hz - 128 * u * p.v)), 27 * u)
    mountain(p, W * .92, hz - 84 * u * p.v, W * .52, W * 1.32, hz + 92 * u); mountain(p, W * .20, hz - 60 * u * p.v, -W * .22, W * .55, hz + 92 * u); mountain(p, W * .54, hz - 108 * u * p.v, W * .20, W * .93, hz + 100 * u)
    p.scrub('a', -5, W + 5, hz + 34 * u, hz + 104 * u, int(1500 * u), 1.25, 8, tone=lambda x, y: .95 - .75 * abs((y - hz - 62 * u * p.v) / (46 * u)))
    for _ in range(9): x = p.r.uniform(0, W); y = hz + p.r.uniform(58, 92) * u; p.scrub('k', x - 6, x + 6, y, y + 3, 6, .8, 7, 1.57)
def encre(p, W, H, hz):
    u = W / 390; p.disc('b', *(p.sun or (W * .27, hz - 120 * u * p.v)), 25 * u)
    for _ in range(34): x, y = p.r.uniform(0, W), p.r.uniform(0, hz - 70 * u * p.v); p.disc('l', x, y, p.r.uniform(.5, 1.15))
    mountain(p, W * .72, hz - 78 * u * p.v, W * .25, W * 1.25, hz + 62 * u, dark=.75, light=.25)
    X = np.linspace(-10, W + 10, 14)
    for row, (n, hh, dy) in enumerate(((15, 46, 26), (11, 70, 58), (7, 98, 104))):
        for i in range(n): fir(p, (i + .5 + p.r.uniform(-.32, .32)) * W / n, hz + (dy + p.r.uniform(-6, 6)) * u, hh * u * p.r.uniform(.8, 1.2))
def beton(p, W, H, hz):
    u = W / 390; p.disc('b', *(p.sun or (W * .69, hz - 100 * u * p.v)), 32 * u)
    for i, (yy, amp, t) in enumerate(((-52, 26, .42), (-14, 22, .6), (26, 18, .82), (66, 14, 1))):
        k = 60 * i + 3; P = [(x, hz + yy * u + amp * u * (p.n(k + x / (62 * u)) * .8 + .22 * p.n(k + x / (17 * u)))) for x in range(-8, int(W) + 12, 4)]
        Q = P + [(W + 12, hz + yy * u + 75 * u), (-8, hz + yy * u + 75 * u)]; p.knock(Q); ys = {round(a): b for a, b in P}
        p.hatch('a', Q, 0, 2.7, 2.5, lambda x, y, ys=ys, t=t: t * np.clip(1 - (y - ys.get(round(x / 4) * 4, hz)) / (46 * u), 0, 1)); p.line('k', P, 1.0 + .16 * i, .3)
    for x, y, s in ((.2, -118, 1), (.26, -129, .8), (.33, -114, .7)): x *= W; y = hz + y * u; p.line('k', [(x - 9 * s, y - 3 * s), (x - 4 * s, y - 5 * s), (x, y)], 1.3, .1); p.line('k', [(x, y), (x + 4 * s, y - 5 * s), (x + 9 * s, y - 3 * s)], 1.3, .1)
def chantier(p, W, H, hz):
    u = W / 390; p.disc('b', *(p.sun or (W * .33, hz - 78 * u * p.v)), 42 * u)
    def dune(x0, y0, pk, py, x1, y1, base, t):
        A = [(x0 + (pk - x0) * i / 24, y0 + (py - y0) * (.5 - .5 * math.cos(math.pi * i / 24))) for i in range(25)]; B = [(pk + (x1 - pk) * i / 24, py + (y1 - py) * (1 - (1 - i / 24) ** 1.8)) for i in range(25)]
        C = [(pk + (28 * math.sin(i / 24 * 3.1) + 46 * i / 24) * u, py + (base - py) * i / 24) for i in range(25)]
        p.knock(A + B + [(x1, base), (x0, base)]); f = lambda y: np.clip((base - y) / (.55 * (base - py)), 0, 1)
        p.hatch('a', C + [(x1, base)] + B[::-1], .5, 2.7, 2.4, lambda x, y: t * f(y), .25); p.hatch('a', A + C[1:] + [(x0, base)], -.24, 4.6, 1.1, lambda x, y: .55 * f(y) * np.clip((x - x0) / (pk - x0 + 1), 0, 1), -.2)
        p.line('k', A, 1.4, .3); p.line('k', B, 1.4, .3); p.line('k', C[:19], 1.1, .4, True)
    dune(-60 * u, hz + 40 * u, W * .78, hz - 46 * u * p.v, W + 90 * u, hz + 30 * u, hz + 84 * u, .8); dune(-150 * u, hz + 66 * u, W * .24, hz + 6 * u, W * .86, hz + 82 * u, hz + 112 * u, 1); dune(W * .3, hz + 104 * u, W * .8, hz + 40 * u, W + 160 * u, hz + 100 * u, hz + 142 * u, 1)
def plan(p, W, H, hz):
    u = W / 390; p.disc('b', *(p.sun or (W * .70, hz - 92 * u * p.v)), 31 * u)
    for i in range(7):
        y = hz + (-34 + i * 27) * u; per = (62 + 15 * i) * u; am = (4.5 + 2.4 * i) * u; ph = p.r.uniform(0, per)
        def cr(x, y=y, per=per, am=am, ph=ph): t = ((x + ph) / per) % 1; return y - am * (math.sin(math.pi * t) ** 1.7) * 2 + am * .5 * p.n(x / (40 * u) + y)
        P = [(x, cr(x)) for x in np.arange(-6, W + 8, 2.5)]; p.knock(P + [(W + 8, H), (-6, H)])
        p.line('k', P, 1.2 + .1 * i, .2)
        for j in range(1, 6): p.line('a', [(x, b + j * (3.6 + .5 * i) * u + am * .35 * j * (1 - math.sin(math.pi * (((x + ph) / per) % 1)))) for x, b in P], (2.1 - .3 * j), .5)
        for _ in range(int(9 - i)): x = W * .70 + p.r.normal(0, 16 + 5 * i) * u; p.line('b', [(x - 8 * u, y + 9 * u), (x + 8 * u, y + 9 * u)], 1.7, .3)
def vice(p, W, H, hz):
    u = W / 390; p.disc('b', *(p.sun or (W * .5, hz - 26 * u * p.v)), 78 * u)
    c = p.L['b'][1]
    for i in range(6): c.save(); c.set_operator(cairo.OPERATOR_CLEAR); c.rectangle(0, hz + (-34 + i * 13) * u, W, (1.6 + i * 1.25) * u); c.fill(); c.restore()
    p.knock([(0, hz + 34 * u), (W, hz + 34 * u), (W, H), (0, H)]); p.line('k', [(0, hz + 34 * u), (W, hz + 34 * u)], 1.4, .3)
    for i in range(24):
        y = hz + (38 + i * 4.6 + i * i * .12) * u
        for _ in range(9): x = p.r.uniform(-20, W); l = p.r.uniform(12, 70) * u; p.line('a', [(x, y), (x + l, y)], 1.7, .35)
        for _ in range(3): x = W * .5 + p.r.normal(0, 42) * u; l = p.r.uniform(8, 34) * u; p.line('b', [(x - l, y + 2), (x + l, y + 2)], 2.1, .3)
    palm(p, W * .10, hz + 150 * u, 262 * u * p.v, 26 * u, u * 1.05 * p.v ** .5); palm(p, W * .93, hz + 150 * u, 205 * u * p.v, -20 * u, u * .85 * p.v ** .5)
# encre : (couleur, usure, décalage de repérage, opacité)
T = dict(
    papier=(craie, '#f3ecdd', 11, dict(b=('#e8543f', .22, (1.2, .8), 1), a=('#4d8468', .15, (-.8, .5), 1), k=('#26231f', .08, (0, 0), 1))),
    encre=(encre, '#1b4636', 5, dict(l=('#f3e3b8', .1, (0, 0), 1), b=('#f0a04b', .2, (1, .8), 1), a=('#4f9172', .17, (-.9, .5), 1), k=('#0b241a', .07, (0, 0), 1))),
    beton=(beton, '#ccd6d2', 21, dict(b=('#e9785a', .24, (1.2, .8), 1), a=('#3f8579', .16, (-.8, .4), 1), k=('#22302f', .08, (0, 0), 1))),
    chantier=(chantier, '#f2c04a', 8, dict(b=('#cf4522', .2, (1.4, .8), 1), a=('#a8561c', .16, (-.8, .5), 1), k=('#3a1c0a', .08, (0, 0), 1))),
    plan=(plan, '#1d4069', 4, dict(b=('#f2a65e', .2, (1, .7), 1), a=('#6ea6cd', .17, (-.8, .5), 1), k=('#0a1a30', .07, (0, 0), 1))),
    vice=(vice, [(0, '#3b1a6b'), (900, '#a9308a'), (1032, '#ff7a63'), (1034.5, '#3b1a6b'), (3000, '#3b1a6b')], 6, dict(b=('#ffc061', .16, (1, .6), 1), a=('#e0528f', .17, (-.8, .5), 1), k=('#260f45', .06, (0, 0), 1))))
if __name__ == '__main__':
    for n in sys.argv[1:] or [k for k in T if not os.path.exists(os.path.join(OUT, '..', 'tools', 'art-src', k + '.jpg'))]:
        f, paper, seed, inks = T[n]
        for kind, W, H, hz, v in (('', 390, 844, 640, 1), ('-titre', 390, 330, 122, .72)):
            p = Print(W, H, seed, inks); p.v = v; p.hz = hz; p.sun = dict(papier=(352, 196), encre=(38, 196), beton=(350, 198), chantier=(40, 200), plan=(350, 198)).get(n) if not kind else None; f(p, W, H, hz); im = p.done(paper, n + kind)
            if kind: t = im[10:340, 20:760]; cv2.imwrite(os.path.join(OUT, n + '-mini.webp'), cv2.resize(t, None, fx=.6, fy=.6, interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 66])
