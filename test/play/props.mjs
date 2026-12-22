// v6.9: props (poles, lamps, piers, trees) standing in rails / roads / under decks: counted from the prop registry
// (addProp) of the chunks loaded around several places
import fs from 'fs';
import { boot } from './boot.mjs';
const { browser, page, log } = await boot({ q: 'mid' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950, xz = (lat, lon) => [(lon - 139.755) * A9, -(lat - 35.64) * R9];
let tot = { n: 0, rail: 0, deck: 0 };
for (const [lat, lon] of [[35.6585, 139.7015], [35.6984, 139.7731], [35.6996, 139.765], [35.6812, 139.7671], [35.7295, 139.7109]]) {
  const [x, z] = xz(lat, lon);
  const r = await page.evaluate(async ([x, z]) => {
    const g = __G, X = g.X; await T.tp(x, z, false); T.sim(1); await new Promise((r) => setTimeout(r, 6000));
    const PR = g.X.PROPS || window.PROPS || [];
    let n = 0, rail = 0, deck = 0;
    for (const p of PR) {
      if (!p || p.door || Math.abs(p.x - x) > 300 || Math.abs(p.z - z) > 300 || !(p.h > 2)) continue;
      n++;
      X.v6Blocked && X.v6RailUnder(p.x, p.z, p.h) && rail++;
      X.v6DeckBetween && X.v6DeckBetween(p.x, p.z, 1.5, p.h - 0.5, (p.r || 0.3)) && deck++;
    }
    return { n, rail, deck, len: PR.length };
  }, [x, z]);
  console.log(lat, lon, JSON.stringify(r));
  tot.n += r.n; tot.rail += r.rail; tot.deck += r.deck;
}
console.log('total', JSON.stringify(tot), 'errors', log.errors.length);
await browser.close();
