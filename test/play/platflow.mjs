// v6.13 platform access: station entrance -> menu -> platform of a line -> "改札を出る" -> back at an entrance
import fs from 'fs';
import { boot } from './boot.mjs';
const OUT = process.env.SHOTDIR || '/tmp/platflow'; fs.mkdirSync(OUT, { recursive: true });
const { browser, page, log } = await boot({ q: 'low' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
for (const ja of JSON.parse(process.env.ST || '["新宿","渋谷","東京","大手町"]')) {
  const r0 = await page.evaluate(async (ja) => {
    const g = __G, S = g.W.stations.find((s) => s.ja === ja);
    if (!S) return 'nostation';
    const e = S.entrances[0]; T.drop(); await T.tp(e.x, e.z, false); g.P.mode = 'foot'; g.P.x = e.x; g.P.z = e.z; g.P.y = 0.2; T.sim(0.5);
    return { lines: S.lines.length };
  }, ja);
  await page.keyboard.press('f'); await page.waitForTimeout(300);
  const menu = await page.evaluate(() => { const m = document.getElementById('stmenu'); return m && !m.hidden ? [...m.querySelectorAll('.row b')].map((b) => b.textContent) : null; });
  let res = { ja, r0, menu };
  if (menu && menu.length > 2) {
    await page.evaluate(() => document.querySelectorAll('#stmenu .row')[2].querySelector('button').click());
    await page.evaluate(() => T.sim(1));
    res.plat = await page.evaluate(() => ({ y: +__G.P.y.toFixed(1), on: !!__G.X.v6OnPlatform && !!__G.X.v6OnPlatform() }));
    await page.screenshot({ path: `${OUT}/${ja}_plat.png` });
    await page.keyboard.press('f'); await page.waitForTimeout(300);
    await page.evaluate(() => T.sim(0.5));
    res.out = await page.evaluate((ja) => { const g = __G, S = g.W.stations.find((s) => s.ja === ja); const d = Math.min(...S.entrances.map((e) => Math.hypot(e.x - g.P.x, e.z - g.P.z))); return { y: +g.P.y.toFixed(1), d: Math.round(d) }; }, ja);
  }
  console.log(JSON.stringify(res));
}
console.log('errors', log.errors.length, log.errors.slice(0, 3));
await browser.close();
