// v6.5: run the deck height solver in the game (served on :8781 by test/play/snap.sh) and write data/deck.json
// usage: node tools/v6/deck.mjs && python3 tools/v6/deck_merge.py
import fs from 'fs';
import { boot } from '../../test/play/boot.mjs';
const { browser, page, log } = await boot({ q: 'low' });
const t0 = Date.now();
const r = await page.evaluate(() => __G.X.v6DeckSolve());
console.log('edges corrected', r.n, 'in', (Date.now() - t0) / 1000, 's');
fs.writeFileSync(new URL('../../data/deck.json', import.meta.url), JSON.stringify(r.dk));
console.log('errors', log.errors.length);
await browser.close();
