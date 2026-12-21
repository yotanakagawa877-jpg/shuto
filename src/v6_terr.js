// ---------------------------------------------------------------------------------------------------------------
// v6.0 terrain (坂・傾斜): real ground heights (GSI 10 m DEM, tools/v6/terrain.py -> data/h/PX_PZ.bin, 20 m grid).
// The simulation stays flat: every world vertex is lifted in the vertex shader by the height field (all built-in
// materials through the project_vertex / worldpos_vertex chunks), so roads, buildings, cars, people and trains move
// together and the game logic (collisions, AI, routes, the start-up replay) is unchanged.
//  - height texture: 512 x 512 RGBA16F, 20 m per texel, toroidal around the player (8 x 8 blocks of 64 texels,
//    refreshed a block at a time): R = surface height, G = water surface (no bridge burn), B/A = dH/dx, dH/dz (normals)
//  - buildings (Mt with aB): the roof follows the height at the building centre (aAn), the base sinks into the slope
//  - long flat triangles are cut to <= 14 m in Mt.build() so roads and ground follow the slopes
//  - CPU: terrH(x, z) / terrW(x, z) for the camera, the sun, boats and the uphill / downhill pull on vehicles
// ---------------------------------------------------------------------------------------------------------------
var TERR = {
  S: 20, GX0: -44800, GZ0: -51200, PN: 320, N: 512, B: 64,
  packs: new Map(), want: new Set(), fetching: new Map(), blk: new Array(64).fill(null), on: !0, tex: null, ok: !1,
  U: {
    uTerrT: { value: null }, uTerrW: { value: new THREE.Vector4(0, 0, 0, 0) },
    // coarse whole-map field (160 m) beyond the fine window: uTerrC = origin x, z, 1 / width, 1 / depth (m)
    uTerrC2: { value: null }, uTerrC: { value: new THREE.Vector4(0, 0, 0, 0) },
    // fine window centre x, z; fine up to K.z, coarse from K.w (Chebyshev distance)
    uTerrK: { value: new THREE.Vector4(0, 0, 1e9, 2e9) },
    // x = (far plane + margin)^2
    uTerrK2: { value: new THREE.Vector4(1e12, 0, 0, 0) },
  },
};
// settings: 地形（坂） ON / OFF (game.js reads the settings before this file runs)
TERR.on = typeof ge == 'undefined' || ge.terrain !== !1;
// safety net: when the previous start died while loading / in its first frames with the terrain on, start this time
// without it (once per failed start) and say so; the setting can be switched back in the menu
try {
  const prev = typeof V6 == 'function' ? V6() : null, seen = localStorage.getItem('shuto.terrAuto');
  if (TERR.on && prev && prev.terr && !prev.clean && String(prev.start) !== seen && !(prev.hb && prev.hb.length > 3)) {
    localStorage.setItem('shuto.terrAuto', String(prev.start));
    ((ge.terrain = !1), Qi.set(gr, ge), (TERR.on = !1), (TERR.autoOff = 1));
    const t = setInterval(() => G.started && (clearInterval(t), setTimeout(() => toast('\u524D\u56DE\u306E\u8D77\u52D5\u304C\u9014\u4E2D\u3067\u6B62\u307E\u3063\u305F\u305F\u3081\u3001\u5730\u5F62\uFF08\u5742\uFF09\u3092OFF\u306B\u3057\u307E\u3057\u305F\u3002\u30E1\u30CB\u30E5\u30FC\u3067ON\u306B\u623B\u305B\u307E\u3059'), 2500)), 500);
  }
  typeof zn == 'object' && ((zn.terr = TERR.on), H1());
} catch (e) {}
TERR.on || (TERR.U.uTerrK2.value.x = -1);
// ---- shader chunks (patched once at load time, before any material compiles)
THREE.ShaderChunk.terr_pars = `
#ifndef NO_TERR
uniform sampler2D uTerrT,uTerrC2;uniform vec4 uTerrW,uTerrC,uTerrK,uTerrK2;float tDY=0.0;vec4 tSmp=vec4(0.0);bool tHave=false;
attribute float aPre;   // 1 = heights already baked into the geometry (streamed chunks)
#ifdef TERR_ANC
attribute vec2 aAn;
#endif
vec4 terrS(vec2 p){
 vec2 d=abs(p-uTerrK.xy);float m=max(d.x,d.y);
 if(m<=uTerrK.z)return texture(uTerrT,(p-uTerrW.xy)*uTerrW.z);
 vec4 c=texture(uTerrC2,(p-uTerrC.xy)*uTerrC.zw);
 if(m>=uTerrK.w)return c;
 return mix(texture(uTerrT,(p-uTerrW.xy)*uTerrW.z),c,smoothstep(uTerrK.z,uTerrK.w,m));
}
float terrDY(vec3 wp,float ly){
 if(aPre>0.5)return 0.0;
 // beyond the far plane nothing is drawn: skip the lookup (the global prop meshes span the whole map)
 vec2 tc=wp.xz-cameraPosition.xz;if(dot(tc,tc)>uTerrK2.x)return 0.0;
#if defined(TERR_ANC)
 if(aAn.x==0.0&&aAn.y==0.0)return terrS(wp.xz).x*uTerrW.w;   // geometry without anchors
 float ha=terrS(aAn).x;
 if(ly>0.05)return ha*uTerrW.w;
 return (min(terrS(wp.xz).x,ha)-0.8)*uTerrW.w;
#elif defined(TERR_WATER)
 return terrS(wp.xz).y*uTerrW.w;
#else
 return (tHave?tSmp.x:terrS(wp.xz).x)*uTerrW.w;
#endif
}
#endif
`;
THREE.ShaderChunk.logdepthbuf_pars_vertex = THREE.ShaderChunk.logdepthbuf_pars_vertex + '\n#include <terr_pars>\n';
THREE.ShaderChunk.project_vertex = `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
#ifndef NO_TERR
	// world x, z for the height lookup; the lift is added along the view-space image of world up
	vec2 tXZ = vec2( dot( vec4( modelMatrix[0][0], modelMatrix[1][0], modelMatrix[2][0], modelMatrix[3][0] ), mvPosition ), dot( vec4( modelMatrix[0][2], modelMatrix[1][2], modelMatrix[2][2], modelMatrix[3][2] ), mvPosition ) );
	tDY = terrDY( vec3( tXZ.x, 0.0, tXZ.y ), transformed.y );
	mvPosition = modelViewMatrix * mvPosition;
	mvPosition.xyz += tDY * viewMatrix[1].xyz;
#else
	mvPosition = modelViewMatrix * mvPosition;
#endif
gl_Position = projectionMatrix * mvPosition;
`;
THREE.ShaderChunk.worldpos_vertex = THREE.ShaderChunk.worldpos_vertex.replace(
  /worldPosition = modelMatrix \* worldPosition;/,
  `worldPosition = modelMatrix * worldPosition;
	#ifndef NO_TERR
	worldPosition.y += tDY;
	#endif`,
);
// sky boxes / environment maps are never lifted
for (const k of ['backgroundCube', 'cube', 'equirect', 'background']) THREE.ShaderLib[k] && (THREE.ShaderLib[k].vertexShader = '#define NO_TERR\n' + THREE.ShaderLib[k].vertexShader);
// slopes shade as slopes: n' = (nx - Hx ny, ny, nz - Hz ny) in world space (not for anchored roofs / water)
THREE.ShaderChunk.defaultnormal_vertex =
  THREE.ShaderChunk.defaultnormal_vertex +
  `
#if !defined(NO_TERR) && !defined(TERR_ANC) && !defined(TERR_WATER) && !defined(TERR_NONORM)
if ( aPre < 0.5 ) {
	vec4 tWp = vec4( position, 1.0 );
	#ifdef USE_INSTANCING
	tWp = instanceMatrix * tWp;
	#endif
	tWp = modelMatrix * tWp;
	vec2 tC = tWp.xz - cameraPosition.xz;
	if ( dot( tC, tC ) < uTerrK2.x ) {
	tSmp = terrS( tWp.xz ); tHave = true;
	vec4 tS = tSmp * uTerrW.w;
	// n' = n - ny (Hx X + Hz Z), all in view space (X, Y, Z = images of the world axes)
	float tNy = dot( transformedNormal, viewMatrix[1].xyz );
	transformedNormal -= tNy * ( tS.z * viewMatrix[0].xyz + tS.w * viewMatrix[2].xyz );
	}
}
#endif
`;
// every material gets the shared terrain uniforms; the user's own onBeforeCompile still runs (and keys the program cache)
{
  const MP = THREE.Material.prototype;
  Object.defineProperty(MP, 'onBeforeCompile', {
    configurable: !0,
    get() {
      return (
        this._terrObc ||
        (this._terrObc = (sh, r) => {
          if (sh.uniforms) for (const k in TERR.U) sh.uniforms[k] = TERR.U[k];
          this._userObc && this._userObc(sh, r);
        })
      );
    },
    set(f) {
      this._userObc = f;
    },
  });
  MP.customProgramCacheKey = function () {
    return this._userObc ? this._userObc.toString() : '';
  };
}
function terrMatDefine(m, k) {
  m && ((m.defines = Object.assign(m.defines || {}, { [k]: '' })), (m.needsUpdate = !0));
}
// ---- data: one pack = 321 x 321 heights (dm, deltas along rows) + water overrides under burned bridges
function terrPackName(px, pz) {
  return px + '_' + pz;
}
function terrDecode(buf) {
  const dv = new DataView(buf), n = TERR.PN + 1;
  const px = dv.getInt16(4, !0), pz = dv.getInt16(6, !0), nw = dv.getUint32(8, !0);
  // heights kept as int16 decimetres (half the memory of floats)
  const h = new Int16Array(n * n);
  let o = 12;
  for (let j = 0; j < n; j++) {
    let v = 0;
    for (let i = 0; i < n; i++, o += 2) ((v += dv.getInt16(o, !0)), (h[j * n + i] = v));
  }
  // SHH2: water surface as (water - ground) per sample
  const w = new Int16Array(n * n);
  for (let k = 0; k < n * n; k++, o += 2) w[k] = h[k] + dv.getInt16(o, !0);
  return { px, pz, h, w };
}
function terrFetch(px, pz) {
  const nm = terrPackName(px, pz);
  if (TERR.packs.has(nm)) return Promise.resolve(TERR.packs.get(nm));
  if (TERR.fetching.has(nm)) return TERR.fetching.get(nm);
  if (!TS.have || !TS.have.has(nm)) return (TERR.packs.set(nm, null), Promise.resolve(null));
  const p = Cv((TS.base || 'data/') + 'h/' + nm + '.txt')
    .then((buf) => {
      const d = terrDecode(buf);
      TERR.packs.set(nm, d);
      // blocks written before this pack arrived are rewritten
      for (let k = 0; k < 64; k++) TERR.blk[k] && TERR.blk[k].miss && (TERR.blk[k] = null);
      return d;
    })
    .catch(() => (TERR.packs.set(nm, null), null))
    .finally(() => TERR.fetching.delete(nm));
  return (TERR.fetching.set(nm, p), p);
}
// height at global grid index (i, j); undefined while its pack is not loaded
function terrAt(i, j, w) {
  const PN = TERR.PN;
  let a = Math.floor(i / PN), b = Math.floor(j / PN), li = i - a * PN, lj = j - b * PN;
  const d = TERR.packs.get(terrPackName(a - 7, b - 8));
  if (d === void 0) return;
  if (!d) return 0;
  return (w ? d.w : d.h)[lj * (PN + 1) + li] / 10;
}
function terrSample(x, z, w) {
  if (!TERR.ok) return 0;
  const fi = (x - TERR.GX0) / TERR.S, fj = (z - TERR.GZ0) / TERR.S, i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
  const a = terrAt(i, j, w), b = terrAt(i + 1, j, w), c = terrAt(i, j + 1, w), d = terrAt(i + 1, j + 1, w);
  if (a === void 0 || b === void 0 || c === void 0 || d === void 0) return TERR.last || 0;
  return (TERR.last = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v);
}
// undefined when the packs are not loaded (no fallback value)
function terrHq(x, z) {
  const fi = (x - TERR.GX0) / TERR.S, fj = (z - TERR.GZ0) / TERR.S, i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
  const a = terrAt(i, j, !1), b = terrAt(i + 1, j, !1), c = terrAt(i, j + 1, !1), d = terrAt(i + 1, j + 1, !1);
  if (a === void 0 || b === void 0 || c === void 0 || d === void 0) return;
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
function terrH(x, z) {
  return terrSample(x, z, !1);
}
function terrW(x, z) {
  return terrSample(x, z, !0);
}
// slope along a heading (rise per metre)
function terrSlope(x, z, sx, sz) {
  return (terrH(x + sx * 4, z + sz * 4) - terrH(x - sx * 4, z - sz * 4)) / 8;
}
// ---- GPU texture (toroidal window)
var _terrBlk = null, _terrBuf = null, _terrH = null;
function terrInitTex() {
  const N = TERR.N;
  const t = new THREE.DataTexture(new Uint16Array(N * N * 4), N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  ((t.wrapS = t.wrapT = THREE.RepeatWrapping), (t.magFilter = t.minFilter = THREE.LinearFilter), (t.generateMipmaps = !1), (t.needsUpdate = !0));
  ((TERR.tex = t), (TERR.U.uTerrT.value = t));
  TERR.U.uTerrW.value.set(TERR.GX0 - TERR.S / 2, TERR.GZ0 - TERR.S / 2, 1 / (TERR.S * N), 1);
  const B = TERR.B;
  _terrBlk = new THREE.DataTexture(new Uint16Array(B * B * 4), B, B, THREE.RGBAFormat, THREE.HalfFloatType);
  _terrBuf = new Float32Array((B + 2) * (B + 2) * 2);
  _terrH = THREE.DataUtils.toHalfFloat;
}
// write global block (gi, gj) (128 x 128 grid samples) into its texture slot
var _terrV2 = null;
function terrWriteBlock(gi, gj) {
  const B = TERR.B, B2 = B + 2, buf = _terrBuf, out = _terrBlk.image.data, i0 = gi * B, j0 = gj * B, H = _terrH;
  let miss = !1;
  for (let j = -1; j <= B; j++)
    for (let i = -1; i <= B; i++) {
      let h = terrAt(i0 + i, j0 + j, !1), w = terrAt(i0 + i, j0 + j, !0);
      h === void 0 && ((miss = !0), (h = w = 0));
      // v6.3: keep the water plane well below open road cuts (it would show at the bottom of the cut)
      TUN.wk && TUN.wk.size && TUN.wk.has((i0 + i) * 8192 + j0 + j) && (w = h - 30);
      // v6.6: the water never stands above the ground (roads dipping to a small river showed a wall of water)
      w = Math.min(w, h - 0.7);
      // v6.7: inland (no water within 12 m in the land mask) the water plane goes 4 m down, so a hole in the ground
      // (open cuts, ramps going down, gaps between ground cells) never shows a sheet of water
      {
        const x = TERR.GX0 + (i0 + i) * TERR.S, z = TERR.GZ0 + (j0 + j) * TERR.S, wt = (q) => q === M_WATER || q === M_MOAT;
        wt(maskQ(x, z)) || wt(maskQ(x + 12, z)) || wt(maskQ(x - 12, z)) || wt(maskQ(x, z + 12)) || wt(maskQ(x, z - 12)) || (w = Math.min(w, h - 4));
      }
      const k = ((j + 1) * B2 + i + 1) * 2;
      ((buf[k] = h), (buf[k + 1] = w));
    }
  const inv = 1 / (2 * TERR.S);
  for (let j = 0; j < B; j++)
    for (let i = 0; i < B; i++) {
      const k = ((j + 1) * B2 + i + 1) * 2, o = (j * B + i) * 4;
      out[o] = H(buf[k]);
      out[o + 1] = H(buf[k + 1]);
      out[o + 2] = H((buf[k + 2] - buf[k - 2]) * inv);
      out[o + 3] = H((buf[k + B2 * 2] - buf[k - B2 * 2]) * inv);
    }
  const si = ((gi % 8) + 8) % 8, sj = ((gj % 8) + 8) % 8;
  // raw upload: three's texture-binding cache can be out of step after post-processing / render-target passes, and its
  // copyTextureToTexture then writes into whatever texture is really bound (INVALID_OPERATION, the block is lost)
  const r = R.renderer, gl = r.getContext();
  let p = r.properties.get(TERR.tex);
  p.__webglTexture || (r.initTexture(TERR.tex), (p = r.properties.get(TERR.tex)), (TERR.tex.image.data = null));
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, p.__webglTexture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !1);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !1);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
  gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
  gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, si * B, sj * B, B, B, gl.RGBA, gl.HALF_FLOAT, out);
  r.state.reset();
  TERR.blk[sj * 8 + si] = { gi, gj, miss };
}
// keep the 8 x 8 blocks around (x, z) in the texture; budget = blocks written this call
function terrTick(x, z, budget = 2) {
  if (!TERR.on || !R.renderer) return;
  TERR.tex || terrInitTex();
  // a teleport in progress: keep working for the destination, not for where the player still stands
  const F = TERR.focus;
  F && (performance.now() < F.until ? ((x = F.x), (z = F.z)) : (TERR.focus = null));
  const B = TERR.B, ci = Math.floor((x - TERR.GX0) / TERR.S / B), cj = Math.floor((z - TERR.GZ0) / TERR.S / B);
  // packs for the window (+ one block of margin) and the ones to let go
  const PN = TERR.PN, need = new Set();
  for (let a = Math.floor(((ci - 4) * B - 1) / PN); a <= Math.floor(((ci + 4) * B + 1) / PN); a++)
    for (let b = Math.floor(((cj - 4) * B - 1) / PN); b <= Math.floor(((cj + 4) * B + 1) / PN); b++) {
      const nm = terrPackName(a - 7, b - 8);
      (need.add(nm), TERR.packs.has(nm) || terrFetch(a - 7, b - 8));
      const d = TERR.packs.get(nm);
      d && (d.used = performance.now());
    }
  // let go of packs unused for 20 s once more than 36 are held
  if ((TERR.ticks = (TERR.ticks || 0) + 1) % 120 === 0 && TERR.packs.size > 16) {
    const now = performance.now();
    for (const [k, d] of TERR.packs) need.has(k) || (d && now - (d.used || 0) < 1.5e4) || TERR.packs.delete(k);
  }
  // blocks: nearest first
  const todo = [];
  for (let dj = -4; dj < 4; dj++)
    for (let di = -4; di < 4; di++) {
      const gi = ci + di, gj = cj + dj, si = ((gi % 8) + 8) % 8, sj = ((gj % 8) + 8) % 8, s = TERR.blk[sj * 8 + si];
      (!s || s.gi !== gi || s.gj !== gj) && todo.push([Math.abs(di + 0.5) + Math.abs(dj + 0.5), gi, gj]);
    }
  todo.sort((a, b) => a[0] - b[0]);
  // fine data is trusted to 3.3 km from the window centre (the outer ring may still be filling), coarse from 4.4 km
  TERR.U.uTerrK.value.set(TERR.GX0 + ci * B * TERR.S, TERR.GZ0 + cj * B * TERR.S, TERR.U.uTerrC2.value ? 3300 : 1e9, TERR.U.uTerrC2.value ? 4400 : 2e9);
  for (let k = 0; k < todo.length && k < budget; k++) terrWriteBlock(todo[k][1], todo[k][2]);
  TERR.ok = !0;
}
// coarse whole-map field (data/h/coarse.txt): ground + water, gradients for the normals
async function terrCoarse() {
  if (TERR.coarse) return;
  TERR.coarse = 1;
  try {
    const buf = await Cv((TS.base || 'data/') + 'h/coarse.txt'), dv = new DataView(buf), nx = dv.getUint16(0, !0), nz = dv.getUint16(2, !0), K = 160;
    const n = nx * nz, h = new Float32Array(n), w = new Float32Array(n);
    for (let k = 0; k < n; k++) ((h[k] = dv.getInt16(4 + k * 2, !0) / 10), (w[k] = dv.getInt16(4 + n * 2 + k * 2, !0) / 10));
    const d = new Uint16Array(n * 4), H = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i, o = k * 4;
        ((d[o] = H(h[k])), (d[o + 1] = H(w[k])));
        d[o + 2] = H((h[j * nx + Math.min(nx - 1, i + 1)] - h[j * nx + Math.max(0, i - 1)]) / (2 * K));
        d[o + 3] = H((h[Math.min(nz - 1, j + 1) * nx + i] - h[Math.max(0, j - 1) * nx + i]) / (2 * K));
      }
    const t = new THREE.DataTexture(d, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType);
    ((t.magFilter = t.minFilter = THREE.LinearFilter), (t.generateMipmaps = !1), (t.needsUpdate = !0));
    TERR.U.uTerrC2.value = t;
    TERR.U.uTerrC.value.set(TERR.GX0 - K / 2, TERR.GZ0 - K / 2, 1 / (nx * K), 1 / (nz * K));
  } catch (e) {
    TERR.coarse = 0;
  }
}
// loading screen / teleports: fetch the packs and fill the whole window before the next frame
async function terrPrefetch(x, z) {
  if (!TERR.on || !R.renderer) return;
  TERR.tex || terrInitTex();
  await terrCoarse();
  TERR.ok = !0;
  TERR.focus = { x, z, until: performance.now() + 4000 };
  terrTick(x, z, 0);
  await Promise.all([...TERR.fetching.values()]);
  terrTick(x, z, 64);
}
// ---- render hook: the camera and the sun are lifted like a vertex at the player; boats under burned bridges drop back
var _terrSave = [];
function terrPreRender() {
  if (!TERR.on || !TERR.ok) return;
  // v6.5: inside a room (station concourse / 地下街, shops ...) nothing is lifted: the room, the people and the camera
  // all stay at the room's own height (the room used to rise with the ground above it while the camera did not)
  TERR.U.uTerrW.value.w = player_P.interior ? 0 : 1;
  if (player_P.interior) return;
  const c = R.camera, f = typeof oc == 'function' ? oc() : [c.position.x, c.position.z];
  const hf = terrH(f[0], f[1]) + (player_P.mode === 'foot' && !player_P.interior ? terrRoofDY(player_P.x, player_P.z, player_P.y) : 0), hc = terrH(c.position.x, c.position.z);
  TERR.cam = [c.position.x, c.position.y, c.position.z];
  TERR.U.uTerrK2.value.x = (c.far * 1.05 + 200) ** 2;
  let y = c.position.y + hf;
  // the camera never ends up inside a hill behind the player (in a tunnel it is meant to be below the ground)
  const lift = TERR.cam[1] < -0.5 ? 0 : hc + 0.7 - y;
  lift > 0 && (y += lift);
  c.position.y = y;
  if (lift > 0) {
    // keep looking at the player when lifted
    const q = c.quaternion.clone();
    TERR.camQ = q;
    const fy = (player_P.mode === 'foot' ? player_P.y + 1.5 : (player_P.car && player_P.car.y) || player_P.y || 0) + hf;
    c.lookAt(f[0], fy, f[1]);
  } else TERR.camQ = null;
  c.updateMatrixWorld();
  _terrSave.length = 0;
  for (const b of G.boats || []) {
    if (!b.m) continue;
    const d = terrW(b.x, b.z) - terrH(b.x, b.z);
    if (d < -0.05) (_terrSave.push(b.m, b.m.position.y), (b.m.position.y += d), b.m.updateMatrixWorld());
  }
}
function terrPostRender() {
  if (!TERR.cam) return;
  const c = R.camera;
  c.position.set(TERR.cam[0], TERR.cam[1], TERR.cam[2]);
  TERR.camQ && c.quaternion.copy(TERR.camQ);
  TERR.cam = null;
  for (let k = 0; k < _terrSave.length; k += 2) ((_terrSave[k].position.y = _terrSave[k + 1]), _terrSave[k].updateMatrixWorld());
  _terrSave.length = 0;
}
// test hook: the GPU field at a few points (reads the height texture back through a 1-pixel-high float target)
function terrProbe(pts) {
  const n = pts.length, rt = new THREE.WebGLRenderTarget(n, 1, { type: THREE.FloatType });
  const g = new THREE.BufferGeometry(), P = [], I = [];
  pts.forEach(([x, z], i) => (P.push(x, 0, z), I.push(i)));
  (g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)), g.setAttribute('aI', new THREE.Float32BufferAttribute(I, 1)));
  const m = new THREE.ShaderMaterial({
    uniforms: { uN: { value: n } },
    vertexShader: `#include <terr_pars>
attribute float aI;uniform float uN;varying vec4 vS;void main(){vS=terrS(position.xz);gl_Position=vec4((aI+0.5)/uN*2.0-1.0,0.0,0.0,1.0);gl_PointSize=1.0;}`,
    fragmentShader: 'varying vec4 vS;void main(){gl_FragColor=vS;}',
  });
  const pt = new THREE.Points(g, m), sc = new THREE.Scene();
  (pt.frustumCulled = !1), sc.add(pt);
  const r = R.renderer, old = r.getRenderTarget(), buf = new Float32Array(n * 4);
  (r.setRenderTarget(rt), r.render(sc, R.camera), r.readRenderTargetPixels(rt, 0, 0, n, 1, buf), r.setRenderTarget(old));
  (rt.dispose(), g.dispose(), m.dispose());
  return pts.map((p, i) => [+buf[i * 4].toFixed(2), +buf[i * 4 + 1].toFixed(2), +terrH(p[0], p[1]).toFixed(2), +terrW(p[0], p[1]).toFixed(2)]);
}
// standing on a roof: roofs follow the height at the building centre, the player / a helicopter at its own point ->
// the difference, so they stand on the roof they are on
var _terrRB = [];
function terrRoofDY(x, z, y) {
  if (!TERR.ok || y < 2.5 || y > 400) return 0;
  _terrRB.length = 0;
  buildingsNear(x, z, 40, _terrRB);
  for (const id of _terrRB) {
    const k = id * 9;
    if (Math.abs(W.bld[k + 6] - y) < 2.5 && bInside(id, x, z)) return terrH(W.bld[k], W.bld[k + 1]) - terrH(x, z);
  }
  return 0;
}
var _terrDA = null;
function terrDepthAnc() {
  return _terrDA || ((_terrDA = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })), terrMatDefine(_terrDA, 'TERR_ANC'), _terrDA);
}
// props (trees, lamps, signs, lights) only move up with the ground: their normals are not tilted by the slope
function terrPropMats() {
  for (const k of ['paint', 'leaf', 'metal', 'glow']) R.M[k] && terrMatDefine(R.M[k], 'TERR_NONORM');
}
