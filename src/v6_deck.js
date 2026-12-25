// ---------------------------------------------------------------------------------------------------------------
// v6.5 deck heights: the elevated / underground road profiles (edgeY) come from simple per-edge rules, so at JCTs and
// ICs decks crossed each other with 1-4 m between them, ramps hovered 1-3 m over the road they leave while still
// overlapping it, and crossing tunnels cut through each other. A one-off solver (tools/v6/deck.mjs runs
// v6DeckSolve() in the game and stores the result in world.json "dk") adds a smooth height correction per edge:
//  - crossing decks / tunnels: at least 5.6 m apart (5.4 m under a ground road); the lower-ranked road moves
//    (expressway main lines and ground roads never move)
//  - a ramp overlapping a road it connects to (within 2 junctions), running nearly parallel: same height as that road
//  corrections spread at <= 6 % and fade to 0 at both ends of the edge (junction heights are unchanged)
// Runtime: v6DeckApply(dk) -> e.dk (Float32Array, 5 m steps); edgeY adds it.
// ---------------------------------------------------------------------------------------------------------------
var DECK = { ST: 5, G: 0.06, n: 0 };
function v6DeckCorr(e, s) {
  const d = e.dk, f = s / DECK.ST, i = Math.floor(f), n = d.length - 1;
  if (i < 0) return d[0];
  const v = i >= n ? d[n] : d[i] + (d[i + 1] - d[i]) * (f - i);
  // back to 0 at the end of the edge (the junction keeps its height). v6.13: over at least the length a 7 % grade
  // needs — it returned over the last 0-5 m only, a cliff of up to 20 m that cars and the drawn deck fell over
  const r = e.len - n * DECK.ST, L = Math.min(e.len * 0.5, Math.max(r, Math.abs(d[n]) / 0.07));
  return s > e.len - L ? (L > 0.01 ? v * Math.max(0, (e.len - s) / L) : 0) : v;
}
// ramps meeting a main line inside the raised bridge zone (W2: レインボーブリッジ) get the same lift at that end
function v6RampW2(e, s) {
  if (e.w2 === void 0) {
    const f = (n) => { const N = W.nodes[n]; return N && N.edges.some((ei) => W.edges[ei] && W.edges[ei].kind === 'X') ? W2(N.x, N.z) - C9 : 0; };
    e.w2 = [f(e.a), f(e.b)];
  }
  const [a, b] = e.w2;
  return a > 0.05 || b > 0.05 ? a + (b - a) * Math.min(1, Math.max(0, s / (e.len || 1))) : 0;
}
function v6DeckApply(dk) {
  if (!dk) return;
  for (const k in dk) {
    const e = W.edges[+k];
    e && ((e.dk = Float32Array.from(dk[k], (v) => v / 10)), DECK.n++);
  }
}
function v6DeckSolve() {
  const ST = DECK.ST, G = DECK.G, out = {}, q = [], p = {}, pf = {};
  let nCon = 0;
  for (const e of W.edges) (e.dk && (e.dk = null), (e.dkFixL = null));   // solve from the plain profiles
  const acc = new Map();
  // v6.8: grade limit (v6DeckGrade) before and after the separation passes
  v6DeckGrade(acc, ST);
  for (let pass = 0; pass < 3; pass++) {
    const r = v6DeckPass(ST, G, q, p, pf);
    for (const [e, c] of r) {
      const o = acc.get(e) || new Float32Array(c.length);
      for (let i = 0; i < c.length; i++) o[i] += c[i];
      acc.set(e, o);
      e.dk = o;
    }
    if (!r.size) break;
  }
  v6DeckGrade(acc, ST);
  W.edges.forEach((e, ei) => {
    const o = acc.get(e);
    if (!o) return;
    const v = Array.from(o, (x) => Math.round(x * 10));
    v.some((x) => x) && ((out[ei] = v), nCon++);
  });
  return { dk: out, n: nCon };
}
// grade limit: no 5 m step steeper than max(8 %, 1.15 x the edge's average grade); the ends stay put. (The profiles
// had local grades over 10 % on 1678 decks although only ~40 ramp chains really climb that steeply on average.)
function v6DeckGrade(acc, ST) {
  for (const e of W.edges) {
    if (!e || e.dead || e.tile || !e.elev || e.len < 12) continue;
    const n = Math.floor(e.len / ST) + 1, S = [], Y = [];
    for (let i = 0; i < n; i++) S.push(Math.min(e.len, i * ST));
    S[S.length - 1] < e.len - 0.01 && S.push(e.len);
    for (const s of S) Y.push(edgeY(e, s));
    const m = S.length, Gm = Math.max(0.08, (1.15 * Math.abs(Y[m - 1] - Y[0])) / e.len);
    let steep = !1;
    for (let i = 1; i < m; i++) Math.abs(Y[i] - Y[i - 1]) > Gm * (S[i] - S[i - 1]) + 0.01 && (steep = !0);
    if (!steep) continue;
    const T = Y.slice(), F = e.dkFixL;
    for (let it = 0; it < 60; it++) {
      let ch = 0;
      for (let i = 1; i < m - 1; i++) {
        // a low deck over a ground road was put on the road (or lifted clear of it): that stays
        if (F && F.has(i)) continue;
        const lo = Math.max(T[i - 1] - Gm * (S[i] - S[i - 1]), T[i + 1] - Gm * (S[i + 1] - S[i])), hi = Math.min(T[i - 1] + Gm * (S[i] - S[i - 1]), T[i + 1] + Gm * (S[i + 1] - S[i]));
        const v = lo <= hi ? Math.min(Math.max(T[i], lo), hi) : (lo + hi) / 2;
        Math.abs(v - T[i]) > 1e-3 && ((T[i] = v), ch++);
      }
      if (!ch) break;
    }
    const o = acc.get(e) || new Float32Array(n);
    for (let i = 1; i < n && i < m - 1; i++) o[i] += T[i] - Y[i];
    acc.set(e, o);
    e.dk = o;
    DECK.graded = (DECK.graded || 0) + 1;
  }
}
function v6DeckPass(ST, G, q, p, pf) {
  const res = new Map();
  const pr = (e) => (!e.elev ? 9 : e.kind === 'X' ? 5 : e.kind === 'A' ? 4 : e.kind === 'B' ? 3 : e.kind === 'L' ? 2 : 1);
  const nb = (e) => {
    const s = new Set([e]);
    for (const n of [e.a, e.b]) for (const ei of W.nodes[n].edges) s.add(W.edges[ei]);
    return s;
  };
  const conn = (e, f) => {
    if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) return !0;
    const A = nb(e);
    for (const n of [f.a, f.b]) for (const ei of W.nodes[n].edges) if (A.has(W.edges[ei])) return !0;
    return !1;
  };
  const shareD = (e, s, f) => {
    let d = 1e9;
    (e.a === f.a || e.a === f.b) && (d = Math.min(d, s));
    (e.b === f.a || e.b === f.b) && (d = Math.min(d, e.len - s));
    return d;
  };
  W.edges.forEach((e, ei) => {
    if (!e.elev || e.dead || e.tile || e.len < 20) return;
    const n = Math.floor(e.len / ST) + 1, base = new Float32Array(n), lo = new Float32Array(n).fill(-1e9), hi = new Float32Array(n).fill(1e9), eq = new Float32Array(n).fill(NaN);
    let any = !1;
    for (let i = 0; i < n; i++) {
      const s = Math.min(e.len, i * ST), y = edgeY(e, s);
      base[i] = y;
      if (s < 6 || s > e.len - 6 || (y > -0.3 && y < 0.5)) continue;
      edgePos(e, s, p);
      for (const h of roadsNear(p.x, p.z, 24, q)) {
        const f = h.e;
        if (f === e || f.dead || f.tile) continue;
        if (h.d > e.hw + f.hw - 0.6) continue;
        // near a junction they share only the "same level where they overlap" rules apply (merging / landing)
        const near = shareD(e, s, f) < 70;
        const pe = pr(e), pfr = pr(f);
        if (pe > pfr) continue;
        if (pe === pfr && e.len > f.len) continue;   // same rank: the shorter one moves
        const fy = f.elev ? edgeY(f, h.s) : 0.05, dy = y - fy;
        edgePos(f, h.s, pf);
        const cosA = Math.abs(p.dx * pf.dx + p.dz * pf.dz);
        // nearly parallel and overlapping: one level (a ramp still beside the road it leaves / joins, or the two
        // carriageways of one road), unless they are clearly stacked
        // a low deck running along over a ground road: down onto it, or high enough to drive under
        if (cosA >= 0.88 && !f.elev && y > 1.3 && y < 5.4 && h.d < e.hw + f.hw - 0.8) {
          y < 3 || near ? (isNaN(eq[i]) && (eq[i] = 0.05)) : (lo[i] = Math.max(lo[i], 5.6));
          (e.dkFixL || (e.dkFixL = new Set())).add(i);
          any = !0;
          continue;
        }
        if (cosA >= 0.88 && (conn(e, f) || Math.abs(dy) < 3.5)) {
          if (Math.abs(dy) > 0.3 && Math.abs(dy) < 7 && h.d < e.hw + f.hw - 0.8) {
            (isNaN(eq[i]) || Math.abs(fy - y) < Math.abs(eq[i] - y)) && (eq[i] = fy);
            any = !0;
          }
          continue;
        }
        if (near) continue;
        const need = f.elev ? 5.6 : 5.4;
        if (Math.abs(dy) >= need) continue;
        const up = fy + need, dn = fy - need, under = y < -0.3;
        const okUp = under ? up <= -0.3 : !0, okDn = under ? !0 : dn >= 0.5;
        if (!okUp && !okDn) continue;
        const goUp = okUp && (!okDn || Math.abs(up - y) <= Math.abs(dn - y));
        goUp ? (lo[i] = Math.max(lo[i], up)) : (hi[i] = Math.min(hi[i], dn));
        any = !0;
      }
      // v6.16: rail viaducts / tracks crossing under or over the deck: 6.5 m clear (the 新幹線 viaduct ran through
      // the expressway deck at 浜松町, both at 18 m)
      for (const [r, , , ry, d] of v6RailsAt(p.x, p.z, _wr)) {
        if (r.kind === 'sub' || r.kind === 'tram' || ry < -1) continue;
        const half = r.kind === 'mono' ? 1.6 : RAILSPEC[r.kind] && RAILSPEC[r.kind].deckW ? RAILSPEC[r.kind].deckW / 2 : 5.2;
        if (d > e.hw + half) continue;
        const need = 6.5, dy = y - ry;
        if (Math.abs(dy) >= need) continue;
        const up = ry + need, dn = ry - need, under = y < -0.3;
        const okUp = under ? up <= -0.3 : !0, okDn = under ? !0 : dn >= 0.5;
        if (!okUp && !okDn) continue;
        const goUp = okUp && (!okDn || Math.abs(up - y) <= Math.abs(dn - y));
        goUp ? (lo[i] = Math.max(lo[i], up)) : (hi[i] = Math.min(hi[i], dn));
        any = !0;
      }
    }
    if (!any) return;
    // wanted change at the constrained samples
    const c = new Float32Array(n);
    let has = !1;
    for (let i = 0; i < n; i++) {
      let t = base[i];
      isNaN(eq[i]) || (t = eq[i]);
      t = Math.min(Math.max(t, lo[i]), hi[i]);
      // remembered for the final grade limit: these samples keep their height
      
      c[i] = t - base[i];
      Math.abs(c[i]) > 0.05 && (has = !0);
    }
    if (!has) return;
    // spread at <= G (separately up / down), then fade to 0 at both ends
    const P = new Float32Array(n), N = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      if (c[j] > 0.05) for (let i = 0; i < n; i++) P[i] = Math.max(P[i], c[j] - G * ST * Math.abs(i - j));
      else if (c[j] < -0.05) for (let i = 0; i < n; i++) N[i] = Math.min(N[i], c[j] + G * ST * Math.abs(i - j));
    }
    const o = new Float32Array(n);
    let nz = !1;
    for (let i = 0; i < n; i++) {
      const s = Math.min(e.len, i * ST), cap = G * Math.min(s, e.len - s);
      let v = P[i] + N[i];
      v = Math.max(-cap, Math.min(cap, v));
      o[i] = v;
      Math.abs(v) > 0.05 && (nz = !0);
    }
    nz && res.set(e, o);
  });
  return res;
}
// ---------------------------------------------------------------------------------------------------------------
// v6.6 junction heights of the expressway network (runs at load, before the tunnels and the stored corrections):
// the data has expressway / ramp ends at 0 m where the deck continues in the air (an OSM split: 首都高5号 had a 9 m
// piece going 25 m -> 0 m, cars dropped through), and ends that disagree between the decks meeting at one node.
//  - a node shared with a ground road stays at the ground (0 m)
//  - otherwise the decks that meet there get one height: the main line's (X) if any, else the highest; ends near 0
//    between elevated decks take their neighbours' height
// ---------------------------------------------------------------------------------------------------------------
function v6RampRepair() {
  const inc = new Map();
  for (const e of W.edges) {
    if (!e || e.dead || (e.kind !== 'X' && e.kind !== 'R') || e.tunR) continue;
    for (const n of [e.a, e.b]) (inc.get(n) || inc.set(n, []).get(n)).push(e);
  }
  let fixed = 0;
  for (const [n, L] of inc) {
    const N = W.nodes[n];
    if (!N) continue;
    const ground = N.edges.some((ei) => { const f = W.edges[ei]; return f && !f.dead && f.kind !== 'X' && f.kind !== 'R' && !f.elev; });
    const vals = L.map((e) => [e.a === n ? e.ya : e.yb, e.kind]);
    const ys = vals.map((v) => v[0]), lo = Math.min(...ys), hi = Math.max(...ys);
    let t;
    // a "ground" node where a deck would have to fall > 15 % and the decks also continue high on the other side is a
    // data link to the road below: it stays in the air
    const steep = L.some((e) => { const o = e.a === n ? e.yb : e.ya, m = e.a === n ? e.ya : e.yb; return o - m > 3 && (o - m) / e.len > 0.15; });
    const highOn = L.filter((e) => (e.a === n ? e.yb : e.ya) > 5).length >= 2;
    if (ground && steep && highOn) t = Math.max(...L.filter((e) => e.kind === 'X' || L.every((f) => f.kind !== 'X')).map((e) => (e.a === n ? e.yb : e.ya)));
    else if (ground) t = lo < 1 ? 0 : null;
    else if (hi - lo > 0.25 || (L.length > 1 && lo < 1 && hi > 3)) {
      const xs = vals.filter((v) => v[1] === 'X' && v[0] > 1).map((v) => v[0]);
      t = xs.length ? Math.max(...xs) : hi;
    } else t = null;
    if (t === null || ys.every((y) => Math.abs(y - t) < 0.01)) continue;
    if (ground && t > 1) {
      // the decks get their own junction above the road (no turn from the expressway straight down to the road);
      // ramps that really come down to that road stay with it
      const M = L.filter((e) => e.kind === 'X' || (e.a === n ? e.yb : e.ya) > 5), atA = M.map((e) => e.a === n);
      M.forEach((e, k) => (atA[k] ? (e.ya = t) : (e.yb = t)));
      const ni = W.nodes.length, ids = new Set(M.map((e) => W.edges.indexOf(e)));
      W.nodes.push(Object.assign({}, N, { edges: [...ids], y: t, sig: null }));
      N.edges = N.edges.filter((ei) => !ids.has(ei));
      M.forEach((e, k) => (atA[k] ? (e.a = ni) : (e.b = ni)));
      DECK.split = (DECK.split || 0) + 1;
      fixed++;
      continue;
    }
    for (const e of L) e.a === n ? (e.ya = t) : (e.yb = t);
    N.y > 1 || t > 1 ? (N.y = t) : 0;
    fixed++;
  }
  // free junctions (only decks meet there: ramps splitting, or a main-line node left at 0 m by the data) get the height
  // that keeps the steepest of their decks as gentle as possible (minimax over the neighbours), 30 rounds
  const ny = (n) => { const N = W.nodes[n]; return N && N.y !== void 0 ? N.y : 0; };
  const free = [];
  for (const [n, L0] of inc) {
    const N = W.nodes[n];
    if (!N || L0.length < 2 || !N.edges.every((ei) => { const f = W.edges[ei]; return !f || f.dead || f.kind === 'X' || f.kind === 'R' || f.elev; })) continue;
    const L = N.edges.map((ei) => W.edges[ei]).filter((e) => e && !e.dead && (e.kind === 'X' || e.kind === 'R') && !e.tunR);
    if (L.length < 2 || L.some((e) => e.tunP)) continue;
    if (L.every((e) => e.kind === 'R') || ny(n) < 1) free.push([n, L]);
  }
  let moved = 0;
  for (let it = 0; it < 30; it++) {
    let ch = 0;
    for (const [n, L] of free) {
      const nb = L.map((e) => [ny(e.a === n ? e.b : e.a), Math.max(5, e.len)]);
      let lo = Math.min(...nb.map((q) => q[0])), hi = Math.max(...nb.map((q) => q[0]));
      // minimise max |y - h| / L by bisection on y
      for (let k = 0; k < 30; k++) {
        const m = (lo + hi) / 2;
        let up = 0, dn = 0;
        for (const [h, len] of nb) (m > h ? (up = Math.max(up, (m - h) / len)) : (dn = Math.max(dn, (h - m) / len)));
        up > dn ? (hi = m) : (lo = m);
      }
      const y = (lo + hi) / 2, N = W.nodes[n];
      if (Math.abs(y - ny(n)) > 0.05) ((N.y = y), ch++);
    }
    if (!ch) break;
    moved += ch;
  }
  for (const [n, L] of free) for (const e of L) e.a === n ? (e.ya = W.nodes[n].y) : (e.yb = W.nodes[n].y);
  // v6.11 grade relaxation over the expressway graph: node heights of X / R junctions move so no deck edge climbs
  // more than 8.5 % (end to end). Fixed: nodes at ground roads, nodes of tunnel edges. Dead-end stubs take their
  // neighbour's height (the barrier is at the end). Lowering propagates along the main line where a ramp lands too
  // close to a junction (the "12 m" main-line heights there are mostly the default deck height, not survey data).
  {
    const GR = 0.085, fixedN = new Set(), nodes = new Set();
    for (const e of W.edges) {
      if (!e || e.dead || (e.kind !== 'X' && e.kind !== 'R')) continue;
      nodes.add(e.a), nodes.add(e.b);
      e.tunR && (fixedN.add(e.a), fixedN.add(e.b));
    }
    for (const n of nodes) {
      const N = W.nodes[n];
      N.edges.some((ei) => { const f = W.edges[ei]; return f && !f.dead && f.kind !== 'X' && f.kind !== 'R'; }) && fixedN.add(n);
    }
    const y = (n) => W.nodes[n].y || 0;
    let moved = 0;
    for (let it = 0; it < 60; it++) {
      let ch = 0;
      for (const n of nodes) {
        if (fixedN.has(n)) continue;
        const N = W.nodes[n], E = N.edges.map((ei) => W.edges[ei]).filter((f) => f && !f.dead && (f.kind === 'X' || f.kind === 'R'));
        if (!E.length) continue;
        if (E.length === 1) {
          // a stub that ends where the data stops
          // (kept as low as the grade allows: a ramp end where the data stops still comes down towards the ground)
          const o = E[0].a === n ? E[0].b : E[0].a, L1 = Math.max(5, E[0].len), t = Math.min(Math.max(y(n), y(o) - GR * L1), y(o) + GR * L1);
          Math.abs(y(n) - t) > 0.05 && ((N.y = t), ch++);
          continue;
        }
        let lo = -1e9, hi = 1e9;
        for (const f of E) { const o = f.a === n ? f.b : f.a, L = Math.max(5, f.len); ((lo = Math.max(lo, y(o) - GR * L)), (hi = Math.min(hi, y(o) + GR * L))); }
        const v = lo <= hi ? Math.min(Math.max(y(n), lo), hi) : (lo + hi) / 2;
        Math.abs(v - y(n)) > 0.05 && ((N.y = v), ch++);
      }
      moved += ch;
      if (!ch) break;
    }
    for (const e of W.edges) if (e && !e.dead && (e.kind === 'X' || e.kind === 'R')) ((e.ya = W.nodes[e.a].y), (e.yb = W.nodes[e.b].y));
    DECK.relax = moved;
  }
  DECK.fix = fixed;
  DECK.free = free.length;
}
// ---------------------------------------------------------------------------------------------------------------
// v6.7 merge ramps beside the main line (runs while the edges are created, before the road grid is finished): OSM
// draws a ramp that climbs to / drops from an expressway almost on the main line's centre line, so the ramp ran
// inside / under the main deck and "rose through" it near the merge. Within 320 m of a junction where a ramp (kind R)
// meets a main line (X), ramp points that lie on the main carriageway are moved sideways to run beside it
// (main hw + ramp hw + 0.6 m), easing back over the last 15-45 m to the merge point. Changed segments are added to
// the road grid again (rgAdd); lengths are recomputed.
// ---------------------------------------------------------------------------------------------------------------
function v6RampSpread() {
  const segD = (x, z, P) => {
    let best = 1e9, bx = 0, bz = 0;
    for (let i = 0; i + 1 < P.length; i++) {
      const [ax, az] = P[i], [cx, cz] = P[i + 1], dx = cx - ax, dz = cz - az, L2 = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / L2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
      d < best && ((best = d), (bx = px), (bz = pz));
    }
    return [best, bx, bz];
  };
  let moved = 0;
  const done = new Set();
  W.nodes.forEach((N, ni) => {
    // v6.8: also at the ground end of a ramp: the road it lands on (OSM draws the last 100-200 m of a ramp on top of
    // the road's carriageway, so the descending deck lay as a slab over the lanes)
    let xs = N.edges.map((ei) => W.edges[ei]).filter((e) => e.kind === 'X');
    if (!xs.length) xs = N.edges.map((ei) => W.edges[ei]).filter((e) => e.kind === 'A' || e.kind === 'B' || e.kind === 'L');
    if (!xs.length || !N.edges.some((ei) => W.edges[ei].kind === 'R')) return;
    const kk = xs[0].kind;
    // main-line polylines near the node: its edges of that kind and the ones next to them
    const mains = new Set(xs);
    for (const e of xs) for (const n of [e.a, e.b]) for (const ei of W.nodes[n].edges) W.edges[ei].kind === kk && mains.add(W.edges[ei]);
    const hwX = Math.max(...xs.map((e) => e.hw));
    // walk the ramp chains leaving this node
    for (const ei0 of N.edges) {
      let e = W.edges[ei0], from = ni, dist = 0;
      if (e.kind !== 'R') continue;
      for (let hop = 0; hop < 4 && e && e.kind === 'R' && dist < 320 && !done.has(e); hop++) {
        done.add(e);
        // v6.14: densify to <= 8 m first (only the existing points moved: the long segments between them still lay
        // across the main line's lanes)
        {
          const Q = [e.pts[0]];
          for (let k = 1; k < e.pts.length; k++) {
            const A = e.pts[k - 1], B = e.pts[k], L = Math.hypot(B[0] - A[0], B[1] - A[1]), m = Math.ceil(L / 8);
            for (let j = 1; j < m; j++) Q.push([A[0] + ((B[0] - A[0]) * j) / m, A[1] + ((B[1] - A[1]) * j) / m]);
            Q.push(B);
          }
          if (Q.length !== e.pts.length && Q.length < 4000) {
            e.pts = Q;
            e.cum = [0];
            for (let k = 1; k < Q.length; k++) e.cum.push(e.cum[k - 1] + Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]));
            const ix = e.i ?? W.edges.indexOf(e);
            for (let w = 0; w + 1 < Q.length; w++) {
              const [E, C] = Q[w], [S, T] = Q[w + 1], D = e.hw + 2;
              for (let O = Math.floor((Math.min(E, S) - D) / Nn); O <= Math.floor((Math.max(E, S) + D) / Nn); O++)
                for (let U = Math.floor((Math.min(C, T) - D) / Nn); U <= Math.floor((Math.max(C, T) + D) / Nn); U++) rgAdd(Rs(O, U), ix * 4096 + w);
            }
          }
        }
        const fwd = e.a === from, P = e.pts, n = P.length;
        let ch = !1;
        for (let k = 1; k < n - 1; k++) {
          const idx = fwd ? k : n - 1 - k, sAlong = dist + (fwd ? e.cum[idx] : e.len - e.cum[idx]);
          if (sAlong > 320) break;
          let best = [1e9, 0, 0], bm = null;
          // v6.14: ramps already placed beside the main line count too (two ramps on one side were put on the same
          // line, one slab over the other); not the ramp's own neighbours in its chain
          for (const m of mains) {
            if (m === e || (m.kind === 'R' && (m.a === e.a || m.a === e.b || m.b === e.a || m.b === e.b))) continue;
            const r = segD(P[idx][0], P[idx][1], m.pts);
            r[0] < best[0] && ((best = r), (bm = m));
          }
          const [d, qx, qz] = best, W0 = (bm && bm.kind === 'R' ? bm.hw : hwX) + e.hw + 0.6;
          if (d >= W0 || d < 0.05) continue;
          // ease in near the merge point
          const w = Math.min(1, Math.max(0, (sAlong - 15) / 30));
          if (w <= 0) continue;
          const tgt = d + (W0 - d) * w, ux = (P[idx][0] - qx) / d, uz = (P[idx][1] - qz) / d;
          P[idx] = [qx + ux * tgt, qz + uz * tgt];
          ch = !0;
          moved++;
        }
        if (ch) {
          for (let k = 1; k < n; k++) e.cum[k] = e.cum[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
          e.len = e.cum[n - 1];
          const ix = e.i ?? W.edges.indexOf(e);
          for (let w = 0; w + 1 < n; w++) {
            const [E, C] = P[w], [S, T] = P[w + 1], D = e.hw + 2;
            for (let O = Math.floor((Math.min(E, S) - D) / Nn); O <= Math.floor((Math.max(E, S) + D) / Nn); O++)
              for (let U = Math.floor((Math.min(C, T) - D) / Nn); U <= Math.floor((Math.max(C, T) + D) / Nn); U++) rgAdd(Rs(O, U), ix * 4096 + w);
          }
        }
        mains.add(e);
        dist += e.len;
        from = fwd ? e.b : e.a;
        const next = W.nodes[from].edges.map((q) => W.edges[q]).filter((q) => q !== e && q.kind === 'R');
        e = next.length === 1 ? next[0] : null;
      }
    }
  });
  DECK.spread = moved;
}
// ---------------------------------------------------------------------------------------------------------------
// v6.10 network gaps: ~790 main-road edges sat in small parts of the road graph that never touch the rest (OSM ways
// that end a few metres short of the road they meet). Taxis / AI could not route in or out. Every node of a small part
// is snapped onto the nearest node of the big part within 14 m at about the same height (same level), its edges move
// to that node (end point moved, length / grid updated). Runs at load before the road grid is finished.
// ---------------------------------------------------------------------------------------------------------------
function v6GraphHeal() {
  const N = W.nodes.length, comp = new Int32Array(N).fill(-1), sizes = [];
  for (let s = 0; s < N; s++) {
    if (comp[s] >= 0 || !W.nodes[s].edges.length) continue;
    const id = sizes.length, st = [s];
    comp[s] = id;
    let n = 0;
    while (st.length) {
      const v = st.pop();
      n++;
      for (const ei of W.nodes[v].edges) { const e = W.edges[ei], b = e.a === v ? e.b : e.a; comp[b] < 0 && ((comp[b] = id), st.push(b)); }
    }
    sizes.push(n);
  }
  const big = sizes.indexOf(Math.max(...sizes));
  // grid of big-part nodes (16 m)
  const gr = new Map();
  for (let i = 0; i < N; i++) if (comp[i] === big) { const k = Math.floor(W.nodes[i].x / 16) * 65536 + Math.floor(W.nodes[i].z / 16); (gr.get(k) || gr.set(k, []).get(k)).push(i); }
  let healed = 0;
  const joined = new Set();
  for (let i = 0; i < N; i++) {
    if (comp[i] < 0 || comp[i] === big || joined.has(comp[i])) continue;
    const A = W.nodes[i];
    let best = -1, bd = 40;
    for (let dx = -3; dx <= 3; dx++)
      for (let dz = -3; dz <= 3; dz++)
        for (const j of gr.get((Math.floor(A.x / 16) + dx) * 65536 + Math.floor(A.z / 16) + dz) || []) {
          const B = W.nodes[j], d = Math.hypot(B.x - A.x, B.z - A.z);
          d < bd && Math.abs((B.y || 0) - (A.y || 0)) < 1 && ((bd = d), (best = j));
        }
    if (best < 0) continue;
    const B = W.nodes[best];
    for (const ei of A.edges) {
      const e = W.edges[ei], P = e.pts;
      e.a === i ? ((e.a = best), (P[0] = B.p || [B.x, B.z])) : ((e.b = best), (P[P.length - 1] = B.p || [B.x, B.z]));
      for (let k = 1; k < P.length; k++) e.cum[k] = e.cum[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
      e.len = e.cum[P.length - 1];
      e.a === best ? (e.ya = B.y) : (e.yb = B.y);
      B.edges.push(ei);
      for (let w = 0; w + 1 < P.length; w++) {
        const [E, C] = P[w], [S, T] = P[w + 1], D = e.hw + 2;
        for (let O = Math.floor((Math.min(E, S) - D) / Nn); O <= Math.floor((Math.max(E, S) + D) / Nn); O++)
          for (let U = Math.floor((Math.min(C, T) - D) / Nn); U <= Math.floor((Math.max(C, T) + D) / Nn); U++) rgAdd(Rs(O, U), ei * 4096 + w);
      }
    }
    A.edges = [];
    joined.add(comp[i]);
    healed++;
  }
  DECK.heal = healed;
}
// v6.12 ramps lying on ground roads anywhere (not only next to their own junction): the low part of a ramp (height
// along its ends < 3 m) that runs inside a nearly parallel ground road's carriageway is moved beside that road, easing
// in over 15-45 m from a node it shares with that road (a branch there, a separate lane next to the road elsewhere)
// v6.15: a segment goes into every 32 m cell along it (only its midpoint's cell before: a 190 m expressway chord was
// invisible to the ramps beside its ends)
function v6SegCells(G, C, A, B, ei, w) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), m = Math.max(1, Math.ceil(L / (C / 2))), seen = new Set();
  for (let j = 0; j <= m; j++) {
    const x = A[0] + ((B[0] - A[0]) * j) / m, z = A[1] + ((B[1] - A[1]) * j) / m, k = Math.floor(x / C) * 65536 + Math.floor(z / C);
    if (seen.has(k)) continue;
    seen.add(k);
    (G.get(k) || G.set(k, []).get(k)).push(ei, w);
  }
}
function v6RampOffRoads() {
  const G = new Map(), C = 32;
  W.edges.forEach((e, ei) => {
    if (!e || e.kind === 'X' || e.kind === 'R') return;
    const P = e.pts;
    for (let w = 0; w + 1 < P.length; w++) v6SegCells(G, C, P[w], P[w + 1], ei, w);
  });
  let moved = 0;
  W.edges.forEach((e, ei) => {
    if (!e || e.kind !== 'R' || e.len < 20) return;
    const ya = W.nodes[e.a].y || 0, yb = W.nodes[e.b].y || 0;
    if (Math.min(ya, yb) > 3) return;
    // densify to <= 8 m between points so the low part can bend away (old grid entries stay harmless: every new
    // segment is added again below)
    {
      const Q = [e.pts[0]];
      for (let k = 1; k < e.pts.length; k++) {
        const A = e.pts[k - 1], B = e.pts[k], L = Math.hypot(B[0] - A[0], B[1] - A[1]), m = Math.ceil(L / 8);
        for (let j = 1; j < m; j++) Q.push([A[0] + ((B[0] - A[0]) * j) / m, A[1] + ((B[1] - A[1]) * j) / m]);
        Q.push(B);
      }
      if (Q.length !== e.pts.length && Q.length < 4000) {
        e.pts = Q;
        e.cum = [0];
        for (let k = 1; k < Q.length; k++) e.cum.push(e.cum[k - 1] + Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]));
      }
    }
    const P = e.pts, n = P.length, P0 = P.map((q) => q.slice());
    let ch = !1, mv = 0, pF = null, pS = 0;
    for (let k = 1; k < n - 1; k++) {
      const yl = ya + (yb - ya) * (e.cum[k] / e.len);
      if (yl > 3) continue;
      const [x, z] = P[k];
      let best = null;
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
          const L = G.get((Math.floor(x / C) + dx) * 65536 + Math.floor(z / C) + dz);
          if (!L) continue;
          for (let q = 0; q < L.length; q += 2) {
            const f = W.edges[L[q]], w = L[q + 1], A = f.pts[w], B = f.pts[w + 1], vx = B[0] - A[0], vz = B[1] - A[1], L2 = vx * vx + vz * vz || 1;
            let t = ((x - A[0]) * vx + (z - A[1]) * vz) / L2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const px = A[0] + vx * t, pz = A[1] + vz * t, d = Math.hypot(x - px, z - pz);
            // the road the previous point moved off is kept while it is in reach (no hopping between two roads)
            const dd = f === pF ? d - 50 : d;
            if (d >= f.hw + e.hw + 0.6 || (best && best.dd <= dd)) continue;
            // nearly parallel to the ramp here
            const r0 = P0[k - 1], r1 = P0[k + 1], rx = r1[0] - r0[0], rz = r1[1] - r0[1], c = Math.abs(rx * vx + rz * vz) / (Math.hypot(rx, rz) * Math.sqrt(L2) || 1);
            if (c < 0.85) continue;
            best = { d, dd, px, pz, f, W0: f.hw + e.hw + 0.6, side: (x - A[0]) * vz - (z - A[1]) * vx, vx, vz };
          }
        }
      if (!best) continue;
      // distance to a node shared with that road
      let dn = 1e9;
      for (const nn of [e.a, e.b]) (nn === best.f.a || nn === best.f.b) && (dn = Math.min(dn, nn === e.a ? e.cum[k] : e.len - e.cum[k]));
      const wgt = Math.min(1, Math.max(0, (dn - 8) / 14));
      if (wgt <= 0) continue;
      let ux = x - best.px, uz = z - best.pz, d = best.d;
      if (d < 0.05) {
        // on the centre line: go to the side the ramp leaves towards (its far end)
        const o = P[n - 1], v = best.f.pts[1][0] - best.f.pts[0][0], w2 = best.f.pts[1][1] - best.f.pts[0][1], Lv = Math.hypot(v, w2) || 1;
        ((ux = -w2 / Lv), (uz = v / Lv), (d = 1));
        ((o[0] - x) * ux + (o[1] - z) * uz < 0) && ((ux = -ux), (uz = -uz));
      } else ((ux /= d), (uz /= d), (d = 1));
      // ... and the same side of it
      const sd = Math.sign(ux * best.vz - uz * best.vx) || 1;
      const same = best.f === pF && pS;
      same && sd !== pS && ((ux = -ux), (uz = -uz));
      ((pS = same ? pS : sd), (pF = best.f));
      const tgt = best.d + (best.W0 - best.d) * wgt;
      P[k] = [best.px + ux * tgt, best.pz + uz * tgt];
      ch = !0;
      mv++;
    }
    // v6.13: a ramp between two parallel roads was pushed off one road at one point and off the other at the next
    // (a saw-tooth deck, 高井戸入口): the move is kept only when the new line turns gently everywhere
    if (ch) {
      let bad = !1;
      // turn at point k: [cos, sign]; a zig-zag = two sharp turns in a row the opposite way
      const tn = (Q, k) => {
        const ax = Q[k][0] - Q[k - 1][0], az = Q[k][1] - Q[k - 1][1], bx = Q[k + 1][0] - Q[k][0], bz = Q[k + 1][1] - Q[k][1];
        return [(ax * bx + az * bz) / ((Math.hypot(ax, az) * Math.hypot(bx, bz)) || 1), Math.sign(ax * bz - az * bx)];
      };
      for (let k = 1; k < n - 2 && !bad; k++) {
        const [c0, s0] = tn(P, k), [c1, s1] = tn(P, k + 1);
        c0 < 0.77 && c1 < 0.77 && s0 !== s1 && !(tn(P0, k)[0] < 0.77 && tn(P0, k + 1)[0] < 0.77) && (bad = !0);
        c0 < 0.2 && tn(P0, k)[0] > 0.5 && (bad = !0);
      }
      bad ? (P.forEach((q, k) => (P[k] = P0[k])), (DECK.offrev = (DECK.offrev || 0) + 1)) : (moved += mv);
    }
    if (ch || n > 2) {
      for (let k = 1; k < n; k++) e.cum[k] = e.cum[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
      e.len = e.cum[n - 1];
      for (let w = 0; w + 1 < n; w++) {
        const [E, Cc] = P[w], [S, T] = P[w + 1], D = e.hw + 2;
        for (let O = Math.floor((Math.min(E, S) - D) / Nn); O <= Math.floor((Math.max(E, S) + D) / Nn); O++)
          for (let U = Math.floor((Math.min(Cc, T) - D) / Nn); U <= Math.floor((Math.max(Cc, T) + D) / Nn); U++) rgAdd(Rs(O, U), ei * 4096 + w);
      }
    }
  });
  DECK.offroad = moved;
}
// ---------------------------------------------------------------------------------------------------------------
// v6.14 parallel decks apart: a ramp (or a short expressway piece) that runs along another deck, overlapping its
// carriageway at a different height without a junction between them, is moved sideways until the two only touch
// (densified to <= 8 m, one road / one side per run, eased in near a node they share; saw-tooth guard as in
// v6RampOffRoads). The overlapping slabs were the main source of "clash" (deck through deck) and of lane markings
// cut away. Runs at load after v6RampOffRoads, before the road grid is finished.
// ---------------------------------------------------------------------------------------------------------------
function v6DeckApart() {
  const G = new Map(), C = 32, rank = (e) => (e.kind === 'X' ? 2 : 1);
  W.edges.forEach((e, ei) => {
    if (!e || e.dead || (e.kind !== 'X' && e.kind !== 'R')) return;
    const P = e.pts;
    for (let w = 0; w + 1 < P.length; w++) v6SegCells(G, C, P[w], P[w + 1], ei, w);
  });
  let moved = 0, rev = 0;
  const share = (e, f) => e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b;
  // v6.15: expressways first (longest first), then ramps, so a ramp is placed off the line where the expressway ends up
  const order = [];
  W.edges.forEach((e, ei) => e && !e.dead && (e.kind === 'R' || e.kind === 'X') && e.len >= 20 && order.push(ei));
  order.sort((a, b) => rank(W.edges[b]) - rank(W.edges[a]) || W.edges[b].len - W.edges[a].len);
  order.forEach((ei) => {
    const e = W.edges[ei];
    if (!e || e.dead || (e.kind !== 'R' && e.kind !== 'X') || e.len < 20) return;
    // v6.15: long expressway pieces too, but only by a small step (side-by-side carriageways overlapping < 2.5 m)
    const lim = e.kind === 'X' && e.len >= 400 ? 2.5 : 1e9;
    const Q = [e.pts[0]];
    for (let k = 1; k < e.pts.length; k++) {
      const A = e.pts[k - 1], B = e.pts[k], L = Math.hypot(B[0] - A[0], B[1] - A[1]), m = Math.ceil(L / 8);
      for (let j = 1; j < m; j++) Q.push([A[0] + ((B[0] - A[0]) * j) / m, A[1] + ((B[1] - A[1]) * j) / m]);
      Q.push(B);
    }
    const n = Q.length;
    if (n > 4000) return;
    const cum = [0];
    for (let k = 1; k < n; k++) cum.push(cum[k - 1] + Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]));
    const P0 = Q.map((q) => q.slice()), P = Q;
    let mv = 0, pF = null, pS = 0;
    for (let k = 1; k < n - 1; k++) {
      const [x, z] = P0[k], y = edgeY0(e, Math.min(e.len, cum[k] * (e.len / (cum[n - 1] || 1))));
      let best = null;
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
          const L = G.get((Math.floor(x / C) + dx) * 65536 + Math.floor(z / C) + dz);
          if (!L) continue;
          for (let q = 0; q < L.length; q += 2) {
            const f = W.edges[L[q]];
            if (f === e || f.dead || rank(f) < rank(e) || (rank(f) === rank(e) && f.len < e.len)) continue;
            const w = L[q + 1];
            if (w + 1 >= f.pts.length) continue;
            const A = f.pts[w], B = f.pts[w + 1], vx = B[0] - A[0], vz = B[1] - A[1], L2 = vx * vx + vz * vz || 1;
            let t = ((x - A[0]) * vx + (z - A[1]) * vz) / L2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const px = A[0] + vx * t, pz = A[1] + vz * t, d = Math.hypot(x - px, z - pz), W0 = f.hw + e.hw + 0.4;
            if (d >= W0 - 0.3 || W0 - d > lim) continue;
            const r0 = P0[k - 1], r1 = P0[k + 1], rx = r1[0] - r0[0], rz = r1[1] - r0[1], c = Math.abs(rx * vx + rz * vz) / (Math.hypot(rx, rz) * Math.sqrt(L2) || 1);
            if (c < 0.9) continue;
            const fy = edgeY0(f, Math.min(f.len, f.cum[w] + Math.sqrt(L2) * t));
            // stacked decks (mostly over each other) are the height solver's job; side by side ones move at any height
            if (d < Math.max(e.hw, f.hw) && Math.abs(fy - y) > 3) continue;
            const dd = f === pF ? d - 50 : d;
            if (best && best.dd <= dd) continue;
            best = { d, dd, px, pz, f, W0, vx, vz };
          }
        }
      if (!best) continue;
      // near a node shared with that deck they meet: ease in from 15 m to 45 m
      let dn = 1e9;
      if (share(e, best.f)) for (const nn of [e.a, e.b]) (nn === best.f.a || nn === best.f.b) && (dn = Math.min(dn, nn === e.a ? cum[k] : cum[n - 1] - cum[k]));
      const wgt = Math.min(1, Math.max(0, (dn - 15) / 30));
      if (wgt <= 0) continue;
      let ux = x - best.px, uz = z - best.pz, d = best.d;
      if (d < 0.05) ((ux = -best.vz), (uz = best.vx), (d = Math.hypot(ux, uz) || 1));
      ((ux /= d), (uz /= d));
      const sd = Math.sign(ux * best.vz - uz * best.vx) || 1, same = best.f === pF && pS;
      same && sd !== pS && ((ux = -ux), (uz = -uz));
      ((pS = same ? pS : sd), (pF = best.f));
      const tgt = best.d + (best.W0 - best.d) * wgt;
      P[k] = [best.px + ux * tgt, best.pz + uz * tgt];
      mv++;
    }
    if (!mv) return;
    const tn = (R, k) => {
      const ax = R[k][0] - R[k - 1][0], az = R[k][1] - R[k - 1][1], bx = R[k + 1][0] - R[k][0], bz = R[k + 1][1] - R[k][1];
      return [(ax * bx + az * bz) / ((Math.hypot(ax, az) * Math.hypot(bx, bz)) || 1), Math.sign(ax * bz - az * bx)];
    };
    for (let k = 1; k < n - 2; k++) {
      const [c0, s0] = tn(P, k), [c1, s1] = tn(P, k + 1);
      if ((c0 < 0.77 && c1 < 0.77 && s0 !== s1 && !(tn(P0, k)[0] < 0.77 && tn(P0, k + 1)[0] < 0.77)) || (c0 < 0.2 && tn(P0, k)[0] > 0.5)) return void rev++;
    }
    e.pts = P;
    e.cum = [0];
    for (let k = 1; k < n; k++) e.cum.push(e.cum[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
    e.len = e.cum[n - 1];
    for (let w = 0; w + 1 < n; w++) {
      const [E, Cc] = P[w], [S, T] = P[w + 1], D = e.hw + 2;
      for (let O = Math.floor((Math.min(E, S) - D) / Nn); O <= Math.floor((Math.max(E, S) + D) / Nn); O++)
        for (let U = Math.floor((Math.min(Cc, T) - D) / Nn); U <= Math.floor((Math.max(Cc, T) + D) / Nn); U++) rgAdd(Rs(O, U), ei * 4096 + w);
      // the moved line is what later edges are kept off
      v6SegCells(G, C, P[w], P[w + 1], ei, w);
    }
    moved += mv;
  });
  DECK.apart = moved;
  DECK.apartRev = rev;
}
// ---------------------------------------------------------------------------------------------------------------
// v6.16 rail viaducts clear of the expressway decks: where a surface / elevated track and an elevated road deck
// overlap with less than 6.5 m between them (after the deck solve, which already keeps decks off the rails where it
// can), the track is lifted over the deck (or taken under it when there is room) at <= 3 % and back; not within
// 150 m of its own stations (platform heights stay).
// ---------------------------------------------------------------------------------------------------------------
var _wr2 = [];
function v6RailClear(only) {
  const t0 = performance.now(), q = [], p = {}, NEED = 6.5, G = 0.03;
  // v6.16: 64 m cells holding an elevated deck (roads are only looked up there: 2700 km of track)
  if (!DECK.elevCells) {
    DECK.elevCells = new Set();
    for (const e of W.edges) {
      if (!e || e.dead || !e.elev) continue;
      for (const [x, z] of e.pts) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) DECK.elevCells.add((Math.floor(x / 64) + a) * 65536 + Math.floor(z / 64) + b);
    }
    W.rails.forEach((r, i) => (r.__i = i));
  }
  const EC = DECK.elevCells, changed = new Set();
  let n = 0;
  for (const r of W.rails) {
    if (r.kind === 'sub' || r.kind === 'tram' || (only && !only.has(r))) continue;
    const P = r.path, m = P.length, cum = r.cum;
    const ys = r.ys ? r.ys.slice() : new Array(m).fill(r.y);
    const want = new Float64Array(m).fill(NaN);
    const nearSt = (s) => r.st.some((st) => Math.abs(st.s - s) < 150);
    for (let s = 0; s < r.len; s += 10) {
      railPos(r, s, p);
      if (p.y < -1 || nearSt(s)) continue;
      const half = r.kind === 'mono' ? 1.6 : RAILSPEC[r.kind] && RAILSPEC[r.kind].deckW ? RAILSPEC[r.kind].deckW / 2 : 5.2;
      // two lines crossing at about the same height (both on the default 8 m viaduct): the later line goes over
      const ri = r.__i, px0 = p.x, pz0 = p.z, py0 = p.y, pdx = p.dx, pdz = p.dz;
      for (const [o, so, , oy, d] of v6RailsAt(px0, pz0, _wr2)) {
        if (o === r || o.kind === 'sub' || o.kind === 'tram' || d > 4 || oy < -1 || o.__i > ri || Math.abs(oy - py0) >= 5) continue;
        const oq = {};
        railPos(o, so, oq);
        if (Math.abs(pdx * oq.dx + pdz * oq.dz) >= 0.9 || o.st.some((st) => Math.abs(st.s - so) < 150)) continue;
        const T = oy + NEED;
        let a = 0;
        while (a < m - 2 && cum[a + 1] <= s) a++;
        for (const i of [a, a + 1]) want[i] = Math.max(isNaN(want[i]) ? ys[i] : want[i], T);
      }
      railPos(r, s, p);
      if (EC.has(Math.floor(p.x / 64) * 65536 + Math.floor(p.z / 64)))
      for (const h of roadsNear(p.x, p.z, 20, q)) {
        const e = h.e;
        if (e.dead || !e.elev || h.d > e.hw + half - 0.3) continue;
        const dy = edgeY(e, h.s);
        if (Math.abs(dy) < 0.4 || Math.abs(dy - p.y) >= NEED) continue;
        let T = p.y > dy ? dy + NEED : dy - NEED;
        T < 0.5 && (T = dy + NEED);
        // the segment holding s: both its points take the height
        let a = 0;
        while (a < m - 2 && cum[a + 1] <= s) a++;
        for (const i of [a, a + 1]) {
          const cur = isNaN(want[i]) ? ys[i] : want[i];
          want[i] = T > p.y ? Math.max(cur, T) : Math.min(cur, T);
        }
      }
    }
    // each wanted point ramps in and out at <= 3 %; a ramp that would reach a platform (150 m round a station of
    // this line) is not made (no step next to a station) -- per point, the other crossings of the line still clear
    const base = ys.slice();
    let ch = !1;
    for (let i = 0; i < m; i++) {
      if (isNaN(want[i])) continue;
      const T = want[i], upw = T > base[i];
      let lo = i, hi = i;
      while (lo > 0 && Math.abs(T - base[lo - 1]) - G * (cum[i] - cum[lo - 1]) > 0.01) lo--;
      while (hi < m - 1 && Math.abs(T - base[hi + 1]) - G * (cum[hi + 1] - cum[i]) > 0.01) hi++;
      let ok = !0;
      for (let k = lo; k <= hi && ok; k++) nearSt(cum[k]) && (ok = !1);
      // ... nor one that would bring the line within 5 m of another line it crosses
      for (let k = lo; k <= hi && ok; k++) {
        const v = upw ? T - G * Math.abs(cum[k] - cum[i]) : T + G * Math.abs(cum[k] - cum[i]), nv = upw ? Math.max(ys[k], v) : Math.min(ys[k], v);
        const kx = P[k][0], kz = P[k][1], k2 = P[Math.min(m - 1, k + 1)], dxr = k2[0] - kx, dzr = k2[1] - kz, Lr = Math.hypot(dxr, dzr) || 1;
        for (const [o, so, , oy, d] of v6RailsAt(kx, kz, _wr2)) {
          if (o === r || o.kind === 'sub' || o.kind === 'tram' || d > 4 || oy < -1) continue;
          railPos(o, so, p);
          if (Math.abs((dxr * p.dx + dzr * p.dz) / Lr) >= 0.9) continue;
          Math.abs(nv - oy) < 5 && Math.abs(base[k] - oy) >= 5 && (ok = !1);
        }
      }
      if (!ok) { DECK.railSkip = (DECK.railSkip || 0) + 1; continue; }
      for (let k = lo; k <= hi; k++) {
        const v = upw ? T - G * Math.abs(cum[k] - cum[i]) : T + G * Math.abs(cum[k] - cum[i]);
        upw ? v > ys[k] && (ys[k] = v) : v < ys[k] && (ys[k] = v);
      }
      ch = !0;
    }
    if (!ch) continue;
    r.ys = ys;
    changed.add(r);
    n++;
  }
  DECK.railClear = (DECK.railClear || 0) + n;
  DECK.railT = (DECK.railT || 0) + Math.round(performance.now() - t0);
  return changed;
}
// ---------------------------------------------------------------------------------------------------------------
// v6.18 diverge / merge holds: where a ramp leaves (or joins) a deck it still overlaps that deck for a while; it
// climbed or dropped from the first metre, so its slab cut through the other's. Each ramp end records how far it
// overlaps a deck connected there (that deck's edge and distance every 4 m); edgeY then keeps the ramp at that deck's
// own height over the overlap and blends into its own profile over the next 30 m.
// ---------------------------------------------------------------------------------------------------------------
var _v6HoldD = 0;
function v6RampHolds() {
  const q = [], p = {};
  let n = 0;
  for (const e of W.edges) {
    if (!e || e.dead || e.kind !== 'R' || e.len < 20) continue;
    for (const end of [0, 1]) {
      const N = end ? e.b : e.a, near = new Set();
      for (const ei of W.nodes[N].edges) {
        const f = W.edges[ei];
        if (!f || f === e || f.dead || !f.elev) continue;
        near.add(f);
        for (const m of [f.a, f.b]) for (const ej of W.nodes[m].edges) { const g = W.edges[ej]; g && g !== e && !g.dead && g.elev && near.add(g); }
      }
      if (!near.size) continue;
      const F = [], S = [], lim = Math.min(300, e.len * 0.6);
      for (let k = 0; k * 4 <= lim; k++) {
        const s = end ? e.len - k * 4 : k * 4;
        edgePos(e, s, p);
        let best = null;
        for (const h of roadsNear(p.x, p.z, 22, q)) {
          if (!near.has(h.e) || h.d > e.hw + h.e.hw - 0.3) continue;
          (!best || (h.e.kind === 'X') > (best.e.kind === 'X') || ((h.e.kind === 'X') === (best.e.kind === 'X') && h.d < best.d)) && (best = h);
        }
        if (!best) break;
        F.push(best.e.i);
        S.push(best.s);
      }
      if (F.length < 3) continue;
      // only where the deck it follows is at the ramp's own height at the junction (no step there)
      if (Math.abs(edgeY(W.edges[F[0]], S[0]) - edgeYB(e, end ? e.len : 0)) > 0.3) continue;
      (e.hold || (e.hold = [null, null]))[end] = { n: F.length, f: Int32Array.from(F), fs: Float32Array.from(S) };
      n++;
    }
  }
  DECK.holds = n;
}
function v6HoldY(e, s, y) {
  if (_v6HoldD) return y;
  _v6HoldD++;
  try {
    for (const end of [0, 1]) {
      const H = e.hold[end];
      if (!H) continue;
      const d = end ? e.len - s : s, L = (H.n - 1) * 4;
      // blend length: the gap between the followed deck and the ramp's own profile at the end of the overlap, at
      // <= 6 % (30-150 m)
      if (H.bl === void 0) {
        const sL = end ? e.len - L : L;
        const gap = Math.abs(edgeY(W.edges[H.f[H.n - 1]], H.fs[H.n - 1]) - edgeYB(e, sL));
        H.bl = Math.min(150, Math.max(30, gap / 0.06));
        // the blend ends 8 m before the other end (and before the other end's hold): that junction keeps its height;
        // no hold where the way back to the ramp's own profile would be steeper than 8 %
        const O = e.hold[1 - end], oL = O ? (O.n - 1) * 4 : 0, room = e.len - L - 8 - oL;
        H.bl = Math.min(H.bl, room);
        H.off = room < 15 || gap / Math.max(1, H.bl) > 0.08 || L > 160;
      }
      if (H.off || d > L + H.bl || d < 0) continue;
      const k = Math.min(H.n - 1, d / 4), i = Math.floor(k), j = Math.min(H.n - 1, i + 1), t0 = edgeY(W.edges[H.f[i]], H.fs[i]), t1 = edgeY(W.edges[H.f[j]], H.fs[j]);
      const t = t0 + (t1 - t0) * (k - i), w = d <= L ? 1 : 1 - (d - L) / H.bl;
      y += (t - y) * w * w * (3 - 2 * w);
    }
    return y;
  } finally {
    _v6HoldD--;
  }
}
// v6.18: the 新幹線 has no level crossings: an unnamed narrow street crossing its track at ground level (yard
// service roads in the data, 品川) is taken out
function v6ShinCross() {
  const q = [], p = {};
  let n = 0;
  for (const r of W.rails) {
    if (!r.shin && !/新幹線/.test(r.ja || r.name || '')) continue;
    for (let s = 0; s < r.len; s += 5) {
      railPos(r, s, p);
      if (p.y > 1 || p.y < -1) continue;
      for (const h of roadsNear(p.x, p.z, 10, q)) {
        const e = h.e;
        if (e.dead || e.elev || e.kind !== 'L' || W.roadNames[e.road] || h.d > e.hw - 0.3) continue;
        e.dead = !0;
        n++;
      }
    }
  }
  DECK.shinCut = n;
}
