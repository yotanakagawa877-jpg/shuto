// v6.14 aerial look at road edges: EDGES='[edgeIndex, ...]' (or [[ei, s], ...]); camera 45 m up, 50 m back
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/edgelook'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'low' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
for (const it of JSON.parse(process.env.EDGES)) {
  const [ei, s0] = Array.isArray(it) ? it : [it, null];
  const r = await page.evaluate(async ([ei, s0]) => {
    const g = __G, X = g.X, e = g.W.edges[ei], s = s0 ?? e.len / 2, p = X.edgePos(e, s, {}), y = X.edgeY(e, s);
    g.R.tod = 11; g.G.cam.free = null; T.drop(); await T.tp(p.x, p.z, false); g.P.x = p.x + 30; g.P.z = p.z + 30; T.sim(1.5);
    g.G.cam.free = [p.x - p.dx * 50 + p.dz * 20, y + 45, p.z - p.dz * 50 - p.dx * 20, p.x, y, p.z];
    return { kind: e.kind, y: +y.toFixed(1), name: g.W.roadNames[e.road] };
  }, [ei, s0]);
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `${OUT}/${ei}.png` });
  console.log(ei, JSON.stringify(r));
}
console.log('errors', log.errors.length);
await browser.close();
