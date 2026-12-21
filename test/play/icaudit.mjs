// v6.6 IC / JCT audit over the whole map: junction height mismatches between the decks that meet there, steep ramp
// grades (5 m steps), decks ending in the air. Prints counts and the worst cases (lat/lon).
import fs from 'fs';
import { boot } from './boot.mjs';
const { browser, page, log } = await boot({ q: 'low' });
const r = await page.evaluate(() => {
  const g = __G, W = g.W, X = g.X, out = { step: [], grade: [], air: [] };
  W.nodes.forEach((N, ni) => {
    if (!N || !N.edges) return;
    const hs = [];
    for (const ei of N.edges) { const e = W.edges[ei]; if (!e || e.dead || e.tile) continue; const s = e.a === ni ? 0 : e.len; hs.push([e.elev ? X.edgeY(e, s) : 0.05, e.kind, ei]); }
    if (!hs.some((h) => h[1] === 'X' || h[1] === 'R')) return;
    const ys = hs.map((h) => h[0]), d = Math.max(...ys) - Math.min(...ys);
    d > 0.25 && out.step.push([Math.round(N.x), Math.round(N.z), +d.toFixed(1), hs.map((h) => h[1] + h[0].toFixed(1)).join(' ')]);
    hs.length === 1 && ys[0] > 1.5 && out.air.push([Math.round(N.x), Math.round(N.z), +ys[0].toFixed(1)]);
  });
  for (const e of W.edges) {
    if (!e || e.dead || e.tile || !e.elev || (e.kind !== 'R' && e.kind !== 'X')) continue;
    let mx = 0, at = 0;
    for (let s = 0; s + 5 <= e.len; s += 5) { const gr = Math.abs(X.edgeY(e, s + 5) - X.edgeY(e, s)) / 5; gr > mx && ((mx = gr), (at = s)); }
    if (mx > 0.1) { const p = X.edgePos(e, at, {}); out.grade.push([Math.round(p.x), Math.round(p.z), +(mx * 100).toFixed(0), e.kind]); }
  }
  return out;
});
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950, ll = (x, z) => (35.64 - z / R9).toFixed(5) + ',' + (139.755 + x / A9).toFixed(5);
console.log('junction steps > 0.25 m:', r.step.length, ' grades > 10 %:', r.grade.length, ' decks ending in the air:', r.air.length);
for (const [k, L] of [['step', r.step.sort((a, b) => b[2] - a[2])], ['grade', r.grade.sort((a, b) => b[2] - a[2])], ['air', r.air]]) for (const c of L.slice(0, +process.env.TOP || 12)) console.log(k, ll(c[0], c[1]), JSON.stringify(c));
fs.writeFileSync(process.env.OUT || '/tmp/icaudit.json', JSON.stringify(r));
console.log('errors', log.errors.length);
await browser.close();
