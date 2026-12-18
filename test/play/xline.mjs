// find spots where a road's edge line would lie on another road (beyond the junction disc), then shoot them from above
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid', url: process.env.URL });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const spots = process.env.SPOTS ? JSON.parse(process.env.SPOTS) : await page.evaluate(async () => { const g = __G, W = g.W; await T.tp(-4867, -2166); T.sim(1); const out = [], L = [];
  for (const e of W.edges) { if (!e || e.elev || e.kind === 'X' || e.kind === 'R') continue; const A = W.nodes[e.a]; if (!A || Math.hypot(A.x - g.P.x, A.z - g.P.z) > 1500) continue;
    for (let s = (A.r || 4) + 2; s < e.len - 6; s += 4) { const q = g.X.edgePos(e, s, {}); const x = q.x - q.dz * (e.hw - 0.5), z = q.z + q.dx * (e.hw - 0.5); g.X.roadsNear(x, z, 14, L);
      if (L.some((o) => o.e !== e && !o.e.elev && o.d < o.e.hw - 0.5 && Math.abs(((o.e.pts[o.j + 1] || o.e.pts[o.j])[0] - o.e.pts[o.j][0]) * q.dz - ((o.e.pts[o.j + 1] || o.e.pts[o.j])[1] - o.e.pts[o.j][1]) * q.dx) >= 0)) { out.push([Math.round(x), Math.round(z)]); break; } } }
  return out.slice(0, 40); });
console.log('spots', JSON.stringify(spots.slice(0, 6)));
const pick = spots.filter((_, i) => i % 7 === 0).slice(0, 4);
for (let k = 0; k < pick.length; k++) {
  const [x, z] = pick[k];
  await page.evaluate(async ([x, z]) => { const g = __G; g.R.tod = 11; g.G.cam.free = null; T.drop(); await T.tp(x, z, false); g.P.x = x; g.P.z = z; T.sim(1); g.G.cam.free = [x, 70, z + 30, x, 0, z]; }, [x, z]);
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `${OUT}/${process.env.TAG || 'xl'}${k}.png` });
}
console.log('errors', log.errors.length);
await browser.close();
