// ---------------------------------------------------------------------------------------------------------------
// v6.4 number plates: one 1024 x 256 atlas (4 kinds x 8 numbers); car material id 8 samples it, the instance number
// picks the column so cars of the same type carry different numbers
//  row 0 自家用 white / green text, 1 事業用 green / white (taxi, truck, bus, delivery), 2 軽 yellow / black,
//  3 軽事業用 black / yellow
// ---------------------------------------------------------------------------------------------------------------
var V6P = { tex: null, U: { uPlate: { value: null } } };
function v6PlateRow(n) {
  return n === 'kei' ? 2 : n === 'keitora' ? (Math.random() < 0.5 ? 2 : 3) : n === 'taxi' || n === 'truck' || n === 'bus' || n === 'delivery' ? 1 : 0;
}
function v6NumPlateTex() {
  if (V6P.tex) return V6P.tex;
  const c = document.createElement('canvas');
  ((c.width = 1024), (c.height = 256));
  const g = c.getContext('2d'), F = typeof ce == 'string' ? ce : 'sans-serif';
  const reg = ['\u54C1\u5DDD', '\u7DF4\u99AC', '\u8DB3\u7ACB', '\u591A\u6469', '\u4E16\u7530\u8C37', '\u6A2A\u6D5C', '\u5DDD\u5D0E', '\u5343\u8449', '\u5927\u5BAE', '\u6749\u4E26', '\u516B\u738B\u5B50', '\u6C5F\u6771'];
  const kana = ['\u3055', '\u306F', '\u3086', '\u308F', '\u306D', '\u3042', '\u3051', '\u305B', '\u305F', '\u306A'];
  const col = [['#f4f4ef', '#1f5c37'], ['#1f6a3c', '#f4f4ef'], ['#f2d43a', '#1a1a1a'], ['#151515', '#f2d43a']];
  let k = 7;
  const rnd = () => ((k = (k * 16807) % 2147483647), k / 2147483647);
  for (let r = 0; r < 4; r++)
    for (let i = 0; i < 8; i++) {
      const x = i * 128, y = r * 64, [bg, fg] = col[r];
      ((g.fillStyle = bg), g.fillRect(x, y, 128, 64), (g.strokeStyle = fg), (g.lineWidth = 2), g.strokeRect(x + 3, y + 3, 122, 58));
      (g.fillStyle = fg), (g.textBaseline = 'middle'), (g.textAlign = 'center');
      const cls = (r === 1 ? [100, 130, 400, 800] : r >= 2 ? [480, 580, 50, 40] : [300, 330, 500, 530])[Math.floor(rnd() * 4)] + Math.floor(rnd() * 10);
      ((g.font = `700 15px ${F}`), g.fillText(reg[Math.floor(rnd() * reg.length)] + ' ' + cls, x + 64, y + 15));
      ((g.font = `700 14px ${F}`), g.fillText(r === 1 ? '\u3042' : kana[Math.floor(rnd() * kana.length)], x + 15, y + 42));
      const nn = String(Math.floor(rnd() * 9999) + 1).padStart(4, '\u30FB');
      ((g.font = `900 30px ${F}`), g.fillText(nn.slice(0, 2) + '-' + nn.slice(2), x + 72, y + 43));
    }
  const t = new THREE.CanvasTexture(c);
  ((t.colorSpace = THREE.SRGBColorSpace), (t.anisotropy = 4), (V6P.tex = t), (V6P.U.uPlate.value = t));
  return t;
}
// the plate itself: a dark backing box and a textured quad (front: h = 1, rear: h = -1) at height u, z = c
function v6Plate(a, u, c, h, row) {
  a(6, [0x3a3a3a, 0x1f6a3c, 0xc8ad2a, 0x151515][row]).box(0, u, c + h * 0.01, 0.35, 0.18, 0.02, 0, {});
  const z = c + h * 0.0215, v0 = 1 - (row + 1) / 4, v1 = 1 - row / 4, xl = -0.165 * h, xr = 0.165 * h;
  a(8, 0xe0e0e0).quad([xl, u + 0.008, z], [xr, u + 0.008, z], [xr, u + 0.172, z], [xl, u + 0.172, z], [0, 0, h], [[0, v0], [1, v0], [1, v1], [0, v1]]);
}
