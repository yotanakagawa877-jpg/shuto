// v6.16 structure audit at stations / busy areas (buildings are streamed, so sampled where loaded):
//  bldRoad  ground carriageway centre inside a building footprint
//  bldDeck  elevated road deck passing through a building (deck between 0.5 m and the roof)
//  bldRail  surface / elevated track through a building
//  railDeck rail track and elevated road deck overlapping with < 5.5 m between them (one through the other)
//  railRoad grade-level track on a ground carriageway (no crossing, no bridge)
//  propRoad pole / lamp / tree (> 2 m) standing on a carriageway
// prints totals and examples (x, z) ; SITES env = [[name, lat, lon], ...]
import fs from 'fs';
import { boot } from './boot.mjs';
const { browser, page, log } = await boot({ q: 'low' });
await page.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
const A9 = Math.cos(35.64 * Math.PI / 180) * 111320, R9 = 110950, xz = (lat, lon) => [(lon - 139.755) * A9, -(lat - 35.64) * R9];
const SITES = JSON.parse(process.env.SITES || JSON.stringify([['shibuya', 35.658, 139.7016], ['shinjuku', 35.6906, 139.7003], ['ikebukuro', 35.7295, 139.7109], ['tokyo', 35.6812, 139.7671], ['ueno', 35.7138, 139.7773], ['shinagawa', 35.6285, 139.7387], ['akihabara', 35.6984, 139.7731], ['roppongi', 35.6628, 139.7314], ['hamamatsucho', 35.6555, 139.757], ['kinshicho', 35.6967, 139.8145], ['nakano', 35.7056, 139.6657], ['osaki', 35.6197, 139.7286], ['kitasenju', 35.7497, 139.8049], ['yokohama', 35.4658, 139.6223], ['kawasaki', 35.5313, 139.6969], ['omiya', 35.9064, 139.6238]]));
const tot = {}, ex = {};
for (const [n, lat, lon] of SITES) {
  const [x, z] = xz(lat, lon);
  const r = await page.evaluate(async ([x, z]) => {
    const g = __G, W = g.W, X = g.X; T.drop(); await T.tp(x, z, false); g.P.x = x; g.P.z = z; T.sim(1); await new Promise((r) => setTimeout(r, 7000));
    const B = W.bld, A = [], q = [], p = {}, o = { bldRoad: [], bldDeck: [], bldRail: [], railDeck: [], railRoad: [], propRoad: [] }, R0 = 450;
    const inB = (px, pz, k, pad) => { const c = Math.cos(B[k + 2]), sn = Math.sin(B[k + 2]), dx = px - B[k], dz = pz - B[k + 1], u = dx * c + dz * sn, v = -dx * sn + dz * c; if (!(Math.abs(u) < B[k + 3] / 2 - pad && Math.abs(v) < B[k + 4] / 2 - pad)) return !1; const PP = g.X.PBpp && g.X.PBpp[k / 9]; return !PP || (g.X.polyHas(PP, px, pz) && g.X.polyNear(PP, px, pz)[0] > pad); };
    const bldAt = (px, pz, y, pad) => { for (const i of g.WD.buildingsNear(px, pz, 40, A)) { const k = i * 9; if (B[k + 6] < 1 || B[k + 3] <= 0) continue; if (inB(px, pz, k, pad) && y < B[k + 6] && y > -0.5) return k; } return -1; };
    for (const e of W.edges) {
      if (!e || e.dead) continue;
      const P = e.pts; if (Math.abs(P[0][0] - x) > R0 + 2000 || Math.abs(P[0][1] - z) > R0 + 2000) continue;
      for (let s = 3; s < e.len - 3; s += 8) {
        X.edgePos(e, s, p); if (Math.abs(p.x - x) > R0 || Math.abs(p.z - z) > R0) continue;
        const y = e.elev ? X.edgeY(e, s) : 0;
        if (!e.elev || Math.abs(y) < 0.4) { bldAt(p.x, p.z, 0.5, 1) >= 0 && o.bldRoad.push([Math.round(p.x), Math.round(p.z), e.kind]); }
        else if (y > 0.5 && bldAt(p.x, p.z, y + 0.3, 1) >= 0) o.bldDeck.push([Math.round(p.x), Math.round(p.z), +y.toFixed(1)]);
      }
    }
    const rp = {};
    for (const r of W.rails) {
      if (r.kind === 'sub') continue;
      for (let s = 0; s < r.len; s += 8) {
        X.railPos(r, s, rp); if (Math.abs(rp.x - x) > R0 || Math.abs(rp.z - z) > R0 || rp.y < -1) continue;
        bldAt(rp.x, rp.z, rp.y + 0.5, 1.5) >= 0 && o.bldRail.push([Math.round(rp.x), Math.round(rp.z), r.code || r.kind, Math.round(rp.y)]);
        for (const h of X.roadsNear(rp.x, rp.z, 16, q)) {
          if (h.e.dead || h.d > h.e.hw + 2) continue;
          const yd = h.e.elev ? X.edgeY(h.e, h.s) : 0;
          if (h.e.elev && Math.abs(yd) > 0.4) { Math.abs(yd - rp.y) < 5.5 && o.railDeck.push([Math.round(rp.x), Math.round(rp.z), r.code || r.kind, Math.round(rp.y), +yd.toFixed(1)]); }
          else if (rp.y < 1 && r.kind !== 'tram' && h.d < h.e.hw - 0.5) o.railRoad.push([Math.round(rp.x), Math.round(rp.z), r.code || r.kind, h.e.kind]);
        }
      }
    }
    for (const pr of X.PROPS) {
      if (!pr || pr.door || !(pr.h > 2) || Math.abs(pr.x - x) > R0 || Math.abs(pr.z - z) > R0) continue;
      X.roadsNear(pr.x, pr.z, 14, q).some((h) => !h.e.dead && h.d < h.e.hw - 0.8 && !(h.e.elev && Math.abs(X.edgeY(h.e, h.s)) > 0.6) && !(pr.y0 > 3)) && o.propRoad.push([Math.round(pr.x), Math.round(pr.z), pr.h, pr.r]);
    }
    return o;
  }, [x, z]);
  const line = [];
  for (const k in r) { tot[k] = (tot[k] || 0) + r[k].length; (ex[k] || (ex[k] = [])).push(...r[k].slice(0, 3).map((v) => [n, ...v])); line.push(k + ' ' + r[k].length); }
  console.log(n, line.join('  '));
}
console.log('TOTAL', JSON.stringify(tot));
for (const k in ex) console.log(k, JSON.stringify(ex[k].slice(0, 8)));
console.log('errors', log.errors.length, log.errors.slice(0, 2));
await browser.close();
