# v6.3 real tunnels: OSM highway ways with tunnel=yes -> which parts of the game's road edges run underground.
# usage: python3 -I tools/v6/tunnels.py kanto.osm.pbf data/world.json data/tunnels.json
# output: {"e": {edge index: [[s0, s1], ...]}}  (distance ranges along the edge, metres) for global edges only
import sys, math, json, osmium
import numpy as np
from scipy.spatial import cKDTree
PBF, WJ, OUT = sys.argv[1:4]
A9 = math.cos(35.64 * math.pi / 180) * 111320; R9 = 110950
def xz(lon, lat): return ((lon - 139.755) * A9, -(lat - 35.64) * R9)
KEEP = {'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link'}
class H(osmium.SimpleHandler):
    def __init__(s): super().__init__(); s.w = []
    def way(s, w):
        t = w.tags
        if t.get('highway') not in KEEP or t.get('tunnel') in (None, 'no', 'building_passage', 'culvert'): return
        try: p = [xz(n.lon, n.lat) for n in w.nodes]
        except osmium.InvalidLocationError: return
        if len(p) < 2: return
        s.w.append((t.get('highway'), p, int(float(t.get('layer', '-1') or -1)), t.get('name', '')))
import os
CACHE = OUT + '.ways.json'
class C: pass
h = C()
if os.path.exists(CACHE): h.w = [tuple(x) for x in json.load(open(CACHE))]
else:
    hh = H(); hh.apply_file(PBF, locations=True); h.w = hh.w; json.dump(h.w, open(CACHE, 'w'))
print('tunnel ways', len(h.w), flush=True)
# sample tunnel lines every 4 m
pts = []; meta = []
for k, (hw, p, ly, nm) in enumerate(h.w):
    for a, b in zip(p[:-1], p[1:]):
        L = math.dist(a, b); n = max(1, int(L / 4))
        for i in range(n): pts.append((a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)); meta.append(k)
    pts.append(p[-1]); meta.append(k)
meta = np.array(meta); PA = np.array(pts)
# one tree per road class, so a surface road over a tunnel (山手通り over C2) is not taken for the tunnel
def cls(hw):
    hw = hw.replace('_link', '')
    return 'X' if hw == 'motorway' else 'A' if hw in ('trunk', 'primary') else 'B' if hw == 'secondary' else 'L'
wc = np.array([cls(h.w[k][0]) for k in meta])
TR = {c: (cKDTree(PA[wc == c]), np.flatnonzero(wc == c)) for c in 'XABL' if (wc == c).any()}
EK = {0: 'X', 1: 'A', 2: 'B', 3: 'L', 4: 'X'}   # KINDS = 'XABLR' (R = motorway link)
print('samples', len(pts), flush=True)
W = json.load(open(WJ)); E = W['edges']; nodes = W['nodes']
res = {}; mlen = 0; names = {}
for ei, e in enumerate(E):
    P = [nodes[e[0]][:2]] + list(e[4]) + [nodes[e[1]][:2]]   # the game's polyline: node, points, node
    cum = [0.0]
    for a, b in zip(P[:-1], P[1:]): cum.append(cum[-1] + math.dist(a, b))
    L = cum[-1]
    if L < 20: continue
    # sample the edge every 5 m, flag samples within 7 m of a tunnel line
    S = np.arange(0, L, 5.0); xs = []
    j = 0
    for s in S:
        while j + 1 < len(cum) - 1 and cum[j + 1] < s: j += 1
        t = (s - cum[j]) / max(1e-6, cum[j + 1] - cum[j]); a, b = P[j], P[j + 1]
        xs.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    c = EK.get(e[2], 'L')
    if c not in TR: continue
    tr, back = TR[c]
    d, ix0 = tr.query(np.array(xs), distance_upper_bound=7.0)
    ix = np.where(np.isfinite(d), back[np.minimum(ix0, len(back) - 1)], 0)
    f = np.isfinite(d)
    if f.sum() < 4: continue
    # runs of flagged samples (gaps <= 2 samples bridged), at least 40 m long
    rng = []; s0 = None; gap = 0
    for i, v in enumerate(f):
        if v:
            s0 = S[i] if s0 is None else s0; gap = 0; last = S[i]
        elif s0 is not None:
            gap += 1
            if gap > 2: (rng.append([s0, last]) if last - s0 >= 40 else None); s0 = None; gap = 0
    if s0 is not None and last - s0 >= 40: rng.append([s0, min(L, last + 5)])
    if rng:
        res[ei] = [[round(a, 1), round(b, 1)] for a, b in rng]; mlen += sum(b - a for a, b in rng)
        nm = h.w[meta[ix[np.argmax(f)]]][3]; names[nm] = names.get(nm, 0) + 1
        lay = min(h.w[meta[i]][2] for i in ix[f]); res[ei] = {'r': res[ei], 'l': lay, 'n': nm}
json.dump({'e': res}, open(OUT, 'w'))
print('edges with tunnels', len(res), 'km', round(mlen / 1000, 1))
print(sorted(names.items(), key=lambda x: -x[1])[:25])
