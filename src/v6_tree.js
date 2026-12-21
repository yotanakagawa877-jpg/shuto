// ---------------------------------------------------------------------------------------------------------------
// v6.4 trees: species and seasons (real date; localStorage 'shuto.season' = 'M-D' overrides it for tests)
//  street / park trees without a fixed colour become イチョウ (narrow, tall), ケヤキ (wide vase), サクラ (wide, low) or
//  evergreens (クスノキ・シイ etc., the old look). Deciduous trees follow the calendar of Tokyo:
//   サクラ  pink 3/24-4/8, green, red-orange 10/20-11/30, bare 12/1-3/23
//   イチョウ yellow 11/5-12/12, bare 12/13-3/31 (fresh green in April)
//   ケヤキ  orange-brown 11/1-12/5, bare 12/6-4/4
//  bare trees get a few branches and a thin grey-brown twig crown instead of leaves
// ---------------------------------------------------------------------------------------------------------------
var V6T = (() => {
  let d = new Date(), m = d.getMonth() + 1, dd = d.getDate();
  try {
    const o = localStorage.getItem('shuto.season');
    o && /^\d+-\d+$/.test(o) && ([m, dd] = o.split('-').map(Number));
  } catch (e) {}
  return { md: m * 100 + dd };
})();
const _v6in = (a, b) => (a <= b ? V6T.md >= a && V6T.md <= b : V6T.md >= a || V6T.md <= b);
// season colour (hex) or 0 for bare; null = keep the evergreen colour
function v6TreeSeason(sp) {
  if (sp === 1) return _v6in(1105, 1212) ? 0xd9b22e : _v6in(1213, 331) ? 0 : _v6in(401, 425) ? 0x8fb54a : null;
  if (sp === 2) return _v6in(1101, 1205) ? 0xa8652e : _v6in(1206, 404) ? 0 : _v6in(405, 425) ? 0x86b04c : null;
  if (sp === 3) return _v6in(324, 408) ? 0xf0c4d0 : _v6in(1020, 1130) ? 0xc0582e : _v6in(1201, 323) ? 0 : null;
  return null;
}
// species for a generic tree at (x, z): 0 evergreen, 1 ginkgo, 2 zelkova, 3 cherry
function v6TreeSp(x, z, street) {
  const r = Re(x * 1.7 + 11, z * 0.9 - 7);
  return street ? (r < 0.3 ? 1 : r < 0.5 ? 2 : r < 0.65 ? 3 : 0) : r < 0.18 ? 3 : r < 0.3 ? 2 : r < 0.36 ? 1 : 0;
}
// a thin three-sided branch from A to B
function v6Branch(n, A, B, r) {
  const P = [], Q = [];
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094;
    P.push([A[0] + Math.cos(a) * r, A[1], A[2] + Math.sin(a) * r]);
    Q.push([B[0] + Math.cos(a) * r * 0.35, B[1], B[2] + Math.sin(a) * r * 0.35]);
  }
  for (let k = 0; k < 3; k++) {
    const j = (k + 1) % 3;
    n.quad(P[j], P[k], Q[k], Q[j], null);
  }
}
// bare crown: branches from the top of the trunk and a flattened grey-brown twig mass
function v6BareTree(n, t, x, z, top, w, hgt, s) {
  n.setColor(5193005);
  const nb = 6;
  for (let k = 0; k < nb; k++) {
    const a = (k / nb) * 6.283 + Re(x + k, z) * 0.8, f = 0.7 + Re(z + k, x) * 0.4;
    v6Branch(n, [x, top - 0.8 * s, z], [x + Math.cos(a) * w * f, top + hgt * (0.55 + 0.35 * f), z + Math.sin(a) * w * f], 0.1 * s);
  }
  t.setColor(Re(x, z * 3) < 0.5 ? 0x6a5a4e : 0x5e5249);
  for (let b = 0; b < bo.length; b += 9) {
    const P = (o) => [x + bo[b + o] * w * 0.6, top + hgt * 0.6 + bo[b + o + 1] * hgt * 0.36, z + bo[b + o + 2] * w * 0.6];
    const A = P(0), B = P(3), C = P(6);
    t.tri(A, B, C, hR(A, B, C));
  }
}
// leaves: clumps of light and shade across each crown (world-space value noise, faded out with distance so far trees
// do not shimmer), instead of one flat colour per facet
function v6LeafMat(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vLw;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvLw = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#ifdef USE_INSTANCING\nvLw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
    sh.fragmentShader =
      'varying vec3 vLw;\nfloat lH(vec3 p){p=fract(p*0.3183+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}\nfloat lN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(mix(lH(i),lH(i+vec3(1,0,0)),f.x),mix(lH(i+vec3(0,1,0)),lH(i+vec3(1,1,0)),f.x),f.y),mix(mix(lH(i+vec3(0,0,1)),lH(i+vec3(1,0,1)),f.x),mix(lH(i+vec3(0,1,1)),lH(i+vec3(1,1,1)),f.x),f.y),f.z);}\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float lD = length(vLw - cameraPosition);
  float lF = 1.0 - smoothstep(60.0, 220.0, lD);
  float lC = lN(vLw * 1.6) * 0.6 + lN(vLw * 4.3 + 7.0) * 0.4 * (1.0 - smoothstep(25.0, 70.0, lD));
  diffuseColor.rgb *= mix(1.0, 0.5 + 0.85 * lC * lC + 0.15 * lC, lF);
}`,
      );
  };
  m.needsUpdate = !0;
}
