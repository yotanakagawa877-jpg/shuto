// v6.10 third-person road tour: driver's-eye frames on ground roads (kind A / B / L) at spread-out places
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/roadtour'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const N = +process.env.N || 12, seed = +process.env.SEED || 1;
const pts = await page.evaluate(([N, seed]) => { const W = __G.W; let k = seed * 7919; const rnd = () => ((k = (k * 16807) % 2147483647), k / 2147483647); const L = []; while (L.length < N) { const i = Math.floor(rnd() * W.edges.length), e = W.edges[i]; if (!e || e.dead || e.tile || e.elev || !'ABL'.includes(e.kind) || e.len < 80) continue; const m = e.pts[0]; if (Math.hypot(m[0] + 2000, m[1] + 3000) > 9000) continue; L.push(i); } return L; }, [N, seed]);
for (const ei of pts) {
  const info = await page.evaluate(async (ei) => {
    const g = __G, X = g.X, e = g.W.edges[ei], s = e.len * 0.3, p = X.edgePos(e, s, {}), q = X.edgePos(e, Math.min(e.len, s + 40), {});
    g.R.tod = 11; g.G.cam.free = null; T.drop(); await T.tp(p.x, p.z, false); g.P.x = p.x; g.P.z = p.z; T.sim(1);
    const off = e.hw * 0.4;
    g.G.cam.free = [p.x - p.dz * off, 1.5, p.z + p.dx * off, q.x - q.dz * off, 1.3, q.z + q.dx * off];
    return [e.kind, g.W.roadNames[e.road] || '', Math.round(p.x), Math.round(p.z)];
  }, ei);
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${OUT}/r${ei}.png` });
  console.log(ei, JSON.stringify(info));
}
console.log('errors', log.errors.length, log.errors.slice(0, 2));
await browser.close();
