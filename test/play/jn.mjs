// overhead shots of road junctions near points: kind = 'maj' (>= 3 major ends), 'any' (>= 3 ends), 'merge' (2 major ends, sharp)
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
for (const [n, x0, z0, kind, h, skip] of JSON.parse(process.env.PTS)) {
  const r = await page.evaluate(async ([x0, z0, kind, h, skip]) => { const g = __G, W = g.W; g.R.tod = 11; g.G.cam.free = null; T.drop(); await T.tp(x0, z0); T.sim(1.5);
    const C = [];
    for (let id = 0; id < W.nodes.length; id++) { const N = W.nodes[id]; if (!N || !N.edges || (N.y || 0) > 0.5) continue; const d = Math.hypot(N.x - g.P.x, N.z - g.P.z); if (d > 500) continue;
      const es = N.edges.map((i) => W.edges[i]).filter((e) => e && !e.elev);
      const maj = es.filter((e) => !e.tile && 'ABL'.includes(e.kind)).length;
      if (kind === 'maj' ? maj >= 3 : kind === 'any' ? es.length >= 3 : maj === 2 && es.length === 3) C.push({ d, x: N.x, z: N.z, n: es.length }); }
    C.sort((a, b) => a.d - b.d); const c = C[skip || 0]; if (!c) return null;
    g.P.x = c.x + 3; g.P.z = c.z + 3; T.sim(0.5); g.G.cam.free = [c.x, h, c.z + h * 0.35, c.x, 0, c.z]; return c; }, [x0, z0, kind, h, skip]);
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `${OUT}/${n}.png` });
  console.log(n, JSON.stringify(r));
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
