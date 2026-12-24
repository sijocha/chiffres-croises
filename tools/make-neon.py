"""Décor de Crépuscule : tex/palmier.svg et tex/ville.svg (dessins originaux). À lancer à la main."""
import math, random, os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tex'); f = lambda v: ('%.1f' % v).rstrip('0').rstrip('.')
def poly(P): return 'M' + 'L'.join(f(x) + ' ' + f(y) for x, y in P) + 'Z'
def palmier():
    r = random.Random(4); H = 560; top = (150, 150); out = []
    tr = lambda t: (96 + 54 * t ** 1.6 + 5 * math.sin(t * 5), H - (H - top[1]) * t); w = lambda t: 8.5 - 4.2 * t + 5 * max(0, .06 - t) * 10
    N = 34; L, R = [], []
    for i in range(N + 1): t = i / N; x, y = tr(t); k = w(t) + (1.1 if i % 2 else 0); L.append((x - k, y)); R.append((x + k, y))
    out.append(poly(L + R[::-1]))
    for a, l in ((-168, 118), (-146, 128), (-121, 122), (-94, 112), (-66, 120), (-40, 128), (-14, 120), (10, 104), (188, 100), (28, 84), (158, 82)):
        a = math.radians(a + r.uniform(-4, 4)); C = [(top[0] + math.cos(a) * l * t, top[1] + math.sin(a) * l * t * .72 + l * .78 * t * t) for t in [i / 26 for i in range(27)]]
        up, dn = [C[0]], [C[0]]
        for i in range(1, 27):
            t = i / 26; (x0, y0), (x1, y1) = C[i - 1], C[i]; d = math.atan2(y1 - y0, x1 - x0); ln = 30 * math.sin(math.pi * min(1, .12 + t * .86)) ** .65 * r.uniform(.8, 1.12)
            for side, B in ((-1, up), (1, dn)):
                q = d + side * (1.05 - .5 * t); tip = (x1 + math.cos(q) * ln, y1 + math.sin(q) * ln + ln * .42); B += [(x0 + (x1 - x0) * .2, y0 + (y1 - y0) * .2), tip, (x1, y1)]
        out.append(poly(up + dn[::-1]))
    open(os.path.join(D, 'palmier.svg'), 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 {H}"><path fill="#06071c" d="{"".join(out)}"/></svg>')
def ville():
    r = random.Random(12); W, Y = 440, 150; s = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 230">']; x = -6; back = []
    while x < W: w = r.randint(20, 38); h = r.randint(34, 84); back.append(f'M{x} {Y}V{Y - h}H{x + w}V{Y}Z'); x += w - 3
    s.append(f'<path fill="#4a1a62" d="{"".join(back)}"/>'); front = []; win = {'#ff5ca8': '', '#00f0ff': '', '#ffb86b': '', '#bc6cff': ''}; edge = ''; tops = []
    x = -4
    while x < W:
        w = r.choice((20, 24, 28, 32, 36)); mid = 1 - abs((x + w / 2) - W / 2) / (W / 2); h = int(r.randint(26, 54) + 62 * max(0, mid) ** 1.3 * r.uniform(.45, 1)); top = Y - h; front.append(f'M{x} {Y}V{top}H{x + w}V{Y}Z')
        if r.random() < .4: front.append(f'M{x + w * .3:.0f} {top}v-6h{w * .4:.0f}v6Z')
        if h > 80: front.append(f'M{x + w / 2 - .8:.1f} {top}v-17h1.600v17Z')
        c0 = r.choice(list(win)); tops.append((x + w / 2, c0, h))
        for yy in range(top + 6, Y - 5, 6):
            for xx in range(x + 4, x + w - 4, 5):
                if r.random() < .42: win[c0 if r.random() < .6 else r.choice(list(win))] += f'M{xx} {yy}h2.600v3h-2.600Z'
        x += w + r.choice((-1, 1, 3))
    s.append(f'<path fill="#0f0e33" d="{"".join(front)}"/>'); s += [f'<path fill="{c}" opacity=".85" d="{d}"/>' for c, d in win.items()]
    s.append(f'<path fill="#0b0f2b" d="M0 {Y}H{W}V230H0Z"/><path fill="#ff5ca8" d="M0 {Y - .8}H{W}v1.600H0Z"/>')
    ref = {c: '' for c in win}
    for cx, c, h in tops:
        for k in range(int(9 + h / 9)):
            y = Y + 3 + k * 3.4 + r.uniform(0, 1.4); l = r.uniform(5, 17) * (1 + k * .04)
            if y < 228: ref[c] += f'M{cx - l / 2 + r.uniform(-4, 4):.1f} {y:.1f}h{l:.1f}v1.300h-{l:.1f}Z'
    s += [f'<path fill="{c}" opacity=".5" d="{d}"/>' for c, d in ref.items()]; s.append('</svg>'); open(os.path.join(D, 'ville.svg'), 'w').write(''.join(s))
palmier(); ville()
