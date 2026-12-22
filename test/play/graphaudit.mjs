// v6.10 road graph: connected parts (undirected and one-way aware from the biggest part), and junction points where
// a dead-end main road sits within 15 m of another road it is not joined to (gaps in the network)
import { boot } from './boot.mjs';
const { browser, page, log } = await boot({ q: 'low' });
console.log(await page.evaluate(() => {
  const g = __G, W = g.W, N = W.nodes.length, comp = new Int32Array(N).fill(-1), sizes = [];
  for (let s = 0; s < N; s++) {
    if (comp[s] >= 0 || !W.nodes[s] || !W.nodes[s].edges.length) continue;
    const id = sizes.length, st = [s]; comp[s] = id; let n = 0;
    while (st.length) { const v = st.pop(); n++; for (const ei of W.nodes[v].edges) { const e = W.edges[ei]; if (!e || e.dead) continue; const b = e.a === v ? e.b : e.a; comp[b] < 0 && ((comp[b] = id), st.push(b)); } }
    sizes.push(n);
  }
  const big = sizes.indexOf(Math.max(...sizes));
  // main-road edges outside the big part
  const out = []; let mainOut = 0;
  for (const e of W.edges) { if (!e || e.dead || e.tile || comp[e.a] === big) continue; if ('XRAB'.includes(e.kind)) { mainOut++; out.length < 12 && out.push([e.kind, W.roadNames[e.road] || '', Math.round(e.pts[0][0]), Math.round(e.pts[0][1]), sizes[comp[e.a]]]); } }
  const N0 = g.X.TUN.n0 || 0; let splitSmall = 0; for (let i = N0; i < N && N0; i++) comp[i] >= 0 && comp[i] !== big && splitSmall++;
  return JSON.stringify({ splitNodesOutside: splitSmall, N0, N, parts: sizes.length, big: sizes[big], mainEdgesOutside: mainOut, sample: out });
}));
console.log('errors', log.errors.length);
await browser.close();
