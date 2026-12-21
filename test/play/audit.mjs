// v6.5 map-wide road audit: tunnel chains, decks that clip other decks / ground roads (0.4 m < height gap < 4 m where
// the carriageways overlap, away from shared junctions). Prints counts and the worst clusters (lat/lon for air.mjs).
import fs from 'fs';
import { boot } from './boot.mjs';
const { browser, page, log } = await boot({ q: 'low' });
const r = await page.evaluate(() => {
  const g = __G, W = g.W, X = g.X, TUN = X.TUN, out = { drop: TUN.drop, tun: TUN.n, clash: [] }, q = [], p = {};
  const shares = (e, f) => e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b;
  const near = (e, s, f) => { // distance along e to a node shared with f
    let d = 1e9; (e.a === f.a || e.a === f.b) && (d = Math.min(d, s)); (e.b === f.a || e.b === f.b) && (d = Math.min(d, e.len - s)); return d; };
  for (const e of W.edges) {
    if (!e.elev || e.dead) continue;
    for (let s = 4; s < e.len - 4; s += 8) {
      const y = X.edgeY(e, s); X.edgePos(e, s, p);
      for (const h of X.roadsNear(p.x, p.z, 24, q)) {
        const f = h.e; if (f === e || f.dead || f.tile) continue;
        if (h.d > e.hw + f.hw - 0.6) continue;
        if (shares(e, f) && near(e, s, f) < 70) continue;
        const fy = f.elev ? X.edgeY(f, h.s) : 0.05, dy = Math.abs(y - fy);
        if (dy > 0.4 && dy < 4.0) out.clash.push([Math.round(p.x), Math.round(p.z), +dy.toFixed(1), e.kind + (e.tunP ? 't' : ''), f.kind + (f.tunP ? 't' : ''), W.roadNames[e.road] || '', W.roadNames[f.road] || '', +y.toFixed(1), +fy.toFixed(1)]);
      }
    }
  }
  return out;
});
// cluster within 150 m
const cl = [];
for (const c of r.clash) { const k = cl.find((o) => Math.hypot(o.x - c[0], o.z - c[1]) < 150); k ? (k.n++, k.s.length < 2 && k.s.push(c)) : cl.push({ x: c[0], z: c[1], n: 1, s: [c] }); }
cl.sort((a, b) => b.n - a.n);
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950;
console.log('dropped tunnel ranges', r.drop, 'tunnel edges', r.tun, 'clash samples', r.clash.length, 'clusters', cl.length);
for (const c of cl.slice(0, +process.env.TOP || 40)) console.log(c.n, (35.64 - c.z / R9).toFixed(5), (139.755 + c.x / A9).toFixed(5), c.x, c.z, JSON.stringify(c.s));
fs.writeFileSync(process.env.OUT || '/tmp/audit.json', JSON.stringify(cl));
console.log('errors', log.errors.length);
await browser.close();
