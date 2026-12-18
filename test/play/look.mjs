// close-up look shots (mid, DSF from env): residential street, shopping street, arterial, office district
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950, xz = (lat, lon) => [(lon - 139.755) * A9, -(lat - 35.64) * R9];
const S = JSON.parse(process.env.LOOK || JSON.stringify([
  ['res_koenji', 35.7035, 139.6455, 1.0, 0.18, 1.2], ['shop_sugamo', 35.7350, 139.7370, 0.3, 0.15, 1.0],
  ['art_aoyama', 35.6655, 139.7120, 2.2, 0.2, 1.6], ['office_otemachi', 35.6870, 139.7660, 0.8, 0.12, 1.6],
  ['night_shinjuku', 35.6938, 139.7035, 1.5, 0.15, 1.4, 21]]));
for (const [n, lat, lon, yaw, pitch, zoom, tod] of S) {
  const [x, z] = xz(lat, lon);
  await page.evaluate(async ([x, z, yaw, pitch, zoom, tod]) => { const g = __G; g.R.tod = tod || 10.5; g.G.cam.free = null; T.drop(); await T.tp(x, z); g.G.cam.yaw = yaw; g.G.cam.pitch = pitch; g.G.cam.zoomT = zoom; T.sim(2); }, [x, z, yaw, pitch, zoom, tod]);
  await page.waitForTimeout(8000);
  await page.screenshot({ path: `${OUT}/${n}.png`, timeout: 180000 });
  console.log('shot', n);
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
