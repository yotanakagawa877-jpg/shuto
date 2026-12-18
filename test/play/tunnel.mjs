// tunnels: count, a drive through a covered part (camera inside), a portal / open cut seen from above
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const info = await page.evaluate(() => { const g = __G, W = g.W, T6 = g.X.TUN; let n = 0, cov = 0; for (const e of W.edges) if (e && e.tunP) { n++; e.tunR && cov++; } return { n, cov, nodes: T6 ? T6.nd.size : -1, holes: T6 && T6.holes ? T6.holes.size : -1 }; });
console.log('tunnels', JSON.stringify(info));
for (const [n, x0, z0, mode] of JSON.parse(process.env.PTS || '[["tun_in",-7300,-3800,"in"],["tun_portal",-7300,-3800,"portal"],["tun_in2",4000,6500,"in"]]')) {
  const r = await page.evaluate(async ([x0, z0, mode]) => { const g = __G, W = g.W; g.R.tod = 11; g.G.cam.free = null; T.drop(); await T.tp(x0, z0); T.sim(1);
    let best = null;
    for (const e of W.edges) { if (!e || !e.tunP || !e.tunR || (mode === 'in' && e.kind !== 'X')) continue; for (const [a, b] of e.tunR) { if (b - a < 80) continue; const s = mode === 'in' ? (a + b) / 2 : a; const p = g.X.edgePos(e, s, {}); const d = Math.hypot(p.x - g.P.x, p.z - g.P.z); if (d < 4000 && (!best || d < best.d) && (mode === 'in' || a > 40)) best = { d, e, s, p }; } }
    if (!best) return null;
    const { e, s, p } = best, y = g.X.edgeY(e, s);
    if (mode === 'in') {
      await T.tp(p.x, p.z, false); const c = g.X.newCar('sedan', p.x, p.z, Math.atan2(p.dx, p.dz), 'phys'); if (!c) return 'nocar';
      Object.assign(c, { y: y + 0.1, driver: !1, parked: !0 }); g.P.x = p.x + 1.5; g.P.z = p.z; g.P.y = y + 0.3; g.V.rebuildCarGrid && g.V.rebuildCarGrid(); g.PL.tryEnter();
      g.KEYS.KeyW = true; T.sim(3); g.KEYS.KeyW = false; g.G.cam.yaw = Math.atan2(p.dx, p.dz); T.sim(0.5);
      return { mode: g.P.mode, carY: +g.P.car?.y.toFixed(2), roadY: +y.toFixed(2), d: Math.round(best.d), name: e.name };
    }
    const q = g.X.edgePos(e, s - 60, {});
    await T.tp(q.x, q.z, false); g.P.x = q.x; g.P.z = q.z; T.sim(1);
    g.G.cam.free = [q.x - q.dz * 40, 45, q.z + q.dx * 40, p.x, y, p.z];
    return { y: +y.toFixed(2), yOut: +g.X.edgeY(e, s - 60).toFixed(2), d: Math.round(best.d), x: Math.round(p.x), z: Math.round(p.z), k: e.kind, hw: e.hw };
  }, [x0, z0, mode]);
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `${OUT}/${n}.png` });
  console.log(n, JSON.stringify(r));
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
