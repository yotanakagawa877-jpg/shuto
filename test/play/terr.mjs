// v6 terrain probe: boot, visit hilly places, screenshots (SHOTDIR), console errors, heights
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/terr'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'low' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const W8 = (ms) => page.waitForTimeout(ms);
const ev = (f, a) => page.evaluate(f, a);
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950;
const xz = (lat, lon) => [(lon - 139.755) * A9, -(lat - 35.64) * R9];
const spots = (process.env.SPOTS || 'dogenzaka,seiseki,yamate,kudan').split(',');
const PL = { arakawa: [35.7365, 139.8205, 1.6], tamagawa: [35.5905, 139.6713, 0.9], haneda: [35.5494, 139.7798, 2.4], minatomirai: [35.4570, 139.6320, 0.5], miura: [35.2780, 139.6690, 1.0], hachioji: [35.6556, 139.3389, 2.6],  dogenzaka: [35.6585, 139.6975, 2.0], seiseki: [35.6508, 139.4465, 0.6], yamate: [35.4385, 139.651, 1.2], kudan: [35.6945, 139.7505, 0.3], ochanomizu: [35.6993, 139.7650, 1.0] };
for (const s of spots) {
  const [x, z] = xz(PL[s][0], PL[s][1]);
  const r = await ev(async ([x, z, yaw]) => { const g = __G; g.R.tod = 11; T.drop(); await T.tp(x, z); g.G.cam.yaw = yaw; g.G.cam.pitch = 0.32; g.G.cam.zoomT = 2.4; T.sim(2); return { p: T.snap(), h: g.X.terrH ? g.X.terrH(g.P.x, g.P.z) : null }; }, [x, z, PL[s][2]]);
  console.log(s, JSON.stringify(r));
  await W8(5000);
  await page.screenshot({ path: `${OUT}/${s}.png` });
}
console.log('errors', log.errors.length, log.errors.slice(0, 5));
await browser.close();
