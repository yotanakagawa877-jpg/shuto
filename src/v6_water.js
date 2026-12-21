// ---------------------------------------------------------------------------------------------------------------
// v6.4 water: the same plane and material, a different look in the fragment shader only (no extra geometry / textures)
//  - waves: the existing 256 px wave normal map sampled three times (37 m, 13.7 m rotated, 5.3 m) moving in different
//    directions, faded with distance (no tiling grid, no shimmer far away)
//  - sky reflection: Fresnel mix towards the horizon colour (the fog colour), strong at grazing angles, dark below
//  - shore: where the height field turns from water to land (the 20 m terrain texture, land = surface 3 m above the
//    water), a broken band of lapping foam and lighter, greener shallow water
// ---------------------------------------------------------------------------------------------------------------
var W6 = { uWT: { value: 0 }, uWSky: { value: new THREE.Color(0.7, 0.78, 0.85) }, uWLit: { value: 1 } };
function v6WaterMat(m) {
  m.onBeforeCompile = (sh) => {
    for (const k in W6) sh.uniforms[k] = W6[k];
    // vWl: surface - water height; the plane is kept 3 m under the land, but open cuts and tunnel approaches go lower
    // than that, so water over land is cut away (it hung as a sheet across sunken roads)
    sh.vertexShader = 'varying vec2 vWxz;varying float vWl;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWxz = (modelMatrix * vec4(transformed, 1.0)).xz;\nvWl = 0.0;\n#ifndef NO_TERR\n{ vec4 q = terrS(vWxz); vWl = q.x - q.y; }\n#endif');
    sh.fragmentShader =
      'varying vec2 vWxz;varying float vWl;\nuniform float uWT, uWLit;uniform vec3 uWSky;\n#ifndef NO_TERR\nuniform sampler2D uTerrT;uniform vec4 uTerrW,uTerrK;\n#endif\n' +
      sh.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `
float wD = length(vViewPosition);
float wLand = vWl;
float wF = 1.0 / (1.0 + wD * 0.006);
vec2 wP = vWxz;
vec2 wQ = mat2(0.8, -0.6, 0.6, 0.8) * wP;
vec2 s1 = texture2D(normalMap, wP / 37.0 + uWT * vec2(0.011, 0.007)).xy * 2.0 - 1.0;
vec2 s2 = texture2D(normalMap, wQ / 13.7 - uWT * vec2(0.006, 0.019)).xy * 2.0 - 1.0;
vec2 s3 = texture2D(normalMap, wP.yx / 5.3 + uWT * vec2(0.031, -0.024)).xy * 2.0 - 1.0;
// large slow swell: changes the strength of the small waves across the surface (no two places look the same)
float wSw = texture2D(normalMap, wP / 233.0 + uWT * 0.0013).x;
vec2 wS = (s1 * 0.55 + s2 * (0.35 + 0.3 * wSw) + s3 * 0.16 * wF) * wF * 0.36;
vec3 wN = normalize(vec3(-wS.x, 1.0, -wS.y));
normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
float wShore = 0.0, wBank = 0.0;
#ifndef NO_TERR
vec2 wDd = abs(wP - uTerrK.xy);
if (uTerrW.w > 0.0 && max(wDd.x, wDd.y) < uTerrK.z && wD < 900.0) {
  vec4 wT = texture2D(uTerrT, (wP - uTerrW.xy) * uTerrW.z);
  wLand = wT.x - wT.y;
  wShore = clamp((wT.x - wT.y - 0.95) * 0.5, 0.0, 1.0) * (1.0 - smoothstep(600.0, 900.0, wD));
  // foam only at a real bank (land within a texel or two): not over wide shallow reclaimed areas
  if (wShore > 0.02) {
    vec4 wTx = texture2D(uTerrT, (wP + vec2(12.0, 0.0) - uTerrW.xy) * uTerrW.z), wTz = texture2D(uTerrT, (wP + vec2(0.0, 12.0) - uTerrW.xy) * uTerrW.z);
    vec2 wG = vec2(wTx.x - wTx.y, wTz.x - wTz.y) - (wT.x - wT.y);
    wBank = smoothstep(0.35, 0.8, length(wG));
  }
}
#endif
if (wLand > 1.8) discard;
`,
        )
        // the built-in environment reflection made rivers milky at low angles: most of the sky now comes from the mix below
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\nradiance *= 0.3;\n#endif')
        .replace(
          '#include <opaque_fragment>',
          `
{
  float wNv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  float wFr = 0.02 + 0.98 * pow(1.0 - wNv, 5.0);
  // shallow water near the bank: a little lighter and greener
  outgoingLight *= mix(vec3(1.0), vec3(1.08, 1.2, 1.06), smoothstep(0.02, 0.3, wShore));
  outgoingLight = mix(outgoingLight, uWSky * (0.5 + 0.15 * wSw), clamp(wFr * 0.6, 0.0, 0.32));
  // lapping foam: a broken band along the bank that comes and goes
  float wN1 = texture2D(normalMap, wP / 7.1 + uWT * vec2(0.02, 0.013)).x;
  float wLap = 0.5 + 0.5 * sin(uWT * 1.4 - wShore * 14.0 + wN1 * 4.0);
  float wFoam = wBank * smoothstep(0.12, 0.34, wShore + (wN1 - 0.5) * 0.2) * (0.25 + 0.5 * wLap) * smoothstep(0.42, 0.7, wN1 + 0.25 * wLap);
  outgoingLight = mix(outgoingLight, vec3(0.86, 0.9, 0.92) * uWLit, clamp(wFoam, 0.0, 0.75));
}
#include <opaque_fragment>`,
        );
  };
  m.needsUpdate = !0;
}
// per frame (Wz): time, horizon colour, light level
function v6WaterTick() {
  W6.uWT.value = G.t % 3600;
  R.scene.fog && W6.uWSky.value.copy(R.scene.fog.color);
  W6.uWLit.value = 1 - 0.82 * (R.night || 0);
}
