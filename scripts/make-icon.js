'use strict';

const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const { default: pngToIco } = await import('png-to-ico');
  const sizes = [256, 128, 64, 48, 32, 24, 16];
  const files = sizes.map((size) => path.join(__dirname, '..', 'assets', `icon-${size}.png`));
  const ico = await pngToIco(files);
  fs.writeFileSync(path.join(__dirname, '..', 'assets', 'icon.ico'), ico);
  console.log(`icon.ico written (${ico.length} bytes)`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
