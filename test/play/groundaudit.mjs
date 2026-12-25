// v6.9 ground roads: carriageway over an open-cut hole, through a building, on water, crossing a grade-level track,
// under a deck lower than 4.5 m (whole map, 10 m samples)
import fs from 'fs';
import { boot } from './boot.mjs';
const { browser, page, log } = await boot({ q: 'low' });
const r = await page.evaluate(() => {
  const g = __G, W = g.W, X = g.X, B = W.bld, o = { hole: [], bld: [], water: [], rail: [], low: [] }, p = {}, q = [], A = [];
  for (const e of W.edges) {
    if (!e || e.dead || e.tile || e.elev) continue;
    for (let s = 5; s < e.len - 5; s += 10) {
      X.edgePos(e, s, p);
      const P = [Math.round(p.x), Math.round(p.z)];
      X.v6Hole && g.X.TUN.holes && g.X.TUN.holes.has(Math.floor(p.x / 4) * 65536 + Math.floor(p.z / 4)) && o.hole.push(P);
      X.maskQ(p.x, p.z) === 0 && o.water.push(P);
      for (const i of g.WD.buildingsNear(p.x, p.z, 30, A)) { const k = i * 9; if (B[k + 6] < 0.5) continue; const c = Math.cos(B[k + 2]), sn = Math.sin(B[k + 2]), dx = p.x - B[k], dz = p.z - B[k + 1], u = dx * c + dz * sn, v = -dx * sn + dz * c; if (Math.abs(u) < B[k + 3] / 2 - 0.5 && Math.abs(v) < B[k + 4] / 2 - 0.5) { o.bld.push(P); break; } }
      X.v6DeckBetween(p.x, p.z, 0.5, 4.5, -0.5) && o.low.push(P);
    }
  }
  return o;
});
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950;
for (const k in r) { const cl = []; for (const c of r[k]) { const f = cl.find((o) => Math.abs(o[0] - c[0]) < 150 && Math.abs(o[1] - c[1]) < 150); f ? f[2]++ : cl.push([c[0], c[1], 1]); } cl.sort((a, b) => b[2] - a[2]); console.log(k, r[k].length, 'big', cl.filter((c) => c[2] >= 15).length, 'clusters', cl.length, JSON.stringify(cl.slice(0, 4).map((c) => [(35.64 - c[1] / R9).toFixed(5), (139.755 + c[0] / A9).toFixed(5), c[2]]))); }
console.log('errors', log.errors.length);
await browser.close();
