// aerial shots: [name, lat, lon, height, offset (m south of the point), tod]
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950, xz = (lat, lon) => [(lon - 139.755) * A9, -(lat - 35.64) * R9];
for (const [n, lat, lon, h, off, tod] of JSON.parse(process.env.LOOK)) {
  const [x, z] = xz(lat, lon);
  await page.evaluate(async ([x, z, h, off, tod]) => { const g = __G; g.R.tod = tod || 11; g.G.cam.free = null; T.drop(); await T.tp(x, z, false); g.P.x = x; g.P.z = z; T.sim(1.5); g.G.cam.free = [x, h, z + (off ?? h * 0.6), x, 0, z]; }, [x, z, h, off, tod]);
  await page.waitForTimeout(8000);
  await page.screenshot({ path: `${OUT}/${n}.png` });
  console.log('shot', n);
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
