"""Décor de Crépuscule : tex/palmier.svg (dessin original). À lancer à la main."""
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
    open(os.path.join(D, 'palmier.svg'), 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 {H}"><path fill="#120718" d="{"".join(out)}"/></svg>')
palmier()
