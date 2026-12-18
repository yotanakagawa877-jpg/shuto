// find a 「止まれ」 mark near a point and look at it from the driver's position
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const r = await page.evaluate(async () => { const g = __G, W = g.W; g.R.tod = 10.5; T.drop(); await T.tp(-9885, -7055); T.sim(2);
  let n = 0, best = null; const seen = new Set();
  for (let ei = 0; ei < W.edges.length; ei++) { const e = W.edges[ei]; if (!e || !e.tile || e.elev || e.hw > 4.2 || e.len < 20) continue;
    for (const st of [true, false]) { const id = st ? e.a : e.b, N = W.nodes[id]; if (!N || N.sig || N.tile) continue; const P = e.pts, p0 = st ? P[0] : P[P.length - 1], p1 = st ? P[1] : P[P.length - 2], L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); if (L < 14) continue; n++;
      const d = Math.hypot(p0[0] - g.P.x, p0[1] - g.P.z); if (d < 400 && (!best || d < best.d)) best = { d, x: p0[0], z: p0[1], dx: (p1[0] - p0[0]) / L, dz: (p1[1] - p0[1]) / L, r: N.r || 5 }; } }
  if (best) { const b = best, D = b.r + 14; g.P.x = b.x + b.dx * D; g.P.z = b.z + b.dz * D; T.sim(0.5); g.G.cam.free = [b.x + b.dx * D, 3.2, b.z + b.dz * D, b.x + b.dx * (b.r + 2), 0, b.z + b.dz * (b.r + 2)]; }
  return { n, best }; });
console.log(JSON.stringify(r));
await page.waitForTimeout(7000);
await page.screenshot({ path: `${OUT}/tomare.png` });
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
