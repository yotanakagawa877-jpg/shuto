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
  const d = e.dk, f = s / DECK.ST, i = Math.floor(f);
  if (i < 0) return d[0];
  if (i >= d.length - 1) return d[d.length - 1];
  return d[i] + (d[i + 1] - d[i]) * (f - i);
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
  for (const e of W.edges) e.dk && (e.dk = null);   // solve from the plain profiles
  const acc = new Map();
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
  W.edges.forEach((e, ei) => {
    const o = acc.get(e);
    if (!o) return;
    const v = Array.from(o, (x) => Math.round(x * 10));
    v.some((x) => x) && ((out[ei] = v), nCon++);
  });
  return { dk: out, n: nCon };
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
        if (shareD(e, s, f) < 70) continue;
        const pe = pr(e), pfr = pr(f);
        if (pe > pfr) continue;
        if (pe === pfr && e.len > f.len) continue;   // same rank: the shorter one moves
        const fy = f.elev ? edgeY(f, h.s) : 0.05, dy = y - fy;
        edgePos(f, h.s, pf);
        const cosA = Math.abs(p.dx * pf.dx + p.dz * pf.dz);
        // nearly parallel and overlapping: one level (a ramp still beside the road it leaves / joins, or the two
        // carriageways of one road), unless they are clearly stacked
        if (cosA >= 0.88 && (conn(e, f) || Math.abs(dy) < 3.5)) {
          if (Math.abs(dy) > 0.3 && Math.abs(dy) < 7 && h.d < e.hw + f.hw - 0.8) {
            (isNaN(eq[i]) || Math.abs(fy - y) < Math.abs(eq[i] - y)) && (eq[i] = fy);
            any = !0;
          }
          continue;
        }
        const need = f.elev ? 5.6 : 5.4;
        if (Math.abs(dy) >= need) continue;
        const up = fy + need, dn = fy - need, under = y < -0.3;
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
