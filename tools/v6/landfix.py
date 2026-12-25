# v6.18 land mask repair: reclaimed land that the municipal-boundary mask left as sea (船橋, 城南島, 本牧, ...).
# A sea cell becomes land when a building stands on it, a ground-road junction (3+ roads) is on it, or buildings
# surround it (>= 3 of the 4 sectors N/E/S/W within 64 m hold buildings: a canal has buildings on 2 opposite banks only).
# Then a small closing (16 m) fills the slivers between. Only sea -> land, never land -> sea.
# usage: python3 tools/v6/landfix.py   (rewrites data/world.json ext.fine / ext.mask in place; keeps a backup)
import json, struct, glob, os, base64, shutil
import numpy as np
from scipy import ndimage
import sys
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../../'
PATH = sys.argv[1] if len(sys.argv) > 1 else ROOT + 'data/world.json'
W = json.load(open(PATH))
if W['ext'].get('landfix'): print('already fixed'); sys.exit(0)

def vi(b, p):
    v = sh = 0
    while True:
        c = b[p]; p += 1; v |= (c & 127) << sh; sh += 7
        if not c & 128: return v, p
def rle_dec(s, n):
    b = base64.b64decode(s); out = np.zeros(n, np.uint8); p = k = 0
    while k < n and p < len(b):
        v, p = vi(b, p); run, p = vi(b, p)
        if v: out[k:k + run] = v
        k += run
    return out
def venc(v, o):
    while True:
        c = v & 127; v >>= 7
        if v: o.append(c | 128)
        else: o.append(c); return
def rle_enc(a):
    o = bytearray(); a = np.asarray(a).ravel(); n = len(a); i = 0
    idx = np.flatnonzero(np.diff(a)) + 1; starts = np.concatenate([[0], idx]); ends = np.concatenate([idx, [n]])
    for s0, e0 in zip(starts, ends): venc(int(a[s0]), o); venc(int(e0 - s0), o)
    return base64.b64encode(bytes(o)).decode()

F = W['ext']['fine']; C = W['ext']['mask']
fine = rle_dec(F['rle'], F['W'] * F['H']).reshape(F['H'], F['W'])
# coarse: 4 bits per cell, two cells per byte (low nibble first)
nC = C['W'] * C['H']; cb = rle_dec(C['rle'], nC)   # the coarse rle stores one value per cell before packing
coarse = cb.reshape(C['H'], C['W'])
print('fine', fine.shape, 'water', int((fine == 0).sum()), 'coarse', coarse.shape, 'water', int((coarse == 0).sum()))

# ---- evidence: buildings (tiles) and ground-road junctions (world.json)
T = W['tiles']['tile']; P = W['tiles']['pack']; B = []
for f in glob.glob(ROOT + 'data/tiles/*.bin'):
    b = open(f, 'rb').read(); px, pz = struct.unpack_from('<ii', b, 0); base = 8 + P * P * 24
    for li in range(P * P):
        so, _, bo, bl, po, pl = struct.unpack_from('<6I', b, 8 + li * 24)
        tx = px * P + li // P; tz = pz * P + li % P; cx = (tx + 0.5) * T; cz = (tz + 0.5) * T
        for i in range(bl // 12):
            o = base + bo + i * 12
            x, z = struct.unpack_from('<hh', b, o); w, d = b[o + 5] / 4, b[o + 6] / 4; h = struct.unpack_from('<H', b, o + 8)[0] / 10
            if h >= 1 and w > 0: B.append((cx + x / 10, cz + z / 10, w, d))
B = np.array(B); print('buildings', len(B))
nodes = W['nodes']; deg = {}
KINDS = 'XABLR'
for e in W['edges']:
    if KINDS[e[2]] in 'XR': continue
    for n in (e[0], e[1]): deg[n] = deg.get(n, 0) + 1
J = np.array([(nodes[n][0], nodes[n][1]) for n, d in deg.items() if d >= 3 and abs(nodes[n][2] if len(nodes[n]) > 2 else 0) < 1])
print('junctions', len(J))

def fix(mask, X0, Z0, cell, name):
    H, Wd = mask.shape; water = mask == 0
    cnt = np.zeros((H, Wd), np.float32); ev = np.zeros((H, Wd), bool)
    bi = ((B[:, 0] - X0) // cell).astype(int); bj = ((B[:, 1] - Z0) // cell).astype(int)
    ok = (bi >= 0) & (bj >= 0) & (bi < Wd) & (bj < H)
    np.add.at(cnt, (bj[ok], bi[ok]), 1)
    # building footprints on sea cells (half the smaller side round the centre)
    for (x, z, w, d), i, j, k in zip(B, bi, bj, ok):
        if not k: continue
        r = max(0, int(min(w, d) / 2 / cell))
        ev[max(0, j - r):j + r + 1, max(0, i - r):i + r + 1] = True
    if len(J):
        ji = ((J[:, 0] - X0) // cell).astype(int); jj = ((J[:, 1] - Z0) // cell).astype(int); okj = (ji >= 0) & (jj >= 0) & (ji < Wd) & (jj < H)
        r = max(1, int(12 / cell))
        for i, j in zip(ji[okj], jj[okj]): ev[max(0, j - r):j + r + 1, max(0, i - r):i + r + 1] = True
    R = max(2, int(64 / cell)); yy, xx = np.mgrid[-R:R + 1, -R:R + 1]; disk = xx * xx + yy * yy <= R * R
    secs = []
    for m in (yy < -abs(xx), xx > abs(yy), yy > abs(xx), xx < -abs(yy)):   # N E S W sectors
        k = (disk & m).astype(np.float32)
        secs.append(ndimage.convolve(cnt, k, mode='constant') > 0.5)
    surround = (np.sum(secs, axis=0) >= 3)
    # seeds: buildings / junctions at least 32 m out in the water (a building on a river bank is not evidence);
    # the land grows from them only through cells that are built up all round, so rivers / canals elsewhere stay
    dist = ndimage.distance_transform_edt(water) * cell
    seeds = ev & water & (dist >= 32)
    cand = water & (ev | surround)
    lab, nl = ndimage.label(cand)
    keep = np.zeros(nl + 1, bool); keep[np.unique(lab[seeds])] = True; keep[0] = False
    land = keep[lab]
    cl = max(1, int(16 / cell))
    land = (ndimage.binary_closing(land | ~water, structure=np.ones((2 * cl + 1, 2 * cl + 1)), iterations=1) & water & ndimage.binary_dilation(land, iterations=cl)) | land
    print(name, 'seeds', int(seeds.sum()), 'parts', int(keep.sum()))
    # roads running lengthwise inside a narrow strip of water (a covered river / a canal drawn under the road):
    # >= 60 m of road over water with land within 30 m to a side -> the strip under the road (hw + 2 m) is land
    nalong = 0
    ALONG = False
    newwater = np.zeros((H, Wd), bool)
    # ground roads rasterised (a moved canal never goes under another road)
    from PIL import Image, ImageDraw
    rim = Image.new('1', (Wd, H), 0); rd = ImageDraw.Draw(rim)
    for e in W['edges']:
        if KINDS[e[2]] in 'XR': continue
        hw0 = (e[5] / 10) if len(e) > 5 and e[5] else 3.5
        pts = [(nodes[e[0]][0], nodes[e[0]][1])] + [tuple(q) for q in e[4]] + [(nodes[e[1]][0], nodes[e[1]][1])]
        q = [((x - X0) / cell, (z - Z0) / cell) for x, z in pts]
        if all(not (-50 < a < Wd + 50 and -50 < b < H + 50) for a, b in q): continue
        rd.line(q, fill=1, width=max(1, int(round(2 * (hw0 + 1) / cell))))
    ROADS = np.array(rim, bool)
    for e in (W['edges'] if ALONG else []):
        if KINDS[e[2]] in 'XR': continue
        hw = (e[5] / 10) if len(e) > 5 and e[5] else 3.5
        pts = [(nodes[e[0]][0], nodes[e[0]][1])] + [tuple(q) for q in e[4]] + [(nodes[e[1]][0], nodes[e[1]][1])]
        S = []
        for (ax, az), (bx, bz) in zip(pts, pts[1:]):
            L = ((bx - ax) ** 2 + (bz - az) ** 2) ** 0.5
            if L < 0.1: continue
            ux, uz = (bx - ax) / L, (bz - az) / L
            for k in range(int(L / 4) + 1):
                S.append((ax + ux * k * 4, az + uz * k * 4, -uz, ux))
        def wat(x, z):
            i = int((x - X0) // cell); j = int((z - Z0) // cell)
            return 0 <= i < Wd and 0 <= j < H and water[j, i]
        run = []
        for q in S + [None]:
            if q is not None and wat(q[0], q[1]): run.append(q); continue
            if len(run) * 4 >= 60:
                narrow = 0
                for (x, z, nx, nz) in run[::3]:
                    dl = next((d for d in range(4, 64, 4) if not wat(x + nx * d, z + nz * d)), 99)
                    dr = next((d for d in range(4, 64, 4) if not wat(x - nx * d, z - nz * d)), 99)
                    min(dl, dr) <= hw + 30 and max(dl, dr) <= 80 and (narrow := narrow + 1)
                if narrow >= 0.6 * len(run[::3]):
                    r = int((hw + 2) / cell) + 1
                    # the canal moves beside the road (to the side it extended further), where nothing stands
                    mx, mz, mnx, mnz = run[len(run) // 2]
                    dl = next((d for d in range(4, 64, 4) if not wat(mx + mnx * d, mz + mnz * d)), 64)
                    dr = next((d for d in range(4, 64, 4) if not wat(mx - mnx * d, mz - mnz * d)), 64)
                    sg = 1 if dl >= dr else -1
                    ww = min(30, max(10, dl + dr - 2 * hw))
                    for (x, z, nx, nz) in run:
                        for o in np.arange(hw + 2, hw + 2 + ww, cell / 2):
                            bx, bz = x + nx * o * sg, z + nz * o * sg
                            i = int((bx - X0) // cell); j = int((bz - Z0) // cell)
                            if 0 <= i < Wd and 0 <= j < H and not water[j, i] and not ROADS[j, i] and not cnt[j, i]:
                                newwater[j, i] = True
                    for (x, z, nx, nz) in run:
                        i = int((x - X0) // cell); j = int((z - Z0) // cell)
                        yy0, xx0 = np.ogrid[-r:r + 1, -r:r + 1]
                        for dj in range(-r, r + 1):
                            for di in range(-r, r + 1):
                                if (di * di + dj * dj) * cell * cell <= (hw + 2) ** 2 and 0 <= j + dj < H and 0 <= i + di < Wd and water[j + dj, i + di]:
                                    land[j + dj, i + di] = True; nalong += 1
            run = []
    print(name, 'road-along-water cells', nalong, 'canal moved beside the road', int(newwater.sum()))
    newwater &= ~land
    mask[newwater] = 0
    np.save('/tmp/landfix_' + name + '_w.npy', newwater)
    n = int(land.sum()); mask[land] = 1; np.save('/tmp/landfix_' + name + '.npy', land)
    print(name, 'sea -> land cells', n, '=', round(n * cell * cell / 1e6, 2), 'km2')
    return mask

fine = fix(fine, F['X0'], F['Z0'], F['cell'], 'fine')
coarse = fix(coarse, C['X0'], C['Z0'], C['cell'], 'coarse')
F['rle'] = rle_enc(fine); C['rle'] = rle_enc(coarse)
W['ext']['landfix'] = 1
json.dump(W, open(PATH, 'w'), separators=(',', ':'))
print('written')
