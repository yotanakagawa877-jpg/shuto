// facade shots: nearest building of a type (0 house 1 apt 2 mid 3 office 4 tower) framed from the street by a free camera
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950, xz = (lat, lon) => [(lon - 139.755) * A9, -(lat - 35.64) * R9];
const S = JSON.parse(process.env.LOOK || '[["apt",35.7035,139.6455,1,12],["mid",35.6938,139.7035,2,15],["house",35.6440,139.6530,0,5],["office",35.6870,139.7660,3,30],["mid_night",35.6938,139.7035,2,15,21]]');
for (const [n, lat, lon, type, minH, tod] of S) {
  const [x, z] = xz(lat, lon);
  const r = await page.evaluate(async ([x, z, type, minH, tod]) => { const g = __G, W = g.W; g.R.tod = tod || 10.5; g.G.cam.free = null; T.drop(); await T.tp(x, z); T.sim(1);
    let best = null; const B = W.bld;
    for (let i = 0; i < g.X.PB.top; i++) { const k = i * 9; if (B[k + 5] !== type || B[k + 6] < minH || B[k + 6] > minH * 4) continue; const d = Math.hypot(B[k] - g.P.x, B[k + 1] - g.P.z); if (d < 300 && (!best || d < best.d)) best = { d, i, x: B[k], z: B[k + 1], rot: B[k + 2], w: B[k + 3], dp: B[k + 4], h: B[k + 6] }; }
    if (!best) return null;
    // camera in front of the long side, 1.4x the height away, eye height 1/3 of the building
    const nx = -Math.sin(best.rot), nz = Math.cos(best.rot), D = Math.max(18, best.h * 1.3) + best.dp / 2;
    const ex = best.x + nx * D, ez = best.z + nz * D;
    g.P.x = ex; g.P.z = ez; T.sim(0.5);
    g.G.cam.free = [ex + Math.cos(best.rot) * 6, Math.max(2, best.h * 0.35), ez + Math.sin(best.rot) * 6, best.x, best.h * 0.45, best.z];
    return best; }, [x, z, type, minH, tod]);
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `${OUT}/${n}.png`, timeout: 180000 });
  console.log('shot', n, JSON.stringify(r));
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
