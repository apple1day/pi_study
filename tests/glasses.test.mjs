import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, output, connect, advance } from '../dist/glasses/model.js';

test('wearable HUD is monochrome and survives changing external modes', () => {
  const state = { ...initialState(), hud: 'navigation' };
  assert.deepEqual(output(state), {
    port: null, rgb: false, power: true, charging: false, content: 'navigation', camera: false
  });
  const unplug = connect(connect(state, 'extend'), 'standalone');
  assert.deepEqual(output(unplug), output(state));
});

for (const side of ['left', 'right']) {
  test(side + ' Type-C supports charge-only, mirroring and an independent extended desktop', () => {
    const charge = connect(initialState(), 'charge', side);
    assert.equal(output(charge).port, side);
    assert.equal(output(charge).charging, true);
    assert.equal(output(charge).rgb, false);
    assert.equal(output(charge).content, charge.hud);
    const mirror = connect(charge, 'mirror');
    assert.equal(output(mirror).rgb, true);
    assert.equal(output(mirror).content, mirror.desktop);
    mirror.desktop = 'test';
    assert.equal(output(mirror).content, 'test');
    const extend = connect(mirror, 'extend');
    assert.equal(output(extend).rgb, true);
    assert.equal(output(extend).content, extend.extended);
    extend.desktop = 'landscape';
    assert.equal(output(extend).content, extend.extended);
    assert.equal(output(extend).port, side);
    assert.equal(output(extend).charging, true);
    const moved = connect(extend, 'extend', side === 'left' ? 'right' : 'left');
    assert.notEqual(output(moved).port, side);
    assert.equal(output(moved).content, extend.extended);
  });
}

test('energy advances in both cells, brightness and the camera change drain', () => {
  const state = initialState();
  const base = advance(state, 30);
  assert.ok(base.left < state.left && base.right < state.right);
  assert.ok(advance({ ...state, brightness: 10 }, 30).left > base.left);
  assert.ok(advance({ ...state, camera: true }, 30).right < base.right);
  const wired = advance(connect(state, 'mirror'), 30);
  assert.ok(wired.left > state.left && wired.right > state.right);
  const full = advance(connect(state, 'charge'), 90);
  assert.equal(full.left, 100);
  assert.equal(full.right, 100);
  assert.equal(output(full).charging, false);
  assert.equal(advance(state, NaN), state);
});

test('one cell takes over, then HUD and camera shut down until power returns', () => {
  const state = { ...initialState(), left: 2, right: 40, brightness: 50, camera: true };
  const single = advance(state, 30);
  assert.deepEqual([single.left, single.right], [0, 13]);
  assert.equal(output(single).camera, true);
  const flat = advance(single, 30);
  assert.deepEqual([flat.left, flat.right], [0, 0]);
  assert.equal(output(flat).content, null);
  assert.equal(flat.camera, false);
  const wired = connect(flat, 'mirror');
  assert.equal(output(wired).power, true);
  const unplugged = connect({ ...wired, camera: true }, 'standalone');
  assert.equal(unplugged.camera, false);
  assert.equal(output(unplugged).power, false);
  assert.equal(output(connect(advance(wired, 1), 'standalone')).power, true);
});

test('monochrome, mirror and extended views render the selected sources', async () => {
  const { frame, wearer } = await import('../dist/glasses/screens.js');
  const { device } = await import('../dist/glasses/device.js');
  const { cutaway } = await import('../dist/glasses/cutaway.js');
  const date = new Date(2026, 11, 26, 10, 24);
  const state = { ...initialState(), desktop: 'test', camera: true };
  const mono = frame(output(state).content, state, date);
  assert.match(mono, /10:24/);
  assert.match(mono, /CAM/);
  assert.match(wearer(mono, 80, false), /scenery.svg/);
  assert.equal(frame(null, state, date), '');
  const mirror = connect(state, 'mirror', 'right');
  const testCard = frame(output(mirror).content, mirror, date);
  const props = { ...mirror, ...output(mirror) };
  const pair = device(testCard, props);
  assert.equal(pair.split(testCard).length - 1, 2);
  assert.match(cutaway(props), /已接入/);
  assert.match(cutaway(props), /采集中/);
  assert.match(frame(output(connect(mirror, 'extend')).content, state, date), /传感器监测/);
  const shot = frame('photo', { ...state, transferred: date }, new Date(2026, 11, 26, 11, 37));
  assert.match(shot, /scenery.svg/);
  assert.match(shot, /10:24/);
  assert.doesNotMatch(shot, /11:37/);
});
