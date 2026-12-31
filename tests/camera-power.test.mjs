import test from 'node:test';
import assert from 'node:assert/strict';
import { powerDefaults, powerConfig, cameraPower } from '../dist/camera-power.js';

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' ≠ ' + expected);
}
const fast = 24000 / 220;

test('power settings are independent, finite, bounded and whitelisted', () => {
  const defaults = powerDefaults();
  assert.deepEqual(powerConfig(null), defaults);
  defaults.soc = 9;
  assert.equal(powerDefaults().soc, 100);
  const config = powerConfig({
    capacity: -1, soc: 130, standby: 0, photo: 2020, video: NaN, cc1: Infinity,
    cc2: '2550', connected: false, usb: 'false', fault: 'constructor', injected: 1,
    orientation: '2', speed: '600', limit: 777, chargeRate: '0.5'
  });
  assert.deepEqual(config, {...powerDefaults(), capacity: 50, standby: .01, photo: 1000,
    connected: false, cc1: 0, cc2: 2550, orientation: 2, speed: 600, chargeRate: .5});
  assert.deepEqual(powerConfig(config), config);
  assert.deepEqual(powerConfig({capacity: 5000, soc: -10, standby: 101, video: -1}),
    {...powerDefaults(), capacity: 2000, soc: 0, standby: 100, video: 1});
});

test('battery-only estimates use the 20% reserve once and a two-second photo', () => {
  const s = cameraPower({}, 'video');
  assert.equal(s.source, 'battery');
  assert.equal(s.batMa, 200);
  assert.equal(s.mw, 740);
  assert.equal(s.minutes, 48);
  assert.equal(s.videoMinutes, 48);
  assert.equal(s.standbyMinutes, 3200);
  assert.equal(s.photos, 1600);
  const config = Object.freeze({...powerDefaults(), speed: 600});
  const photo = cameraPower(config, 'photo', 2);
  close(photo.consumedMah, .1);
  close(photo.soc, 99.95);
  close(photo.mAh + photo.consumedMah, 200);
  assert.equal(photo.photos, 1599);
  assert.equal(cameraPower(config, 'standby', 3600).soc, 98.5);
  assert.equal(cameraPower(config, 'video', -1).soc, 100);
  assert.equal(cameraPower(config, 'video', NaN).soc, 100);
});

test('each orientation needs its own Rd and tying CC1 to CC2 blocks both', () => {
  for (const orientation of [1, 2]) {
    for (const bad of [0, 1000, 2550, 10000]) {
      const config = {usb: true, orientation, ['cc' + orientation]: bad};
      const fail = cameraPower(config);
      assert.equal(fail.rd, bad);
      assert.equal(fail.source, 'battery');
      assert.equal(fail.usbOK, false);
      assert.ok(fail.warning.includes('CC' + orientation));
      const reversed = cameraPower({...config, orientation: 3 - orientation});
      assert.equal(reversed.source, 'usb');
      assert.equal(reversed.rd, 5100);
    }
    const tied = cameraPower({usb: true, shortCC: true, orientation});
    assert.equal(tied.ccOK, false);
    assert.equal(tied.usbMa, 0);
    assert.match(tied.warning, /短接/);
  }
});

test('USB can power TF capture without a pack, but not USB Host storage', () => {
  for (const [connected, packOK] of [[false, true], [true, false]]) {
    const config = {usb: true, connected, soc: 40};
    const tf = cameraPower(config, 'video', 60, 'sd', packOK);
    assert.equal(tf.source, 'usb');
    assert.equal(tf.packOK, false);
    assert.equal(tf.canCapture, true);
    assert.equal(tf.chargeMa, 0);
    assert.equal(tf.soc, 40);
    assert.equal(tf.volts, 0);
    assert.equal(tf.videoMinutes, 0);
    close(tf.usbMa, 740 / (5 * .9));
    const host = cameraPower(config, 'video', 60, 'usb', packOK);
    assert.equal(host.source, 'off');
    assert.equal(host.stop, true);
    assert.match(host.warning, /Host/);
  }
  const battery = cameraPower({usb: true}, 'video', 36, 'usb');
  assert.equal(battery.source, 'battery');
  assert.equal(battery.soc, 99);
  assert.equal(battery.usbMa, 0);
});

test('a weak USB port or underspecified battery cannot silently reprogram IREF', () => {
  const config = {usb: true, soc: 40, limit: 100};
  const powerOnly = cameraPower(config, 'standby', 60);
  assert.equal(powerOnly.soc, 40);
  assert.equal(powerOnly.chargeMa, 0);
  assert.equal(powerOnly.source, 'usb');
  assert.ok(powerOnly.usbMa < 100);
  assert.match(powerOnly.warning, /预算/);
  const fallback = cameraPower(config, 'video', 36);
  assert.equal(fallback.source, 'battery');
  assert.equal(fallback.soc, 39);
  const blocked = cameraPower({...config, limit: 500, chargeRate: .5}, 'photo', 2);
  assert.equal(blocked.allowedChargeMa, 100);
  assert.equal(blocked.chargeMa, 0);
  assert.equal(blocked.batMa, 0);
  assert.match(blocked.warning, /倍率/);
  const charging = cameraPower({...config, limit: 500, capacity: 300, chargeRate: .5});
  close(charging.chargeMa, fast);
});

test('CC adds charge independent of USB-powered workload and respects signed current', () => {
  const config = {usb: true, soc: 20};
  for (const mode of ['standby', 'photo', 'video']) {
    const s = cameraPower(config, mode, 600);
    assert.equal(s.phase, 'cc');
    close(s.chargeMa, fast);
    close(s.batMa, -fast);
    close(s.usbMa, s.mw / 4.5 + fast);
    close(s.consumedMah, -fast / 6);
    close(s.mAh + s.consumedMah, 40);
    assert.equal(s.canCapture, true);
  }
});

test('precharge, CC and taper integrate across boundaries with no step-size dependency', () => {
  const config = {usb: true, soc: 0};
  const low = cameraPower(config, 'standby', 60);
  assert.equal(low.phase, 'precharge');
  close(low.chargeMa, fast * .075);
  close(low.consumedMah, -fast * .075 / 60);
  const cv = cameraPower({...config, soc: 90});
  assert.equal(cv.phase, 'cv');
  close(cv.chargeMa, fast * .5325);
  assert.equal(cv.volts, 4.2);
  const once = cameraPower(config, 'standby', 10500);
  assert.equal(once.phase, 'cv');
  let soc = 0, sum = 0;
  for (let i = 0; i < 1050; i++) {
    const s = cameraPower({...config, soc}, 'standby', 10);
    sum += s.consumedMah;
    soc = s.soc;
  }
  close(soc, once.soc);
  close(sum, once.consumedMah);
  const full = cameraPower(config, 'standby', 86400);
  assert.equal(full.phase, 'full');
  assert.equal(full.soc, 100);
  assert.equal(full.chargeMa, 0);
  assert.equal(full.batMa, 0);
  assert.equal(full.consumedMah, -200);
  assert.equal(cameraPower({...config, soc: 100}, 'video', 600).consumedMah, 0);
});

test('reserve clips only the recorded interval, then standby can run to cutoff', () => {
  const clip = cameraPower({soc: 21}, 'video', 600);
  assert.equal(clip.secondsUsed, 36);
  assert.equal(clip.stop, true);
  assert.equal(clip.trip, '');
  assert.equal(clip.soc, 20);
  assert.equal(clip.consumedMah, 2);
  assert.equal(clip.loadMa, 3);
  assert.equal(clip.minutes, 0);
  const reject = cameraPower({soc: 15}, 'photo', 2);
  assert.equal(reject.secondsUsed, 0);
  assert.equal(reject.soc, 15);
  assert.equal(reject.canCapture, false);
  const empty = cameraPower({soc: clip.soc}, 'standby', 50000);
  assert.equal(empty.secondsUsed, 48000);
  assert.equal(empty.soc, 0);
  assert.equal(empty.consumedMah, 40);
  assert.equal(empty.source, 'off');
  assert.equal(empty.loadMa, 0);
  assert.match(empty.trip, /过放/);
});

test('injected faults isolate both supplies until cleared without changing charge', () => {
  const cases = {overcharge: /过充/, overdischarge: /过放/, overcurrent: /过流/, short: /短路/, hot: /过温/};
  for (const [fault, message] of Object.entries(cases)) {
    for (const usb of [true, false]) {
      const s = cameraPower({usb, fault, soc: 60}, 'video', 500);
      assert.match(s.trip, message);
      assert.equal(s.stop, true);
      assert.equal(s.source, 'off');
      assert.equal(s.soc, 60);
      assert.deepEqual([s.chargeMa, s.batMa, s.usbMa, s.mw], [0, 0, 0, 0]);
    }
  }
});
