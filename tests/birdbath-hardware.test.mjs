import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../dist/glasses/birdbath-model.js';

const close = (got, expected) =>
  assert.ok(Math.abs(got - expected) < 1e-9, `${got} should be near ${expected}`);

// A deterministic 2.50 W at 5 V reference load for two panels.
const load = {boardMw:1100, panelMw:700, brightness:100, supply:5, limit:500, minV:4.75};

test('source power equals the board input plus I²R loss for a powered kit', () => {
  const s = evaluate({...load, supply:5.1, resistance:0.4});
  assert.equal(s.signal, true);
  assert.equal(s.eachMw, 700);
  assert.equal(s.demand, 500);
  close(s.drop, 0.2);
  close(s.vin, 4.9);
  close(s.wireLoss, 0.1);
  close(s.watts, 2.55);
  close(s.watts, s.vin * s.demand / 1000 + s.wireLoss);
  const ideal = evaluate({...load, resistance:0});
  assert.equal(ideal.vin, ideal.sourceV);
  assert.equal(ideal.wireLoss, 0);
});

test('loaded voltage threshold includes equality and a shorter cable clears undervoltage', () => {
  const good = evaluate({...load, resistance:0.5});
  const low = evaluate({...load, resistance:0.6});
  assert.equal(good.vin, good.minV);
  assert.ok(good.signal && good.voltageOK && good.currentOK);
  assert.equal(low.status, '板端欠压');
  assert.ok(low.ccOK && low.currentOK && !low.voltageOK);
  assert.equal(low.sourceV, 5);
  close(low.vin, 4.7);
  // Keep the requested operating point available for fault diagnosis.
  assert.equal(low.demand, good.demand);
  assert.equal(low.watts, 0);
  assert.ok(!low.powered && !low.signal && !low.litL && !low.litR);
});

test('round up to the next mA, reject excess current and recover by dimming', () => {
  const bright = evaluate({...load, boardMw:1101, resistance:0.1});
  assert.equal(bright.demand, 501);
  assert.ok(!bright.currentOK && bright.voltageOK && !bright.signal);
  assert.equal(bright.status, '供电不足');
  const dim = evaluate({...load, boardMw:1101, resistance:0.1, brightness:50});
  assert.equal(dim.eachMw, 450);
  assert.equal(dim.demand, 401);
  assert.equal(dim.count, 2);
});

test('physical connection without CC detection cannot energize either end of the cable', () => {
  const s = evaluate({cc:false, hpd:false, aux:false, training:false});
  assert.ok(s.plugged && !s.ccOK && !s.dp && !s.powered);
  assert.equal(s.status, 'CC 未连接');
  for (const key of ['sourceV','demand','drop','vin','wireLoss','watts','count']) assert.equal(s[key], 0, key);
  assert.equal(evaluate({cc:false, cable:'off'}).status, '线缆已拔出');
});

test('a charging cable or non-video port powers standby without entering DP', () => {
  for (const cfg of [{cable:'charge'},{source:'usb'}]) {
    const s = evaluate({...load,...cfg});
    assert.ok(s.powered && s.ccOK && !s.dp && !s.signal);
    assert.equal(s.demand, 100);
    close(s.watts, 0.5);
    assert.equal(s.gbps, 0);
  }
});

test('HPD, AUX display information and link training produce distinct faults after DP entry', () => {
  for (const [cfg,status] of [
    [{hpd:false, aux:false, training:false}, '未检测到显示器'],
    [{aux:false, training:false}, '显示信息读取失败'],
    [{training:false}, 'DP 训练失败']
  ]) {
    const s = evaluate({...load,...cfg});
    assert.equal(s.status, status);
    if (cfg.aux === false && cfg.hpd !== false) assert.match(s.hint, /EDID.*DPCD/);
    assert.ok(s.powered && s.dp && !s.dpReady && !s.signal);
    assert.equal(s.demand, 100);
    assert.equal(s.count, 0);
    assert.equal(s.gbps, 0);
  }
});

test('legacy DP payload and a single 2D stream explain the 60 vs 90 Hz failure', () => {
  const hbr = {laneRate:2.7, lanes:2, blanking:19.36};
  const normal = evaluate({...hbr, hz:60});
  const fast = evaluate({...hbr, hz:90});
  close(normal.payload, 4.32);
  close(normal.activeRate, 2.985984);
  close(normal.transport, 2.985984 * 1.1936);
  assert.ok(normal.bandwidthOK && normal.signal && normal.count === 2);
  assert.ok(fast.timing && !fast.bandwidthOK && !fast.signal);
  assert.equal(fast.status, '带宽预算不足');
  assert.equal(fast.gbps, 0);
  close(fast.activeRate, 4.478976);
  assert.ok(evaluate({...hbr, hz:90, lanes:4}).signal);
  assert.ok(evaluate({...hbr, hz:90, laneRate:5.4}).signal);
  const unsupported = evaluate({...hbr, hz:120, lanes:4, laneRate:5.4});
  assert.ok(unsupported.bandwidthOK && !unsupported.timing && !unsupported.signal);
  assert.equal(unsupported.status, '不支持该时序');
});

test('changing the budget overhead can cross the RBR boundary without changing active video', () => {
  const rbr = {hz:90, lanes:4, laneRate:1.62};
  const pass = evaluate({...rbr, blanking:15});
  const fail = evaluate({...rbr, blanking:16});
  close(pass.payload, 5.184);
  assert.equal(pass.activeRate, fail.activeRate);
  assert.ok(pass.transport < pass.payload && pass.signal);
  assert.ok(fail.transport > fail.payload && !fail.signal);
});

test('removing the optics leaves the active panel load, unlike disconnecting the FPC or losing DP', () => {
  const dark = evaluate({...load, opticsL:false, opticsR:false});
  const absent = evaluate({...load, left:false, right:false});
  const idle = evaluate({...load, hpd:false});
  assert.equal(dark.count, 0);
  assert.ok(dark.signal && dark.litL && dark.litR);
  assert.equal(dark.demand, 500);
  assert.ok(absent.signal && !absent.litL && !absent.litR);
  assert.equal(absent.demand, 220);
  assert.ok(idle.powered && !idle.signal);
  assert.equal(idle.demand, 100);
  assert.ok(dark.drop > absent.drop && absent.drop > idle.drop);
});
