// npm run export:glasses && node tests/browser/birdbath.spec.cjs
// Playwright Chromium or CHROMIUM_PATH. Only the OS screen picker is replaced.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { extname, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = join(__dirname, '../..');
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml' };
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://127.0.0.1');
  try {
    if (!/^\/glasses\/[\w-]+\.(html|js|css|svg)$/.test(pathname)) throw Error('Unknown asset');
    const data = await readFile(join(root, 'dist', pathname));
    res.writeHead(200, { 'Content-Type':mime[extname(pathname)] }).end(data);
  } catch { res.writeHead(404).end(); }
});

async function test(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(8000);
  await page.addInitScript(() => {
    window.captures = [];
    navigator.mediaDevices.getDisplayMedia = async options => {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 180;
      const ctx = canvas.getContext('2d');
      const stream = canvas.captureStream(30);
      const [track] = stream.getVideoTracks();
      window.captures.push({ options, track });
      function paint() {
        if (track.readyState !== 'live') return;
        ctx.fillStyle = '#00ff00';
        ctx.fillRect(0, 0, 320, 180);
        requestAnimationFrame(paint);
      }
      paint();
      return stream;
    };
  });

  // Sample the actual lens buffers, so a status-only change cannot pass.
  const expectPair = (left, right = left) => page.waitForFunction(expected =>
    ['lensL', 'lensR'].every((id, index) => {
      const lens = document.getElementById(id);
      const sample = x => lens.getContext('2d').getImageData(lens.width * x, lens.height / 2, 1, 1).data;
      const lit = x => sample(x).slice(0, 3).some(v => v > 8);
      const [r, g, b] = sample(0.5);
      switch (expected[index]) {
        case 'black': return !lit(.25) && !lit(.5) && !lit(.75);
        case 'portrait': return !lit(.25) && lit(.5) && !lit(.75);
        case 'shared': return g > 80 && r < 35 && b < 35;
        case 'wide': return lit(.25) && lit(.75);
      }
    }), [left, right]);

  await page.goto('http://127.0.0.1:' + server.address().port + '/glasses/birdbath.html');
  await expectPair('wide');
  await page.click('[data-mode=phone]');
  await expectPair('portrait');
  await page.click('[data-mode=film]');
  await expectPair('wide');
  const fpc = page.locator('#diagram [data-part=right]');
  await fpc.click();
  await expectPair('wide', 'black');
  await fpc.click();
  await expectPair('wide');
  const optic = page.locator('#diagram [data-part=opticsL]');
  await optic.press('Enter');
  await expectPair('black', 'wide');
  // Removing the optics should leave the display itself active.
  assert.ok(await page.locator('#panelL').evaluate(c =>
    c.getContext('2d').getImageData(80,45,1,1).data.slice(0,3).some(v => v > 8)));
  await optic.press('Enter');
  await expectPair('wide');
  for (const [id, value] of [['cable','charge'], ['cable','off'], ['source','usb'], ['source','lightning'], ['limit','300']]) {
    await page.selectOption('#' + id, value);
    await expectPair('black');
    await page.click('#reset');
    await expectPair('wide');
  }

  await page.selectOption('#limit', '500');
  await expectPair('black');
  for (let i = 0; i < 9; i++) await page.locator('#brightness').press('ArrowLeft');
  await expectPair('wide');
  await page.click('#reset');
  await page.click('#wear');
  const screenWidth = () => page.locator('#image').evaluate(c => c.getBoundingClientRect().width);
  const initialWidth = await screenWidth();
  await page.locator('#fov').press('Home');
  const smallWidth = await screenWidth();
  assert.ok(smallWidth > 0 && smallWidth < initialWidth);
  await page.locator('#distance').press('End');
  assert.equal(await screenWidth(), smallWidth);
  await page.click('#optics');
  await page.click('#rightEye');
  assert.match(await page.locator('#diagram').textContent(), /右眼 · 侧视剖面/);
  await page.click('#reset');
  assert.equal(await page.evaluate(() => window.captures.length), 0);
  for (const action of ['stop', 'pagehide']) {
    await page.click('#share');
    await expectPair('shared');
    if (action === 'stop') await page.click('#stop');
    else await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    await expectPair('black');
    await page.waitForFunction(() => window.captures.every(c => c.track.readyState === 'ended'));
    if (action === 'stop') {
      await page.click('[data-mode=grid]');
      await expectPair('wide');
    }
  }
  assert.ok(await page.evaluate(() => window.captures.length === 2 && window.captures.every(c => !c.options?.audio)));

  await page.setViewportSize({ width:375, height:812 });
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(join(root, 'build/glasses/Pi-Lab-Birdbath.html')).href);
  await expectPair('wide');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
}

async function run() {
  let browser, page;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH });
    page = await browser.newPage({ viewport:{ width:1440, height:1000 } });
    await test(page);
    console.log('Birdbath display, wiring, capture cleanup and offline mobile preview passed');
  } catch (error) {
    if (page) console.error('Last status:', await page.locator('#status').textContent({ timeout:1000 }).catch(() => 'unavailable'));
    throw error;
  } finally {
    server.close();
    await browser?.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
