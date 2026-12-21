// drive-in look at tunnel / underpass portals: PTS='[[name, edgeIndex, offsetBeforePortal]]' or near a point
// camera at driver height behind a parked car, along the road into the cut; prints car y vs road y
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
for (const [n, ei, back = 40, ahead = 0] of JSON.parse(process.env.PTS)) {
  const r = await page.evaluate(async ([ei, back, ahead]) => {
    const g = __G, X = g.X, e = g.W.edges[ei]; if (!e || !e.tunR) return 'notun ' + !!e;
    const a = e.tunR[0][0], s = Math.max(4, Math.min(e.len - 4, a - back + ahead)), p = X.edgePos(e, s, {}), y = X.edgeY(e, s);
    g.R.tod = 11; g.G.cam.free = null; T.drop(); await T.tp(p.x, p.z, false); T.sim(1);
    const c = X.newCar('sedan', p.x, p.z, Math.atan2(p.dx, p.dz), 'phys');
    c && Object.assign(c, { y: y + 0.1, driver: !1, parked: !0 });
    g.P.x = p.x - p.dz * 12; g.P.z = p.z + p.dx * 12; T.sim(1.5);
    const sc = Math.max(0, s - 11), q = X.edgePos(e, sc, {}), yq = X.edgeY(e, sc), t = X.edgePos(e, Math.min(e.len, s + 25), {}), yt = X.edgeY(e, Math.min(e.len, s + 25));
    g.G.cam.free = [q.x, yq + 3.2, q.z, t.x, yt + 0.5, t.z];
    return { s: Math.round(s), roadY: +y.toFixed(2), carY: c ? +c.y.toFixed(2) : null, kind: e.kind, name: g.W.roadNames[e.road], tun: e.tunR, dp: e.tunDp || -7 };
  }, [ei, back, ahead]);
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${OUT}/${n}.png` });
  console.log(n, JSON.stringify(r));
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
