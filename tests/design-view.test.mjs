import test from 'node:test';
import assert from 'node:assert/strict';
import { designComponentSVG, cameraConnectionSVG } from '../dist/design-view.js';
import { DESIGN_COMPONENTS, DIGITAL_SENSOR_TYPES, PROTOCOL_SENSOR_TYPES } from '../dist/design-components.js';
import { cameraConnections, CAMERA_COMPONENTS } from '../dist/camera-design.js';
import { COMPONENTS, Circuit } from '../dist/simulator.js';

const component = (id, type, props = {}, x = 650, y = 100) => ({ id, type, props, x, y });
const wire = (from, to) => ({ id: `${from}_${to}`, from, to });
const freeze = value => {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
};
const sensorFixture = type => {
  const meta = DESIGN_COMPONENTS[type], sensor = component('sensor1', type, { ...meta.defaults });
  const project = { board: 'pi5', components: [sensor], wires: [wire(meta.power.voltage === 5 ? 'pi:2' : 'pi:1', 'sensor1:VCC'), wire('pi:6', 'sensor1:GND'), wire('sensor1:OUT', 'pi:11')] };
  const circuit = new Circuit(project); circuit.configurePin(17, 'in', meta.defaults.activeLow ? 'up' : 'down');
  return { sensor, project, circuit, render: () => designComponentSVG(sensor, circuit.evaluate().components.sensor1, meta) };
};

test('only the nine new types override the existing component view', () => {
  for (const value of [null, undefined, {}, { type: 'led' }, { type: 'bme280' }, { type: 'toString' }, { type: '__proto__' }, { type: 5 }]) assert.equal(designComponentSVG(value), null);
  for (const type of [...Object.keys(DESIGN_COMPONENTS), ...Object.keys(CAMERA_COMPONENTS)]) {
    const result = designComponentSVG(component('part', type));
    assert.equal(typeof result.body, 'string', type);
    assert.equal(typeof result.status, 'string', type);
    assert.ok(!result.body.includes('<svg'), 'the caller owns the SVG viewport and outer translation');
  }
});

test('digital sensor views reflect real trigger, power and OUT states and expose accessible toggles', () => {
  for (const type of DIGITAL_SENSOR_TYPES) {
    const { sensor, project, circuit, render } = sensorFixture(type);
    let view = render();
    assert.match(view.body, /data-sensor-toggle="sensor1"/);
    assert.match(view.body, /role="button" tabindex="0" aria-pressed="false"/);
    assert.match(view.body, /未触发/);
    assert.ok(view.body.includes(`${DESIGN_COMPONENTS[type].power.voltage}V 供电`));
    sensor.props.triggered = true;
    const state = circuit.evaluate().components.sensor1;
    view = render();
    assert.match(view.body, /aria-pressed="true"/);
    assert.match(view.body, />触发<\/text>/);
    assert.ok(view.body.includes(`OUT ${state.outputLevel} · ${state.outputLevel ? '3.3' : '0'}V`));
    assert.ok(!view.body.includes('OUT 1 · 5V'));
    project.wires.shift();
    view = render();
    assert.match(view.body, /未供电/);
    assert.match(view.body, /OUT 悬空/);
    assert.match(view.body, /aria-pressed="true"/, 'the stimulus toggle remains selected while its power is disconnected');
    assert.match(view.status, /检查供电/);
  }
});

test('a GPIO conflict is not displayed as a healthy sensor output', () => {
  const { sensor, circuit, render } = sensorFixture('pir_sensor');
  sensor.props.triggered = true; circuit.configurePin(17, 'out'); circuit.setPin(17, 1);
  assert.equal(circuit.evaluate().fault, true);
  const view = render();
  assert.match(view.status, /检查供电或 OUT 接线/);
  assert.match(view.body, /OUT 悬空/);
  assert.ok(!view.body.includes('OUT 1 · 3.3V'));
});

test('protocol sensors visibly distinguish wiring practice from measurements', () => {
  for (const type of PROTOCOL_SENSOR_TYPES) {
    const part = component('module', type, { temperature: 72, lux: 1234, distanceCm: 88 });
    const view = designComponentSVG(part, { powered: true, temperature: 72, lux: 1234, distanceCm: 88 }, COMPONENTS[type]);
    assert.match(view.body, /data-design-kind="protocol-sensor"/);
    assert.match(view.body, /仅接线/);
    assert.match(view.body, /未实现读数/);
    assert.equal(view.status, '供电已连接 · 协议驱动未实现');
    assert.doesNotMatch(view.body, /72°C|1234 lux|88 cm/);
    assert.doesNotMatch(view.body, /data-sensor-toggle|data-endpoint/);
    assert.equal(designComponentSVG(part, { powered: false }).status, '未正确供电 · 协议驱动未实现');
  }
});

test('camera bodies show lenses and interface-only labels for assigned, conflicting and missing ports', () => {
  for (const type of Object.keys(CAMERA_COMPONENTS)) {
    const part = component('camera', type);
    const project = { board: 'pi5', components: [part], wires: [] };
    const state = new Circuit(project).evaluate().components.camera;
    const view = designComponentSVG(part, state);
    assert.ok(view.body.includes(type === 'csi_camera' ? 'CSI · 接口设计' : 'USB · 接口设计'));
    assert.match(view.body, /无视频采集/);
    assert.match(view.body, /<circle /);
    assert.match(view.status, /设计连接/);
    assert.doesNotMatch(view.body, /data-endpoint|data-sensor-toggle/);
    assert.match(designComponentSVG(part, { state: 'conflict' }).status, /接口占用冲突/);
    assert.match(designComponentSVG(part, { state: 'incompatible' }).status, /接口不兼容/);
    assert.match(designComponentSVG(part, { state: 'unassigned' }).status, /未分配接口/);
  }
});

test('relative SVG escapes sensor IDs and labels and remains finite for malformed display data', () => {
  const id = `sensor<&"'`, label = `触发 <&"'`;
  const meta = { ...DESIGN_COMPONENTS.pir_sensor, width: NaN, height: Infinity, color: 'invalid"color', triggerLabel: label };
  const state = { triggered: true, powered: true, outputLevel: NaN };
  const view = designComponentSVG(component(id, 'pir_sensor'), state, meta);
  assert.ok(view.body.includes('data-sensor-toggle="sensor&lt;&amp;&quot;&#39;"'));
  assert.ok(view.body.includes('触发 &lt;&amp;&quot;&#39;'));
  assert.ok(!view.body.includes(id));
  assert.ok(!view.body.includes(label));
  assert.doesNotMatch(view.body, /NaN|Infinity|invalid"color/);
  assert.match(view.body, /OUT 未就绪/);
  assert.doesNotMatch(designComponentSVG(component('sensor', 'ir_sensor'), null, null).body, /NaN|undefined/);
});

test('component rendering is pure and does not invent GPIO terminals or update model state', () => {
  for (const type of [...Object.keys(DESIGN_COMPONENTS), ...Object.keys(CAMERA_COMPONENTS)]) {
    const part = freeze(component('part', type));
    const state = freeze({ powered: true, triggered: true, outputLevel: 1, connected: true });
    const meta = COMPONENTS[type], before = JSON.stringify({ part, state, meta });
    const one = designComponentSVG(part, state, meta), two = designComponentSVG(part, state, meta);
    assert.deepEqual(one, two);
    assert.equal(JSON.stringify({ part, state, meta }), before);
    assert.doesNotMatch(one.body, /data-endpoint|data-wire/);
  }
});

test('camera paths use each board profile endpoint and the camera left midpoint', () => {
  for (const [board, type, port, start] of [
    ['pi4b', 'csi_camera', 'csi', 'M353 447'],
    ['pi5', 'csi_camera', 'cam0', 'M411 456.5'],
    ['pi5', 'csi_camera', 'cam1', 'M450 456.5'],
    ['pi4b', 'usb_camera', 'usb2-1', 'M550 457.5'],
    ['pi5', 'usb_camera', 'usb2-1', 'M550 317.5'],
  ]) {
    const part = component('camera', type, { port }, 650, 100);
    const project = { board, components: [part], wires: [] };
    const svg = cameraConnectionSVG(project);
    assert.ok(svg.includes(`d="${start} C`), `${board} ${port}`);
    assert.ok(svg.includes('650 159"'), `${board} ${port} uses component left midpoint`);
    assert.ok(svg.includes(`data-camera-port="${port}"`));
    assert.match(svg, /stroke="#8963b3"/);
    assert.match(svg, /data-camera-open="camera"/);
    assert.match(svg, /role="button" tabindex="0"/);
    assert.match(svg, /设计连接/);
    assert.doesNotMatch(svg, /data-endpoint|data-wire/);
    assert.deepEqual(project.wires, []);
  }
});

test('conflicting cameras retain their endpoint paths and have explicit red conflict markings', () => {
  const project = { board: 'pi4b', components: [component('one', 'csi_camera', { port: 'csi' }, 650, 100), component('two', 'csi_camera', { port: 'csi' }, 850, 300)], wires: [] };
  const svg = cameraConnectionSVG(project);
  assert.equal((svg.match(/data-camera-status="conflict"/g) || []).length, 2);
  assert.equal((svg.match(/data-camera-open=/g) || []).length, 2);
  assert.match(svg, /stroke="#c94e58"/);
  assert.match(svg, /设计连接 · 冲突/);
  assert.doesNotMatch(svg, /stroke="#8963b3"/);
  assert.ok(svg.includes('M353 447 C'));
  assert.ok(svg.includes('850 359"'));
});

test('unassigned or incompatible cameras never receive fabricated paths', () => {
  for (const [board, props] of [['pi4b', { port: 'none' }], ['pi4b', { port: 'cam0' }], ['pi5', { port: 'usb2-1' }]]) {
    assert.equal(cameraConnectionSVG({ board, components: [component('camera', 'csi_camera', props)], wires: [] }), '');
  }
  const project = { board: 'pi4b', components: [component('one', 'csi_camera'), component('two', 'csi_camera')], wires: [] };
  assert.equal(cameraConnections(project).connections.filter(c => c.status === 'assigned').length, 1);
  assert.equal((cameraConnectionSVG(project).match(/data-camera-open=/g) || []).length, 1);
  assert.equal(cameraConnectionSVG({ board: 'pi5', components: [component('sensor', 'pir_sensor')], wires: [] }), '');
  assert.equal(cameraConnectionSVG(null), '');
});

test('camera view ignores non-finite or extreme geometry and escapes action attributes', () => {
  for (const [x, y] of [[NaN, 100], [650, Infinity], ['650', 100], [Number.MAX_VALUE, 100]]) {
    assert.equal(cameraConnectionSVG({ board: 'pi5', components: [component('camera', 'csi_camera', {}, x, y)], wires: [] }), '');
  }
  const id = `camera<&"'`;
  const svg = cameraConnectionSVG({ board: 'pi5', components: [component(id, 'csi_camera')], wires: [] });
  assert.ok(svg.includes('data-camera-open="camera&lt;&amp;&quot;&#39;"'));
  assert.ok(!svg.includes(id));
  assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
});

test('camera paths are derived without project mutation and follow later component movement', () => {
  const project = freeze({ board: 'pi5', components: [component('camera', 'csi_camera')], wires: [wire('pi:11', 'pi:13')] });
  const before = JSON.stringify(project), first = cameraConnectionSVG(project);
  assert.equal(cameraConnectionSVG(project), first);
  assert.equal(JSON.stringify(project), before);
  const moved = structuredClone(project); moved.components[0].x = 900; moved.components[0].y = 250;
  const second = cameraConnectionSVG(moved);
  assert.notEqual(second, first);
  assert.ok(second.includes('900 309"'));
  assert.ok(second.includes('M411 456.5 C'));
  assert.deepEqual(moved.wires, project.wires);
});
