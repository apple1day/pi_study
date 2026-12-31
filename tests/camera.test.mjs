import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_VIEW, renderCameraFrame, framePixelToWorld, worldPointToFramePixel,
  frameLuminance, frameAverageColor, frameLineCenter, frameBlobCenter, qrTextInView,
} from '../dist/camera-bridge.js';
import { validateRoverConfig } from '../dist/rover-world.js';
import { PythonRunner } from '../dist/python.js';

const near = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should be close to ${expected}`);
const pixel = (frame, px, py) => [
  frame.data[(py * frame.width + px) * 4], frame.data[(py * frame.width + px) * 4 + 1], frame.data[(py * frame.width + px) * 4 + 2],
];

const LINE = [30, 36, 34];
const QR_LIGHT = [252, 252, 250];

const MAP = [
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
];
const TRACK = [[12.5, 162.5], [87.5, 162.5], [137.5, 152.5], [187.5, 152.5], [237.5, 162.5], [287.5, 162.5]];

function makeWorld({ x = 37.5, y = 162.5, heading = 0, track = TRACK, qr, map = MAP } = {}) {
  const config = validateRoverConfig({
    scenario: 'line', leftMotorId: 'ml', rightMotorId: 'mr', sensorId: 's',
    map, start: { row: 6, col: 1, heading: 0 }, goal: { row: 6, col: 10 },
    cellSize: 25, maxSpeed: 30, wheelBase: 16, radius: 8, track, ...(qr ? { qr } : {}),
  });
  return { enabled: true, config, x, y, heading };
}

test('frame pixel and world point projections invert each other', () => {
  const world = makeWorld();
  for (const [px, py] of [[0, 0], [47, 35], [95, 71], [12, 60]]) {
    const point = framePixelToWorld(world, px, py);
    const back = worldPointToFramePixel(world, point.x, point.y);
    assert.ok(back, `pixel ${px},${py} maps back into the view`);
    near(back.px, px, 1e-6); near(back.py, py, 1e-6);
  }
});

test('renderCameraFrame draws ground, track line, obstacles and QR markers', () => {
  const frame = renderCameraFrame(makeWorld());
  assert.equal(frame.width, CAMERA_VIEW.width);
  assert.equal(frame.height, CAMERA_VIEW.height);
  assert.equal(frame.data.length, CAMERA_VIEW.width * CAMERA_VIEW.height * 4);
  const sky = pixel(frame, 0, 0), line = pixel(frame, 47, 71);
  assert.ok(sky[0] > 200 && sky[1] > 200, `ground is bright, got ${sky}`);
  assert.ok(line[0] < 60 && line[1] < 60, `track is dark, got ${line}`);
  const blocked = renderCameraFrame(makeWorld({ map: MAP.map((row, i) => i === 6 ? '000100000000' : row) }));
  const wall = pixel(blocked, 47, 60);
  assert.ok(wall[0] < 140 && wall[2] < 140, `obstacle is grey-green, got ${wall}`);
  const tagged = renderCameraFrame(makeWorld({ qr: [{ x: 80, y: 162.5, text: 'X' }] }));
  assert.deepEqual(pixel(tagged, 47, 65), QR_LIGHT, 'QR marker renders near the centre column');
  assert.deepEqual(pixel(tagged, 47, 68), [12, 14, 14], 'QR marker keeps its dark centre');
});

test('frameLuminance measures overall brightness in 0–1', () => {
  const onTrack = frameLuminance(renderCameraFrame(makeWorld()));
  assert.ok(onTrack > 0.7 && onTrack < 0.95, `mostly bright ground with a dark line: ${onTrack}`);
  const noTrack = frameLuminance(renderCameraFrame(makeWorld({ y: 130 })));
  assert.ok(noTrack > 0.9, `ground-only frame is brighter: ${noTrack}`);
});

test('frameLineCenter returns the normalised track position or null', () => {
  near(frameLineCenter(renderCameraFrame(makeWorld())), 0.5, 0.03);
  near(frameLineCenter(renderCameraFrame(makeWorld({ y: 157.5 }))), 0.625, 0.03, 'line right of the camera reads above centre');
  assert.equal(frameLineCenter(renderCameraFrame(makeWorld({ y: 130 }))), null);
});

test('frameAverageColor averages a normalised region', () => {
  const world = makeWorld({ y: 110, track: [[12.5, 162.5], [287.5, 162.5]] });
  const color = frameAverageColor(renderCameraFrame(world), 0, 0, 1, 1);
  assert.ok(color.every((value, index) => Math.abs(value - [233, 238, 231][index]) <= 2), `ground average ${color}`);
  near(frameAverageColor(renderCameraFrame(world), 0.25, 0.25, 0.75, 0.75)[0], 233, 3);
});

test('frameBlobCenter locates a coloured marker and rejects absent colours', () => {
  const world = makeWorld({ qr: [{ x: 80, y: 162.5, text: 'T' }] });
  const center = frameBlobCenter(renderCameraFrame(world), 252, 252, 250, 5);
  assert.ok(center, 'white QR marker found with a tight tolerance');
  near(center[0], 0.5, 0.03);
  assert.ok(center[1] > 0.9, `marker sits in the lower half: ${center[1]}`);
  assert.equal(frameBlobCenter(renderCameraFrame(world), 255, 0, 0, 30), null, 'no red object in view');
});

test('qrTextInView only reads tags fully inside the camera view', () => {
  const world = makeWorld({ qr: [{ x: 70, y: 162.5, text: 'AHEAD' }, { x: 10, y: 162.5, text: 'BEHIND' }, { x: 70, y: 185, text: 'SIDE' }] });
  assert.equal(qrTextInView(world), 'AHEAD');
  assert.equal(qrTextInView(makeWorld({ y: 100 })), null, 'camera pointing away reads nothing');
});

test('validateRoverConfig accepts line tracks and QR tags, rejecting invalid data', () => {
  const base = {
    scenario: 'line', leftMotorId: 'ml', rightMotorId: 'mr', sensorId: 's',
    map: MAP, start: { row: 6, col: 1, heading: 0 }, goal: { row: 6, col: 10 },
    cellSize: 25, maxSpeed: 30, wheelBase: 16, radius: 8,
  };
  assert.throws(() => validateRoverConfig(base), /rover\.track/);
  assert.throws(() => validateRoverConfig({ ...base, track: [[0, 0]] }), /2–300/);
  assert.throws(() => validateRoverConfig({ ...base, track: [[0, 0], [500, 0]] }), /超出场地/);
  assert.throws(() => validateRoverConfig({ ...base, track: TRACK, qr: [{ x: 10, y: 10, text: '' }] }), /无效/);
  const config = validateRoverConfig({ ...base, track: TRACK, qr: [{ x: 262.5, y: 162.5, text: 'FINISH' }] });
  assert.deepEqual(config.track, TRACK);
  assert.deepEqual(config.qr, [{ x: 262.5, y: 162.5, text: 'FINISH' }]);
  const drive = validateRoverConfig({ ...base, scenario: 'drive' });
  assert.equal(drive.track, undefined, 'track stays optional outside the line scenario');
});

test('pi_lab.camera exposes frame readings through the teaching runner', () => {
  const world = makeWorld({ qr: [{ x: 70, y: 162.5, text: 'X' }] });
  const logs = [];
  const runner = new PythonRunner({
    cameraFrame: () => renderCameraFrame(world),
    cameraQRText: () => qrTextInView(world),
    log: text => logs.push(String(text)),
  });
  runner.start([
    'from pi_lab import camera',
    'print(camera.width)',
    'print(camera.height)',
    'print(camera.line_center())',
    'print(camera.average_color(0.0, 0.0, 1.0, 1.0))',
    'print(camera.qr_text())',
  ].join('\n'));
  runner.maxMillisPerTick = 1000;
  runner.tick(0);
  assert.equal(runner.lastError, null, runner.lastError?.toString());
  assert.deepEqual(logs.slice(0, 2), ['96', '72']);
  near(Number(logs[2]), 0.5, 0.03);
  assert.ok(logs[3].startsWith('['), `average_color returns a list: ${logs[3]}`);
  assert.equal(logs[4], 'X');
});

test('pi_lab.camera fails clearly when no rover scene provides a frame', () => {
  const runner = new PythonRunner({ log: () => {} });
  runner.start('from pi_lab import camera\nprint(camera.line_center())');
  // As above, allow the import and the camera call to run in one tick on busy CI hosts.
  runner.maxMillisPerTick = 1000;
  runner.tick(0);
  assert.ok(runner.lastError, 'reading the camera without a scene is an error');
  assert.match(String(runner.lastError), /pi_lab\.camera/);
});
