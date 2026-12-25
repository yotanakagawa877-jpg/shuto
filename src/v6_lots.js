// ---------------------------------------------------------------------------------------------------------------
// v6.5 empty lots: town land (mask LAND) with no building, road, rail or water near it was drawn as bare grey ground
// (real redevelopment sites and plots missing from the building data). Every 8 m cell is tested the same way from
// any chunk, and the kind of use is fixed per 48 m block (hash), so lots continue across chunk borders:
//   コインパーキング: dark asphalt, white stalls, wheel stops, a yellow P sign and a pay machine (most lots)
//   植栽: lawn with a few trees (blocks away from the centre)
//   工事現場: gravel, white site hoarding (仮囲い) on the lot edge, a tower crane on large sites (big blocks only)
// Station squares (within 80 m of a station) are left as they are.
// ---------------------------------------------------------------------------------------------------------------
var LOTS = { C: 8, B: 48, q: [], a: [] };
function v6LotFree(x, z) {
  if (maskQ(x, z) !== M_LAND || v6Hole(x, z)) return !1;
  if (roadsNear(x, z, 16, LOTS.q).some((h) => h.d < h.e.hw + 3.5 && !(h.e.elev && edgeY(h.e, h.s) > 5))) return !1;
  if (railHits(x, z, 4, 4, 0, 6)) return !1;
  const B = W.bld;
  for (const i of buildingsNear(x, z, 36, LOTS.a)) {
    const k = i * 9;
    if (B[k + 6] < 0.5) continue;
    const c = Math.cos(B[k + 2]), s = Math.sin(B[k + 2]), dx = x - B[k], dz = z - B[k + 1], u = dx * c + dz * s, v = -dx * s + dz * c;
    if (Math.abs(u) < B[k + 3] / 2 + 5 && Math.abs(v) < B[k + 4] / 2 + 5) return !1;
  }
  return !0;
}
// kind of a 48 m block: 0 parking, 1 greenery, 2 construction (needs >= 10 free cells in the block)
function v6LotKind(bx, bz, cache) {
  const key = bx * 65536 + bz;
  if (cache.has(key)) return cache.get(key);
  const C = LOTS.C, B = LOTS.B, x0 = bx * B, z0 = bz * B;
  let n = 0;
  for (let z = z0 + C / 2; z < z0 + B; z += C) for (let x = x0 + C / 2; x < x0 + B; x += C) v6LotFree(x, z) && n++;
  let k = -1;
  if (n) {
    const cx = x0 + B / 2, cz = z0 + B / 2;
    if (!(W.stations || []).some((s) => Math.abs(s.x - cx) < 80 && Math.abs(s.z - cz) < 80)) {
      const r = Re(bx * 1.31 + 7, bz * 0.77 - 3), city = Math.hypot(cx + 300, cz + 2500) < 9000;
      // big open blocks: mostly planted squares (公開空地), some building sites; small gaps: mostly coin parking
      k = n >= 24 ? (r < (city ? 0.22 : 0.1) ? 2 : r < 0.62 ? 1 : 0) : r < 0.74 ? 0 : 1;
    }
  }
  cache.set(key, { k, n });
  return cache.get(key);
}
// rc = chunk rect; y = paint (vertex colour) Mt, M = metal Mt, _ = leaves Mt, P = sign list of the chunk
function v6FillLots(rc, y, M, _, P) {
  const [x0, z0, x1, z1] = rc, C = LOTS.C, B = LOTS.B, cache = new Map(), free = new Map();
  const isFree = (x, z) => {
    const k = Math.floor(x / C) * 65536 + Math.floor(z / C);
    let v = free.get(k);
    v === void 0 && ((v = v6LotFree(Math.floor(x / C) * C + C / 2, Math.floor(z / C) * C + C / 2)), free.set(k, v));
    return v;
  };
  const kindAt = (x, z) => (isFree(x, z) ? v6LotKind(Math.floor(x / B), Math.floor(z / B), cache).k : -1);
  const signs = new Set(), cranes = new Set();
  for (let z = z0 + C / 2; z < z1; z += C)
    for (let x = x0 + C / 2; x < x1; x += C) {
      const k = kindAt(x, z);
      if (k < 0) continue;
      const a = x - C / 2, b = z - C / 2, c = a + C, d = b + C, top = (h) => [[a, h, d], [c, h, d], [c, h, b], [a, h, b]];
      const q = (pts, col) => (y.setColor(col), y.quad(pts[0], pts[1], pts[2], pts[3], [0, 1, 0]));
      const bx = Math.floor(x / B), bz = Math.floor(z / B), rr = Re(x * 0.37, z * 0.53);
      if (k === 0) {
        q(top(0.035), [0.2 + rr * 0.02, 0.2 + rr * 0.02, 0.21]);
        // stalls along x (2.5 m wide, 5 m deep): white lines and a wheel stop per stall
        y.setColor([0.86, 0.86, 0.82]);
        for (let u = a + 0.25; u < c; u += 2.5) y.quad([u, 0.05, b + 6.2], [u + 0.12, 0.05, b + 6.2], [u + 0.12, 0.05, b + 1.2], [u, 0.05, b + 1.2], [0, 1, 0]);
        // wheel stops as flat strips (a box each cost 12 triangles per stall)
        y.setColor([0.62, 0.62, 0.58]);
        for (let u = a + 0.85; u + 1.4 < c; u += 2.5) y.quad([u, 0.06, b + 1.78], [u + 1.3, 0.06, b + 1.78], [u + 1.3, 0.06, b + 1.62], [u, 0.06, b + 1.62], [0, 1, 0]);
        // one sign and pay machine per block, at the first lot cell that touches a road side
        if (!signs.has(bx * 65536 + bz) && (!isFree(x, z - C) || !isFree(x - C, z)) && !onRoadP(a + 0.6, b + 0.6, 0.8)) {
          signs.add(bx * 65536 + bz);
          const px = a + 0.6, pz = b + 0.6;
          (M.setColor(8158332).box(px, 0, pz, 0.12, 3.4, 0.12, 0, {}), y.setColor([0.95, 0.76, 0.05]).box(px, 3.4, pz, 0.9, 0.9, 0.12, 0, {}));
          P.push({ x: px, y: 3.85, z: pz + 0.07, w: 0.8, h: 0.8, nx: 0, nz: 1, both: 1, lines: ['P'], bg: '#f2c200', fg: '#1a1a1a' });
          y.setColor([0.55, 0.57, 0.6]).box(px + 1.2, 0, pz, 0.6, 1.4, 0.45, 0, {});
          addProp(px, pz, 0.2, 3.4);
        }
      } else if (k === 1) {
        q(top(0.03), [0.33 + rr * 0.04, 0.45 + rr * 0.04, 0.24]);
        rr < 0.55 && R.Q.trees > 0 && ag(M, _, x + (rr - 0.2) * 6, z + (Re(z, x) - 0.5) * 4, 0.9 + rr * 0.5, null, !1, 0);
      } else {
        q(top(0.03), [0.4 + rr * 0.04, 0.36 + rr * 0.03, 0.3]);
        // white hoarding on every side that borders a cell that is not part of the site
        y.setColor([0.9, 0.9, 0.87]);
        const fence = (p0, p1, nx, nz) => y.quad([p0[0], 0, p0[1]], [p1[0], 0, p1[1]], [p1[0], 3, p1[1]], [p0[0], 3, p0[1]], [nx, 0, nz]);
        kindAt(x, z - C) !== 2 && (fence([a, b], [c, b], 0, -1), fence([c, b + 0.1], [a, b + 0.1], 0, 1));
        kindAt(x, z + C) !== 2 && (fence([c, d], [a, d], 0, 1), fence([a, d - 0.1], [c, d - 0.1], 0, -1));
        kindAt(x - C, z) !== 2 && (fence([a, d], [a, b], -1, 0), fence([a + 0.1, b], [a + 0.1, d], 1, 0));
        kindAt(x + C, z) !== 2 && (fence([c, b], [c, d], 1, 0), fence([c - 0.1, d], [c - 0.1, b], -1, 0));
        // a tower crane near the middle of a large site
        const bi = v6LotKind(bx, bz, cache);
        if (bi.n >= 30 && Re(bx * 3.1, bz * 1.7) < 0.4 && !cranes.has(bx * 65536 + bz) && Math.abs(x - (bx * B + B / 2)) < C && Math.abs(z - (bz * B + B / 2)) < C) {
          cranes.add(bx * 65536 + bz);
          const H = 38 + rr * 14, ang = rr * 6.28;
          (y.setColor([0.82, 0.6, 0.14]).box(x, 0, z, 1.6, H, 1.6, 0, {}), y.box(x + Math.cos(ang) * 10, H, z + Math.sin(ang) * 10, 30, 1.1, 1, -ang, {}));
          (y.setColor([0.3, 0.3, 0.32]).box(x - Math.cos(ang) * 9, H - 2.2, z - Math.sin(ang) * 9, 4, 2.2, 2.6, -ang, {}), addProp(x, z, 1.3, H));
        }
      }
    }
}
