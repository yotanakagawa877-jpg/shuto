// v6.9 walking: on an expressway deck, along a rail viaduct, on a platform (via the station room) -> player y vs surface
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/walk'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: process.env.Q || 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const walk = (sec) => page.evaluate((sec) => { const g = __G; g.KEYS.KeyW = true; for (let i = 0; i < sec * 30; i++) T.sim(1 / 30); g.KEYS.KeyW = false; return [Math.round(g.P.x), +g.P.y.toFixed(2), Math.round(g.P.z)]; }, sec);
// 1 expressway deck: put the player on 首都高 deck, walk along it
let r = await page.evaluate(async () => {
  const g = __G, X = g.X, e = g.W.edges.find((e) => e && e.kind === 'X' && e.len > 600 && X.edgeY(e, 300) > 15 && Math.abs(e.pts[0][0] + 3000) < 4000 && Math.abs(e.pts[0][1] + 3000) < 4000);
  const p = X.edgePos(e, 300, {}), y = X.edgeY(e, 300);
  g.R.tod = 11; g.G.cam.free = null; T.drop(); await T.tp(p.x, p.z, false); g.P.x = p.x; g.P.z = p.z; g.P.y = y + 0.2; g.P.vy = 0; g.G.cam.yaw = Math.atan2(p.dx, p.dz); T.sim(0.5);
  return { deckY: +y.toFixed(2), P: +g.P.y.toFixed(2) };
});
console.log('deck', JSON.stringify(r), 'after walk', JSON.stringify(await walk(4)));
await page.waitForTimeout(3000); await page.screenshot({ path: `${OUT}/deck.png` });
// 2 platform via station room
r = await page.evaluate(async () => {
  const g = __G, D = g.INT.DOORS.find((d) => d.type === 'station' && d.label === '恵比寿駅');
  await T.tp(D.x, D.z, false); g.P.x = D.x; g.P.z = D.z; T.sim(1); g.INT.enter(D); T.sim(0.5); g.doAction('plat'); T.sim(1);
  return { P: [Math.round(g.P.x), +g.P.y.toFixed(2), Math.round(g.P.z)], interior: !!g.P.interior };
});
console.log('platform', JSON.stringify(r), 'after walk', JSON.stringify(await walk(3)));
await page.waitForTimeout(3000); await page.screenshot({ path: `${OUT}/platform.png` });
// 3 off the platform edge onto the track / viaduct, then walk along it
r = await page.evaluate(() => { const g = __G; const y0 = g.P.y; g.G.cam.yaw -= Math.PI / 2; g.KEYS.KeyW = true; for (let i = 0; i < 45; i++) T.sim(1 / 30); g.KEYS.KeyW = false; T.sim(1); return { from: y0, now: +g.P.y.toFixed(2) }; });
console.log('to track', JSON.stringify(r));
await page.evaluate(() => { __G.G.cam.yaw += Math.PI / 2; });
console.log('along track', JSON.stringify(await walk(5)));
await page.waitForTimeout(3000); await page.screenshot({ path: `${OUT}/track.png` });
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
