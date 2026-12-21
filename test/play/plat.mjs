// platform look: [name, station ja, rail kind, tod]; camera on the platform looking along the track
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
for (const [n, ja, kind, tod, side = 1, back = 30] of JSON.parse(process.env.LOOK)) {
  const ok = await page.evaluate(async ([ja, kind, tod, side, back]) => {
    const g = __G, X = g.X;
    for (const r of g.W.rails) {
      if (r.kind !== kind) continue;
      const st = r.st.find((s) => s.ja === ja);
      if (!st) continue;
      const o = {}; X.railPos(r, st.s, o);
      const y = r.ys ? r.ys[st.i] : r.y, b = y + 1.05, hh = r.shin ? 5.5 : 5.1, px = o.x + o.dz * hh * side, pz = o.z - o.dx * hh * side;
      g.R.tod = tod || 11; g.G.cam.free = null; T.drop(); await T.tp(o.x, o.z, false); g.P.x = o.x; g.P.z = o.z; T.sim(1.5);
      g.G.cam.free = [px - o.dx * back - o.dz * side * 0.6, b + 1.6, pz - o.dz * back + o.dx * side * 0.6, px + o.dx * 40, b + 1.2, pz + o.dz * 40];
      return [r.name || r.code, Math.round(y)];
    }
    return 'none';
  }, [ja, kind, tod, side, back]);
  await page.waitForTimeout(8000);
  await page.screenshot({ path: `${OUT}/${n}.png` });
  console.log('shot', n, ok);
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
