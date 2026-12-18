// look at a 青看板 from the approaching lane: a signalised crossing of major roads near each point
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
for (const [n, x0, z0, tod] of JSON.parse(process.env.PTS || '[["guide1",-6155,-5100],["guide2",-12000,-8000],["guide3",3000,-9000],["guide3n",3000,-9000,20]]')) {
  const r = await page.evaluate(async ([x0, z0, tod]) => { const g = __G, W = g.W; g.R.tod = tod || 10.5; g.G.cam.free = null; T.drop(); await T.tp(x0, z0); T.sim(2);
    const maj = (e) => e && !e.elev && !e.tile && (e.kind === 'A' || e.kind === 'B');
    let best = null;
    for (let id = 0; id < W.nodes.length; id++) { const N = W.nodes[id]; if (!N || N.tile || !N.edges) continue; const d = Math.hypot(N.x - g.P.x, N.z - g.P.z); if (d > 600) continue; const es = N.edges.map((i) => W.edges[i]).filter((e) => maj(e) && e.len > 60); if (es.length < 3) continue; (!best || d < best.d) && (best = { d, N, e: es[0], id }); }
    if (!best) return null;
    const { N, e, id } = best, st = e.a === id, P = e.pts, p0 = st ? P[0] : P[P.length - 1]; let k = st ? 1 : P.length - 2, p1 = P[k];
    while (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 20 && (st ? k < P.length - 1 : k > 0)) (k += st ? 1 : -1, p1 = P[k]);
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), dx = (p1[0] - p0[0]) / L, dz = (p1[1] - p0[1]) / L, Lx = -dz, Lz = dx;
    const B = 80, cx = N.x + dx * B + Lx * e.hw * 0.5, cz = N.z + dz * B + Lz * e.hw * 0.5;
    g.P.x = cx + dx * 8; g.P.z = cz + dz * 8; T.sim(0.5);
    g.G.cam.free = [cx, 2.0, cz, N.x + dx * 55 + Lx * e.hw * 0.5, 6.2, N.z + dz * 55 + Lz * e.hw * 0.5];
    return { d: best.d, hw: e.hw, kind: e.kind }; }, [x0, z0, tod]);
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `${OUT}/${n}.png` });
  console.log(n, JSON.stringify(r));
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
