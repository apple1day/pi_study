// npm run export:camera && node tests/browser/camera-power.spec.cjs
// Exercise the bundled lesson without a server, camera permission or external assets.
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function test(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(10000);
  const wait = (selector, hasText) => page.locator(selector).filter({ hasText }).waitFor();
  const range = (selector, value) => page.locator(selector).fill(String(value));
  const soc = async () => parseFloat(await page.textContent('#cameraBattery'));
  const power = async () => {
    await page.click('[data-camera-pane=power]');
    await page.locator('#cameraPowerPane #powerDiagram svg').waitFor();
  };
  await page.goto(pathToFileURL(resolve(__dirname, '../../../Pi-Lab-Camera.html')).href);
  await power();
  await wait('#powerMode', '待机');
  await wait('#powerSource', '电池');
  await wait('#powerWatts', /11\.1\s*mW/);
  await wait('#powerVideoTime', /48\s*分/);
  await range('#powerCapacity', 400);
  await wait('#powerVideoTime', /96\s*分/);
  assert.equal(await page.inputValue('#powerCapacity'), '400', '调大容量后保留新的电池规格');

  // Interrupt just CC1. Flipping the plug should restore VBUS through CC2.
  await range('#powerSoc', 50);
  await page.check('#powerUSB');
  await wait('#powerSource', 'USB');
  await wait('#powerCharge', /109/);
  await page.selectOption('#powerCC1', '0');
  await wait('#powerAlert', /CC1|开路/);
  await wait('#powerSource', '电池');
  await page.selectOption('#powerOrientation', '2');
  await wait('#powerSource', 'USB');
  await wait('#powerCharge', /109/);
  await page.selectOption('#powerSpeed', '60');
  await page.waitForFunction(() => parseFloat(document.querySelector('#cameraBattery').textContent) > 50.1);
  await page.uncheck('#powerUSB');
  await page.selectOption('#powerFault', 'short');
  await wait('#powerSource', '断电');
  await wait('#powerAlert', '短路');
  await page.click('#powerReset');
  await wait('#powerSource', '电池');
  assert.equal(await page.inputValue('#powerCapacity'), '200', '复位恢复默认容量');

  const shutter = page.locator('#cameraShutter');
  await shutter.click({ delay:120 });
  await wait('#powerMode', '拍照');
  await wait('#powerWatts', /666(?:\.0)?\s*mW/);
  await wait('#cameraStats', /1 张\s*\/\s*0 段/);
  await wait('#powerMode', '待机');
  const before = await soc();
  await shutter.click({ delay:2500 });
  await wait('#powerMode', '录像');
  await wait('#powerWatts', /740(?:\.0)?\s*mW/);
  await page.waitForFunction(level => parseFloat(document.querySelector('#cameraBattery').textContent) < level - .02, before);
  await shutter.click({ delay:120 });
  await wait('#powerMode', '待机');
  await wait('#cameraStats', /1 张\s*\/\s*1 段/);
  assert.ok(await soc() < before, '录像消耗了电量');

  // Only press once. The reserve must close the file without taking a photo.
  await page.click('[data-camera-media=sd]');
  await page.click('#powerDemoLow');
  assert.equal(await page.inputValue('#powerSpeed'), '60', '低电量预设加速 60 倍');
  assert.ok(Math.abs(await soc() - 25) < .1, '低电量预设从 25% 开始');
  await shutter.click({ delay:2300 });
  await wait('#powerMode', '录像');
  await page.locator('#cameraStats').filter({ hasText:/1 张\s*\/\s*2 段/ }).waitFor({ timeout:30000 });
  await wait('#powerMode', '待机');
  assert.ok(Math.abs(await soc() - 20) < .1, '降至 20% 后自动停录并保存');
  assert.deepEqual(errors, [], '离线页面无脚本错误');
  console.log('第 24 课离线验证通过，覆盖容量、CC 正反插、充放电、保护、单键拍摄与低电量停录');
}

async function run() {
  const browser = await chromium.launch({ executablePath:process.env.CHROMIUM || undefined });
  try {
    const page = await browser.newPage({ viewport:{ width:1440, height:1000 }, offline:true });
    await test(page);
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
