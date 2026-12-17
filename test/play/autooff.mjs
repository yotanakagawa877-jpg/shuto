// safety net: a start that died in its first frame with the terrain on -> the next start runs without it (once)
import { boot } from './boot.mjs';
import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', 1); localStorage.setItem('shuto2.settings', JSON.stringify({ quality: 'low' })); localStorage.setItem('shuto2.diag', JSON.stringify({ id: 'x', start: 12345, stage: 'プレイ開始 1フレーム目', stages: [[1, 'a']], hb: [], ev: [], clean: false, terr: true })); } });
const r = await boot({ page });
const a = await page.evaluate(() => ({ on: __G.X.TERR.on, auto: __G.X.TERR.autoOff, set: JSON.parse(localStorage.getItem('shuto2.settings')).terrain, label: document.getElementById('pTerr').textContent }));
let toast = false; for (let i = 0; i < 160 && !toast; i++) { await page.waitForTimeout(500); const tt = await page.evaluate(() => document.getElementById('toast').textContent); toast = tt.includes('地形（坂）をOFF'); i % 30 === 0 && console.log('toast:', tt.slice(0, 40)); }
console.log(JSON.stringify({ ...a, toast }));
await browser.close();
