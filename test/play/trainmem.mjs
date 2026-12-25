// v6.12 memory on a long train ride (iPhone report: died 118 s in, riding near 新宿): heap, GPU buffers, textures,
// geometries every 10 s for SEC seconds
import fs from 'fs';
import { boot, heap } from './boot.mjs';
const { browser, page, log } = await boot({ q: process.env.Q || 'low', url: process.env.URL });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
await page.evaluate(async () => {
  const g = __G; const S = T.st('渋谷'); await T.tp(S.x, S.z, false); g.P.x = S.x; g.P.z = S.z;
  window.__rail = g.W.rails.find((r) => r.code === 'JY'); window.__s = 0;
});
const out = [];
for (let t = 0; t <= (+process.env.SEC || 180); t += 10) {
  const r = await page.evaluate(() => { const i = __G.R.renderer.info, V = __G.X.V6MEM; return { gpuMB: Math.round((V.buf + V.tex) / 1048576), bufMB: Math.round(V.buf / 1048576), texMB: Math.round(V.tex / 1048576), k: V.k, view: __G.R.Q.view, geo: i.memory.geometries, tex: i.memory.textures, tri: i.render.triangles, used: Math.round(performance.memory.usedJSHeapSize / 1e6), tot: Math.round(performance.memory.totalJSHeapSize / 1e6), mode: __G.P.mode, x: Math.round(__G.P.x), z: Math.round(__G.P.z) }; });
  out.push([t, r.used, r.tot, r.geo, r.tex, Math.round(r.tri / 1000)]);
  console.log(t, JSON.stringify(r));
  // move along the line like a train (20 m/s), streaming chunks on the way
  for (let k = 0; k < 10; k++) { await page.evaluate(() => { const g = __G, o = {}; __s += 20; g.X.railPos(__rail, __s, o); g.P.x = o.x; g.P.z = o.z; T.sim(1); }); await page.waitForTimeout(1000); }
}
console.log('gc heap', await heap(page), 'errors', log.errors.length);
await browser.close();
