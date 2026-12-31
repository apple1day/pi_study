// Usage: node scripts/export-camera.mjs [output.html]
// Preserve native ES module live bindings (especially the active board's PINS).
import { embedVisionExample } from './embed-vision-example.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = new URL('../dist/', import.meta.url);
const read = name => readFileSync(new URL(name, dist), 'utf8');
const output = process.argv[2] ? resolve(process.argv[2])
  : fileURLToPath(new URL('../../Pi-Lab-Camera.html', import.meta.url));
if (!/\.html?$/i.test(output) || output === fileURLToPath(new URL('index.html', dist))) {
  throw Error('Choose an HTML output path other than dist/index.html');
}

// The main lab uses flat, relative filenames with optional cache version suffixes.
// Visit imports, re-exports and SVG references together. Each file is embedded
// once regardless of import count, version suffix or whether it is fetched or linked.
const files = new Map();
const visiting = new Set();
function collect(name) {
  if (files.has(name)) return;
  if (visiting.has(name)) throw Error('Circular module dependency: ' + name);
  visiting.add(name);
  let source = read(name);
  if (name === 'vision-lab.js') source = embedVisionExample(source);
  if (name === 'app.js') {
    const query = /new URLSearchParams\((?:window\.)?location\.search\)\.get\(['"]lesson['"]\)/;
    if (!query.test(source)) throw Error('Review the lesson deep link in app.js');
    source = source.replace(query, "'glasses-photo'");
  }
  if (name.endsWith('.js')) {
    source = source.replace(/\.\/([\w-]+\.(?:js|svg))(?:\?v=[\w.-]+)?(?=['"`])/g, (_, dep) => {
      collect(dep);
      return '@@pi-lab:' + dep + '@@';
    });
    if (/['"`]\.\.?\//.test(source)) throw Error('Unhandled relative URL in ' + name);
  }
  files.set(name, source);
  visiting.delete(name);
}
collect('app.js');
for (const required of ['camera-lesson.js', 'camera-frame.svg', 'sense-wiring.svg', 'sense-tf.svg']) {
  if (!files.has(required)) throw Error('Missing camera dependency: ' + required);
}

// Blob URLs keep each import short, support local fetch() and allow opening
// wiring diagrams in a new tab. The document owns the URLs for its lifetime.
const payload = JSON.stringify([...files]).replaceAll('<', '\\u003c');
const bootstrap = `<script type="module">
const urls = new Map();
for (const [name, source] of ${payload}) {
  const svg = name.endsWith('.svg');
  const body = svg ? source : source.replace(/@@pi-lab:([\\w.-]+)@@/g, (_, key) => urls.get(key));
  const type = svg ? 'image/svg+xml' : 'text/javascript';
  urls.set(name, URL.createObjectURL(new Blob([body], {type: type + ';charset=utf-8'})));
}
for (const a of document.querySelectorAll('[data-offline-href]')) a.href = urls.get(a.dataset.offlineHref);
await import(urls.get('app.js'));
</script>`;

const html = read('index.html')
  .replace(/<title>.*?<\/title>/, '<title>Pi Lab · 第 24 课 · 眼镜相机离线实验台</title>')
  .replace(/<a class="glasses-link"[^>]*>[\s\S]*?<\/a>/g, '')
  .replace('href="./"', 'href="#workspaceMain"')
  .replace(/href="\.\/([\w-]+\.svg)(?:\?[^"]*)?"/g, (_, name) => {
    if (!files.has(name)) throw Error('Unknown diagram: ' + name);
    return 'data-offline-href="' + name + '"';
  })
  .replace(/<link rel="stylesheet" href="\.\/([\w-]+\.css)(?:\?[^"]*)?">/g, (_, name) => {
    const css = read(name);
    if (/<\/style|@import\b|url\(\s*["']?\./i.test(css)) throw Error('Review inline CSS for ' + name);
    return '<style>' + css + '</style>';
  })
  .replace(/<script type="module" src="\.\/app\.js(?:\?[^"]*)?"><\/script>/, () => bootstrap);
if (!html.includes(bootstrap) || !html.includes('<style>') || /(?:src|href)="\.\//.test(html)) {
  throw Error('Review offline links and entry tags in dist/index.html');
}
mkdirSync(dirname(output), {recursive: true});
writeFileSync(output, html);
console.log('Built %s (%d files bundled, %d bytes)', output, files.size, Buffer.byteLength(html));
