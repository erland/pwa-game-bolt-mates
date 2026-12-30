// Renders the drawings in art/ to PNG files for the tvOS app: npm run build:art
// Needs Playwright with Chromium (`npm install -g playwright`, then `npx playwright install chromium`).
const { chromium } = require('playwright');
const { createHash } = require('node:crypto');
const fs = require('node:fs');

(async () => {
  const out = 'tvos/BoltMates/Art';
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const hashes = {};
  for (const file of fs.readdirSync('art').filter((f) => f.endsWith('.svg')).sort()) {
    const svg = fs.readFileSync(`art/${file}`, 'utf8');
    const [, width, height] = svg.match(/width="(\d+)" height="(\d+)"/);
    await page.setViewportSize({ width: Number(width), height: Number(height) });
    await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`);
    await page.screenshot({ path: `${out}/${file.replace('.svg', '.png')}`, omitBackground: true });
    hashes[file] = createHash('sha256').update(svg).digest('hex').slice(0, 16);
  }
  // Checked by tests/art.test.ts, so that a changed drawing cannot be forgotten.
  fs.writeFileSync('art/rendered.json', JSON.stringify(hashes, null, 1) + '\n');
  await browser.close();
})();
