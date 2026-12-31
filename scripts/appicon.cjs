// Draws the tvOS app icon and Top Shelf images from the drawings in art/: npm run build:appicon
// Needs Playwright with Chromium, like sprites.cjs.
const { chromium } = require('playwright');
const fs = require('node:fs');

const catalog = 'tvos/BoltMates/Assets.xcassets';
const brand = `${catalog}/App Icon & Top Shelf Image.brandassets`;
const info = { author: 'xcode', version: 1 };

const json = (dir, content) => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/Contents.json`, JSON.stringify({ ...content, info }, null, 2) + '\n');
};

const drawing = (name) => `data:image/svg+xml;base64,${fs.readFileSync(`art/${name}.svg`).toString('base64')}`;
const image = (name, cx, cy, size, turn = 0) =>
  `<image href="${drawing(name)}" x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" transform="rotate(${turn} ${cx} ${cy})"/>`;

/** The factory floor, lit from the middle. Opaque: tvOS requires that of the back layer. */
function floor(w, h, tile) {
  let tiles = '';
  const left = (w / 2) % tile - tile;
  const top = (h / 2) % tile - tile;
  for (let y = top, row = 0; y < h; y += tile, row++) {
    for (let x = left, column = 0; x < w; x += tile, column++) {
      tiles += image((column * 7 + row * 3) % 5 === 0 ? 'floor-2' : 'floor-1', x + tile / 2, y + tile / 2, tile + 0.5);
    }
  }
  return `<rect width="${w}" height="${h}" fill="#5b4438"/>${tiles}
    <radialGradient id="light"><stop offset="0.25" stop-color="#1e0c04" stop-opacity="0"/><stop offset="1" stop-color="#1e0c04" stop-opacity="0.75"/></radialGradient>
    <rect width="${w}" height="${h}" fill="url(#light)"/>`;
}

/** The power cell between the robots. `s` is the height of the icon it belongs to. */
const cell = (cx, cy, s) => `
  <radialGradient id="glow"><stop offset="0" stop-color="#b6ff7a" stop-opacity="0.75"/><stop offset="1" stop-color="#b6ff7a" stop-opacity="0"/></radialGradient>
  <circle cx="${cx}" cy="${cy}" r="${s * 0.33}" fill="url(#glow)"/>${image('cell-lit', cx, cy, s * 0.36)}`;

/** Two robots facing each other, as on the title screen. */
const robots = (cx, cy, s) =>
  image('robot-1-full', cx - s * 0.47, cy, s * 0.56, -90) + image('robot-2-full', cx + s * 0.47, cy, s * 0.56, 90);

const layers = {
  Front: (w, h) => robots(w / 2, h / 2, h),
  Middle: (w, h) => cell(w / 2, h / 2, h),
  Back: (w, h) => floor(w, h, h / 3),
};

const shelf = (w, h) => `${floor(w, h, h / 5)}
  <text x="${w / 2}" y="${h * 0.3}" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-weight="bold"
    font-size="${h * 0.19}" fill="#fff1d6" stroke="#3a2418" stroke-width="${h * 0.02}" paint-order="stroke">Bolt Mates</text>
  ${cell(w / 2, h * 0.64, h * 0.66)}${robots(w / 2, h * 0.64, h * 0.66)}`;

(async () => {
  fs.rmSync(catalog, { recursive: true, force: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();

  // Drawn at `width` x `height` points and saved once per scale.
  async function imageset(dir, width, height, scales, draw, opaque) {
    const images = [];
    for (const scale of scales) {
      const [w, h] = [width * scale, height * scale];
      const filename = `${w}x${h}.png`;
      await page.setViewportSize({ width: w, height: h });
      await page.setContent(`<style>body{margin:0}svg{display:block}</style>
        <svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${draw(w, h)}</svg>`);
      fs.mkdirSync(dir, { recursive: true });
      await page.screenshot({ path: `${dir}/${filename}`, omitBackground: !opaque });
      images.push({ filename, idiom: 'tv', scale: `${scale}x` });
    }
    json(dir, { images });
  }

  async function imagestack(name, width, height, scales) {
    const stack = `${brand}/${name}.imagestack`;
    for (const [layer, draw] of Object.entries(layers)) {
      json(`${stack}/${layer}.imagestacklayer`, {});
      await imageset(`${stack}/${layer}.imagestacklayer/Content.imageset`, width, height, scales, draw, layer === 'Back');
    }
    json(stack, { layers: Object.keys(layers).map((layer) => ({ filename: `${layer}.imagestacklayer` })) });
  }

  await imagestack('App Icon', 400, 240, [1, 2]);
  await imagestack('App Icon - App Store', 1280, 768, [1]);
  await imageset(`${brand}/Top Shelf Image.imageset`, 1920, 720, [1, 2], shelf, true);
  await imageset(`${brand}/Top Shelf Image Wide.imageset`, 2320, 720, [1, 2], shelf, true);

  const asset = (filename, role, size) => ({ filename, idiom: 'tv', role, size });
  json(brand, {
    assets: [
      asset('App Icon - App Store.imagestack', 'primary-app-icon', '1280x768'),
      asset('App Icon.imagestack', 'primary-app-icon', '400x240'),
      asset('Top Shelf Image Wide.imageset', 'top-shelf-image-wide', '2320x720'),
      asset('Top Shelf Image.imageset', 'top-shelf-image', '1920x720'),
    ],
  });
  json(catalog, {});
  await browser.close();
})();
