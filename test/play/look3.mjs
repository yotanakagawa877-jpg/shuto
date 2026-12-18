// street-level / low aerial free-camera shots around a point: [name, lat, lon, height, back, side, tod]
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950, xz = (lat, lon) => [(lon - 139.755) * A9, -(lat - 35.64) * R9];
for (const [n, lat, lon, hgt, back, side, tod] of JSON.parse(process.env.LOOK)) {
  const [x, z] = xz(lat, lon);
  await page.evaluate(async ([x, z, hgt, back, side, tod]) => { const g = __G; g.R.tod = tod || 10.5; g.G.cam.free = null; T.drop(); await T.tp(x, z); T.sim(1);
    const L = []; g.X.roadsNear(g.P.x, g.P.z, 40, L); const o = L.filter((h) => !h.e.elev).sort((a, b) => a.d - b.d)[0];
    const q = o ? g.X.edgePos(o.e, o.s, {}) : { x: g.P.x, z: g.P.z, dx: 0, dz: 1 };
    g.P.x = q.x; g.P.z = q.z; T.sim(0.3);
    g.G.cam.free = [q.x - q.dx * back + q.dz * side, hgt, q.z - q.dz * back - q.dx * side, q.x + q.dx * 40, 1, q.z + q.dz * 40]; }, [x, z, hgt, back, side, tod]);
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `${OUT}/${n}.png`, timeout: 180000 });
  console.log('shot', n);
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
