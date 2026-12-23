"""Prépare une photo de matière unie pour le fond d'un thème : python3 tools/import-matiere.py <thème> <photo> [contraste]
La lumière est égalisée et la moyenne calée sur la couleur du thème, pour se fondre avec les barres du téléphone."""
import sys, os, numpy as np, cv2
COL = dict(papier='#f2ead8', encre='#1b4636', beton='#ccd6d2', chantier='#f2c04a', plan='#1d4069', vice='#3b1a6b')
n, src = sys.argv[1:3]; k = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art')
a = cv2.imread(src); a = cv2.resize(a, (1170, round(a.shape[0] * 1170 / a.shape[1])), interpolation=cv2.INTER_AREA)[:2080].astype(np.float32)
lo = cv2.resize(cv2.GaussianBlur(cv2.resize(a, None, fx=.125, fy=.125, interpolation=cv2.INTER_AREA), (0, 0), 7), (a.shape[1], a.shape[0]), interpolation=cv2.INTER_CUBIC)
c = np.array([int(COL[n][i:i + 2], 16) for i in (5, 3, 1)], np.float32)
o = np.clip(c + (a - lo) * k, 0, 255).astype(np.uint8)
cv2.imwrite(os.path.join(OUT, n + '.webp'), o, [cv2.IMWRITE_WEBP_QUALITY, 70])
cv2.imwrite(os.path.join(OUT, n + '-mini.webp'), o[:330:, :780][::2, ::2], [cv2.IMWRITE_WEBP_QUALITY, 70])
print(n, o.shape, o.reshape(-1, 3).mean(0)[::-1].round(), (a - lo).std().round(1))
