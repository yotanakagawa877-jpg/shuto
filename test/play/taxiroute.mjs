// v6.10 taxi: spawn a taxi near the player, send it to N destinations (taxiPlaces) at 4x sim speed; time to arrive,
// overshoots / replans counted. A run over 600 sim-seconds is a failure (the loop bug).
import fs from 'fs';
import { boot } from './boot.mjs';
const { browser, page, log } = await boot({ q: 'low' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const res = [];
for (const [sx, sz, k] of JSON.parse(process.env.CASES || '[[-4819,-2003,3],[-5000,-5400,5],[-4900,-10600,4],[1200,-3600,7],[-4900,-10600,1]]')) {
  const r = await page.evaluate(async ([sx, sz, k, TMAX]) => {
    const g = __G, TRN = g.TRN; const X = g.X; T.drop(); await T.tp(sx, sz, false); T.sim(1);
    const pl = TRN.taxiPlaces()[k];
    const c = TRN.hailTaxi(sx, sz);
    if (!c) return 'nospawn';
    let arrived = !1;
    for (let w = 0; w < 120 && !c.waiting; w++) T.sim(0.5);
    TRN.releaseTaxi(c); g.P.mode = 'ride'; g.P.car = c; c.keep = !0; c.passenger = !0;
    if (!TRN.taxiTo(c, pl.x, pl.z, () => (arrived = !0))) return 'noroute';
    const d0 = Math.hypot(pl.x - c.x, pl.z - c.z);
    let t = 0;
    const trail = []; for (; t < TMAX && !arrived; t += 0.5) { g.P.x = c.x; g.P.z = c.z; T.sim(0.5); t % 60 === 0 && trail.push(Math.round(Math.hypot(pl.x - c.x, pl.z - c.z) / 100) / 10); }
    return { to: pl.name, km: +(d0 / 1000).toFixed(1), t, arrived, left: Math.round(Math.hypot(pl.x - c.x, pl.z - c.z)), trail };
  }, [sx, sz, k, +process.env.TMAX || 600]);
  console.log(JSON.stringify(r)); res.push(r);
}
console.log('errors', log.errors.length, log.errors.slice(0, 2));
await browser.close();
