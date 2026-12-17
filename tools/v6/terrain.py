# v6 terrain: GSI DEM (dem_png z14, 10 m mesh) -> smoothed height field on the game grid (20 m), water filled from the
# banks, road / rail bridges over water burned in -> data/h/PX_PZ.bin (per 6.4 km pack, 321x321 int16 dm, row deltas)
# usage: python3 -I tools/v6/terrain.py DEMDIR data/world.json data/tiles OUTDIR [preview.png]
import sys, os, math, glob, json, struct, base64
import numpy as np
from PIL import Image
from scipy import ndimage as nd
DEM, WJ, TD, OUT = sys.argv[1:5]
PREV = sys.argv[5] if len(sys.argv) > 5 else None
A9 = math.cos(35.64 * math.pi / 180) * 111320; R9 = 110950
def lonlat(x, z): return (139.755 + x / A9, 35.64 - z / R9)
Z = 14
# ---- mosaic
fs = glob.glob(DEM + '/*.png')
xs = [int(os.path.basename(f).split('_')[0]) for f in fs]; ys = [int(os.path.basename(f).split('_')[1][:-4]) for f in fs]
X0, X1, Y0, Y1 = min(xs), max(xs), min(ys), max(ys)
print('tiles', len(fs), X0, X1, Y0, Y1, flush=True)
M = np.full(((Y1 - Y0 + 1) * 256, (X1 - X0 + 1) * 256), np.nan, np.float32)
for f, x, y in zip(fs, xs, ys):
    a = np.asarray(Image.open(f).convert('RGB')).astype(np.int64)
    v = (a[..., 0] << 16) | (a[..., 1] << 8) | a[..., 2]
    h = np.where(v < (1 << 23), v, v - (1 << 24)).astype(np.float32) * 0.01
    h[v == (1 << 23)] = np.nan
    M[(y - Y0) * 256:(y - Y0 + 1) * 256, (x - X0) * 256:(x - X0 + 1) * 256] = h
print('mosaic', M.shape, np.nanmin(M), np.nanmax(M), flush=True)
# NaN-aware gaussian (sigma 2.5 px ~ 20 m)
ok = ~np.isnan(M); Mz = np.where(ok, M, 0).astype(np.float32)
num = nd.gaussian_filter(Mz, 2.5); den = nd.gaussian_filter(ok.astype(np.float32), 2.5)
Ms = np.where(den > 0.3, num / np.maximum(den, 1e-6), np.nan).astype(np.float32); del num, den, Mz
# ---- sample on the game grid
S = 20; GX0, GZ0 = -44800, -51200; NX, NZ = 4481, 5441
gx = GX0 + S * np.arange(NX); gz = GZ0 + S * np.arange(NZ)
lon = 139.755 + gx / A9; lat = 35.64 - gz / R9
px = ((lon + 180) / 360 * 2 ** Z - X0) * 256 - 0.5
r = np.radians(lat); py = ((1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * 2 ** Z - Y0) * 256 - 0.5
PY, PX = np.meshgrid(py, px, indexing='ij')
F = nd.map_coordinates(Ms, [PY, PX], order=1, mode='nearest', cval=np.nan).astype(np.float32)
nanm = nd.map_coordinates(np.isnan(Ms).astype(np.float32), [PY, PX], order=1, mode='nearest') > 0.01
F[nanm] = np.nan; del Ms, PY, PX, M
print('grid', F.shape, flush=True)
# ---- water mask (coarse 16 m + fine 8 m core)
W = json.load(open(WJ))
def dec(m, nib):
    b = base64.b64decode(m['rle']); out = np.zeros(m['W'] * m['H'], np.uint8); o = 0; i = 0
    def vr():
        nonlocal i
        v = 0; s = 0
        while True:
            c = b[i]; i += 1; v |= (c & 127) << s; s += 7
            if not c & 128: return v
    while o < len(out) and i < len(b):
        v = vr(); c = vr()
        if v: out[o:o + c] = v
        o += c
    return out.reshape(m['H'], m['W'])
cm = W['ext']['mask']; fm = W['ext']['fine']
C = dec(cm, 1); Fm = dec(fm, 0)
GXm, GZm = np.meshgrid(gx, gz)
ci = np.clip(((GXm - cm['X0']) // cm['cell']).astype(int), 0, cm['W'] - 1); cj = np.clip(((GZm - cm['Z0']) // cm['cell']).astype(int), 0, cm['H'] - 1)
MK = C[cj, ci]
fi = ((GXm - fm['X0']) // 8).astype(int); fj = ((GZm - fm['Z0']) // 8).astype(int)
inf = (fi >= 0) & (fj >= 0) & (fi < fm['W']) & (fj < fm['H'])
MK[inf] = Fm[fj[inf], fi[inf]]
wet = (MK == 0) | (MK == 5)
del C, Fm, ci, cj, fi, fj
land = ~wet & ~np.isnan(F)
print('water cells', wet.sum(), 'nan', np.isnan(F).sum(), flush=True)
# ---- fill water / no-data from the nearest bank, smoothed away from the shore
d, (ii, jj) = nd.distance_transform_edt(~land, return_indices=True)
fill = F[ii, jj]
sm = nd.gaussian_filter(fill, 8)
w = np.clip((d - 2) / 10, 0, 1)
fill2 = fill * (1 - w) + sm * w
F = np.where(land, F, fill2).astype(np.float32)
# land: light extra smoothing (one cell) so slopes read as slopes, not steps
F = np.where(land, nd.gaussian_filter(F, 0.8), F).astype(np.float32)
# water surface: flat-ish and below every bank -> the lowest land within ~400 m, smoothed, never above the nearest bank;
# on land the water plane is kept 3 m under the ground (the ground edge along the water gets a quay wall in the game)
INF = 1e6
Lm = nd.minimum_filter(np.where(land, F, INF), size=21)
Lm = np.where(Lm >= INF / 2, F, Lm)
d2, (i2, j2) = nd.distance_transform_edt(~land, return_indices=True)
near = F[i2, j2]
Wv = np.minimum(Lm, near)
wm = (~land).astype(np.float32)
Ws = nd.gaussian_filter(np.where(land, 0, Wv), 2) / np.maximum(nd.gaussian_filter(wm, 2), 1e-3)
Wv = np.minimum(np.minimum(Ws, Lm), near)
G = np.where(land, F - 3.0, Wv - 0.6).astype(np.float32)   # water surface field (unburned)
# ---- bridges: road / rail polylines over water -> straight profile between the banks
def cell(x, z): return (z - GZ0) / S, (x - GX0) / S
def samp(A, x, z):
    j, i = cell(x, z); return float(nd.map_coordinates(A, [[j], [i]], order=1, mode='nearest')[0])
def isw(x, z):
    j, i = int(round((z - GZ0) / S)), int(round((x - GX0) / S))
    return 0 <= j < NZ and 0 <= i < NX and wet[j, i]
lines = []
for e in W['edges']: lines.append((e[4], e[5] / 10 if e[5] else 6))
for r in W['rails']:
    p = r['path'] if isinstance(r['path'], list) else json.loads(r['path'])
    lines.append((p, 3.5))
for f in glob.glob(TD + '/*.bin'):
    px_, pz_ = map(int, os.path.basename(f)[:-4].split('_'))
    b = open(f, 'rb').read(); dv = memoryview(b); base = 8 + 25 * 24
    for li in range(25):
        tx = px_ * 5 + li // 5; tz = pz_ * 5 + li % 5; cx = (tx + .5) * 1280; cz = (tz + .5) * 1280
        so = struct.unpack_from('<I', b, 8 + li * 24)[0]; o = base + so
        if o + 8 > len(b): continue
        nl, ne = struct.unpack_from('<II', b, o); o += 8
        LN = [(cx + a / 10, cz + c / 10) for a, c in struct.iter_unpack('<hh', b[o:o + 4 * nl])]; o += 4 * nl
        for k in range(ne):
            a, bb, kd, hw, lf, sd, np_ = struct.unpack_from('<iiBBBBH', b, o); o += 14
            pts = [(cx + q / 10, cz + s / 10) for q, s in struct.iter_unpack('<hh', b[o:o + 4 * np_])]; o += 4 * np_
            A = LN[-1 - a] if a < 0 else tuple(W['nodes'][a][:2]); B = LN[-1 - bb] if bb < 0 else tuple(W['nodes'][bb][:2])
            lines.append(([A] + pts + [B], (hw / 10 or 3.5)))
print('lines', len(lines), flush=True)
nb = 0
B = np.full(F.shape, -1e9, np.float32)
def anyw(pts):
    a = np.asarray(pts, np.float64)
    if len(a) < 2: return False
    seg = np.hypot(*(a[1:] - a[:-1]).T); n = np.maximum(1, (seg / 10).astype(int))
    t = np.concatenate([np.arange(k) / k for k in n]); ix = np.repeat(np.arange(len(seg)), n)
    p = a[ix] + (a[ix + 1] - a[ix]) * t[:, None]
    j = np.round((p[:, 1] - GZ0) / S).astype(int); i = np.round((p[:, 0] - GX0) / S).astype(int)
    m = (j >= 0) & (j < NZ) & (i >= 0) & (i < NX)
    return bool(wet[j[m], i[m]].any())
for pts, hw in lines:
    if not anyw(pts): continue
    # resample 5 m
    P = []
    for a, b in zip(pts[:-1], pts[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(1, int(L / 5))
        for k in range(n): P.append((a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n))
    P.append(tuple(pts[-1]))
    wf = [isw(x, z) for x, z in P]
    k = 0
    while k < len(P):
        if not wf[k]: k += 1; continue
        s = k
        while k < len(P) and wf[k]: k += 1
        e = k  # water run P[s:e]
        if e - s < 4 or s == 0 or e >= len(P): continue
        ha = samp(F, *P[s - 1]); hb = samp(F, *P[e])
        n = e - s + 1; nb += 1
        R = hw + 6
        for q in range(s - 1, e + 1):
            t = (q - s + 1) / n; h = ha + (hb - ha) * t
            x, z = P[q]; j0, i0 = cell(x, z)
            for j in range(int(j0 - R / S) , int(j0 + R / S) + 2):
                for i in range(int(i0 - R / S), int(i0 + R / S) + 2):
                    if 0 <= j < NZ and 0 <= i < NX and wet[j, i] and math.hypot(GX0 + i * S - x, GZ0 + j * S - z) <= R + S * 0.71:
                        if h > B[j, i]: B[j, i] = h
burn = B > -1e8
F[burn] = np.maximum(F[burn], B[burn])
print('bridges', nb, 'burned cells', burn.sum(), flush=True)
# ---- write packs (321x321 int16 dm, deltas along rows) + sparse water overrides
os.makedirs(OUT, exist_ok=True)
tot = 0
for f in glob.glob(TD + '/*.bin'):
    px_, pz_ = map(int, os.path.basename(f)[:-4].split('_'))
    i0 = (px_ * 6400 - GX0) // S; j0 = (pz_ * 6400 - GZ0) // S
    a = np.round(F[j0:j0 + 321, i0:i0 + 321] * 10).astype(np.int32)
    g = np.round(G[j0:j0 + 321, i0:i0 + 321] * 10).astype(np.int32)
    assert a.shape == (321, 321), (f, a.shape)
    dl = np.diff(a, axis=1, prepend=0).astype(np.int16)
    dg = np.clip(g - a, -32000, 32000).astype(np.int16)
    hdr = b'SHH2' + struct.pack('<hhI', px_, pz_, 0)
    body = dl.tobytes() + dg.tobytes()
    open(f'{OUT}/{px_}_{pz_}.bin', 'wb').write(hdr + body); tot += len(hdr) + len(body)
print('written', tot, flush=True)
np.save(OUT + '/../field.npy', F)
if PREV:
    # hillshade preview (1 px = 40 m)
    f2 = F[::2, ::2]; gy, gx2 = np.gradient(f2, 40)
    hs = np.clip(0.6 + (-gx2 * 0.7 - gy * 0.7) * 3, 0, 1)
    col = np.stack([hs * 255 * np.clip(0.5 + f2 / 200, 0, 1), hs * 230, hs * 200 * np.clip(1 - f2 / 400, 0.3, 1)], -1)
    col[wet[::2, ::2]] = [40, 80, 140]
    Image.fromarray(col.astype(np.uint8)).save(PREV)
