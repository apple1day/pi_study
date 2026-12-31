// Build a self-contained lab and the matching Wokwi source package with Node alone.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { projectZip } from '../dist/glasses/archive.js';

const base = new URL('../dist/glasses/', import.meta.url);
const out = new URL('../build/glasses/', import.meta.url);
const read = path => readFileSync(new URL(path, base), 'utf8');
const list = dir => readdirSync(new URL(dir, base)).sort();
const files = Object.fromEntries(list('kit').map(name => [name, read('kit/' + name)]));
const assets = Object.fromEntries(list('parts').filter(name => name.endsWith('.svg')).map(name => [
  name.slice(0, -4), 'data:image/svg+xml;base64,' + Buffer.from(read('parts/' + name)).toString('base64')
]));
const data = JSON.stringify({ files, assets }).replaceAll('<', '\\u003c');
const modules = ['../c-runner','parts/geometry','tft','bench','layout','archive','lab'];
const body = modules.map(name => read(name + '.js')
  .replace(/^import .*;\s*$/gm, '').replace(/^export /gm, '')).join('\n');
if (!body.includes('const offline = null;') || /<\/script/i.test(body)) {
  throw Error('Review the offline asset hook and script escaping');
}
const script = '(()=>{\n"use strict";\n' +
  body.replace('const offline = null;', () => 'const offline = ' + data + ';') + '\n})();';
new Script(script); // detect unhandled imports, name collisions and invalid syntax
const html = read('index.html')
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + read('lab.css') + '</style>')
  .replace(/<script type="module"[^>]+><\/script>/, () => '<script>\n' + script + '\n</script>')
  .replace('href="../?lesson=glasses-photo"', 'href="./Pi-Lab-Camera.html"')
  .replace('href="./birdbath.html"', 'href="./Pi-Lab-Birdbath.html"')
  .replace('href="./mirror.html"', 'href="./Pi-Lab-Mirror.html"')
  .replace('href="../" title="返回实验台"', 'href="https://github.com/apple1day/pi_study/tree/main/dist/glasses" target="_blank" rel="noopener" title="查看仓库"');
if (!html.includes(script) || html.includes('rel="stylesheet"')) throw Error('Offline bundle is incomplete');

mkdirSync(out, { recursive: true });
writeFileSync(new URL('Pi-Lab-Circuit.html', out), html);
writeFileSync(new URL('Pi-Lab-Glasses-Wokwi.zip', out), Buffer.from(await projectZip(files).arrayBuffer()));
console.log('Built build/glasses/Pi-Lab-Circuit.html and Pi-Lab-Glasses-Wokwi.zip');

// Same Bench and ILI9341 models, also usable from a single offline page.
const circuit = JSON.stringify({
  diagram: JSON.parse(files['diagram.json']),
  sketch: files['sketch.ino'],
  chips: { temple: JSON.parse(files['temple.chip.json']), camera: JSON.parse(files['bridgecam.chip.json']) }
}).replaceAll('<', '\\u003c');
const mirrorModules = ['../c-runner','parts/geometry','tft','bench','stream','mirror-board','mirror'];
const mirrorBody = mirrorModules.map(name => read(name+'.js')
  .replace(/^import .*;\s*$/gm, '').replace(/^export /gm, '')).join('\n');
if (!mirrorBody.includes('const localKit = null;') || /<\/script/i.test(mirrorBody)) throw Error('Unexpected mirror source');
const mirrorScript = '(()=>{\n"use strict";\n'+
  mirrorBody.replace('const localKit = null;', ()=>'const localKit = '+circuit+';')+'\n})();';
new Script(mirrorScript);
const mirrorPage = read('mirror.html')
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>'+read('mirror.css')+'</style>')
  .replace(/<script type="module"[^>]+><\/script>/, () => '<script>\n'+mirrorScript+'\n</script>')
  .replace('href="./"', 'href="./Pi-Lab-Circuit.html"');
if (!mirrorPage.includes(mirrorScript) || mirrorPage.includes('rel="stylesheet"')) throw Error('Incomplete mirror bundle');
writeFileSync(new URL('Pi-Lab-Mirror.html', out), mirrorPage);
console.log('Built build/glasses/Pi-Lab-Mirror.html');

// Keep the link from the dual-display lab usable in the offline package.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
execFileSync(process.execPath, [
  fileURLToPath(new URL('./export-camera.mjs', import.meta.url)),
  fileURLToPath(new URL('Pi-Lab-Camera.html', out))
], {stdio:'inherit'});

// Standalone DP display experiment. Keep the USB-C kit independent of the UNO.
const bbModules = ['stream', 'birdbath-model', 'birdbath-demo', 'birdbath-diagram', 'birdbath-probe', 'birdbath-bench', 'birdbath-assembly', 'birdbath-kit', 'birdbath-log', 'birdbath'];
const bbBody = bbModules.map(name => read(name + '.js')
  .replace(/^import .*;\s*$/gm, '').replace(/^export /gm, '')).join('\n');
const bbScript = '(()=>{\n"use strict";\n' + bbBody + '\n})();';
new Script(bbScript);
const bbPage = read('birdbath.html')
  .replace('<link rel="stylesheet" href="./birdbath.css">', () => '<style>' + read('birdbath.css') + '</style>')
  .replace(/<link rel="stylesheet" href="\.\/(birdbath-[a-z]+\.css)">/g, (_, file) => '<style>' + read(file) + '</style>')
  .replace('<script type="module" src="./birdbath.js"></script>', () => '<script>\n' + bbScript + '\n</script>')
  .replace(/src="\.\/([\w-]+\.svg)"/g, (_, name) =>
    'src="data:image/svg+xml;base64,' + Buffer.from(read(name)).toString('base64') + '"')
  .replace('href="../"', 'href="https://github.com/apple1day/pi_study" target="_blank" rel="noopener"')
  .replace(/<a href="\.\/mirror.html"[^>]*>.*?<\/a>/, '<span class="back">离线版</span>');
if (/<\/script/i.test(bbScript) || !bbPage.includes(bbScript) || /(?:src|href)="\.\.?\//.test(bbPage)) {
  throw Error('Review Birdbath offline assets');
}
writeFileSync(new URL('Pi-Lab-Birdbath.html', out), bbPage);
console.log('Built build/glasses/Pi-Lab-Birdbath.html');
