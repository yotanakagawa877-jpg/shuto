// v6.15 map station: pause -> big map centred on a station -> tap it -> station menu -> a platform row -> on the platform
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/mapstation'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: 'low' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
for (const ja of JSON.parse(process.env.ST || '["池袋","品川"]')) {
  await page.evaluate(async () => { T.drop(); await T.tp(0, 0, false); __G.P.mode = 'foot'; T.sim(0.5); });
  await page.click('#pauseBtn'); await page.waitForTimeout(500);
  // centre the map on the station and tap the centre of the canvas
  const box = await page.evaluate((ja) => { const g = __G, S = g.W.stations.find((s) => s.ja === ja); const Ae = g.Ae || null; return { S: [S.x, S.z], r: document.getElementById('bigmap').getBoundingClientRect().toJSON() }; }, ja);
  await page.evaluate(([x, z]) => { const A = __G.X.MAPV; A && ((A.cx = x), (A.cz = z), (A.s = 0.3)); }, box.S);
  const cx = box.r.x + box.r.width / 2, cy = box.r.y + box.r.height / 2;
  await page.mouse.click(cx, cy); await page.waitForTimeout(400);
  const menu = await page.evaluate(() => { const m = document.getElementById('stmenu'); return m && !m.hidden ? [...m.querySelectorAll('.row b')].map((b) => b.textContent.slice(0, 20)) : null; });
  await page.screenshot({ path: `${OUT}/${ja}_menu.png` });
  let res = { ja, menu };
  if (menu && menu.length > 1) {
    await page.evaluate(() => document.querySelectorAll('#stmenu .row')[1].querySelector('button').click());
    await page.waitForTimeout(500); await page.evaluate(() => T.sim(1));
    res.after = await page.evaluate(() => ({ paused: __G.G.paused, y: +__G.P.y.toFixed(1), plat: !!__G.X.v6OnPlatform() }));
    await page.screenshot({ path: `${OUT}/${ja}_plat.png` });
  }
  console.log(JSON.stringify(res));
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
