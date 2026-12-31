import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, evaluate, fitFrame } from '../dist/glasses/birdbath-model.js';

test('one 1080p RGB888 stream feeds both eyes, diagonal FOV is not horizontal', () => {
  const s = evaluate();
  assert.equal(s.count, 2);
  assert.equal(s.gbps, 2.985984);
  assert.equal(Math.round(s.inches), 124);
  assert.equal(s.width.toFixed(2), '2.75');
  assert.equal(evaluate({distance:2}).inches, s.inches / 2);
  assert.equal(evaluate({source:'mac', hz:90}).gbps, s.gbps * 1.5);
  assert.equal(evaluate({hz:120}).signal, false);
});

test('power and DP input fail independently', () => {
  for (const config of [{cable:'off'}, {source:'lightning'}, {board:false}]) {
    const s = evaluate(config);
    assert.equal(s.watts, 0);
    assert.equal(s.count, 0);
    assert.equal(s.demand, 0);
  }
  for (const config of [{source:'usb'}, {cable:'charge'}]) {
    const s = evaluate(config);
    assert.ok(s.powered && !s.signal);
    assert.equal(s.count, 0);
    assert.equal(s.gbps, 0);
  }
  const demand = evaluate().demand;
  assert.ok(!evaluate({limit:demand-1}).powered);
  assert.ok(evaluate({limit:demand}).powered);
  assert.ok(evaluate({limit:500,brightness:40}).signal);
  assert.ok(!evaluate({limit:500,brightness:100}).signal);
});

test('independent ribbon and optical failures, including combinations', () => {
  for (let mask = 0; mask < 16; mask++) {
    const state = Object.fromEntries(['left','right','opticsL','opticsR'].map((key,i) => [key, !!(mask & 1<<i)]));
    const s = evaluate(state);
    assert.equal(s.litL, state.left);
    assert.equal(s.litR, state.right);
    assert.equal(s.visibleL, state.left && state.opticsL);
    assert.equal(s.visibleR, state.right && state.opticsR);
    assert.equal(evaluate({...state, cable:'off'}).count, 0);
  }
  assert.equal(evaluate({opticsR:false}).watts, evaluate().watts);
  assert.ok(evaluate({right:false}).watts < evaluate().watts);
  assert.deepEqual(evaluate(), evaluate(defaults));
});

test('phone and wide video are centered without cropping', () => {
  assert.deepEqual(fitFrame(540,960,960,540), [328,0,304,540]);
  assert.deepEqual(fitFrame(1920,1080,960,540), [0,0,960,540]);
  assert.deepEqual(fitFrame(2400,1080,960,540), [0,54,960,432]);
});
