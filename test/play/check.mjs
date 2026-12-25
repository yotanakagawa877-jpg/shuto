// v6.13 scorecard: one boot, every map-wide road metric, written to /tmp/check.json and compared with the previous
// run (/tmp/check.prev.json). Used by tools/v6/loop.sh (build -> check -> compare -> fix -> again).
import fs from 'fs';
import { boot, heap } from './boot.mjs';
const { browser, page, log } = await boot({ q: 'low' });
const t0 = Date.now();
const m = await page.evaluate(() => {
  const g = __G, W = g.W, X = g.X, q = [], p = {}, r = {};
  const conn = (e, f) => e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b;
  // junction steps / decks ending in the air
  let step = 0, air = 0;
  W.nodes.forEach((N, ni) => {
    if (!N || !N.edges) return;
    const hs = [];
    for (const ei of N.edges) { const e = W.edges[ei]; if (!e || e.dead || e.tile) continue; hs.push([e.elev ? X.edgeY(e, e.a === ni ? 0 : e.len) : 0.05, e.kind]); }
    if (!hs.some((h) => h[1] === 'X' || h[1] === 'R')) return;
    const ys = hs.map((h) => h[0]);
    Math.max(...ys) - Math.min(...ys) > 0.25 && step++;
    hs.length === 1 && ys[0] > 1.5 && air++;
  });
  // grades, render-vs-physics gap (deck drawn straight between polyline points vs the profile), ramps on roads,
  // decks clashing with decks / roads
  let grade = 0, gapMax = 0, gapN = 0, onroad = 0, clash = 0, low = 0;
  for (const e of W.edges) {
    if (!e || e.dead || e.tile || !e.elev) continue;
    let mx = 0;
    for (let s = 0; s + 5 <= e.len; s += 5) mx = Math.max(mx, Math.abs(X.edgeY(e, s + 5) - X.edgeY(e, s)) / 5);
    mx > 0.1 && grade++;
    // drawn surface: X.deckDrawY if the build exposes it (subdivided decks), else straight between points
    for (let j = 0; j + 1 < e.pts.length; j++) {
      const a = e.cum[j], b = e.cum[j + 1];
      let d = 0;
      for (const f of [0.17, 0.37, 0.5, 0.63, 0.83]) {
        const sm = a + (b - a) * f, drawn = X.deckDrawY ? X.deckDrawY(e, sm) : X.edgeY(e, a) + (X.edgeY(e, b) - X.edgeY(e, a)) * f;
        d = Math.max(d, Math.abs(drawn - X.edgeY(e, sm)));
      }
      d > 0.15 && gapN++;
      gapMax = Math.max(gapMax, d);
    }
    for (let s = 5; s < e.len - 5; s += 10) {
      const y = X.edgeY(e, s); X.edgePos(e, s, p);
      for (const h of X.roadsNear(p.x, p.z, 20, q)) {
        const f = h.e; if (f === e || f.dead || h.d > e.hw + f.hw - 0.6) continue;
        if (!f.elev) {
          e.kind === 'R' && y < 1.5 && y > -2.5 && h.d < f.hw - 0.5 && !conn(e, f) && onroad++;
          y > 1.3 && y < 5.4 && !f.tile && !conn(e, f) && low++;
          continue;
        }
        if (conn(e, f)) continue;
        const dy = Math.abs(y - X.edgeY(f, h.s));
        dy > 0.4 && dy < 4 && clash++;
      }
    }
  }
  // v6.16: rail tracks / viaducts through elevated decks (< 5.5 m apart where they overlap)
  let railDeck = 0;
  const RW = [];
  if (X.v6RailsAt)
    for (const e of W.edges) {
      if (!e || e.dead || e.tile || !e.elev) continue;
      for (let s = 5; s < e.len - 5; s += 10) {
        const y = X.edgeY(e, s); if (Math.abs(y) < 0.4) continue; X.edgePos(e, s, p);
        for (const [rr, , , ry, d] of X.v6RailsAt(p.x, p.z, RW)) {
          if (rr.kind === 'sub' || rr.kind === 'tram' || ry < -1) continue;
          const half = rr.kind === 'mono' ? 1.6 : X.RAILSPEC[rr.kind] && X.RAILSPEC[rr.kind].deckW ? X.RAILSPEC[rr.kind].deckW / 2 : 5.2;
          d < e.hw + half - 0.5 && Math.abs(y - ry) < 5.5 && railDeck++;
        }
      }
    }
  // rail lines crossing each other (> 25 deg) at nearly the same height (< 5 m), away from their stations
  let railRail = 0;
  if (X.v6RailsAt) {
    const rp = {}, rq = {};
    for (const r of W.rails) {
      if (r.kind === 'sub' || r.kind === 'tram') continue;
      for (let s = 0; s < r.len; s += 10) {
        X.railPos(r, s, rp); if (rp.y < -1 || r.st.some((st) => Math.abs(st.s - s) < 200)) continue;
        for (const [o, so, , oy, d] of X.v6RailsAt(rp.x, rp.z, RW)) {
          if (o === r || o.kind === 'sub' || o.kind === 'tram' || oy < -1 || d > 3 || Math.abs(oy - rp.y) > 5) continue;
          X.railPos(o, so, rq);
          Math.abs(rp.dx * rq.dx + rp.dz * rq.dz) < 0.9 && railRail++;
        }
      }
    }
  }
  Object.assign(r, { step, air, grade, gapMax: +gapMax.toFixed(2), gapN, onroad, clash, low, railDeck, railRail });
  // road graph parts
  const N = W.nodes.length, comp = new Int32Array(N).fill(-1), sizes = [];
  for (let s = 0; s < N; s++) {
    if (comp[s] >= 0 || !W.nodes[s] || !W.nodes[s].edges.length) continue;
    const id = sizes.length, st = [s]; comp[s] = id; let n = 0;
    while (st.length) { const v = st.pop(); n++; for (const ei of W.nodes[v].edges) { const e = W.edges[ei]; if (!e || e.dead) continue; const b = e.a === v ? e.b : e.a; comp[b] < 0 && ((comp[b] = id), st.push(b)); } }
    sizes.push(n);
  }
  const big = sizes.indexOf(Math.max(...sizes));
  r.isolated = W.edges.filter((e) => e && !e.dead && !e.tile && 'XRAB'.includes(e.kind) && comp[e.a] !== big).length;
  // dead ends of main roads (taxi traps)
  r.deadEnds = W.nodes.filter((N2, i) => N2 && N2.edges.length === 1 && 'XRAB'.includes((W.edges[N2.edges[0]] || {}).kind || '-') && i < (X.TUN.n0 || 1e9)).length;
  return r;
});
m.heap = await heap(page);
m.sec = Math.round((Date.now() - t0) / 1000);
m.errors = log.errors.length;
const prev = fs.existsSync('/tmp/check.json') ? JSON.parse(fs.readFileSync('/tmp/check.json')) : null;
prev && fs.writeFileSync('/tmp/check.prev.json', JSON.stringify(prev));
fs.writeFileSync('/tmp/check.json', JSON.stringify(m));
const keys = Object.keys(m);
console.log(keys.map((k) => `${k}=${m[k]}${prev && prev[k] !== void 0 && prev[k] !== m[k] ? `(${prev[k]})` : ''}`).join('  '));
await browser.close();
