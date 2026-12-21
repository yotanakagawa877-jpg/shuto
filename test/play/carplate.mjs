// close looks at cars of given types (rear / front): CARS='["kei","taxi","sedan"]'
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/look'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
for (const t of JSON.parse(process.env.CARS || '["kei","taxi","sedan","truck"]'))
  for (const side of [-1, 1]) {
    const ok = await page.evaluate(async ([t, side]) => {
      const g = __G; g.R.tod = +(window.TOD || 11);
      let c = g.G.cars.find((c) => c.t === t && !c.removed && c.ctl !== 'player');
      if (!c) { const p = g.P; c = g.X.newCar ? g.X.newCar(t, p.x + 6, p.z + 6, 0) : null; }
      if (!c) return 'none';
      c.v = 0; c.mode !== 'phys' && (c.hold = !0);
      const L = c.td.L / 2 + 2.6, sx = Math.sin(c.yaw), sz = Math.cos(c.yaw);
      g.G.cam.free = [c.x + sx * L * side + cz(0), c.y + 1.0, c.z + sz * L * side, c.x, c.y + 0.5, c.z];
      function cz() { return 0; }
      return [c.t, Math.round(c.x), Math.round(c.z)];
    }, [t, side]);
    await page.waitForTimeout(1500);
    await page.evaluate(([t, side]) => { const g = __G, c = g.G.cars.find((c) => c.t === t && !c.removed && c.ctl !== 'player'); if (!c) return; const L = c.td.L / 2 + 2.6, sx = Math.sin(c.yaw), sz = Math.cos(c.yaw); g.G.cam.free = [c.x + sx * L * side, c.y + 1.0, c.z + sz * L * side, c.x, c.y + 0.5, c.z]; }, [t, side]);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${OUT}/${t}_${side > 0 ? 'front' : 'rear'}.png` });
    console.log('shot', t, side, ok);
  }
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
