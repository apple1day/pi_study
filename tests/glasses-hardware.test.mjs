import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Bench, terminals, validate } from '../dist/glasses/bench.js';

const read = name => readFileSync(new URL('../dist/glasses/kit/' + name, import.meta.url), 'utf8');
const diagram = JSON.parse(read('diagram.json'));
const sketch = read('sketch.ino');
const chips = {
  temple: JSON.parse(read('temple.chip.json')),
  camera: JSON.parse(read('bridgecam.chip.json')),
};

// Execute the supplied firmware, including its polling loop. A cold start can
// yield inside a screen write, so allow several ticks and the first ADC sample.
function settle(b, ticks = 4) {
  for (let i = 0; i < ticks; i++) b.tick(0.05);
  assert.ifError(b.runner.lastError);
  assert.ok(b.runner.running && !b.fault);
}

function run(drawing = diagram, code = sketch) {
  const b = new Bench(drawing, chips);
  b.start(code);
  b.runner.maxMillisPerTick = 1000;
  settle(b);
  return b;
}

function without(pin) {
  const copy = structuredClone(diagram);
  copy.connections = copy.connections.filter(([a, b]) => a !== pin && b !== pin);
  assert.ok(copy.connections.length < diagram.connections.length, pin);
  return copy;
}

// Sample the middle of each 17×17 box in the sketch's 12×8 input image.
// This checks the actual controller memory, not just a mode or serial message.
function image(tft) {
  return Array.from({ length: 96 }, (_, i) =>
    tft.pixels[(88 + Math.floor(i / 12) * 18) * 240 + 20 + (i % 12) * 18]);
}

function assertMono(tft, color = 0x07e0) {
  assert.equal(tft.visible, true);
  assert.equal(tft.pixels.length, 240 * 320);
  assert.ok(tft.pixels.includes(color));
  assert.ok(tft.pixels.every(pixel => pixel === 0 || pixel === color));
}

test('the kit boots both ILI9341s and changing the sketch changes actual RGB565 writes', () => {
  const b = run();
  assert.deepEqual(b.problems, []);
  assert.equal(b.ledCurrent, 0);
  assert.equal(b.sent, b.accepted.L + b.accepted.R);
  for (const side of ['L', 'R']) {
    assert.ok(b.accepted[side] > 2 * 240 * 320);
    assertMono(b.screens[side]);
  }
  const red = run(diagram, sketch.replace(/0x07e0/i, '0xF800'));
  assertMono(red.screens.L, 0xf800);
  assertMono(red.screens.R, 0xf800);
});

for (const side of ['L', 'R']) {
  test('each missing SPI or supply wire isolates just LCD ' + side, () => {
    const other = side === 'L' ? 'R' : 'L';
    for (const pin of ['CS', 'D/C', 'MOSI', 'SCK', 'VCC', 'GND']) {
      const b = run(without('lcd' + side + ':' + pin));
      assert.equal(b.accepted[side], 0, pin);
      assert.ok(b.screens[side].pixels.every(pixel => !pixel), pin);
      assert.ok(b.problems.length > 0, pin);
      assertMono(b.screens[other]);
    }
  });

  test('USB ' + side + ' charges its own cell and can wake two empty temples', () => {
    const b = run();
    const other = side === 'L' ? 'R' : 'L';
    const before = b.cells[side].charge;
    const opposite = b.cells[other].charge;
    b.set('usb' + side, true);
    settle(b, 22);
    assertMono(b.screens.L);
    assert.ok(b.cells[side].charge > before);
    assert.ok(b.cells[other].charge < opposite);
    assert.equal(b.read('arm' + side + ':CHG'), 1023);
    b.set('usb' + side, false);
    b.set('batL', 0);
    b.set('batR', 0);
    settle(b, 22);
    assert.equal(b.read('uno:A0') + b.read('uno:A1'), 0);
    for (const tft of Object.values(b.screens)) assert.ok(tft.pixels.every(pixel => !pixel));
    b.set('usb' + side, true);
    settle(b, 22);
    assert.ok(b.cells[side].charge > 0);
    assert.equal(b.cells[other].charge, 0);
    assertMono(b.screens.R);
    b.set('video', true);
    settle(b);
    assert.ok(image(b.screens.L).includes(0x07ff));
    b.set('usb' + side, false);
    settle(b);
    assertMono(b.screens.L);
  });
}

test('the USB detector, battery ADC and SPI data follow nets, not control names', () => {
  const broken = run(without('armL:USB_N'));
  broken.set('usbL', true);
  broken.set('video', true);
  settle(broken);
  assert.equal(broken.cells.L.plug, false);
  assertMono(broken.screens.R);

  const routed = without('lcdR:MOSI');
  routed.connections.push(['lcdR:MOSI', 'lcdL:MOSI', 'blue']);
  const b = run(routed);
  assertMono(b.screens.R);
  assert.equal(b.read('uno:A0'), b.controls.batL);
  assert.equal(b.read('uno:A1'), b.controls.batR);
  const disconnected = run(without('armL:SOC'));
  assert.equal(disconnected.read('uno:A0'), 0);
  assert.equal(disconnected.read('uno:A1'), disconnected.controls.batR);
});

test('M and E serial frames stay independent across mirror, extend and unplug', () => {
  const b = run();
  for (const input of ['M' + '1'.repeat(95), 'E' + '0'.repeat(97), 'M' + '8'.repeat(96), 'X' + '0'.repeat(96)]) {
    assert.throws(() => b.transmit(input));
  }
  b.set('usbR', true);
  b.set('video', true);
  const colors = [0, 0x001f, 0x07e0, 0x07ff, 0xf800, 0xf81f, 0xffe0, 0xffff];
  const main = '01234567'.repeat(12);
  const extended = '76543210'.repeat(12);
  function verify(digits) {
    settle(b);
    for (const tft of Object.values(b.screens)) {
      assert.deepEqual(image(tft), Array.from(digits, digit => colors[Number(digit)]));
    }
  }
  b.transmit('M' + main);
  verify(main);
  b.transmit('E' + extended);
  verify(main);
  b.set('extend', true);
  verify(extended);
  b.transmit('M' + '4'.repeat(96));
  verify(extended);
  b.set('extend', false);
  verify('4'.repeat(96));
  b.set('usbR', false);
  settle(b);
  assertMono(b.screens.L);
});

test('the shutter clocks 96 exposure-dependent green pixels and drives the series LED', () => {
  const b = run();
  b.set('sensor', 1023);
  b.set('shutter', true);
  settle(b);
  assert.equal(b.pixelCount, 96);
  assert.equal(b.read('uno:7'), 1023);
  assert.ok(Math.abs(b.ledCurrent - 3000 / 330) < 0.01);
  const bright = image(b.screens.L);
  assert.deepEqual(image(b.screens.R), bright);
  assert.ok(new Set(bright).size > 2);
  assert.equal(Math.max(...bright), 0x07e0);
  b.set('sensor', 0);
  settle(b);
  assert.ok(image(b.screens.L).every(pixel => !pixel));
  b.set('shutter', false);
  settle(b);
  assert.equal(b.ledCurrent, 0);
  assertMono(b.screens.L);
});

test('open sensor and LED paths fail independently', () => {
  const dark = run(without('cam:PIX'));
  dark.set('shutter', true);
  settle(dark);
  assert.ok(image(dark.screens.L).every(pixel => !pixel));
  assert.ok(dark.ledCurrent > 0);

  const noClock = run(without('cam:CLK'));
  noClock.set('shutter', true);
  settle(noClock);
  assert.equal(noClock.pixelCount, 0);
  assert.equal(new Set(image(noClock.screens.R)).size, 1);

  const noLED = run(without('res:2'));
  noLED.set('shutter', true);
  settle(noLED);
  assert.equal(noLED.ledCurrent, 0);
  assert.equal(noLED.pixelCount, 96);
});

test('hard shorts and bypassed current limiting inhibit both displays', () => {
  for (const pair of [['uno:5V','uno:GND.2'], ['uno:10','uno:8'], ['uno:7','led:A']]) {
    const copy = structuredClone(diagram);
    copy.connections.push([...pair, 'red']);
    const b = new Bench(copy, chips);
    assert.equal(b.fault, true);
    b.start(sketch);
    b.tick(0.1);
    assert.equal(b.sent, 0);
    assert.equal(b.ledCurrent, 0);
  }
});

test('diagram validation rejects invalid terminals, duplicates and substituted components', () => {
  const pins = terminals(chips);
  validate(diagram, pins);
  for (const wire of [['uno:2', 'lcdL:UNKNOWN'], ['uno:10', 'uno:10'], ['no:part', 'cam:PIX']]) {
    assert.throws(() => validate({ ...diagram, connections: [wire] }, pins));
  }
  const chip = diagram.parts.find(p => p.id === 'cam');
  const others = diagram.parts.filter(p => p.id !== chip.id);
  for (const parts of [others, [...diagram.parts, chip], [...others, { ...chip, type: 'wokwi-led' }]]) {
    assert.throws(() => validate({ ...diagram, parts }, pins));
  }
  assert.throws(() => validate({ ...diagram, connections: Array(181).fill(diagram.connections[0]) }, pins));
});

test('shared GND/VCC corridors fan out so every wire stays visible', async () => {
  const { routePoints, spreadWires } = await import('../dist/glasses/layout.js');
  const { geometry } = await import('../dist/glasses/parts/geometry.js');
  const { types } = await import('../dist/glasses/bench.js');
  const dip = chip => {
    const pins = {};
    chip.pins.forEach((name, index) => {
      if (!name) return;
      const left = index < 4;
      pins[name] = [left ? 0 : 82, 9 + (left ? index : 7 - index) * 10];
    });
    return { pins };
  };
  const pins = {};
  for (const part of diagram.parts) {
    if (part.type === 'wokwi-text') continue;
    const geo = geometry[types[part.id]] || dip(chips[types[part.id]]);
    for (const [pin, [dx, dy]] of Object.entries(geo.pins)) {
      pins[part.id + ':' + pin] = [Number(part.left) + dx, Number(part.top) + dy];
    }
  }
  const pointsList = diagram.connections.map(([a, b, , moves]) => routePoints(pins[a], pins[b], moves));
  const out = spreadWires(pointsList);
  assert.equal(out.length, pointsList.length);
  // The fan-out changes several bus wires but keeps every wire connected to its pins.
  assert.ok(out.some((pts, i) => pts.some((p, j) => p[0] !== pointsList[i][j][0] || p[1] !== pointsList[i][j][1])));
  out.forEach((pts, i) => {
    assert.deepEqual(pts[0], pointsList[i][0]);
    assert.deepEqual(pts.at(-1), pointsList[i].at(-1));
    for (const p of pts) assert.ok(p.every(Number.isFinite));
  });
});
