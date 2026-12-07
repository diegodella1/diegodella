import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const stylesDir = path.join(root, 'public/styles');
const output = path.join(root, 'public/global.css');

const layers = [
  ['tokens', 'fonts.css'],
  ['tokens', 'tokens.css'],
  ['page', 'page-inline.css'],
  ['editorial', 'editorial.css'],
  ['components', 'components.css'],
  ['shell', 'shell.css'],
  ['design', 'home.css'],
  ['design', 'design.css'],
  ['design', 'footer.css'],
  ['design', 'system.css'],
];

const chunks = [
  '/* Bundled single-request stylesheet — zero @import waterfall, no legacy.css. */',
  '@layer tokens, page, editorial, components, shell, design;',
];

for (const [layer, file] of layers) {
  const raw = fs.readFileSync(path.join(stylesDir, file), 'utf8');
  // Normalize relative font URLs from public/styles/ -> public/
  const normalized = raw.replace(/url\(\.\.\/fonts\//g, 'url(fonts/');
  chunks.push(`@layer ${layer} {\n/* ${file} */\n${normalized}\n}`);
}

const bundled = chunks.join('\n\n') + '\n';
fs.writeFileSync(output, bundled, 'utf8');
console.log(`Bundled public/global.css (${(Buffer.byteLength(bundled) / 1024).toFixed(1)} KB raw across ${layers.length} modules, 0 @imports).`);
