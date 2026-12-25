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
function v6ToPlatform(S, L0) {
  if (!S || !S.lines || !S.lines.length) return !1;
  const L = L0 || S.lines.slice().sort((a, b) => (a.rail.kind === 'el' ? 0 : 1) - (b.rail.kind === 'el' ? 0 : 1))[0], r = L.rail, st = L.st, p = {};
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
// v6.16: building k is in the way of a ground road, an elevated deck below its roof, or a surface / elevated track
// (checked where chunks are built near and far: from a distance the far level still showed such buildings)
const _v6ST = new Map();
function v6StructThrough(k) {
  const B = W.bld, key = k + ':' + B[k] + ':' + B[k + 1];
  let v = _v6ST.get(key);
  if (v === void 0) { const t = performance.now(); _v6ST.size > 200000 && _v6ST.clear(); _v6ST.set(key, (v = v6StructThrough0(k))); V6MEM.stT = (V6MEM.stT || 0) + performance.now() - t; V6MEM.stN = (V6MEM.stN || 0) + 1; }
  return v;
}
function v6StructThrough0(k) {
  const B = W.bld, x = B[k], z = B[k + 1], c = Math.cos(B[k + 2]), sn = Math.sin(B[k + 2]), hw = B[k + 3] / 2 - 0.5, hd = B[k + 4] / 2 - 0.5, top = B[k + 6];
  if (hw < 1 || hd < 1) return !1;
  const PP = PB.pp && PB.pp[k / 9];
  const inside = (px, pz) => { const dx = px - x, dz = pz - z; return Math.abs(dx * c + dz * sn) < hw && Math.abs(-dx * sn + dz * c) < hd && (!PP || (polyHas(PP, px, pz) && polyNear(PP, px, pz)[0] > 0.5)); };
  // the part of each nearby road segment inside the footprint (clipped in the building's frame), height at its middle
  const loc = (px, pz) => { const dx = px - x, dz = pz - z; return [dx * c + dz * sn, -dx * sn + dz * c]; };
  for (const h of roadsNear(x, z, Math.hypot(hw, hd) + 1, _wq)) {
    if (h.e.dead) continue;
    const P = h.e.pts, A = loc(P[h.j][0], P[h.j][1]), Bq = loc(P[h.j + 1][0], P[h.j + 1][1]), du = Bq[0] - A[0], dv = Bq[1] - A[1];
    let t0 = 0, t1 = 1;
    for (const [p0, d, lim] of [[A[0], du, hw], [A[1], dv, hd]]) {
      if (Math.abs(d) < 1e-9) { if (Math.abs(p0) >= lim) t0 = 2; continue; }
      let a = (-lim - p0) / d, b = (lim - p0) / d;
      a > b && ([a, b] = [b, a]);
      ((t0 = Math.max(t0, a)), (t1 = Math.min(t1, b)));
    }
    if (t1 - t0 <= 1e-6) continue;
    const L = Math.hypot(P[h.j + 1][0] - P[h.j][0], P[h.j + 1][1] - P[h.j][1]);
    let sm = h.e.cum[h.j] + L * (t0 + t1) / 2;
    // an outlined building: the road must be inside the outline itself (its box can cover a road beside it)
    if (PP) {
      let hit = -1;
      for (let t = t0, st = Math.max(0.01, 1.5 / (L || 1)); t <= t1 && hit < 0; t += st) {
        const px = P[h.j][0] + (P[h.j + 1][0] - P[h.j][0]) * t, pz = P[h.j][1] + (P[h.j + 1][1] - P[h.j][1]) * t;
        polyHas(PP, px, pz) && polyNear(PP, px, pz)[0] > 0.5 && (hit = t);
      }
      if (hit < 0) continue;
      sm = h.e.cum[h.j] + L * hit;
    }
    const y = h.e.elev ? edgeY(h.e, sm) : 0;
    if (Math.abs(y) <= 0.6 || (y > 0.6 && y < top + 0.5)) return !0;
  }
  for (const [r, s, side, y] of v6RailsAt(x, z, _wr)) {
    if (r.kind === 'sub' || y < -1 || y > top + 0.5) continue;
    const o = {};
    railPos(r, s, o);
    // (station buildings stand over their tracks: only checked when a track is inside)
    if (inside(o.x, o.z)) return !r.st.some((st) => Math.abs(st.x - x) < 300 && Math.abs(st.z - z) < 300) && !W.stations.some((S) => Math.abs(S.x - x) < 300 && Math.abs(S.z - z) < 300);
  }
  return !1;
}
// v6.10 taxi watchdog (called every frame of a taxi ride)
function v6TaxiWatch(c, dt) {
  const R = RIDE, d = Math.hypot(R.dest.x - c.x, R.dest.z - c.z);
  if (R.wBest === void 0 || R.wDest !== R.dest) ((R.wBest = d), (R.wT = 0), (R.wN = 0), (R.wDest = R.dest));
  if (d < R.wBest - 80) ((R.wBest = d), (R.wT = 0));
  else R.wT += dt;
  // v6.15: standing still 25 s (a car in the way, a signal that never lets it go): drive through for 3 s and re-plan
  R.wS = c.v < 0.3 ? (R.wS || 0) + dt : 0;
  if (R.wS > 25) {
    R.wS = 0;
    c.ghost = 3;
    c.replan && c.e && c.replan(c, c.dir > 0 ? c.e.b : c.e.a, c.dir > 0 ? c.e.a : c.e.b);
  }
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

// v6.13: how many sub-pieces an elevated polyline segment is drawn in, so the drawn deck follows edgeY (the physics
// profile). The chord error of a smooth profile falls with n², so only curved / corrected segments are split.
const _v6DS = new Map();
function v6DeckSub(K, tt) {
  let m = _v6DS.get(K);
  m || _v6DS.set(K, (m = new Int8Array(K.pts.length - 1)));
  if (m[tt]) return m[tt];
  const c0 = K.cum[tt], C = K.cum[tt + 1] - c0, a = edgeY(K, c0), b = edgeY(K, c0 + C);
  const err = (n) => {
    let dv = 0;
    for (let k = 0; k < n; k++) {
      const s0 = c0 + (C * k) / n, s1 = c0 + (C * (k + 1)) / n, y0 = edgeY(K, s0), y1 = edgeY(K, s1), q = Math.max(2, Math.ceil((s1 - s0) / 2));
      for (let j = 1; j < q; j++) dv = Math.max(dv, Math.abs(edgeY(K, s0 + ((s1 - s0) * j) / q) - (y0 + ((y1 - y0) * j) / q)));
    }
    return dv;
  };
  const cap = Math.max(1, Math.min(120, Math.ceil(C / 1.5)));
  let n = 1, dv = err(1);
  while (dv > 0.06 && n < cap) (n = Math.min(cap, Math.max(n + 1, Math.ceil(n * Math.sqrt(dv / 0.04))))), (dv = err(n));
  return (m[tt] = n);
}
// the height the deck is drawn at, distance s along edge K (for the check tools)
function v6DeckDrawY(K, s) {
  let tt = 0;
  while (tt < K.pts.length - 2 && K.cum[tt + 1] < s) tt++;
  const n = v6DeckSub(K, tt), c0 = K.cum[tt], C = K.cum[tt + 1] - c0 || 1, f = Math.min(n, Math.max(0, ((s - c0) / C) * n)), k = Math.min(n - 1, Math.floor(f));
  const a = edgeY(K, c0 + (C * k) / n), b = edgeY(K, c0 + (C * (k + 1)) / n);
  return a + (b - a) * (f - k);
}

// v6.13 taxi routes: ground roads first (the expressway only when it saves a lot), and an edge that the taxi has
// already driven twice for this fare costs 4x / 16x (a loop round the same blocks re-plans another way)
// v6.15: travel-time weights (AI speeds X 24 / R 14 / A 15.5 / B 12 / L 8.5 m/s), expressway mildly discouraged
const V6_TAXI_W = { X: 0.8, R: 1.3, A: 1, B: 1.3, L: 2 };
function v6TaxiRoute(c, o, u, s, cc) {
  const pen = c.fare && c.vis ? c.vis.pen : null;
  RT.pen = pen;
  try {
    return (c.t === 'taxi' && c.fare ? route(o, u, 8e4, V6_TAXI_W, s, cc) || route(o, u, 8e4, V6_TAXI_W) : null) || route(o, u, 8e4, null, s, cc) || route(o, u);
  } finally {
    RT.pen = null;
  }
}
// wrap the path follower's turn hook: count the edges taken; the 3rd time on one edge -> penalise and re-plan
function v6TaxiLoop(c) {
  if (c.t !== 'taxi' || !c.fare) return;
  const g = c.goal;
  (!c.vis || c.vis.g !== g.e || c.vis.s !== g.s) && (c.vis = { g: g.e, s: g.s, n: new Map(), pen: new Map(), re: 0 });
  const V = c.vis, base = c.onTurn;
  c.onTurn = (s, o, r, a) => {
    const ei = o.i ?? W.edges.indexOf(o);
    if (ei >= 0) {
      const k = (V.n.get(ei) || 0) + 1;
      V.n.set(ei, k);
      if (k >= 3 && V.re < 6) {
        V.re++;
        for (const [e2, m] of V.n) m >= 2 && V.pen.set(e2, m >= 3 ? 16 : 4);
        V.n.clear();
        const st = r > 0 ? o.a : o.b, en = r > 0 ? o.b : o.a;
        return void (s.replan && s.replan(s, en, st));
      }
    }
    base(s, o, r, a);
  };
}

// v6.13 memory meter: GPU bytes of buffers and textures, counted at the WebGL calls (iOS Safari has no
// performance.memory, so the diagnostic report showed no memory at all), and a governor that shortens the detailed
// view distance while the buffers are over the budget of the quality setting (the iPhone tab was killed at ~1.9M
// triangles / ~100 chunks).
var V6MEM = { buf: 0, tex: 0, k: 1, peak: 0 };
function v6GpuMeter(gl) {
  if (!gl || gl.__v6m) return;
  gl.__v6m = 1;
  const bs = new WeakMap(), ts = new WeakMap(), bound = {}, tb = {};
  const wrap = (name, f) => { const o = gl[name]; o && (gl[name] = function () { f.apply(null, arguments); return o.apply(gl, arguments); }); };
  wrap('bindBuffer', (t, b) => (bound[t] = b));
  wrap('bufferData', (t, d) => {
    const b = bound[t]; if (!b) return;
    const n = typeof d === 'number' ? d : (d && d.byteLength) || 0;
    V6MEM.buf += n - (bs.get(b) || 0); bs.set(b, n);
  });
  wrap('deleteBuffer', (b) => { b && bs.has(b) && ((V6MEM.buf -= bs.get(b)), bs.delete(b)); });
  wrap('activeTexture', (u) => (tb.u = u));
  wrap('bindTexture', (t, x) => (tb[(tb.u || 0) + ':' + t] = x));
  const setT = (t, n) => { const x = tb[(tb.u || 0) + ':' + t]; if (!x) return; V6MEM.tex += n - (ts.get(x) || 0); ts.set(x, n); };
  wrap('texStorage2D', (t, lv, f, w, h) => setT(t, w * h * 4 * (lv > 1 ? 1.33 : 1)));
  wrap('texStorage3D', (t, lv, f, w, h, d) => setT(t, w * h * d * 4 * (lv > 1 ? 1.33 : 1)));
  wrap('texImage2D', function (t, lv) {
    if (lv !== 0) return;
    const a = arguments, src = a.length === 6 ? a[5] : null, w = src ? src.width || src.videoWidth || 0 : a[3], h = src ? src.height || src.videoHeight || 0 : a[4];
    setT(t === gl.TEXTURE_2D ? t : gl.TEXTURE_CUBE_MAP, w * h * 4 * (t === gl.TEXTURE_2D ? 1.33 : 6));
  });
  wrap('compressedTexImage2D', (t, lv, f, w, h) => lv === 0 && setT(t, w * h));
  wrap('deleteTexture', (x) => { x && ts.has(x) && ((V6MEM.tex -= ts.get(x)), ts.delete(x)); });
}
// called every ~2 s from the diagnostic heartbeat
function v6MemGovern() {
  const Q = R.Q, mb = (V6MEM.buf + V6MEM.tex) / 1048576;
  mb > V6MEM.peak && (V6MEM.peak = mb);
  if (!Q) return mb;
  Q.view0 || (Q.view0 = Q.view);
  const budget = Q === Tv.low ? 360 : Q === Tv.mid ? 640 : 900;
  V6MEM.k = mb > budget ? Math.max(0.6, V6MEM.k - 0.06) : mb < budget * 0.8 ? Math.min(1, V6MEM.k + 0.02) : V6MEM.k;
  Q.view = Math.round(Q.view0 * V6MEM.k);
  return mb;
}

// v6.13 platform access: at a station entrance a choice (concourse / the platform of each line); on a platform the
// action leaves through the gates to the nearest entrance of that station
function v6StationMenu(d) {
  const S = d.S, seen = new Set(), items = [];
  items.push({ label: '\u96FB\u8ECA\u306B\u4E57\u308B', sub: '\u767A\u8ECA\u6848\u5185', color: '#ffd23f', buttons: [{ text: '\u9078\u3076', fn: () => (enter(d), player_P.interior && doAction('trains')) }] });
  items.push({ label: '\u99C5\u69CB\u5185\u3078', sub: '\u5207\u7B26\u58F2\u308A\u5834\u30FB\u5730\u4E0B\u8857', color: '#8ab4ff', buttons: [{ text: '\u5165\u308B', fn: () => enter(d) }] });
  for (const L of S.lines || []) {
    const nm = L.rail.ja || L.rail.name || '';
    if (seen.has(nm)) continue;
    seen.add(nm);
    items.push({ label: '\u30DB\u30FC\u30E0\u3078\uFF1A' + nm, sub: L.rail.ys && L.rail.ys[L.st.i] < -1 ? '\u5730\u4E0B\u30DB\u30FC\u30E0' : '', color: typeof L.rail.color === 'string' ? L.rail.color : '#2fd36a', buttons: [{ text: '\u884C\u304F', fn: () => v6ToPlatform(S, L) }] });
    if (items.length > 8) break;
  }
  if (items.length < 3) return enter(d);
  xe.listMenu(S.ja + '\u99C5', items, '\u3084\u3081\u308B');
}
function v6OnPlatform() {
  if (player_P.mode !== 'foot' || player_P.interior) return null;
  const x = player_P.x, z = player_P.z, y = player_P.y;
  for (const [r, s, side] of v6RailsAt(x, z, _wr))
    for (const st of r.st) {
      const ys = (r.ys ? r.ys[st.i] : r.y) + 1.05, half = Math.max(r.platHalf || 75, 75);
      if (Math.abs(s - st.s) > half || Math.abs(y - ys) > 0.8) continue;
      const hh = r.kind === 'mono' ? 3.4 : r.kind === 'ats' ? 5.4 : r.shin ? 5.5 : 5.1;
      if (Math.abs(Math.abs(side) - hh) > 2) continue;
      const S = W.stations.find((S) => S.lines && S.lines.some((L) => L.rail === r && L.st === st));
      if (S && S.entrances && S.entrances.length) return S;
    }
  return null;
}
function v6LeavePlatform(S) {
  let b = null, bd = 1e18;
  for (const e of S.entrances) { const d = Math.hypot(e.x - player_P.x, e.z - player_P.z); d < bd && ((bd = d), (b = e)); }
  if (!b) return !1;
  ((player_P.x = b.x), (player_P.z = b.z), (player_P.y = Math.max(0.2, groundAt(b.x, b.z))), (player_P.vy = 0), (G.cam.snap = !0));
  toast(S.ja + '\u99C5\u306E\u6539\u672D\u3092\u51FA\u305F');
  return !0;
}
// v6.15 map: a station under a tap (its point or one of its entrances within r m)
function v6MapStationAt(x, z, r) {
  let b = null, bd = r;
  for (const S of W.stations) {
    if (!S.lines || !S.lines.length) continue;
    for (const p of [S, ...(S.entrances || [])]) { const d = Math.hypot(p.x - x, p.z - z); d < bd && ((bd = d), (b = S)); }
  }
  return b;
}
function v6MapStationMenu(S, r) {
  const items = [{ label: '\u76EE\u7684\u5730\u306B\u3059\u308B', sub: S.ja + '\u99C5', color: '#ffd23f', buttons: [{ text: '\u8A2D\u5B9A', fn: () => { const e = (S.entrances || [])[0] || S; setWaypoint([e.x, e.z]); drawBig(); } }] }];
  const seen = new Set();
  for (const L of S.lines) {
    const nm = L.rail.ja || L.rail.name || '';
    if (seen.has(nm)) continue;
    seen.add(nm);
    items.push({ label: '\u30DB\u30FC\u30E0\u3078\u79FB\u52D5\uFF1A' + nm, sub: L.rail.ys && L.rail.ys[L.st.i] < -1 ? '\u5730\u4E0B\u30DB\u30FC\u30E0' : '', color: typeof L.rail.color === 'string' ? L.rail.color : '#2fd36a', buttons: [{ text: '\u884C\u304F', fn: () => {
      if (player_P.mode !== 'foot' || Ke() > 0) return toast(player_P.mode !== 'foot' ? '\u5F92\u6B69\u306E\u3068\u304D\u306B\u4F7F\u3048\u307E\u3059' : '\u624B\u914D\u4E2D\u306F\u4F7F\u3048\u307E\u305B\u3093');
      pause(!1);
      v6ToPlatform(S, L);
    } }] });
    if (items.length > 9) break;
  }
  xe.listMenu(S.ja + '\u99C5', items, '\u9589\u3058\u308B');
}
// v6.15 lazy sign textures: ~680 landmark / shop / park signs (320x80 canvases, ~68 MB of canvas memory, iOS Safari
// caps canvas memory) were drawn at load for the whole map although only those in view are ever shown. The texture
// starts as a 1x1 placeholder; the first time a mesh using it is about to be rendered the sign is drawn and the
// material gets a fresh texture (its canvas is shrunk after the upload, P2).
function v6LazyTex(draw) {
  const [c] = Ne(1, 1), t = Fe(c, { rep: !1 });
  t.userData.draw = draw;
  return t;
}
function v6LazySign(r, sc, cam, geo, m) {
  const t = m && m.map;
  if (!t || !t.userData || !t.userData.draw) return;
  const [c, ctx] = Ne(320, 80);
  t.userData.draw(ctx);
  V6MEM.lazy = (V6MEM.lazy || 0) + 1;
  const n = Fe(c, { rep: !1 });
  t.userData.draw = null;
  m.map === t && (m.map = n);
  m.emissiveMap === t && (m.emissiveMap = n);
  t.dispose();
}
// meshes made with a lazy material anywhere get the hook (run after the world is built and on new chunks' signs)
function v6LazyHook(root) {
  root.traverse((o) => { o.isMesh && o.material && o.material.map && o.material.map.userData && o.material.map.userData.draw && (o.onBeforeRender = v6LazySign); });
}
