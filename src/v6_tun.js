// ---------------------------------------------------------------------------------------------------------------
// v6.3 real tunnels (OSM tunnel=yes matched to the game's road edges by tools/v6/tunnels.py -> world.json "tun":
// {edge index: [[s0, s1], ...]} in metres along the edge). Inside a range the road runs 7–12 m below the ground in a
// covered tube (walls, ceiling, lights); outside it the road climbs at 5.5 % in an open cut (retaining walls, a hole in
// the ground) back to its normal height (ground or the elevated deck). Depths at junctions are shared between the edges
// that meet there (a few rounds of relaxation), so neighbouring edges ramp continuously.
// The edges become "elevated" for physics / AI (edgeY gives their height), and the ground roads keep their place for
// the placement tests (onRoadP0 treats the at-grade parts as ground roads).
// ---------------------------------------------------------------------------------------------------------------
var TUN = { GR: 0.055, DP: -7, DI: -12, nd: new Map(), holes: null, wk: null, n: 0 };
// own-range envelope of an edge at s
function v6TunOwn(e, s) {
  let v = 1e9;
  const DP = e.tunDp || TUN.DP, DI = e.tunDi || TUN.DI;
  for (const [a, b] of e.tunR) {
    const o0 = a >= 3, o1 = b <= e.len - 3;
    if (s < a) o0 && (v = Math.min(v, DP + TUN.GR * (a - s)));
    else if (s > b) o1 && (v = Math.min(v, DP + TUN.GR * (s - b)));
    else v = Math.min(v, Math.max(DI, DP - TUN.GR * Math.min(o0 ? s - a : 1e9, o1 ? b - s : 1e9)));
  }
  return v;
}
function v6TunY(e, s) {
  let y = edgeY0(e, s);
  e.tunR && (y = Math.min(y, v6TunOwn(e, s)));
  const a = TUN.nd.get(e.a), b = TUN.nd.get(e.b);
  a !== void 0 && (y = Math.min(y, a + TUN.GR * s));
  b !== void 0 && (y = Math.min(y, b + TUN.GR * (e.len - s)));
  return y;
}
function edgeY(e, s) {
  return (e.tunP ? v6TunY(e, s) : edgeY0(e, s)) + (e.dk ? v6DeckCorr(e, s) : 0) + (e.kind === 'R' && !e.tunP ? v6RampW2(e, s) : 0);
}
// is s on this edge inside a covered part (a tunnel range)?
function v6TunCovered(e, s) {
  if (e.tunR) for (const [a, b] of e.tunR) if (s >= a - 0.5 && s <= b + 0.5) return !0;
  // at a junction inside a tunnel (both neighbours covered there)
  const A = TUN.cov && TUN.cov.get(e.a), B = TUN.cov && TUN.cov.get(e.b);
  return (A && s < 30) || (B && s > e.len - 30);
}
function v6TunInit(tun) {
  if (!tun) return;
  const cand = new Set();
  // v6.5: tunnel ranges that continue through junctions form chains; a short chain is not a real tunnel:
  //  on an elevated road (expressway deck) < 300 m = the deck passing under / through a building (首都高3号 at 渋谷),
  //  on a ground road < 90 m = under a station deck / footbridge (玉川通り at 渋谷駅) -> both stay at their height.
  //  Ground-road chains < 450 m are underpasses (アンダーパス): 5.2 m down instead of 7-12 m.
  const tE = [], par = new Map(), find = (x) => { while (par.get(x) !== x) (par.set(x, par.get(par.get(x))), (x = par.get(x))); return x; };
  for (const k in tun) { const e = W.edges[+k]; e && e.len > 20 && (tE.push([e, tun[k]]), par.set(e, e)); }
  const ends = new Map();
  for (const [e, r] of tE) {
    r.some(([a]) => a <= 3) && (ends.get(e.a) || ends.set(e.a, []).get(e.a)).push(e);
    r.some(([, b]) => b >= e.len - 3) && (ends.get(e.b) || ends.set(e.b, []).get(e.b)).push(e);
  }
  for (const L of ends.values()) for (let i = 1; i < L.length; i++) par.set(find(L[i]), find(L[0]));
  const ch = new Map();
  for (const [e, r] of tE) {
    const c = find(e), o = ch.get(c) || { len: 0, up: 0 };
    for (const [a, b] of r) (o.len += b - a), (o.up = Math.max(o.up, edgeY0(e, (a + b) / 2)));
    ch.set(c, o);
  }
  TUN.drop = 0;
  for (const [e, r] of tE) {
    const o = ch.get(find(e));
    if (o.up > 2 ? o.len < 300 : o.len < 90) { TUN.drop++; continue; }
    o.up <= 2 && o.len < 450 && ((e.tunDp = -5.2), (e.tunDi = -5.6));
    ((e.tunR = r), (e.tunP = !0), cand.add(e));
  }
  // junction depths: relax a few rounds over the edges around the tunnels
  for (let it = 0; it < 10; it++) {
    let ch = 0;
    for (const e of [...cand])
      for (const [nid, s] of [[e.a, 0], [e.b, e.len]]) {
        const y = v6TunY(e, s), N = W.nodes[nid], base = edgeY0(e, s);
        if (!N || y > base - 0.3) continue;
        const o = TUN.nd.get(nid);
        if (o === void 0 || y < o - 0.01) {
          TUN.nd.set(nid, y);
          ch++;
          for (const ei of N.edges) { const f = W.edges[ei]; f && !f.tile && ((f.tunP = !0), cand.add(f)); }
        }
      }
    if (!ch) break;
  }
  // which junctions sit inside a tunnel (all their tunnel edges covered at that end)
  TUN.cov = new Map();
  for (const [nid, y] of TUN.nd) {
    const N = W.nodes[nid];
    let cov = y < -6;
    for (const ei of N.edges) { const f = W.edges[ei]; if (!f || !f.tunR) continue; const s = f.a === nid ? 0 : f.len; let inR = !1; for (const [a, b] of f.tunR) s >= a - 3 && s <= b + 3 && (inR = !0); inR || (cov = !1); }
    cov && TUN.cov.set(nid, 1);
    N.y = y;
  }
  // edges that really go below the ground somewhere become "elevated" (height from edgeY)
  for (const e of cand) {
    let lo = 1e9;
    for (let s = 0; s <= e.len; s += 5) lo = Math.min(lo, v6TunY(e, s) - edgeY0(e, s));
    lo = Math.min(lo, v6TunY(e, e.len) - edgeY0(e, e.len));
    if (lo < -0.3) ((e.tunP = !0), (e.elev = !0), TUN.n++);
    else e.tunP = !1;
  }
  // open cuts: holes in the ground (4 m cells) and the water field kept deep around them (20 m texels)
  TUN.holes = new Set();
  TUN.wk = new Set();
  for (const e of cand) {
    if (!e.tunP) continue;
    // v6.5: every 8 m ground cell that reaches the cut wall goes (centre test: the cells used to overlap the outer lanes,
    // cars looked sunk into the ground); the paved border beside the cut fills the rest
    const r = e.hw + 0.45 + 4.2, p = {};
    for (let s = 0; s <= e.len; s += 2) {
      const y = v6TunY(e, s);
      if (y > -0.3 || v6TunCovered(e, s)) continue;
      edgePos(e, s, p);
      for (let dx = -r; dx <= r; dx += 2)
        for (let dz = -r; dz <= r; dz += 2) dx * dx + dz * dz <= r * r && TUN.holes.add(v6HoleKey(p.x + dx, p.z + dz));
      const gi = Math.round((p.x - TERR.GX0) / TERR.S), gj = Math.round((p.z - TERR.GZ0) / TERR.S);
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) TUN.wk.add((gi + a) * 8192 + gj + b);
    }
  }
}
function v6HoleKey(x, z) {
  return Math.floor(x / 4) * 65536 + Math.floor(z / 4);
}
function v6Hole(x, z) {
  return !!(TUN.holes && TUN.holes.size && TUN.holes.has(v6HoleKey(x, z)));
}
// ---- chunk geometry for a road segment below the ground: tube or open cut (called from tR for every segment)
var _v6TunMat = null, _v6TunLit = null;
function v6TunMats() {
  _v6TunMat || (_v6TunMat = new THREE.MeshStandardMaterial({ vertexColors: !0, roughness: 0.9, map: R.M.concTex || null, side: THREE.DoubleSide }));
  _v6TunLit || (_v6TunLit = new THREE.MeshBasicMaterial({ color: 0xffe2b0, toneMapped: !1, side: THREE.DoubleSide }));
}
function v6TunSeg(K, Y, Q, J, ft, yt, zt, At, ct, _W, st, pt, T) {
  if (st > -0.3 && pt > -0.3) return;
  const covA = v6TunCovered(K, ct), covB = v6TunCovered(K, _W), Ct = _W - ct;
  const at = (x, z, n, o, y) => [x + n[0] * o, y, z + n[1] * o];
  const W0 = Math.max(At + 0.45, 3.9), H = 6.3, hf = (y) => Math.min(H, -y - 0.45);   // shallow underpasses: roof just under the ground
  T.w || (T.w = new Mt({ color: !0 }));
  T.l || (T.l = new Mt());
  const w = T.w;
  // split the segment so the walls follow the profile (and the covered / open change falls on a piece edge)
  const np = Math.max(1, Math.ceil(Ct / 6));
  for (let k = 0; k < np; k++) {
    const f0 = k / np, f1 = (k + 1) / np, s0 = ct + Ct * f0, s1 = ct + Ct * f1, y0 = edgeY(K, s0), y1 = edgeY(K, s1);
    if (y0 > -0.3 && y1 > -0.3) continue;
    const x0 = Y + (J - Y) * f0, z0 = Q + (ft - Q) * f0, x1 = Y + (J - Y) * f1, z1 = Q + (ft - Q) * f1;
    const n0 = [yt[0] + (zt[0] - yt[0]) * f0, yt[1] + (zt[1] - yt[1]) * f0], n1 = [yt[0] + (zt[0] - yt[0]) * f1, yt[1] + (zt[1] - yt[1]) * f1];
    const cov = v6TunCovered(K, (s0 + s1) / 2);
    for (const sd of [-1, 1]) {
      // v6.5: the other carriageway of a split road runs beside this one at the same depth: one wide tube / cut,
      // no wall between them (it stood a metre from the lane)
      if (v6TunTwin(K, (x0 + x1) / 2, (z0 + z1) / 2, [(n0[0] + n1[0]) / 2, (n0[1] + n1[1]) / 2], sd, (y0 + y1) / 2, W0, cov)) continue;
      // an open-cut wall under another road's carriageway stays flush with it (no slab across that road)
      const flush = !cov && v6TunBorderW(K, (x0 + x1) / 2, (z0 + z1) / 2, [(n0[0] + n1[0]) / 2, (n0[1] + n1[1]) / 2], W0 * sd - 1 * sd, sd) === 0;
      const o = W0 * sd, top0 = cov ? y0 + hf(y0) : flush ? 0.03 : 0.6, top1 = cov ? y1 + hf(y1) : flush ? 0.03 : 0.6;
      // shoulder floor between the carriageway and a wall set further out (narrow one-lane edges)
      if (W0 > At + 0.6) {
        w.setColor([0.2, 0.2, 0.21]);
        const f0 = at(x0, z0, n0, At * sd, y0 - 0.06), f1 = at(x1, z1, n1, At * sd, y1 - 0.06), f2 = at(x1, z1, n1, o, y1 - 0.06), f3 = at(x0, z0, n0, o, y0 - 0.06);
        sd > 0 ? w.quad(f1, f0, f3, f2, [0, 1, 0]) : w.quad(f0, f1, f2, f3, [0, 1, 0]);
      }
      const A = at(x0, z0, n0, o, y0 - 0.1), B = at(x1, z1, n1, o, y1 - 0.1), C = at(x1, z1, n1, o, top1), D = at(x0, z0, n0, o, top0);
      // walls face the carriageway; in a tube: light wall panels up to 3 m (like the tiled lower walls of Japanese
      // road tunnels) with a dark kerb line, plain dark concrete above
      if (cov) {
        const pa = Math.min(3, top0 - y0 - 0.2), pb = Math.min(3, top1 - y1 - 0.2);
        const A2 = at(x0, z0, n0, o, y0 + 0.35), B2 = at(x1, z1, n1, o, y1 + 0.35), Pa = at(x0, z0, n0, o, y0 + pa), Pb = at(x1, z1, n1, o, y1 + pb);
        w.setColor([0.3, 0.3, 0.3]);
        sd > 0 ? w.quad(B, A, A2, B2, null) : w.quad(A, B, B2, A2, null);
        w.setColor([0.8, 0.79, 0.74]);
        sd > 0 ? w.quad(B2, A2, Pa, Pb, null) : w.quad(A2, B2, Pb, Pa, null);
        w.setColor([0.36, 0.36, 0.35]);
        sd > 0 ? w.quad(Pb, Pa, D, C, null) : w.quad(Pa, Pb, C, D, null);
      } else {
        w.setColor([0.58, 0.57, 0.53]);
        sd > 0 ? w.quad(B, A, D, C, null) : w.quad(A, B, C, D, null);
      }
      if (!cov && !flush) {
        // coping on top of the open-cut wall
        const E = at(x0, z0, n0, o + 0.5 * sd, 0.6), F = at(x1, z1, n1, o + 0.5 * sd, 0.6);
        w.setColor([0.66, 0.65, 0.6]);
        sd > 0 ? w.quad(D, C, F, E, [0, 1, 0]) : w.quad(C, D, E, F, [0, 1, 0]);
        // its outer face and a paved border at ground level (covers the jagged edge of the 8 m ground cells;
        // roads and pavements beside the cut are drawn on top of it)
        const E0 = at(x0, z0, n0, o + 0.5 * sd, 0.02), F0 = at(x1, z1, n1, o + 0.5 * sd, 0.02);
        sd > 0 ? w.quad(F0, E0, E, F, null) : w.quad(E0, F0, F, E, null);
        // v6.5: as wide as there is room for: never over another road (it lay on the carriageways beside the cut)
        const bw = v6TunBorderW(K, (x0 + x1) / 2, (z0 + z1) / 2, [(n0[0] + n1[0]) / 2, (n0[1] + n1[1]) / 2], o + 0.5 * sd, sd);
        const G0 = at(x0, z0, n0, o + bw * sd, 0.02), G1 = at(x1, z1, n1, o + bw * sd, 0.02);
        // not over water (moats, canals beside the cut)
        if (bw > 0.9 && !isWaterAt((G0[0] + G1[0]) / 2, (G0[2] + G1[2]) / 2) && !isWaterAt((E0[0] + G1[0]) / 2, (E0[2] + G1[2]) / 2)) {
          w.setColor([0.6, 0.59, 0.56]);
          sd > 0 ? w.quad(E0, F0, G1, G0, [0, 1, 0]) : w.quad(F0, E0, G0, G1, [0, 1, 0]);
        }
      } else if (k % 2 === 0) {
        // lights along the upper wall
        const p = 0.5, L0 = at(x0, z0, n0, o - 0.05 * sd, y0 + hf(y0) - 0.9), L1 = at(x0 + (x1 - x0) * p, z0 + (z1 - z0) * p, n0, o - 0.05 * sd, y0 + (y1 - y0) * p + hf(y0) - 0.9);
        const L2 = [L1[0], L1[1] + 0.25, L1[2]], L3 = [L0[0], L0[1] + 0.25, L0[2]];
        sd > 0 ? T.l.quad(L1, L0, L3, L2, null) : T.l.quad(L0, L1, L2, L3, null);
      }
    }
    if (cov) {
      // ceiling (faces down)
      w.setColor([0.32, 0.32, 0.31]);
      const a = at(x0, z0, n0, -W0, y0 + hf(y0)), b = at(x0, z0, n0, W0, y0 + hf(y0)), c = at(x1, z1, n1, W0, y1 + hf(y1)), d = at(x1, z1, n1, -W0, y1 + hf(y1));
      w.quad(a, d, c, b, [0, -1, 0]);
    }
    // portal head wall where the cover starts / ends: from the tube roof up to the ground
    const cA = v6TunCovered(K, s0), cB = v6TunCovered(K, s1);
    if (cA !== cB) {
      const ps = cA ? s0 : s1, py = cA ? y0 : y1, px = cA ? x0 : x1, pz = cA ? z0 : z1, pn = cA ? n0 : n1, out = cA ? 1 : -1;
      const dx = (J - Y) / (Ct || 1), dz = (ft - Q) / (Ct || 1);
      if (py + hf(py) < 0.6) {
        w.setColor([0.62, 0.61, 0.56]);
        const a = at(px, pz, pn, -W0 - 0.6, py + hf(py)), b = at(px, pz, pn, W0 + 0.6, py + hf(py)), c = at(px, pz, pn, W0 + 0.6, 0.9), d = at(px, pz, pn, -W0 - 0.6, 0.9);
        // faces the open cut (along +d when the cover starts at the far end of this piece)
        out > 0 ? w.quad(b, a, d, c, [-dx, 0, -dz]) : w.quad(a, b, c, d, [dx, 0, dz]);
      }
    }
  }
}
// is there another sunken road beside this one on side sd (within the wall distance, about the same depth)?
function v6TunTwin(K, x, z, n, sd, y, W0, cov) {
  for (const d of [W0 - 0.6, W0 + 1.5]) {
    const px = x + n[0] * d * sd, pz = z + n[1] * d * sd;
    if (roadsNear(px, pz, 14, _v6bq).some((h) => h.e !== K && h.e.tunP && h.d < h.e.hw + 0.8 && Math.abs(edgeY(h.e, h.s) - y) < 2.5 && !!v6TunCovered(h.e, h.s) === !!cov)) return !0;
  }
  return !1;
}
// width of the paved border beside an open cut: up to 7.5 m, stopping 0.5 m short of any other road's carriageway
const _v6bq = [];
function v6TunBorderW(K, x, z, n, o, sd) {
  let w = 7.5;
  for (let d = 1; d <= 7.5; d += 1.25) {
    const px = x + n[0] * (o + d * sd), pz = z + n[1] * (o + d * sd);
    if (roadsNear(px, pz, 14, _v6bq).some((h) => h.e !== K && !h.e.dead && h.d < h.e.hw && !(h.e.elev && edgeY(h.e, h.s) > 3))) return Math.max(0, d - 1);
  }
  return w;
}
// is (x, z) on the carriageway of a ground-level road other than K?
const _v6gq = [];
function v6OnGround(K, x, z) {
  return roadsNear(x, z, 14, _v6gq).some((h) => h.e !== K && !h.e.dead && h.d < h.e.hw + 1.5 && !(h.e.elev && Math.abs(edgeY(h.e, h.s)) > 0.6));
}
function v6TunFinish(T, grp) {
  if (!T.w) return;
  v6TunMats();
  T.w.nv && grp.add(new THREE.Mesh(T.w.build(), _v6TunMat));
  T.l && T.l.nv && grp.add(new THREE.Mesh(T.l.build(), _v6TunLit));
}
