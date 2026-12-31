import test from 'node:test';
import assert from 'node:assert/strict';
import { activateBoardPins, Circuit } from '../dist/simulator.js';
import { glassesProject } from '../dist/lessons.js';
import { Capture } from '../dist/capture.js';

function bench(t, options = {}, level = 100, storage = 'sd') {
  const project = glassesProject(storage);
  activateBoardPins(project.board);
  t.after(() => activateBoardPins('pi4b'));
  const props = id => project.components.find(c => c.id === id).props;
  const battery = props('lipo1');
  battery.level = level;
  project.cameraPower = options;
  const circuit = new Circuit(project);
  circuit.setPin(4, 1);
  return {project, battery, props, capture: new Capture(circuit), read: () => circuit.evaluate()};
}

test('USB-C powers TF without a pack only on the correctly terminated orientation', t => {
  const {read, project, capture, battery} = bench(t, {connected:false, usb:true, cc2:0}, 45);
  const state = read();
  assert.ok(state.captureLight && state.components.sd1.mounted);
  assert.equal(state.pins[14].voltage, 5);
  assert.equal(state.components.lipo1.connected, false);
  assert.equal(capture.photo().name, 'IMG_0001.JPG');
  capture.tick(60);
  assert.equal(battery.level, 45);
  project.cameraPower.orientation = 2;
  for (const rd of [0, 2550]) {
    project.cameraPower.cc2 = rd;
    const off = read();
    assert.equal(off.energy.reading.source, 'off');
    assert.equal(off.pins[14].voltage, null);
    assert.equal(off.components.sd1.mounted, false);
    assert.throws(() => capture.photo());
  }
  assert.equal(capture.photos, 1);
});

test('a correctly wired empty pack precharges, loss of its return stops charging', t => {
  const {read, project, capture, battery} = bench(t, {usb:true}, 0);
  assert.equal(read().energy.reading.phase, 'precharge');
  capture.tick(60);
  const gained = battery.level;
  assert.ok(gained > 0 && gained < 5);
  project.wires = project.wires.filter(w => w.from !== 'lipo1:N');
  assert.equal(read().energy.packWired, false);
  capture.tick(60);
  assert.equal(battery.level, gained);
});

test('valid USB-C cannot bypass a short, unprotected pack or backfeed', t => {
  for (const damage of [
    b => b.project.wires.push({from:'lipo1:P', to:'lipo1:N'}),
    b => b.battery.protected = false,
    b => b.project.wires.push({from:'pi:14', to:'pi:12'})
  ]) {
    const b = bench(t, {usb:true}, 45);
    damage(b);
    assert.equal(b.read().fault, true);
    assert.throws(() => b.capture.photo());
    b.capture.tick(60);
    assert.equal(b.battery.level, 45);
    assert.equal(b.capture.photos, 0);
  }
});

test('Host mode isolates Type-C and requires the protected boost branch', t => {
  const {read, project, capture} = bench(t, {usb:true}, 60, 'usb');
  const state = read();
  assert.equal(state.energy.reading.source, 'battery');
  assert.equal(state.pins[14].voltage, null);
  assert.equal(state.components.usb1.voltage, 5);
  assert.ok(state.captureLight && state.components.usb1.mounted);
  project.cameraPower.connected = false;
  assert.equal(read().components.usb1.mounted, false);
  assert.throws(() => capture.start());
});

test('a photo charges exactly two seconds of energy before standby resumes', t => {
  const {battery, capture} = bench(t, {capacity:200, photo:180, standby:3});
  capture.photo();
  assert.equal(battery.level, 99.95);
  capture.tick(2);
  assert.equal(battery.level, 99.95);
  capture.tick(120);
  assert.ok(Math.abs(battery.level - 99.90) < 1e-8);
});

test('at 60x only 36 seconds fit above 20% reserve and the clip closes once', t => {
  const {project, capture, battery, props, read} = bench(t, {speed:60, capacity:200, video:200}, 21);
  const free = props('sd1').freeMb;
  capture.start();
  capture.tick(.3);
  assert.equal(capture.recordSeconds, 18);
  const saved = capture.tick(1);
  assert.deepEqual(saved, {seconds:36, name:'VID_0001.AVI'});
  assert.equal(battery.level, 20);
  assert.ok(Math.abs(free - props('sd1').freeMb - 36 * .45) < 1e-8);
  assert.equal(read().captureLight, false);
  assert.throws(() => capture.stop());
  assert.deepEqual(project.cameraLog.files, [{...saved, storage:'sd'}]);
});

test('a protection trip aborts recording without journaling a successful clip', t => {
  const {project, capture, read} = bench(t, {usb:true});
  capture.start();
  capture.tick(1);
  project.cameraPower.fault = 'short';
  assert.throws(() => capture.tick(1), /录像中断/);
  assert.equal(capture.recording, false);
  assert.equal(project.cameraLog?.files.length ?? 0, 0);
  project.cameraPower.fault = 'none';
  assert.equal(read().captureLight, false);
});

test('VBUS and capture follow the same source when an active load exceeds the port budget', t => {
  const {capture,read,battery}=bench(t,{usb:true,limit:100},65);
  assert.equal(read().pins[14].voltage,5);
  capture.start();
  assert.equal(read().energy.reading.source,'battery');
  assert.equal(read().pins[14].voltage,null);
  capture.tick(1);
  assert.ok(battery.level<65);
  capture.stop();
  assert.equal(read().pins[14].voltage,5);
});
