'use strict';

const path = require('node:path');
const pkg = require('../package.json');

(async () => {
  const { packager } = await import('@electron/packager');
  const root = path.join(__dirname, '..');
  const out = path.join(root, 'dist');
  const appPaths = await packager({
    dir: root,
    out,
    name: 'Arus',
    appVersion: pkg.version,
    platform: 'win32',
    arch: 'x64',
    icon: path.join(root, 'assets', 'icon.ico'),
    overwrite: true,
    asar: { unpackDir: 'extension' },
    ignore: [/^\/dist($|\/)/, /^\/data($|\/)/, /^\/test($|\/)/, /^\/\.ui-data($|\/)/],
    win32metadata: {
      CompanyName: 'Arus',
      FileDescription: 'Arus: segmented download manager',
      ProductName: 'Arus',
      OriginalFilename: 'Arus.exe'
    }
  });
  for (const appPath of appPaths) console.log(`Packaged ${appPath}`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
