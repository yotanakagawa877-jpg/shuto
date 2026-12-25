// driver's-eye tour of ramps near given places: SITES='[[name, lat, lon]]' -> for the 2 longest ramps (kind R) within
// 400 m: frames at 15 / 50 / 85 % of the ramp, camera 2.2 m over the deck looking 30 m ahead along it
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/ictour'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950, xz = (lat, lon) => [(lon - 139.755) * A9, -(lat - 35.64) * R9];
for (const [n, lat, lon] of JSON.parse(process.env.SITES)) {
  const [x, z] = xz(lat, lon);
  const ramps = await page.evaluate(async ([x, z]) => {
    const g = __G; g.R.tod = 11; g.G.cam.free = null; T.drop(); await T.tp(x, z, false); g.P.x = x; g.P.z = z; T.sim(1);
    const L = []; g.W.edges.forEach((e, i) => { if (!e || e.dead || e.kind !== 'R' || e.len < 120) return; const m = e.pts[Math.floor(e.pts.length / 2)]; Math.hypot(m[0] - x, m[1] - z) < 400 && L.push([i, e.len]); });
    return L.sort((a, b) => b[1] - a[1]).slice(0, 2).map((q) => q[0]);
  }, [x, z]);
  for (const [k, ei] of ramps.entries())
    for (const f of [0.15, 0.5, 0.85]) {
      const info = await page.evaluate(([ei, f]) => {
        const g = __G, X = g.X, e = g.W.edges[ei], s = e.len * f, p = X.edgePos(e, s, {}), y = X.edgeY(e, s), s2 = Math.min(e.len, s + 30), q = X.edgePos(e, s2, {}), y2 = X.edgeY(e, s2);
        g.G.cam.free = [p.x - p.dx * 6, y + 2.2, p.z - p.dz * 6, q.x, y2 + 1.2, q.z];
        return [g.W.roadNames[e.road] || '', Math.round(y), Math.round(e.len), ei];
      }, [ei, f]);
      await page.waitForTimeout(3500);
      await page.screenshot({ path: `${OUT}/${n}_${k}_${Math.round(f * 100)}.png` });
      console.log(n, k, f, JSON.stringify(info));
    }
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
