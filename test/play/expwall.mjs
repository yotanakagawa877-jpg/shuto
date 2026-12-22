// v6.10 expressway walls: on N decks (X / R, 5-40 m high, spread over the map) a player car drives in and steers
// hard left or right; after that the car must still be on an elevated carriageway at its height (not outside the
// parapet, not fallen). Prints failures with place.
import fs from 'fs';
import { boot } from './boot.mjs';
const { browser, page, log } = await boot({ q: 'low' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const N = +process.env.N || 60;
const ids = await page.evaluate((N) => { const W = __G.W, X = __G.X, L = []; W.edges.forEach((e, i) => { if (!e || e.dead || e.tile || (e.kind !== 'X' && e.kind !== 'R') || e.len < 120 || e.tunP) return; const y = X.edgeY(e, e.len / 2); y > 5 && y < 40 && L.push(i); }); const o = []; for (let k = 0; k < N; k++) o.push(L[Math.floor((k + 0.5) * L.length / N)]); return o; }, N);
let bad = 0, n = 0;
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950;
for (const [k, ei] of ids.entries())
  for (const key of ['KeyA', 'KeyD']) {
    const r = await page.evaluate(async ([ei, key]) => {
      const g = __G, X = g.X, e = g.W.edges[ei], q = X.edgePos(e, e.len * 0.4, {}), y = X.edgeY(e, e.len * 0.4);
      g.PL.tryEnter && g.P.mode === 'car' && g.PL.tryEnter();
      await T.tp(q.x, q.z, false); g.P.mode = 'foot'; g.P.x = q.x; g.P.z = q.z; g.P.y = y + 0.3; T.carHere('sedan', Math.atan2(q.dx, q.dz));
      const c = g.P.car; if (!c) return 'nocar';
      Object.assign(c, { x: q.x, z: q.z, y: y + 0.1, yaw: Math.atan2(q.dx, q.dz), vx: 0, vz: 0, v: 0 });
      T.key('KeyW', true); T.sim(2); T.key(key, true); T.sim(2.5); T.key(key, false); T.sim(1.5); T.key('KeyW', false); T.sim(2);
      // where is it?
      const hs = X.roadsNear(c.x, c.z, 16, []).filter((h) => h.e.elev && !h.e.dead && h.d < h.e.hw + 0.3 && Math.abs(X.edgeY(h.e, h.s) - c.y) < 0.8);
      const r = { y0: +y.toFixed(1), y: +c.y.toFixed(1), on: hs.length > 0, x: Math.round(c.x), z: Math.round(c.z) };
      g.PL.tryEnter();
      return r;
    }, [ei, key]);
    n++;
    if (r === 'nocar') continue;
    const fail = !r.on || r.y < r.y0 - 3;
    fail && (bad++, console.log('FAIL', key, (35.64 - r.z / R9).toFixed(5), (139.755 + r.x / A9).toFixed(5), JSON.stringify(r)));
  }
console.log('runs', n, 'failures', bad, 'errors', log.errors.length, log.errors.slice(0, 2));
await browser.close();
