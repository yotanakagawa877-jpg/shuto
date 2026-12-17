// v6.0 terrain screenshots (DSF=2): slopes seen from the street and from above
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/shots6'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950, xz = (lat, lon) => [(lon - 139.755) * A9, -(lat - 35.64) * R9];
// [name, lat, lon, yaw, mode: 'street' | [dx, dy, dz] free camera offset from the player looking at it]
const S = [
  ['01_dogenzaka', 35.6585, 139.6975, 2.0, 'street'],
  ['02_dogenzaka_air', 35.6585, 139.6975, 0, [-260, 140, 120]],
  ['03_yamate', 35.4385, 139.651, 1.2, 'street'],
  ['04_tama_air', 35.6508, 139.4465, 0, [-500, 260, 300]],
  ['05_kudan_moat', 35.6935, 139.7495, 0, [-160, 60, -120]],
  ['06_miura_air', 35.2780, 139.6690, 0, [-500, 300, 400]],
];
for (const [n, lat, lon, yaw, m] of S) {
  const [x, z] = xz(lat, lon);
  await page.evaluate(async ([x, z, yaw, m]) => { const g = __G; g.R.tod = 10.5; g.G.cam.free = null; T.drop(); await T.tp(x, z); g.G.cam.yaw = yaw; g.G.cam.pitch = 0.3; g.G.cam.zoomT = 2.2; T.sim(2);
    if (Array.isArray(m)) g.G.cam.free = [g.P.x + m[0], m[1], g.P.z + m[2], g.P.x, 0, g.P.z]; }, [x, z, yaw, m]);
  await page.waitForTimeout(9000);
  await page.screenshot({ path: `${OUT}/${n}.png`, timeout: 180000 });
  console.log('shot', n);
}
console.log('errors', log.errors.length);
await browser.close();
