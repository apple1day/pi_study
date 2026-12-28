import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MirrorBoard } from '../dist/glasses/mirror-board.js';

const read = name => readFileSync(new URL('../dist/glasses/kit/' + name, import.meta.url), 'utf8');
const kit = {
  sketch: read('sketch.ino'),
  diagram: JSON.parse(read('diagram.json')),
  chips: { temple: JSON.parse(read('temple.chip.json')), camera: JSON.parse(read('bridgecam.chip.json')) }
};
function serialBoard() {
  const board = new MirrorBoard(kit, 'usbR', 'uno');
  // Drive by the synthetic clock without a CPU-dependent mid-draw yield.
  board.bench.runner.maxMillisPerTick = 1000;
  board.bench.runner.maxStepsPerTick = 100000;
  board.advance(0);
  return board;
}

test('direct pair completes on submit, never again on advance', () => {
  const board = new MirrorBoard(kit, 'usbL', 'rgb');
  const b = board.bench;
  assert.ok(b.cells.L.plug && !b.cells.R.plug);
  assert.ok(board.submit(new Uint8Array(240 * 135 * 4).fill(255), 0));
  assert.equal(board.advance(100), false);
  assert.ok(board.ready);
  assert.deepEqual(b.finished, [0, 0]);
  for (const lcd of Object.values(b.screens)) assert.equal(lcd.pixels[80 * 240], 0xffff);
});

test('serial pair waits for 8N1 plus both SPI transfers and ignores a second in-flight submit', () => {
  const board = serialBoard(), b = board.bench;
  assert.ok(b.cells.R.plug && !b.cells.L.plug);
  const rgba = new Uint8Array(12 * 8 * 4);
  assert.equal(board.submit(rgba, 0), false);
  assert.equal(board.submit(rgba.fill(255), 1), false);
  assert.equal(board.ready, false);
  const uartMs = 97 * 10 * 1000 / 9600;
  const spiMs = 2 * 96 * (11 + 17 * 17 * 2) * 8000 / 8_000_000;
  assert.equal(board.advance(uartMs - 0.01), false);
  assert.equal(b.generation, 0);
  assert.equal(board.advance(uartMs), false);
  assert.equal(board.advance(uartMs + spiMs - 0.01), false);
  assert.deepEqual(b.finished, [1, 0]);
  assert.equal(b.frames[0], '0'.repeat(96));
  assert.ok(board.advance(500));
  assert.ok(board.ready);
  assert.equal(board.advance(500), false);
  assert.equal(board.advance(1000), false);
  assert.deepEqual(b.finished, [1, 0]);

  board.submit(rgba, 1000);
  board.dispose();
  assert.equal(board.serial, null);
  assert.equal(b.runner, null);
  assert.deepEqual(b.finished, [0, 0]);
  assert.deepEqual(b.frames, [null, null]);
  assert.ok(Object.values(b.screens).every(lcd => !lcd.visible && !lcd.pixels.some(Boolean)));
});

test('the sketch acknowledges only the selected M/E channel, once for each complete pair', () => {
  const b = serialBoard().bench;
  const poll = () => { for (let i = 0; i < 4; i++) b.tick(.06); };
  b.transmit('E' + '1'.repeat(96));
  poll();
  assert.deepEqual(b.finished, [0, 0]);
  b.set('extend', true);
  poll();
  for (const lcd of Object.values(b.screens)) assert.equal(lcd.pixels[88 * 240 + 20], 0x001f);
  b.transmit('M' + '4'.repeat(96));
  poll();
  assert.deepEqual(b.finished, [0, 1]);
  b.set('extend', false);
  poll();
  for (const lcd of Object.values(b.screens)) assert.equal(lcd.pixels[88 * 240 + 20], 0xf800);
  assert.deepEqual(b.finished, [1, 1]);
  assert.deepEqual(b.logs.filter(line => line.startsWith('FRAME_DONE')), ['FRAME_DONE E', 'FRAME_DONE M']);
});
