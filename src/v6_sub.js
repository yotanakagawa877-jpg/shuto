// ---------------------------------------------------------------------------------------------------------------
// v6.5 段階4: underground stations (地下鉄 and the underground stations of other lines). The surface builder skips
// them, so a subway ride showed the same moving tube at every stop. Built per rail chunk like the surface platforms:
// two side platforms with tactile lines and ホームドア, tiled walls with the line-colour band, a ceiling with lights,
// columns, the track trough, 駅名標 on the walls and 発車標 hanging over each platform.
// Parameters as H9: n rail, t station, e platform Mt, i metal Mt, s paint Mt, o colour Mt, r lights, a signs.
// ---------------------------------------------------------------------------------------------------------------
function v6SubPlat(n, t, e, i, s, o, r, a) {
  const l = n.ys ? n.ys[t.i] : n.y;
  if (!(l < 1.5)) return;
  const f = Math.max(n.platHalf || 75, 75) * 0.8, u = t.s, c = 3.4, h = 5.1, b = l + 1.05, H = 4.2, WD = h + c / 2 + 0.25;
  const col = new THREE.Color(n.color).toArray(), code = (n.code || '') + String(n.st.indexOf(t) + 1).padStart(2, '0');
  const P = {};
  for (let M = u - f; M < u + f; M += 6) {
    railPos(n, M + 3, P);
    const dz = P.dz, dx = P.dx, v = Math.atan2(dz, dx), nx = dz, nz = -dx;
    // track trough and rails between the platforms
    (s.setColor([0.1, 0.1, 0.11]).box(P.x, l - 1.4, P.z, 6.3, 1.25, 2 * (h - c / 2), v, {}),
      i.setColor(9212826).box(P.x + nx * 0.72, l - 0.15, P.z + nz * 0.72, 6.3, 0.16, 0.08, v, {}),
      i.box(P.x - nx * 0.72, l - 0.15, P.z - nz * 0.72, 6.3, 0.16, 0.08, v, {}));
    // ceiling over the whole box
    // (box() has no bottom face: the ceiling is a quad facing down)
    {
      const at = (al, cr) => [P.x + dx * al + nx * cr, b + H, P.z + dz * al + nz * cr];
      s.setColor([0.84, 0.84, 0.82]).quad(at(-3.15, -WD - 0.2), at(3.15, -WD - 0.2), at(3.15, WD + 0.2), at(-3.15, WD + 0.2), [0, -1, 0]);
      s.setColor([0.84, 0.84, 0.82]).quad(at(-3.15, -WD - 0.2), at(-3.15, WD + 0.2), at(3.15, WD + 0.2), at(3.15, -WD - 0.2), [0, -1, 0]);
    }
    for (const w of [-1, 1]) {
      if (t.skip && t.skip[w]) continue;
      const E = P.x + nx * h * w, C = P.z + nz * h * w;
      e.box(E, l - 1.3, C, 6.3, b - (l - 1.3), c, v, {});
      s.setColor(15254330).box(E - nx * (c / 2 - 0.35) * w, b, C - nz * (c / 2 - 0.35) * w, 6.2, 0.02, 0.35, v, {});
      // ホームドア: panels with the line colour on top, a 2 m opening per 6 m
      const ex = E - nx * (c / 2 - 0.55) * w, ez = C - nz * (c / 2 - 0.55) * w;
      (s.setColor(14214370).box(ex, b, ez, 3.9, 1.22, 0.16, v, {}), o.setColor(col).box(ex, b + 1.22, ez, 3.9, 0.12, 0.2, v, {}));
      // tiled wall behind the platform, line-colour band, dark skirting
      const wx = P.x + nx * WD * w, wz = P.z + nz * WD * w;
      (s.setColor([0.9, 0.89, 0.85]).box(wx, b, wz, 6.3, H, 0.2, v, {}),
        o.setColor(col).box(wx - nx * 0.11 * w, b + 2.3, wz - nz * 0.11 * w, 6.3, 0.3, 0.04, v, {}),
        s.setColor([0.35, 0.35, 0.36]).box(wx - nx * 0.11 * w, b, wz - nz * 0.11 * w, 6.3, 0.25, 0.04, v, {}));
      // columns on the platform, lights under the ceiling
      Math.round(M) % 12 < 6 && i.setColor(13289414).box(E + nx * 0.3 * w, b, C + nz * 0.3 * w, 0.55, H, 0.55, v, {});
      r.push([E, b + H - 0.35, C, 0.95, 0.98, 1]);
    }
  }
  // 駅名標 on the walls (facing the track), 発車標 over each platform
  railPos(n, u, P);
  const nx = P.dz, nz = -P.dx;
  for (const w of [-1, 1]) {
    if (t.skip && t.skip[w]) continue;
    for (const d of [-30, 0, 30])
      a.push({ x: P.x + nx * (WD - 0.13) * w + P.dx * d, y: b + 1.6, z: P.z + nz * (WD - 0.13) * w + P.dz * d, w: 2.8, h: 0.9, nx: -nx * w, nz: -nz * w, station: [t.ja, t.en, code, n.color] });
    const k = n.st.indexOf(t);
    if (!n.loop && ((w > 0 && k === n.st.length - 1) || (w < 0 && k === 0))) continue;
    const dst = n.loop ? (w > 0 ? '\u5916\u56DE\u308A' : '\u5185\u56DE\u308A') : (w > 0 ? n.st[n.st.length - 1] : n.st[0]).ja + '\u65B9\u9762';
    a.push({ x: P.x + nx * h * w + P.dx * 12, y: b + 2.9, z: P.z + nz * h * w + P.dz * 12, w: 2.2, h: 0.55, nx: P.dx, nz: P.dz, both: 1, board: ['\u5404\u505C', dst, n.color] });
  }
}
// the moving tube around a subway train is hidden along the platforms
function v6SubAtStation(tr, p) {
  for (const st of tr.r.st) if (Math.abs(st.x - p.x) < 95 && Math.abs(st.z - p.z) < 95 && Math.hypot(st.x - p.x, st.z - p.z) < Math.max(tr.r.platHalf || 75, 75) * 0.8 + 10) return !0;
  return !1;
}
// ---------------------------------------------------------------------------------------------------------------
// 地下街: the station concourse (interior room 'station') is widened to 92 m; both wings are a shopping arcade with lit
// shop fronts (generic kinds of shop, one shared 1024 x 256 name atlas), ceiling light rows and hanging guide signs.
// No extra lights (a light-count change would recompile every material): the fronts glow.
// t = room group, e = lit Mt, i = glow Mt, a(mt, colour, x, y, z, w, h, d) = box helper of the room builder
// ---------------------------------------------------------------------------------------------------------------
var V6A = { tex: null };
function v6ArcadeTex() {
  if (V6A.tex) return V6A.tex;
  const c = document.createElement('canvas');
  ((c.width = 1024), (c.height = 256));
  const g = c.getContext('2d'), F = typeof ce == 'string' ? ce : 'sans-serif';
  const N = [
    ['\u30AB\u30D5\u30A7', '#3b2a20', '#f3e6cf'], ['\u30D9\u30FC\u30AB\u30EA\u30FC', '#f4ead8', '#8a4b1f'], ['\u66F8\u5E97', '#1f3d6b', '#ffffff'], ['\u30C9\u30E9\u30C3\u30B0\u30B9\u30C8\u30A2', '#ffffff', '#1d6fd1'],
    ['\u30E9\u30FC\u30E1\u30F3', '#b5121b', '#fff6e0'], ['\u5BFF\u53F8', '#f2eee3', '#1a1a1a'], ['\u6D0B\u83D3\u5B50', '#f7d9e3', '#7a2340'], ['\u82B1', '#e9f3e4', '#2f6b2a'],
    ['\u9774', '#222222', '#f0f0f0'], ['\u30E1\u30AC\u30CD', '#ffffff', '#222222'], ['\u96D1\u8CA8', '#f1c84b', '#2a2a2a'], ['\u30B3\u30F3\u30D3\u30CB', '#ffffff', '#1a8f4a'],
    ['\u51FA\u53E3 A1\u30FBA2 \u2192', '#1d2b5a', '#ffd23f'], ['\u2190 \u51FA\u53E3 B1\u30FBB2', '#1d2b5a', '#ffd23f'], ['\u306E\u308A\u3070 \u2192', '#1d2b5a', '#ffffff'], ['\u2190 \u306E\u308A\u3070', '#1d2b5a', '#ffffff'],
  ];
  N.forEach(([s, bg, fg], k) => {
    const x = (k % 4) * 256, y = Math.floor(k / 4) * 64;
    ((g.fillStyle = bg), g.fillRect(x, y, 256, 64), (g.fillStyle = fg), (g.textAlign = 'center'), (g.textBaseline = 'middle'));
    let m = 40;
    for (g.font = `900 ${m}px ${F}`; g.measureText(s).width > 236 && m > 14; ) ((m -= 2), (g.font = `900 ${m}px ${F}`));
    g.fillText(s, x + 128, y + 34);
  });
  const t = new THREE.CanvasTexture(c);
  ((t.colorSpace = THREE.SRGBColorSpace), (t.anisotropy = 4), (V6A.tex = t));
  return t;
}
function v6Arcade(t, e, i, a) {
  const G = [], U = [], I = [];
  // sign quad k of the atlas at (x, y, z), w x h, facing +z (f = 1) or -z (f = -1)
  const sign = (k, x, y, z, w, h, f) => {
    const u0 = (k % 4) / 4, u1 = u0 + 0.25, v1 = 1 - Math.floor(k / 4) / 4, v0 = v1 - 0.25, n = G.length / 3;
    const xl = x - (w / 2) * f, xr = x + (w / 2) * f;
    G.push(xl, y, z, xr, y, z, xr, y + h, z, xl, y + h, z);
    U.push(u0, v0, u1, v0, u1, v1, u0, v1);
    I.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (const sd of [-1, 1]) {
    // light rows and floor guide line along the wing
    for (let x = 18; x <= 44; x += 3.4) a(i, 16777215, sd * x, 4.45, 0, 0.4, 0.04, 18);
    a(e, 15255594, sd * 31, 0.004, 0, 28, 0.01, 0.3);
    for (const wz of [-1, 1])
      for (let k = 0; k < 5; k++) {
        const x = sd * (20.5 + k * 5.3), z = wz * 11.45, kind = (k * 3 + (sd > 0 ? 1 : 0) + (wz > 0 ? 5 : 0)) % 12, f = -wz;
        // front: frame, glowing window, door, sign band
        a(e, 3816510, x, 0, z, 5, 3.4, 0.12);
        a(i, [16769984, 16772829, 15132390, 16775408][k % 4], x - 0.6, 0.3, z - wz * 0.07, 3.2, 2.4, 0.04);
        a(e, 2763306, x + 1.8, 0, z - wz * 0.07, 1.1, 2.4, 0.05);
        sign(kind, x, 2.75, z - wz * 0.13, 4.4, 0.62, f);
      }
    // hanging guide signs: exits towards the ends, platforms towards the gates
    for (const f of [-1, 1]) {
      sign(sd > 0 ? 12 : 13, sd * 30, 3.4, f * 0.05, 3.2, 0.5, f);
      sign(sd > 0 ? 15 : 14, sd * 22, 3.4, f * 0.05, 3.2, 0.5, f);
    }
    a(e, 2764083, sd * 30, 3.92, 0, 3.4, 0.1, 0.12);
    a(e, 2764083, sd * 22, 3.92, 0, 3.4, 0.1, 0.12);
  }
  const g = new THREE.BufferGeometry();
  (g.setAttribute('position', new THREE.Float32BufferAttribute(G, 3)), g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)), g.setIndex(I));
  t.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: v6ArcadeTex(), toneMapped: !1, side: THREE.DoubleSide })));
}
