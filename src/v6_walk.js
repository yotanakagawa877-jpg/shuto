// ---------------------------------------------------------------------------------------------------------------
// v6.9 walking on everything: on foot the floor under the player is the highest walkable surface at most 0.7 m above
// the feet (a step) — elevated roads / expressway decks (to the parapet), rail viaducts and tracks, station platforms
// (elevated, at grade and underground) — else the ground. Walking off an edge falls (gravity in updFoot).
// Rails are looked up in a 16 m grid of path segments built on first use (not the subway: under the ground the
// platforms are the only floor there, the tube is reached by train).
// ---------------------------------------------------------------------------------------------------------------
var WALK = { g: null, q: [] };
function v6RailGrid() {
  if (WALK.g) return WALK.g;
  // compact: (cell key, rail, segment) triples sorted by key in typed arrays, binary search per lookup
  // (a Map of small arrays cost ~50 MB of heap for the ~300k rail segments)
  let n = 0;
  const each = (f) => W.rails.forEach((r, ri) => {
    const P = r.path, m = P.length;
    for (let i = 0; i < m - (r.loop ? 0 : 1); i++) {
      const a = P[i], b = P[(i + 1) % m];
      for (let cx = Math.floor((Math.min(a[0], b[0]) - 8) / 32); cx <= Math.floor((Math.max(a[0], b[0]) + 8) / 32); cx++)
        for (let cz = Math.floor((Math.min(a[1], b[1]) - 8) / 32); cz <= Math.floor((Math.max(a[1], b[1]) + 8) / 32); cz++) f((cx + 32768) * 65536 + cz + 32768, ri, i);
    }
  });
  each(() => n++);
  const K = new Float64Array(n), V = new Int32Array(n * 2), ord = new Uint32Array(n);
  let k = 0;
  each((key, ri, i) => ((K[k] = key), (V[k * 2] = ri), (V[k * 2 + 1] = i), (ord[k] = k), k++));
  ord.sort((a, b) => K[a] - K[b]);
  const KS = new Float64Array(n), VS = new Int32Array(n * 2);
  for (let j = 0; j < n; j++) ((KS[j] = K[ord[j]]), (VS[j * 2] = V[ord[j] * 2]), (VS[j * 2 + 1] = V[ord[j] * 2 + 1]));
  return (WALK.g = { K: KS, V: VS, n });
}
function v6RailCell(x, z, out) {
  const g = v6RailGrid(), key = (Math.floor(x / 32) + 32768) * 65536 + Math.floor(z / 32) + 32768;
  let lo = 0, hi = g.n;
  while (lo < hi) { const m = (lo + hi) >> 1; g.K[m] < key ? (lo = m + 1) : (hi = m); }
  out.length = 0;
  for (let j = lo; j < g.n && g.K[j] === key; j++) out.push(g.V[j * 2], g.V[j * 2 + 1]);
  return out;
}
const _wc = [];
// nearest point of each rail near (x, z): [rail, s along, lateral offset (signed), y]
function v6RailsAt(x, z, out) {
  out.length = 0;
  const L = v6RailCell(x, z, _wc);
  if (!L.length) return out;
  const best = new Map();
  for (let k = 0; k < L.length; k += 2) {
    const r = W.rails[L[k]], i = L[k + 1], P = r.path, n = P.length, a = P[i], b = P[(i + 1) % n];
    const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
    let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz);
    const o = best.get(r);
    if (o && o[4] <= d) continue;
    const Ls = Math.sqrt(L2), side = ((x - a[0]) * dz - (z - a[1]) * dx) / Ls;
    const y = r.ys ? r.ys[i] + (r.ys[(i + 1) % n] - r.ys[i]) * t : r.y;
    best.set(r, [r, r.cum[i] + Ls * t, side, y, d]);
  }
  for (const v of best.values()) out.push(v);
  return out;
}
const _wq = [], _wr = [];
function v6WalkY(x, z, y0) {
  const cand = [];
  // elevated roads, expressway decks, tunnels
  for (const h of roadsNear(x, z, 14, _wq)) {
    if (!h.e.elev || h.e.dead || h.d > h.e.hw + 0.4) continue;
    cand.push(edgeY(h.e, h.s));
  }
  // rail viaducts, tracks and platforms
  for (const [r, s, side, y, d] of v6RailsAt(x, z, _wr)) {
    if (r.kind === 'tram') continue;
    const deckHalf = r.kind === 'mono' ? 1.2 : (RAILSPEC[r.kind] && RAILSPEC[r.kind].deckW ? RAILSPEC[r.kind].deckW / 2 : 5.2);
    (r.kind !== 'sub' && y > -1) && d <= deckHalf && cand.push(y + 0.05);
    // platforms of the stations of this line
    for (const st of r.st) {
      const ys = r.ys ? r.ys[st.i] : r.y, half = r.kind === 'ats' ? 40 : y < -1 ? Math.max(r.platHalf || 75, 75) * 0.8 : Math.max(r.platHalf || 75, st.complex && st.complex.big ? 110 : 75);
      if (Math.abs(s - st.s) > half) continue;
      const hh = r.kind === 'mono' ? 3.4 : r.kind === 'ats' ? 5.4 : r.shin ? 5.5 : 5.1, c = 3.2;
      Math.abs(Math.abs(side) - hh) <= c / 2 + 0.1 && cand.push(ys + 1.05);
    }
  }
  WALK.wall = cand.some((c) => c > y0 + 0.7 && c < y0 + 2.2);
  let best = null;
  for (const c of cand) c <= y0 + 0.7 && (best === null || c > best) && (best = c);
  const g = groundAt(x, z);
  // underground surfaces only count when the player is already below the ground (no falling into a tunnel)
  return best === null || (best < 0 && y0 > -0.5) ? g : Math.max(best, y0 > 0.5 || best < g ? best : g);
}
// station room action: up to the platform of the station (the busiest line), facing along the track
function v6ToPlatform(S) {
  if (!S || !S.lines || !S.lines.length) return !1;
  const L = S.lines.slice().sort((a, b) => (a.rail.kind === 'el' ? 0 : 1) - (b.rail.kind === 'el' ? 0 : 1))[0], r = L.rail, st = L.st, p = {};
  railPos(r, st.s, p);
  const hh = r.kind === 'mono' ? 3.4 : r.kind === 'ats' ? 5.4 : r.shin ? 5.5 : 5.1, y = (r.ys ? r.ys[st.i] : r.y) + 1.05;
  exit();
  ((player_P.x = p.x + p.dz * hh), (player_P.z = p.z - p.dx * hh), (player_P.y = y), (player_P.vy = 0), (player_P.yaw = Math.atan2(p.dx, p.dz)), (G.cam.yaw = player_P.yaw), (G.cam.snap = !0));
  toast(S.ja + '\u99C5 ' + (r.ja || '') + '\u306E\u30DB\u30FC\u30E0');
  return !0;
}
// ---------------------------------------------------------------------------------------------------------------
// v6.9 things standing in the way: a pole / pier / lamp / tree of height h at (x, z) with radius rad hits a rail
// (track bed or viaduct up to h + 1 m high) or an elevated road deck lower than h + 1 m
// ---------------------------------------------------------------------------------------------------------------
function v6Blocked(x, z, h, rad) {
  for (const [r, s, side, y, d] of v6RailsAt(x, z, _wr)) {
    if (r.kind === 'sub' || y < -1) continue;
    const half = r.kind === 'tram' ? 2.2 : r.kind === 'mono' ? 1.6 : RAILSPEC[r.kind] && RAILSPEC[r.kind].deckW ? RAILSPEC[r.kind].deckW / 2 : 5.2;
    if (d < half + rad && y < h + 1) return !0;
  }
  return Lp(x, z, rad + 0.6, null, h + 1);
}
// a wire span between two poles at height wy: not through a deck or over / through a rail line below wy + 2 m
function v6WireOK(x0, z0, x1, z1, wy) {
  for (const f of [0.25, 0.5, 0.75]) if (v6Blocked(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, wy + 1, 0.3)) return !1;
  return !0;
}
// an elevated road deck between heights lo and hi within rad of its carriageway at (x, z)
function v6DeckBetween(x, z, lo, hi, rad) {
  for (const h of roadsNear(x, z, 24, _wq)) {
    if (!h.e.elev || h.e.dead || h.d > h.e.hw + rad) continue;
    const y = edgeY(h.e, h.s);
    if (y > lo && y < hi) return !0;
  }
  return !1;
}
// a rail line (track or viaduct) under an expressway pier of top height h at (x, z)
function v6RailUnder(x, z, h, own) {
  for (const [r, s, side, y, d] of v6RailsAt(x, z, _wr)) {
    if (r === own || r.kind === 'sub' || y < -1 || y > h) continue;
    if (d < (r.kind === 'tram' ? 2.2 : 6.2)) return !0;
  }
  return !1;
}
// does a ground-level carriageway (main roads and streets) pass through the inside of building k (index * 9)?
function v6RoadThrough(k) {
  const B = W.bld, x = B[k], z = B[k + 1], c = Math.cos(B[k + 2]), sn = Math.sin(B[k + 2]), hw = B[k + 3] / 2 - 0.5, hd = B[k + 4] / 2 - 0.5;
  if (hw < 1 || hd < 1) return !1;
  for (const h of roadsNear(x, z, Math.hypot(hw, hd) + 1, _wq)) {
    if (h.e.dead || (h.e.elev && Math.abs(edgeY(h.e, h.s)) > 0.6)) continue;
    // the road's centre line inside the footprint
    const dx = h.x - x, dz = h.z - z, u = dx * c + dz * sn, v = -dx * sn + dz * c;
    if (Math.abs(u) < hw && Math.abs(v) < hd) return !0;
  }
  return !1;
}
// v6.10 taxi watchdog (called every frame of a taxi ride)
function v6TaxiWatch(c, dt) {
  const R = RIDE, d = Math.hypot(R.dest.x - c.x, R.dest.z - c.z);
  if (R.wBest === void 0 || R.wDest !== R.dest) ((R.wBest = d), (R.wT = 0), (R.wN = 0), (R.wDest = R.dest));
  if (d < R.wBest - 80) ((R.wBest = d), (R.wT = 0));
  else R.wT += dt;
  if (R.wT > 90) {
    R.wT = 0;
    if (++R.wN >= 2) return uw();
    const on = c.fare && c.fare.onArrive;
    taxiTo(c, R.dest.x, R.dest.z, c.goal ? c.goal.onArrive : on);
  }
}
// v6.12 memory: geometry for a material without textures (paint, metal, leaves, glow...) carries no uv attribute
// (8 of ~29 bytes per vertex; these four materials were ~220 MB of GPU buffers in a dense area)
function v6Slim(geo, m) {
  if (m && !m.map && !m.normalMap && !m.emissiveMap && !m.roughnessMap && !m.alphaMap && !m.aoMap && geo.attributes.uv) geo.deleteAttribute('uv');
  return geo;
}
// pitch of a car on deck edge hit h (from roadsNear): grade along the car's heading, nose up = negative pitch
function v6DeckPitch(c, h) {
  const e = h.e, P = e.pts, j = Math.min(h.j, P.length - 2), dx = P[j + 1][0] - P[j][0], dz = P[j + 1][1] - P[j][1], L = Math.hypot(dx, dz) || 1;
  const along = (Math.sin(c.yaw) * dx + Math.cos(c.yaw) * dz) / L, s0 = Math.max(0, h.s - 2), s1 = Math.min(e.len, h.s + 2);
  if (s1 - s0 < 0.5) return 0;
  const gr = (edgeY(e, s1) - edgeY(e, s0)) / (s1 - s0);
  return -Math.atan(gr * along);
}
