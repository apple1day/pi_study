import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Bench } from '../dist/glasses/bench.js';
import { encodeFrame, FrameMeter, streamRGB } from '../dist/glasses/stream.js';

const load = file => readFileSync(new URL('../dist/glasses/kit/' + file, import.meta.url), 'utf8');
const diagram = JSON.parse(load('diagram.json'));
const chips = {
  temple: JSON.parse(load('temple.chip.json')),
  camera: JSON.parse(load('bridgecam.chip.json'))
};
const sketch = load('sketch.ino');

function settle(b) {
  for (let i = 0; i < 5; i++) b.tick(.05);
  assert.ifError(b.runner.lastError);
}

function mirror(usb = 'usbL') {
  const b = new Bench(diagram, chips);
  b.set(usb, true);
  b.set('video', true);
  b.start(sketch);
  b.runner.maxMillisPerTick = 1000;
  settle(b);
  assert.equal(b.runner.env.get('mode'), 3);
  return b;
}

test('RGB111 encodes row-major M/E frames understood by the running sketch', () => {
  const rgba = new Uint8ClampedArray(12 * 8 * 4);
  for (let i = 0; i < 96; i++) {
    rgba.set([i & 4 ? 128 : 127, i & 2 ? 128 : 127, i & 1 ? 128 : 127, 255], i * 4);
  }
  const frame = encodeFrame(rgba);
  assert.equal(frame, 'M' + '01234567'.repeat(12));
  assert.equal(encodeFrame(rgba, 'E'), 'E' + frame.slice(1));
  assert.throws(() => encodeFrame(rgba, 'X'), RangeError);
  assert.throws(() => encodeFrame(rgba.subarray(1)), RangeError);
  const b = mirror();
  b.transmit(frame);
  settle(b);
  const colors = [0, 0x001f, 0x07e0, 0x07ff, 0xf800, 0xf81f, 0xffe0, 0xffff];
  for (const lcd of Object.values(b.screens)) {
    for (let i = 0; i < 96; i++) {
      const x = 20 + (i % 12) * 18;
      const y = 88 + Math.floor(i / 12) * 18;
      assert.equal(lcd.pixels[y * 240 + x], colors[i % 8]);
    }
  }
});

test('direct drive uses the SPI window on each TFT and leaves the HUD and batteries intact', () => {
  const b = mirror('usbR');
  const pixels = new Uint8ClampedArray(240 * 135 * 4);
  const first = 240 * 80, end = 240 * 215;
  const prior = b.screens.L.pixels.slice();
  const sent = b.sent;
  pixels.set([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]);
  pixels.set([208, 156, 67, 255], pixels.length - 4);
  assert.throws(() => streamRGB(b, pixels.subarray(1)), RangeError);
  assert.equal(streamRGB(b, pixels), true);
  assert.equal(b.sent - sent, 2 * (11 + 240 * 135 * 2));
  assert.deepEqual(b.traces.slice(-12).map(t => t.targets), [...'LLLLLLRRRRRR']);
  for (const tft of Object.values(b.screens)) {
    assert.deepEqual(tft.pixels.slice(0, first), prior.slice(0, first));
    assert.deepEqual(tft.pixels.slice(end), prior.slice(end));
    assert.deepEqual([...tft.pixels.slice(first, first + 3)], [0xf800, 0x07e0, 0x001f]);
    assert.equal(tft.pixels[end - 1], (26 << 11) | (39 << 5) | 8);
  }
  pixels.fill(255);
  assert.equal(streamRGB(b, pixels), true);
  for (const lcd of Object.values(b.screens)) {
    assert.ok(lcd.pixels.subarray(first, end).every(pixel => pixel === 0xffff));
  }
});

test('direct drive respects both live input levels and the sketch state between loop iterations', () => {
  const b = mirror();
  const pixels = new Uint8Array(240 * 135 * 4);
  for (const [id, value] of [['usbL', false], ['video', false], ['extend', true], ['shutter', true]]) {
    const before = b.sent;
    b.set(id, value);
    assert.equal(streamRGB(b, pixels), false);
    assert.equal(b.sent, before);
    settle(b);
    b.set(id, !value);
    assert.equal(streamRGB(b, pixels), false);
    settle(b);
    assert.equal(streamRGB(b, pixels), true);
  }
  b.runner.paused = true;
  assert.equal(streamRGB(b, pixels), false);
  b.runner.paused = false;
  b.runner.stop();
  assert.equal(streamRGB(b, pixels), false);
  b.reset();
  assert.equal(streamRGB(b, pixels), false);
});

test('a dropped SPI transfer, open circuit or hard short never counts as a completed pair', () => {
  const b = mirror();
  const pixels = new Uint8Array(240 * 135 * 4);
  for (const side of ['L', 'R']) {
    for (const pin of ['CS','D/C','MOSI','SCK','VCC','GND']) {
      const target = 'lcd' + side + ':' + pin;
      b.diagram.connections = diagram.connections.filter(([a, z]) => a !== target && z !== target);
      b.refresh();
      const before = b.screens[side].revision;
      assert.equal(streamRGB(b, pixels), false, target);
      assert.equal(b.screens[side].revision, before);
    }
  }
  b.diagram.connections = [...diagram.connections, ['uno:5V','uno:GND.1','red']];
  b.refresh();
  assert.ok(b.fault);
  assert.equal(streamRGB(b, pixels), false);
});

test('frame meter avoids startup spikes and expires capture and paired writes independently', () => {
  const meter = new FrameMeter();
  meter.reset(7000);
  meter.capture(7000);
  assert.deepEqual(meter.read(7001), { captureFPS: 1, displayFPS: 0, frames: 0, elapsed: .001 });
  for (let i = 1; i <= 50; i++) {
    meter.capture(7000 + i * 50);
    if (i % 2 === 0) meter.complete(7000 + i * 50);
  }
  assert.deepEqual(meter.read(9500), { captureFPS: 20, displayFPS: 10, frames: 25, elapsed: 2.5 });
  meter.complete(10000);
  assert.deepEqual(meter.read(11500), { captureFPS: 0, displayFPS: .5, frames: 26, elapsed: 4.5 });
  assert.deepEqual(meter.read(12000), { captureFPS: 0, displayFPS: 0, frames: 26, elapsed: 5 });
  meter.reset(12500);
  assert.deepEqual(meter.read(12500), { captureFPS: 0, displayFPS: 0, frames: 0, elapsed: 0 });
});
