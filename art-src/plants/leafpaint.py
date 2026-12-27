"""Painted leaf maps (26 Dec 2026), no photograph in them. python3 art-src/plants/leafpaint.py [id ...]
public/assets/plants/<id>-{leaf,relief,tint}.webp, 128 x 512, row 0 = the leaf's TIP; channels as in leafbake.py, whose tools it uses:
leaf R shade x2 / G pale (veins, midrib) / B back tint / A outline; relief R,G slopes + B wax; tint = colour x2 (blotches, a redder rim)."""
import os, sys, numpy as np
from leafbake import W, H, u, t, au, sst, vnoise, relief_of, save
def noise(k, s): return vnoise(u * k + 9, t * k * 4 + 5, s) * 0.6 + vnoise(u * k * 2.3, t * k * 9.2, s + 3) * 0.4
def pinnate(n, slope, sharp=6):                      # side veins leaving the midrib and curving to the tip
    ph = t * n - np.power(au, 1.25) * slope
    return np.power(np.clip(np.cos(2 * np.pi * ph), 0, 1), sharp)
def tint(s, amt=0.16, edge=(1, 1, 1), e=0.0, speck=0.0):
    a, b, c = noise(1.6, s), noise(4.5, s + 20), noise(14, s + 40)
    v = 1 + amt * (a - 0.5) * 1.6 + amt * (b - 0.5)
    rgb = np.stack([v * (1 + 0.35 * amt * (b - 0.5) * 2), v, v * (1 - 0.5 * amt * (a - 0.5) * 2)], -1)
    rim = sst(0.82, 1.0, np.maximum(au, sst(0.9, 1.0, t)))[..., None] * e
    rgb = rgb * (1 - rim) + rgb * np.array(edge) * rim
    if speck: rgb = rgb * (1 - speck * sst(0.80, 0.86, c)[..., None])
    return np.clip(0.5 * rgb, 0, 1)
def pack(LEN, HW, mid_w, vein, vdepth, alpha=None, pk=0.0, pale=0.5, vpale=0.18, wax=1.0, seed=1, ridge=1, **k):
    x = u * HW; mid = sst(mid_w, 0.0, au) * sst(1.02, 0.9, t)
    v = vein * sst(mid_w * 0.6, mid_w * 2.0, au) * sst(1.0, 0.86, au)
    puck = noise(5, seed)
    shade = 0.5 - 0.05 * v + 0.05 * (1 - v) * (noise(3, seed + 7) - 0.4) - 0.05 * sst(mid_w * 2.5, mid_w, au) * (1 - mid)
    a = np.ones_like(u) if alpha is None else alpha
    leaf = np.stack([shade, pale * mid + vpale * v, 0.85 * np.ones_like(u), a], -1)
    hgt = ridge * (-0.022 * HW * np.exp(-((x / (mid_w * HW)) ** 2)) - vdepth * v) + pk * (puck - 0.5) * sst(0.05, 0.3, au)
    return leaf, relief_of(hgt, LEN, HW, wax * sst(1.0, 0.75, au) * (0.75 + 0.25 * noise(8, seed + 2))), tint(seed, **k)
soft = lambda d, w=0.05: np.clip(d / w + 0.5, 0, 1)
def teeth(n, depth, lean=0.35):                      # a toothed margin: the outline as a fraction of the sheet's half width
    f = (t * n + au * lean) % 1.0
    return 1 - depth * f
def ginger():                                        # close parallel side veins running to the tip
    return pack(10, 1.3, 0.055, pinnate(34, 9, 2), 0.004, seed=3, amt=0.14, edge=(1.25, 1.1, 0.7), e=0.5, vpale=0.1)
def pinna(): return pack(2.5, 0.36, 0.09, pinnate(13, 1.6), 0.004, alpha=soft(teeth(13, 0.3) - au - 0.02, 0.06), seed=5, amt=0.12, wax=0.7)
def lace():                                          # a pinna cut into pinnules nearly to its rib
    n = 11; f = (t * n - au * 0.7) % 1.0; gap = np.abs(f - 0.5) * 2; half = 0.76 - 0.3 * np.power(au, 1.6)
    lobe = soft(half - gap, 0.16) * soft(0.97 - 0.12 * np.sin(np.pi * f * 5) ** 2 - au, 0.06)
    return pack(3, 0.5, 0.07, np.power(np.clip(1 - gap, 0, 1), 3) * 0.8, 0.004, alpha=np.maximum(lobe, soft(0.13 - au, 0.05)), seed=7, amt=0.14, wax=0.5)
def crimson():                                       # lobed, wavy strap: 9 rounded lobes a side
    n = 9; f = (t * n - 0.15 * au) % 1.0; edge = 1 - 0.34 * np.power(np.abs(f - 0.5) * 2, 3) * sst(0.0, 0.12, t)
    return pack(9, 0.9, 0.06, pinnate(9, 0.8, 5), 0.02, alpha=soft(edge - au, 0.05), pk=0.03, pale=0.8, vpale=0.16, seed=11, amt=0.3, edge=(1.5, 0.9, 1.25), e=0.7)
def sword():                                         # veins that follow the margin, with cross veins
    arc = np.abs(((au * 3.5) % 1.0) - 0.5) * 2; cross = pinnate(26, 1.2, 14) * 0.5
    return pack(7, 1.1, 0.06, np.maximum(np.power(1 - arc, 5), cross), 0.012, pk=0.012, seed=13, amt=0.18, edge=(1.2, 1.0, 0.7), e=0.4, speck=0.12, vpale=0.05, pale=0.25)
def javafern(): return pack(7, 0.75, 0.07, pinnate(12, 1.1, 5), 0.018, pk=0.05, seed=17, amt=0.22, vpale=0.12, speck=0.3, edge=(1.3, 0.95, 0.6), e=0.5)
def anubias(): return pack(4, 1.05, 0.05, pinnate(15, 1.9, 4), 0.012, seed=19, amt=0.14, pk=0.008, edge=(1.2, 1.12, 0.8), e=0.4)
def small(): return pack(1.1, 0.5, 0.07, pinnate(6, 0.9, 5), 0.006, seed=23, amt=0.2, vpale=0.1, edge=(1.35, 0.95, 0.65), e=0.45, speck=0.15)
def fig():                                           # creeping fig: a small heart, a little lopsided, its veins hardly showing from above
    x = t * 1.02; lob = np.where(u > 0, 1.0, 0.88)
    edge = np.where(x < 0.24, np.power(np.clip(x / 0.24, 0, 1), 0.42), np.power(np.clip(np.cos(np.pi / 2 * (x - 0.24) / 0.78), 0, 1), 0.72)) * 0.95 * lob
    return pack(1.0, 0.45, 0.06, pinnate(5, 0.9, 6), 0.008, alpha=soft(edge - au, 0.07), seed=31, amt=0.26, vpale=0.07, pale=0.3, pk=0.006, edge=(1.4, 1.0, 0.7), e=0.4)
def shingle():                                       # Marcgravia: a round, blunt leaf with a heart-shaped foot, pale netted veins on dark satin, the margin coppery
    y = (t - 0.5) / 0.5; edge = np.power(np.clip(1 - np.power(np.abs(y), 2.4), 0, 1), 0.5) * (1 - 0.06 * sst(0.7, 1, t)); edge = np.where(t < 0.12, edge * sst(-0.02, 0.09, t + 0.05 * (au > 0.25)), edge)
    return pack(1.5, 0.7, 0.05, np.maximum(pinnate(6, 1.3, 7), pinnate(19, -2.2, 12) * 0.3), 0.01, alpha=soft(edge - au, 0.06), seed=37, amt=0.24, vpale=0.1, pale=0.3, pk=0.01, edge=(1.9, 0.9, 0.6), e=0.75)
def ivy():                                           # Hedera helix: five lobes, the pale veins running out to each lobe's tip
    x, y = u * 0.5, t - 0.2; r = np.hypot(x, y); a = np.abs(np.arctan2(x, y)); ang, ln = np.radians([0, 52, 112]), [0.78, 0.6, 0.4]
    lobes = [l * np.exp(-1.25 * np.power(np.abs(a - b), 1.15)) for b, l in zip(ang, ln)]; R = np.maximum(np.maximum.reduce(lobes), 0.24 * sst(np.pi, 2.2, a))        # (pointed lobes, shallow bays between)
    veins = np.maximum.reduce([np.exp(-((r * np.sin(np.clip(np.abs(a - b), 0, np.pi / 2)) / 0.011) ** 2)) * (r < l * 0.92) for b, l in zip(ang, ln)])
    return pack(2.2, 1.1, 0.012, np.maximum(veins, 0.35 * np.power(np.clip(np.cos((r * 46) - a * 7), 0, 1), 9)), 0.012, alpha=soft(R - r, 0.02), seed=41, amt=0.22, vpale=0.2, pale=0.12, pk=0.012, edge=(1.2, 0.95, 0.75), e=0.3)
def monstera():                                      # oval windows either side of the midrib, one between each pair of side veins
    n = 7; ph = t * n - np.power(au, 1.25) * 1.0; f = (ph % 1.0) - 0.5; row = np.floor(ph)
    size = 0.8 + 0.35 * np.sin(row * 2.4 + np.sign(u) * 1.3); on = sst(0.1, 0.18, t) * sst(0.86, 0.74, t)
    d = np.sqrt((f / 0.30) ** 2 + ((au - 0.47) / 0.27) ** 2) / np.maximum(0.35, size)
    alpha = np.where(on > 0.5, soft(d - 0.85, 0.12), 1.0)
    return pack(4.6, 1.7, 0.04, np.power(np.clip(np.cos(2 * np.pi * ph), 0, 1), 8), 0.03, alpha=alpha, pk=0.01, seed=29, amt=0.14, vpale=0.07)
def lady():                                          # SeedThree's fern frond (MIT, CREDITS.md), laid straight along its rachis: stem base at t = 0, tip at t = 1; 256 wide
    from PIL import Image, ImageFilter
    WW = 256; t = ((np.arange(H) + 0.5) / H)[::-1][:, None] * np.ones((1, WW)); u = (((np.arange(WW) + 0.5) / WW) * 2 - 1)[None, :] * np.ones((H, 1)); au = np.abs(u)
    src = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../raw/retired-plants/cards/fern.png')).convert('RGBA'); im = np.asarray(src, float) / 255
    def blur(a, r): return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), float) / 255
    n = im.shape[0]; A, B = np.array([0.246, 0.957]) * n, np.array([0.918, 0.04]) * n; D = B - A; P = np.array([-D[1], D[0]]) * 0.33
    X, Y = A[0] + D[0] * t + P[0] * u, A[1] + D[1] * t + P[1] * u
    def at(a):                                        # bilinear, nothing outside the picture
        x, y = np.clip(X, 0, n - 1.01), np.clip(Y, 0, n - 1.01); xi, yi = x.astype(int), y.astype(int); fx, fy = x - xi, y - yi
        return (a[yi, xi] * (1 - fx) * (1 - fy) + a[yi, xi + 1] * fx * (1 - fy) + a[yi + 1, xi] * (1 - fx) * fy + a[yi + 1, xi + 1] * fx * fy) * ((X >= 0) & (Y >= 0) & (X < n) & (Y < n))
    solid = (im[..., 3] > 0.6).astype(float); w = np.maximum(blur(solid, 6), 1e-2); a = at(im[..., 3])
    c = np.stack([at(np.where(solid > 0, im[..., k], np.clip(blur(im[..., k] * solid, 6) / w, 0, 1))) for k in range(3)], -1); on = a > 0.6
    lum = np.maximum(c @ np.array([0.3, 0.6, 0.1]), 0.02); m = lum[on].mean(); q = c / lum[..., None]; q = q / q[on].mean(0)
    leaf = np.stack([0.5 * np.power(np.clip(lum / m, 0.3, 1.8), 0.85), 0.16 * np.exp(-((au / 0.02) ** 2)), 0.85 * np.ones_like(u), np.clip((a - 0.15) / 0.6, 0, 1)], -1)
    return leaf, relief_of(0.03 * blur(a, 2.5), 10, 1.6, 0.5 * np.ones_like(u)), np.clip(0.5 * np.clip(q, 0.6, 1.6), 0, 1)
BUILD = dict(lady=lady, ginger=ginger, pinna=pinna, lace=lace, crimson=crimson, sword=sword, javafern=javafern, anubias=anubias, small=small, fig=fig, shingle=shingle, ivy=ivy, monstera=monstera)
if __name__ == '__main__':
    for pid in (sys.argv[1:] or list(BUILD)):
        leaf, rel, tn = BUILD[pid]()
        save(leaf, pid, 'leaf', 'RGBA'); save(rel, pid, 'relief', 'RGBA'); save(tn, pid, 'tint', 'RGB'); print('wrote', pid)
