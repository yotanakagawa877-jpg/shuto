// ---------------------------------------------------------------------------------------------------------------
// v6.1 road look: 「止まれ」 + stop line where a small street meets a larger road without signals
// (one 128x384 canvas texture; the marks are part of the streamed chunk, cut and baked like the road under them)
// ---------------------------------------------------------------------------------------------------------------
var _v6Tom = null;
function v6TomareMat() {
  if (_v6Tom) return _v6Tom;
  const c = document.createElement('canvas');
  ((c.width = 128), (c.height = 384));
  const g = c.getContext('2d');
  // v = 1 (canvas top) is the end nearest the stop line: 止 / ま / れ from the line back towards the driver
  ((g.fillStyle = '#fff'), (g.font = 'bold 118px sans-serif'), (g.textAlign = 'center'), (g.textBaseline = 'middle'));
  ['\\u6B62', '\\u307E', '\\u308C'].forEach((ch, i) => g.fillText(JSON.parse('"' + ch + '"'), 64, 64 + i * 118));
  g.fillRect(0, 372, 128, 12); // solid strip for the stop line (v 0..0.03)
  const t = new THREE.CanvasTexture(c);
  ((t.anisotropy = 4), (t.colorSpace = THREE.SRGBColorSpace));
  _v6Tom = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.45, roughness: 0.6, color: 0xe8e8e4, polygonOffset: !0, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  return _v6Tom;
}
// does the street end at a junction with a larger road (and no signals)?
function v6StopAt(e, id) {
  const N = W.nodes[id];
  if (!N || N.sig || (N.y || 0) > 0.5) return !1;
  if (!N.tile) return !0; // a node of the main network: the street meets a main road
  if (!N.edges || N.edges.length < 3) return !1;
  for (const ei of N.edges) { const f = W.edges[ei]; if (f && f !== e && !f.elev && f.hw >= e.hw + 1.4) return !0; }
  return !1;
}
function v6StopMarks(rc, grp) {
  const [x0, z0, x1, z1] = rc, seen = new Set();
  let m = null;
  for (const q of edgesInRect(x0, z0, x1, z1)) {
    const e = W.edges[Math.floor(q / 4096)];
    if (!e || seen.has(e) || e.elev || !e.tile || e.hw > 4.2 || e.len < 14) continue;
    seen.add(e);
    for (const st of [!0, !1]) {
      const id = st ? e.a : e.b, P = e.pts, p0 = st ? P[0] : P[P.length - 1], p1 = st ? P[1] : P[P.length - 2];
      if (p0[0] < x0 || p0[0] >= x1 || p0[1] < z0 || p0[1] >= z1 || !v6StopAt(e, id)) continue;
      const N = W.nodes[id], L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (L < 6) continue;
      const dx = (p1[0] - p0[0]) / L, dz = (p1[1] - p0[1]) / L, d0 = (N.r || 5) + 0.9;
      if (d0 + 5.5 > L) continue;
      // the driver faces the junction (-d); right of the driver = (dz, -dx); Japan drives on the left
      const rx = dz, rz = -dx, two = e.hw > 3 && !e.ow, hw = two ? e.hw / 2 - 0.2 : e.hw - 0.35, off = two ? -e.hw / 2 : 0;
      const ox = p0[0] + rx * off, oz = p0[1] + rz * off, at = (dd, u) => [ox + dx * dd + rx * u, 0.06, oz + dz * dd + rz * u];
      m || (m = new Mt());
      m.quad(at(d0 + 0.45, -hw), at(d0 + 0.45, hw), at(d0, hw), at(d0, -hw), [0, 1, 0], [[0.2, 0.005], [0.8, 0.005], [0.8, 0.025], [0.2, 0.025]]);
      const tw = Math.min(0.7, hw), a0 = d0 + 1.4, a1 = a0 + 5.2;
      m.quad(at(a1, -tw), at(a1, tw), at(a0, tw), at(a0, -tw), [0, 1, 0], [[0, 0.04], [1, 0.04], [1, 1], [0, 1]]);
    }
  }
  if (m && m.nv) {
    const k = new THREE.Mesh(m.build(), v6TomareMat());
    ((k.receiveShadow = !0), grp.add(k));
  }
}
// ---------------------------------------------------------------------------------------------------------------
// v6.1 青看板: blue direction signs before signalised crossings of major roads (trunk / primary / secondary), one per
// approach, over the left lanes, with the district each road leads to (straight / left / right). One small canvas
// texture per sign (256x128, no mipmaps, the canvas is released after upload), disposed with its chunk.
// ---------------------------------------------------------------------------------------------------------------
function v6Dest(x, z, ux, uz) {
  let best = null, bs = -1e9;
  for (const d of W.districts || []) {
    const vx = d.x - x, vz = d.z - z, L = Math.hypot(vx, vz);
    if (L < 1200 || L > 14000) continue;
    const c = (vx * ux + vz * uz) / L;
    if (c < 0.9) continue; // within ~25°
    const rk = d.ext === void 0 ? 3 : d.ext, sc = rk * 2.2 - L / 2500 + (c - 0.9) * 20;
    sc > bs && ((bs = sc), (best = d));
  }
  return best;
}
function v6SignTex(dirs) {
  const c = document.createElement('canvas');
  ((c.width = 256), (c.height = 128));
  const g = c.getContext('2d');
  ((g.fillStyle = '#1d4f9e'), g.fillRect(0, 0, 256, 128), (g.strokeStyle = '#fff'), (g.lineWidth = 4), g.strokeRect(4, 4, 248, 120));
  // arrows: a shaft from the bottom centre up, branches to the sides
  ((g.fillStyle = '#fff'), (g.strokeStyle = '#fff'), (g.lineWidth = 9), (g.lineCap = 'butt'));
  const S = dirs.s, Lf = dirs.l, Rt = dirs.r;
  g.beginPath();
  (g.moveTo(128, 120), g.lineTo(128, S ? 46 : 78));
  (Lf && (g.moveTo(132, 78), g.lineTo(84, 78)), Rt && (g.moveTo(124, 78), g.lineTo(172, 78)));
  g.stroke();
  const head = (x, y, ax, ay) => { g.beginPath(); (g.moveTo(x + ax * 14, y + ay * 14), g.lineTo(x - ay * 11, y + ax * 11), g.lineTo(x + ay * 11, y - ax * 11)); g.fill(); };
  (S && head(128, 38, 0, -1), Lf && head(76, 78, -1, 0), Rt && head(180, 78, 1, 0));
  const lab = (d, x, y, al) => {
    if (!d) return;
    ((g.textAlign = al), (g.textBaseline = 'alphabetic'), (g.font = 'bold 28px sans-serif'));
    let t = d.n;
    while (g.measureText(t).width > 104 && t.length > 2) t = t.slice(0, -1);
    g.fillText(t, x, y);
    ((g.font = '600 11px sans-serif'), g.fillText((d.e || '').slice(0, 16), x, y + 14));
  };
  (lab(S, 128, 28, 'center'), lab(Lf, 12, 66, 'left'), lab(Rt, 244, 66, 'right'));
  const t = new THREE.CanvasTexture(c);
  ((t.generateMipmaps = !1), (t.minFilter = THREE.LinearFilter), (t.colorSpace = THREE.SRGBColorSpace), (t.anisotropy = 4));
  t.onUpdate = () => ((c.width = 1), (c.height = 1));
  return t;
}
function v6GuideSigns(rc, grp) {
  const [x0, z0, x1, z1] = rc, seen = new Set();
  let n = 0, pm = null;
  const maj = (e) => e && !e.elev && !e.tile && (e.kind === 'A' || e.kind === 'B');
  for (const q of edgesInRect(x0, z0, x1, z1)) {
    const e0 = W.edges[Math.floor(q / 4096)];
    if (!maj(e0)) continue;
    for (const id of [e0.a, e0.b]) {
      if (seen.has(id)) continue;
      seen.add(id);
      const N = W.nodes[id];
      if (!N || N.tile || (N.y || 0) > 0.5 || N.x < x0 || N.x >= x1 || N.z < z0 || N.z >= z1) continue;
      const ends = [];
      for (const ei of N.edges || []) {
        const e = W.edges[ei];
        if (!maj(e) || e.len < 40) continue;
        const st = e.a === id, P = e.pts, p0 = st ? P[0] : P[P.length - 1];
        // outward direction ~20 m along the road
        let k = st ? 1 : P.length - 2, p1 = P[k];
        while (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 20 && (st ? k < P.length - 1 : k > 0)) ((k += st ? 1 : -1), (p1 = P[k]));
        const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
        ends.push({ e, st, dx: (p1[0] - p0[0]) / L, dz: (p1[1] - p0[1]) / L });
      }
      if (ends.length < 3) continue;
      for (const A of ends) {
        if (n >= 6 || A.e.len < (N.r || 8) + 45) continue;
        // travel direction F = -d; left of the driver = (-dz, dx) (drive on the left)
        const Fx = -A.dx, Fz = -A.dz, Lx = -A.dz, Lz = A.dx, dirs = {};
        for (const B of ends) {
          if (B === A) continue;
          const f = B.dx * Fx + B.dz * Fz, s = B.dx * Lx + B.dz * Lz;
          f > 0.75 ? (dirs.s = dirs.s || v6Dest(N.x, N.z, B.dx, B.dz)) : s > 0.5 ? (dirs.l = dirs.l || v6Dest(N.x, N.z, B.dx, B.dz)) : s < -0.5 && (dirs.r = dirs.r || v6Dest(N.x, N.z, B.dx, B.dz));
        }
        if (!dirs.s && !dirs.l && !dirs.r) continue;
        const D = Math.min(55, A.e.len * 0.6), hw = A.e.hw, one = A.e.ow;
        const px = N.x + A.dx * D + Lx * (hw + 0.7), pz = N.z + A.dz * D + Lz * (hw + 0.7);
        if (onRoadP(px, pz, 0.2)) continue;
        const pw = Math.min(5.4, Math.max(3.6, hw * 0.85)), ph = pw / 2, off = one ? 0 : hw / 2;
        const cx = N.x + A.dx * D + Lx * off, cz = N.z + A.dz * D + Lz * off, yb = 5.2;
        pm || (pm = new Mt());
        pm.setColor(9408399).cyl(px, 0, pz, 0.14, yb + ph + 0.4, 8, !0);
        // arm from the pole over the road to the panel
        const ax = (px + cx) / 2, az = (pz + cz) / 2, al = Math.hypot(px - cx, pz - cz);
        pm.box(ax, yb + ph * 0.7, az, al, 0.16, 0.16, Math.atan2(Lz, Lx), {});
        pm.setColor(3355443).box(cx - A.dx * 0.06, yb, cz - A.dz * 0.06, pw, ph, 0.08, Math.atan2(Lz, Lx), {});
        // the face looks at the approaching driver (normal = d)
        const m = new Mt(), hx = Lx * pw / 2, hz = Lz * pw / 2, fx = cx + A.dx * 0.02, fz = cz + A.dz * 0.02;
        m.quad([fx + hx, yb, fz + hz], [fx - hx, yb, fz - hz], [fx - hx, yb + ph, fz - hz], [fx + hx, yb + ph, fz + hz], [A.dx, 0, A.dz], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        const tex = v6SignTex(dirs), mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.08 });
        const mesh = new THREE.Mesh(m.build(), mat);
        ((mesh.userData.tex = tex), grp.add(mesh), n++);
      }
    }
  }
  pm && pm.nv && grp.add(new THREE.Mesh(pm.build(), R.M.metal));
}
// a pole inside the edge of its own narrow street: only other roads / junction discs rule the spot out
var _v6RN = [];
function v6OtherRoad(x, z, own) {
  roadsNear(x, z, 16, _v6RN);
  for (const o of _v6RN) if (o.e !== own && !o.e.dead && o.d < o.e.hw + 0.6 && !(o.e.elev && Math.abs(edgeY(o.e, o.s)) > 3)) return !0;
  // v6.16: on a bend the pole set off the chord can stand well inside its own street
  for (const o of _v6RN) if (o.e === own && o.d < own.hw - 0.6) return !0;
  const A = W.nodes[own.a], B = W.nodes[own.b];
  return (A && Math.hypot(x - A.x, z - A.z) < (A.r || 4) + 1.5) || (B && Math.hypot(x - B.x, z - B.z) < (B.r || 4) + 1.5);
}
// 交差点名標: a blue name plate for each approach of a signalised junction (the nearest district name; one small
// texture per junction shared by its plates, disposed with the chunk)
function v6NearName(x, z) {
  let best = null, bd = 1800;
  for (const d of W.districts || []) { const D = Math.hypot(d.x - x, d.z - z); D < bd && ((bd = D), (best = d)); }
  return best;
}
function v6PlateTex(d) {
  const c = document.createElement('canvas');
  ((c.width = 192), (c.height = 56));
  const g = c.getContext('2d');
  ((g.fillStyle = '#1d4f9e'), g.fillRect(0, 0, 192, 56), (g.strokeStyle = '#fff'), (g.lineWidth = 3), g.strokeRect(3, 3, 186, 50));
  ((g.fillStyle = '#fff'), (g.textAlign = 'center'), (g.font = 'bold 26px sans-serif'));
  let t = d.n;
  while (g.measureText(t).width > 176 && t.length > 2) t = t.slice(0, -1);
  (g.fillText(t, 96, 31), (g.font = '600 11px sans-serif'), g.fillText((d.e || '').slice(0, 24), 96, 47));
  const x = new THREE.CanvasTexture(c);
  ((x.generateMipmaps = !1), (x.minFilter = THREE.LinearFilter), (x.colorSpace = THREE.SRGBColorSpace));
  x.onUpdate = () => ((c.width = 1), (c.height = 1));
  return x;
}
function v6JunctionPlates(rc, grp) {
  const [x0, z0, x1, z1] = rc, seen = new Set();
  for (const q of edgesInRect(x0, z0, x1, z1)) {
    const e0 = W.edges[Math.floor(q / 4096)];
    if (!e0 || e0.tile || e0.elev) continue;
    for (const id of [e0.a, e0.b]) {
      if (seen.has(id)) continue;
      seen.add(id);
      const N = W.nodes[id];
      if (!N || !N.sig || N.tile || (N.y || 0) > 0.5 || N.x < x0 || N.x >= x1 || N.z < z0 || N.z >= z1) continue;
      const d = v6NearName(N.x, N.z);
      if (!d) continue;
      const m = new Mt(), pm = new Mt();
      for (const ei of N.edges || []) {
        const e = W.edges[ei];
        if (!e || e.elev || e.len < 20) continue;
        const st = e.a === id, P = e.pts, p0 = st ? P[0] : P[P.length - 1], p1 = st ? P[1] : P[P.length - 2], L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
        const dx = (p1[0] - p0[0]) / L, dz = (p1[1] - p0[1]) / L, Lx = -dz, Lz = dx, D = (N.r || 6) + 0.5;
        // on the far-side corner as seen by the approaching driver: past the junction, at the left edge, 4.6 m up
        const cx = N.x - dx * D + Lx * (e.hw + 0.4), cz = N.z - dz * D + Lz * (e.hw + 0.4), w = 1.7, h = 0.5, y = 4.6;
        const hx = Lx * w / 2, hz = Lz * w / 2;
        m.quad([cx + hx, y, cz + hz], [cx - hx, y, cz - hz], [cx - hx, y + h, cz - hz], [cx + hx, y + h, cz + hz], [dx, 0, dz], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        // its own slim pole behind the plate (on the pavement corner)
        onRoadP(cx - dx * 0.1, cz - dz * 0.1, 0.1) || pm.setColor(9408399).cyl(cx - dx * 0.1, 0, cz - dz * 0.1, 0.07, y + h + 0.2, 6, !0);
      }
      pm.nv && grp.add(new THREE.Mesh(pm.build(), R.M.metal));
      if (!m.nv) continue;
      const tex = v6PlateTex(d), mesh = new THREE.Mesh(m.build(), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, side: THREE.DoubleSide }));
      ((mesh.userData.tex = tex), grp.add(mesh));
    }
  }
}
// ---- markings vs other roads: is any other ground road close to this marking segment? (cheap pre-check)
var _v6MN = [];
function v6MarkNear(own, x1, z1, x2, z2, off, y = 0) {
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, R = Math.hypot(x2 - x1, z2 - z1) / 2 + off + 2;
  roadsNear(cx, cz, R + 14, _v6MN);
  for (const o of _v6MN) if (o.e !== own && Math.abs((o.e.elev ? edgeY(o.e, o.s) : 0.05) - y) < 1.5 && o.d < R + o.e.hw) return !0;
  return !1;
}
// is (x, z) on another ground road's carriageway (not the own edge)?
var _v6MO = [];
function v6OnOther(own, x, z, y = 0) {
  roadsNear(x, z, 14, _v6MO);
  for (const o of _v6MO) if (o.e !== own && Math.abs((o.e.elev ? edgeY(o.e, o.s) : 0.05) - y) < 1.5 && o.d < o.e.hw - 0.15) return !0;
  return !1;
}
