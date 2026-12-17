import fs from 'fs';
import { boot } from './boot.mjs';
const { browser, page, log } = await boot({ q: 'low' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const out = [];
for (const [n, x, z] of [['dogenzaka', -5227, -2078], ['flat_haneda', 2253, 10046]]) {
  const r = await page.evaluate(async ([x, z]) => { const g = __G, X = g.X; T.drop(); const q = await T.roadPoint(x, z); const res = [];
    for (const dir of [1, -1]) { T.drop(); await T.tp(q.x, q.z); T.carHere('sedan', Math.atan2(q.dx * dir, q.dz * dir)); const c = g.P.car; if (!c) return 'nocar'; c.x = q.x; c.z = q.z; c.vx = q.dx * dir * 12; c.vz = q.dz * dir * 12; const sl = X.terrH(q.x + q.dx * dir * 20, q.z + q.dz * dir * 20) - X.terrH(q.x, q.z); T.sim(2); res.push({ dir, rise20m: +sl.toFixed(2), v: +Math.hypot(c.vx, c.vz).toFixed(2) }); }
    return res; }, [x, z]);
  out.push([n, r]);
}
console.log(JSON.stringify(out)); console.log(log.errors.slice(0, 3));
await browser.close();
