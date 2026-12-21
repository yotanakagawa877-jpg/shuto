// street-level look along the nearest road of a kind: [name, lat, lon, kind, height, tod]  (SEASON=M-D sets the season)
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950, xz = (lat, lon) => [(lon - 139.755) * A9, -(lat - 35.64) * R9];
for (const [n, lat, lon, kind, h, tod] of JSON.parse(process.env.LOOK)) {
  const [x, z] = xz(lat, lon);
  const ok = await page.evaluate(async ([x, z, kind, h, tod]) => {
    const g = __G; let best = null, bd = 1e9;
    for (const e of g.W.edges) { if (e.kind !== kind || e.len < 120 || e.elev) continue; const m = e.pts[Math.floor(e.pts.length / 2)]; const d = Math.hypot(m[0] - x, m[1] - z); if (d < bd) (bd = d), (best = e); }
    if (!best) return 'none';
    const s = best.len / 2, p = g.edgePos ? g.edgePos(best, s, {}) : null;
    const a = best.pts[0], b = best.pts[best.pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2;
    g.R.tod = tod || 11; g.G.cam.free = null; T.drop(); await T.tp(cx, cz, false); g.P.x = cx; g.P.z = cz; T.sim(1.5);
    g.G.cam.free = [cx - dx * 25, h, cz - dz * 25, cx + dx * 40, 2, cz + dz * 40];
    return [Math.round(bd), best.len | 0];
  }, [x, z, kind, h, tod]);
  await page.waitForTimeout(8000);
  await page.screenshot({ path: `${OUT}/${n}.png` });
  console.log('shot', n, ok);
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
