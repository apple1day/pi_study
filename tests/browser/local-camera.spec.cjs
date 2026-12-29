// Run with node tests/browser/local-camera.spec.cjs after installing Playwright Chromium.
// Only the camera source and the OS directory chooser are synthetic. Chromium
// encodes, writes, reopens and decodes the actual files in an ephemeral profile.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { join, extname } = require('node:path');
const { once } = require('node:events');
const { chromium } = require('playwright');

const dist = join(__dirname, '../../dist');
const type = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1/');
  const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  try {
    if (!/^[\w-]+\.(html|js|css|svg)$/.test(name)) throw Error('Unknown asset');
    const data = await readFile(join(dist, name));
    res.writeHead(200, { 'Content-Type':type[extname(name)] }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});

async function test(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => {
    const devices = navigator.mediaDevices;
    const getStream = devices.getUserMedia.bind(devices);
    window.requests = [];
    window.tracks = [];
    devices.getUserMedia = async options => {
      window.requests.push(options);
      const stream = await getStream(options);
      window.tracks.push(...stream.getTracks());
      return stream;
    };
    window.showDirectoryPicker = async options => {
      window.selection = { mode:options.mode, gesture:navigator.userActivation.isActive };
      const root = await navigator.storage.getDirectory();
      window.folder = await root.getDirectoryHandle('PI-LAB', { create:true });
      return window.folder;
    };
  });
  await page.goto('http://127.0.0.1:' + server.address().port + '/?lesson=glasses-video&mode=local');
  const shutter = page.locator('#localShutter');
  const status = text => page.locator('#localStatus').filter({ hasText:text }).waitFor();
  await page.locator('#localOpen').waitFor();
  assert.equal(await page.evaluate(() => window.requests.length), 0);
  assert.equal(await page.locator('#localVideo').evaluate(v => v.srcObject), null);
  await page.locator('#localFolder').click();
  await page.waitForFunction(() => !!window.folder);
  assert.deepEqual(await page.evaluate(() => window.selection), { mode:'readwrite', gesture:true });
  assert.equal(await page.evaluate(() => window.requests.length), 0);
  await page.locator('#localOpen').click();
  await page.waitForFunction(() => document.querySelector('#localVideo').videoWidth > 0);
  assert.ok(await page.evaluate(() => window.requests.length && window.requests.every(x => x.video && !x.audio)));
  assert.deepEqual(await page.evaluate(() => window.tracks.map(t => t.kind)), ['video']);

  await shutter.click();
  await status('已保存');
  const photo = await page.evaluate(async () => {
    const names = [];
    for await (const name of window.folder.keys()) names.push(name);
    const file = await (await window.folder.getFileHandle(names[0])).getFile();
    const signature = [...new Uint8Array(await file.slice(0, 3).arrayBuffer())];
    const bitmap = await createImageBitmap(file);
    const dimensions = [bitmap.width, bitmap.height];
    bitmap.close();
    return { names, signature, dimensions, bytes:file.size };
  });
  assert.equal(photo.names.length, 1);
  assert.match(photo.names[0], /\.jpe?g$/i);
  assert.deepEqual(photo.signature, [0xff, 0xd8, 0xff]);
  assert.ok(photo.dimensions.every(n => n > 0));
  console.log('JPEG read back', photo);

  await shutter.click({ delay:2400 });
  await status('录像中');
  // Capture another second of frames after releasing the button.
  await page.waitForFunction(start => document.querySelector('#localVideo').currentTime > start + 1,
    await page.locator('#localVideo').evaluate(v => v.currentTime));
  await shutter.click();
  await status('已保存');
  await page.locator('#localClose').click();
  await page.waitForFunction(() => window.tracks.every(t => t.readyState === 'ended'));

  const movie = await page.evaluate(async photoName => {
    const names = [];
    for await (const name of window.folder.keys()) names.push(name);
    const name = names.find(n => n !== photoName);
    const file = await (await window.folder.getFileHandle(name)).getFile();
    const v = document.createElement('video');
    v.muted = true;
    v.src = URL.createObjectURL(file);
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Recorded video could not play')), 10000);
        v.ontimeupdate = () => {
          if (v.currentTime > 0) { clearTimeout(timer); resolve(); }
        };
        v.play().catch(reject);
      });
      return { count:names.length, name, bytes:file.size, width:v.videoWidth, height:v.videoHeight,
        audio:v.captureStream().getAudioTracks().length };
    } finally {
      v.pause();
      URL.revokeObjectURL(v.src);
    }
  }, photo.names[0]);
  assert.equal(movie.count, 2);
  assert.match(movie.name, /\.(webm|mp4)$/i);
  assert.ok(movie.bytes && movie.width && movie.height);
  assert.equal(movie.audio, 0);
  console.log('Silent video playback verified', movie);
  assert.deepEqual(errors, []);
}

async function run() {
  let browser, page;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    browser = await chromium.launch({ args:['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
    page = await browser.newPage({ viewport:{ width:1440, height:1000 } });
    await test(page);
  } catch (error) {
    if (page) console.error('Last status:', await page.locator('#localStatus').textContent({ timeout:1000 }).catch(() => 'unavailable'));
    throw error;
  } finally {
    server.close();
    if (browser) await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
