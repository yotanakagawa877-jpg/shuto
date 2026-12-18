// junction name plate: a signalised junction near each point, seen from 35 m before it
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
for (const [n, x0, z0] of JSON.parse(process.env.PTS || '[["plate1",-6155,-5100],["plate2",-4867,-2166]]')) {
  const r = await page.evaluate(async ([x0, z0]) => { const g = __G, W = g.W; g.R.tod = 10.5; g.G.cam.free = null; T.drop(); await T.tp(x0, z0); T.sim(2);
    let best = null;
    for (let id = 0; id < W.nodes.length; id++) { const N = W.nodes[id]; if (!N || !N.sig || N.tile || !N.edges) continue; const d = Math.hypot(N.x - g.P.x, N.z - g.P.z); if (d < 900 && (!best || d < best.d)) best = { d, id, N }; }
    if (!best) return null;
    const { N, id } = best, e = N.edges.map((i) => W.edges[i]).find((e) => e && !e.elev && e.len > 50); if (!e) return 'noedge';
    const st = e.a === id, P = e.pts, p0 = st ? P[0] : P[P.length - 1], p1 = st ? P[1] : P[P.length - 2], L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), dx = (p1[0] - p0[0]) / L, dz = (p1[1] - p0[1]) / L;
    const cx = N.x + dx * 32 - dz * e.hw * 0.5, cz = N.z + dz * 32 + dx * e.hw * 0.5;
    g.P.x = cx + dx * 6; g.P.z = cz + dz * 6; T.sim(0.5);
    g.G.cam.free = [cx, 2.0, cz, N.x - dx * 8, 4.2, N.z - dz * 8];
    return { d: best.d }; }, [x0, z0]);
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `${OUT}/${n}.png` });
  console.log(n, JSON.stringify(r));
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
