// frame-time / triangle comparison at fixed views (URL selects the build)
import fs from 'fs';
import { boot } from './boot.mjs';
const { browser, page, log } = await boot({ q: process.env.Q || 'low' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const out = {};
for (const [n, x, z, yaw] of [['shinjuku', -6155, -5100, 1.2], ['shibuya', -5227, -2078, 2.0], ['tama', -27920, -1197, 0.6]]) {
  await page.evaluate(async ([x, z, yaw]) => { const g = __G; g.R.tod = 12; T.drop(); await T.tp(x, z); g.G.cam.yaw = yaw; g.G.cam.pitch = 0.25; T.sim(1); }, [x, z, yaw]);
  await page.waitForTimeout(8000);
  out[n] = await page.evaluate(() => new Promise((res) => { let f = 0; const t0 = performance.now(); const tick = () => { f++; if (performance.now() - t0 < 8000) requestAnimationFrame(tick); else { const i = __G.R.renderer.info; res({ fps: +(f / ((performance.now() - t0) / 1000)).toFixed(2), tris: Math.round(i.render.triangles / 1e3), calls: i.render.calls, heap: Math.round(performance.memory.usedJSHeapSize / 1e6) }); } }; requestAnimationFrame(tick); }));
}
console.log(JSON.stringify(out));
await browser.close();
