import test from 'node:test';
import assert from 'node:assert/strict';
import {PythonRunner, API_SUPPORTED} from '../dist/python.js';
import {Circuit, COMPONENTS, PINS} from '../dist/simulator.js';
import {DESIGN_TEMPLATES, createDesignDocument} from '../dist/design-templates.js';
import {cameraConnections} from '../dist/camera-design.js';

const clone = value => JSON.parse(JSON.stringify(value));
const boards = ['pi4b', 'pi5'];
const templateIds = ['blank', 'pir_led', 'ir_led', 'camera_csi', 'camera_usb', 'camera_motion'];

function fixture({project, level = 0} = {}) {
  const circuit = project ? new Circuit(project) : null;
  const logs = [], configurations = [], outputs = [];
  let reading = level;
  const runner = new PythonRunner({
    configurePin(pin, mode, pull) {
      configurations.push({pin, mode, pull});
      circuit?.configurePin(pin, mode, pull);
    },
    setPin(pin, value) { outputs.push({pin, value}); circuit?.setPin(pin, value); },
    readPin(pin) { return circuit ? circuit.readPin(pin) : reading; },
    log(message) { logs.push(message); },
  });
  // These test functional behaviour, not the already tested browser time budget.
  runner.maxMillisPerTick = 1000;
  return {
    runner, circuit, logs, configurations, outputs,
    level(value) { reading = value; },
    start(source) { runner.start(source); runner.tick(0); },
  };
}

test('all six design templates produce valid independent documents on both boards', () => {
  assert.deepEqual(DESIGN_TEMPLATES.map(template => template.id), templateIds);
  assert.ok(Object.isFrozen(DESIGN_TEMPLATES));
  assert.ok(DESIGN_TEMPLATES.every(Object.isFrozen));
  const expectedCounts = {blank: [0, 0], pir_led: [3, 6], ir_led: [3, 6], camera_csi: [1, 0], camera_usb: [1, 0], camera_motion: [4, 6]};
  for (const board of boards) for (const template of templateIds) {
    const options = {board, template, title: '  自己的设计  '};
    const first = createDesignDocument(options), other = createDesignDocument(options), before = clone(other);
    assert.deepEqual(first, other, `${board} ${template}`);
    assert.notEqual(first.project, other.project);
    assert.notEqual(first.project.components, other.project.components);
    assert.notEqual(first.project.wires, other.project.wires);
    assert.equal(first.version, 1);
    assert.equal(first.lessonId, 'blank');
    assert.equal(first.customDesign, true);
    assert.equal(first.title, '自己的设计');
    assert.equal(first.project.board, board);
    assert.deepEqual([first.project.components.length, first.project.wires.length], expectedCounts[template]);
    const endpoints = new Set(PINS.map(pin => `pi:${pin.physical}`));
    const ids = new Set();
    for (const component of first.project.components) {
      const meta = COMPONENTS[component.type];
      assert.ok(meta, `${template} has registered ${component.type}`);
      assert.equal(ids.has(component.id), false);
      ids.add(component.id);
      for (const terminal of meta.terminals) endpoints.add(`${component.id}:${terminal.id}`);
      assert.ok(component.x >= 15 && component.x + meta.width <= 1050, `${template} horizontal canvas bounds`);
      assert.ok(component.y >= 60 && component.y + meta.height <= 590, `${template} vertical canvas bounds`);
    }
    for (const wire of first.project.wires) {
      assert.ok(endpoints.has(wire.from), `${template} ${wire.from}`);
      assert.ok(endpoints.has(wire.to), `${template} ${wire.to}`);
    }
    first.title = '仅修改第一个';
    first.code = '# only the first document';
    first.project.board = board === 'pi5' ? 'pi4b' : 'pi5';
    if (first.project.components.length) first.project.components[0].props.changed = true;
    if (first.project.wires.length) first.project.wires[0].to = 'pi:40';
    first.project.components.push({id: 'new'});
    first.project.wires.push({id: 'new'});
    assert.deepEqual(other, before, `${board} ${template} has no shared nested state`);
    assert.deepEqual(createDesignDocument(options), before, `${board} ${template} template stays unchanged`);
  }
});

test('design creation rejects invalid boards, templates and names before creating a document', () => {
  const defaultDocument = createDesignDocument();
  assert.equal(defaultDocument.project.board, 'pi4b');
  assert.equal(defaultDocument.project.components.length, 0);
  for (const board of ['pi5b', null, 'PI4B']) assert.throws(() => createDesignDocument({board}), /主板版本/);
  for (const template of ['missing', null, 'constructor']) assert.throws(() => createDesignDocument({template}), /模板/);
  for (const title of ['', ' \n ', '名'.repeat(81), null, 1]) assert.throws(() => createDesignDocument({title}), /名称/);
});

test('blank and camera-only code performs no GPIO configuration, output or pretend capture', () => {
  for (const board of boards) for (const template of ['blank', 'camera_csi', 'camera_usb']) {
    const document = createDesignDocument({board, template}), f = fixture({project: document.project});
    f.start(document.code);
    assert.equal(f.runner.lastError, null, `${board} ${template}`);
    assert.equal(f.runner.running, false);
    assert.deepEqual(f.configurations, []);
    assert.deepEqual(f.outputs, []);
    assert.deepEqual(f.logs, []);
    assert.match(document.code, /不采集视频/);
  }
});

test('camera templates allocate dedicated board interfaces without fabricated GPIO wires', () => {
  for (const board of boards) for (const template of ['camera_csi', 'camera_usb', 'camera_motion']) {
    const document = createDesignDocument({board, template}), before = clone(document);
    const model = cameraConnections(document.project);
    assert.equal(model.valid, true, `${board} ${template}`);
    assert.equal(model.connections.length, 1);
    const connection = model.connections[0];
    assert.equal(connection.status, 'assigned');
    assert.equal(connection.compatible, true);
    assert.equal(connection.kind, template === 'camera_usb' ? 'usb' : 'csi');
    assert.equal(connection.requestedPort, 'auto');
    if (template === 'camera_usb') {
      assert.match(connection.portId, /^usb[23]-[12]$/);
    } else {
      assert.equal(connection.portId, board === 'pi5' ? 'cam0' : 'csi');
      assert.match(connection.cable, board === 'pi5' ? /15 针.*22 针/ : /15 针.*15 针/);
    }
    assert.match(connection.note, /未采集图像/);
    assert.ok(document.project.wires.every(wire => !wire.from.startsWith('camera1:') && !wire.to.startsWith('camera1:')));
    assert.deepEqual(document, before, 'port assignment does not rewrite the saved auto selection');
  }
});

test('the combined camera and motion template executes only sensor-to-LED control on both boards', () => {
  for (const board of boards) {
    const document = createDesignDocument({board, template: 'camera_motion'}), f = fixture({project: document.project});
    const sensor = document.project.components.find(component => component.id === 'sensor1');
    f.start(document.code);
    assert.equal(f.runner.lastError, null);
    assert.equal(f.circuit.evaluate().components.led1.on, false);
    sensor.props.triggered = true;
    f.runner.tick(0.05);
    let result = f.circuit.evaluate();
    assert.equal(result.fault, false);
    assert.equal(result.components.led1.on, true);
    assert.equal(result.components.camera1.connected, true);
    assert.equal(result.components.camera1.cameraDesign, true);
    assert.equal(result.components.camera1.on, false);
    assert.equal(result.components.camera1.voltage, null);
    sensor.props.triggered = false;
    f.runner.tick(0.05);
    result = f.circuit.evaluate();
    assert.equal(result.components.led1.on, false);
    assert.equal(result.components.camera1.on, false);
    assert.deepEqual(f.configurations, [{pin: 17, mode: 'in', pull: 'down'}, {pin: 27, mode: 'out', pull: 'none'}]);
    assert.ok(f.outputs.every(output => output.pin === 27));
    assert.equal(f.runner.lastError, null);
    f.runner.stop();
  }
});

test('DigitalInputDevice defaults to pull_down and exposes live value and is_active', () => {
  const f = fixture({level: 0});
  f.start('from gpiozero import DigitalInputDevice\nfrom time import sleep\nsensor = DigitalInputDevice(17)\nprint(sensor.value, sensor.is_active)\nsleep(0.1)\nprint(sensor.value, sensor.is_active)\n');
  assert.deepEqual(f.configurations, [{pin: 17, mode: 'in', pull: 'down'}]);
  assert.deepEqual(f.outputs, []);
  assert.deepEqual(f.logs, ['0 False']);
  f.level(1); f.runner.tick(0.1);
  assert.deepEqual(f.logs, ['0 False', '1 True']);
  assert.equal(f.runner.lastError, null);
  assert.ok(API_SUPPORTED.gpiozero.some(item => /DigitalInputDevice/.test(item) && /wait_for_active/.test(item)));
});

test('pull_up=True inverts the physical input while None requires a boolean active_state', () => {
  for (const [argumentsText, pull, activeLevel] of [
    ['pull_up=True', 'up', 0],
    ['pull_up=None, active_state=True', 'none', 1],
    ['pull_up=None, active_state=False', 'none', 0],
    ['pull_up=False, active_state=None, bounce_time=None', 'down', 1],
  ]) {
    const f = fixture({level: 1 - activeLevel});
    f.start(`from gpiozero import DigitalInputDevice\nfrom time import sleep\nsensor = DigitalInputDevice(17, ${argumentsText})\nprint(sensor.value, sensor.is_active)\nsleep(0.1)\nprint(sensor.value, sensor.is_active)\n`);
    assert.equal(f.runner.lastError, null, argumentsText);
    assert.deepEqual(f.configurations, [{pin: 17, mode: 'in', pull}]);
    assert.deepEqual(f.logs, ['0 False']);
    f.level(activeLevel); f.runner.tick(0.1);
    assert.deepEqual(f.logs, ['0 False', '1 True'], argumentsText);
  }
});

test('invalid digital input polarity, pulls and unsupported debounce fail before GPIO configuration', () => {
  const cases = [
    ['pull_up=None', 'ValueError', /active_state/],
    ['pull_up=None, active_state=None', 'ValueError', /active_state/],
    ['pull_up=None, active_state=1', 'ValueError', /active_state/],
    ['pull_up=None, active_state="high"', 'ValueError', /active_state/],
    ['pull_up=True, active_state=False', 'ValueError', /pull_up/],
    ['pull_up=False, active_state=True', 'ValueError', /pull_up/],
    ['pull_up=1', 'ValueError', /pull_up/],
    ['pull_up="down"', 'ValueError', /pull_up/],
    ['bounce_time=0', 'NotImplementedError', /去抖/],
    ['bounce_time=0.05', 'NotImplementedError', /去抖/],
  ];
  for (const [argumentsText, category, message] of cases) {
    const f = fixture();
    f.start(`from gpiozero import DigitalInputDevice\nsensor = DigitalInputDevice(17, ${argumentsText})\nprint("unreachable")\n`);
    assert.equal(f.runner.lastError?.name, category, argumentsText);
    assert.match(f.runner.lastError.message, message);
    assert.deepEqual(f.configurations, [], argumentsText);
    assert.deepEqual(f.outputs, []);
    assert.equal(f.logs.includes('unreachable'), false);
  }
});

test('active and inactive waits follow real PIR and IR nets rather than the trigger property alone', () => {
  for (const board of boards) for (const template of ['pir_led', 'ir_led']) {
    const document = createDesignDocument({board, template}), f = fixture({project: document.project});
    const sensor = document.project.components.find(component => component.id === 'sensor1');
    f.start(`from gpiozero import DigitalInputDevice\nsensor = DigitalInputDevice(17, pull_up=${template === 'ir_led' ? 'True' : 'False'})\nprint(sensor.value, sensor.is_active)\nsensor.wait_for_active()\nprint("active", sensor.value, sensor.is_active)\nsensor.wait_for_inactive()\nprint("inactive", sensor.value, sensor.is_active)\nsensor.close()\nprint(sensor.closed)\n`);
    assert.deepEqual(f.logs, ['0 False'], `${board} ${template}`);
    assert.equal(f.runner.wait?.kind, 'input');
    const wire = document.project.wires.find(wire => wire.from === 'sensor1:OUT');
    document.project.wires = document.project.wires.filter(candidate => candidate !== wire);
    sensor.props.triggered = true;
    f.runner.tick(0.1);
    assert.deepEqual(f.logs, ['0 False'], 'a disconnected OUT must not release the active wait');
    document.project.wires.push(wire);
    f.runner.tick(0.1);
    assert.deepEqual(f.logs, ['0 False', 'active 1 True']);
    assert.equal(f.runner.wait?.kind, 'input');
    sensor.props.triggered = false;
    f.runner.tick(0.1);
    assert.deepEqual(f.logs, ['0 False', 'active 1 True', 'inactive 0 False', 'True']);
    assert.equal(f.runner.running, false);
    assert.equal(f.runner.lastError, null);
    assert.deepEqual(f.configurations.at(-1), {pin: 17, mode: 'in', pull: 'none'});
    assert.deepEqual(f.outputs, [], 'the input device never drives the LED or sensor net itself');
  }
});

test('input waits support timeout, immediate matching and a paused simulation clock', () => {
  const f = fixture({level: 0});
  f.start('from gpiozero import DigitalInputDevice\nsensor = DigitalInputDevice(17)\nsensor.wait_for_inactive()\nprint("already inactive")\nsensor.wait_for_active(timeout=1)\nprint("timed out")\n');
  assert.deepEqual(f.logs, ['already inactive']);
  f.runner.tick(0.5);
  f.runner.paused = true;
  f.runner.tick(20);
  assert.equal(f.runner.time, 0.5);
  assert.deepEqual(f.logs, ['already inactive']);
  f.runner.paused = false;
  f.runner.tick(0.5);
  assert.deepEqual(f.logs, ['already inactive', 'timed out']);
  assert.equal(f.runner.lastError, null);
  assert.equal(f.runner.running, false);
  for (const timeout of ['-1', '"soon"']) {
    const bad = fixture();
    bad.start(`from gpiozero import DigitalInputDevice\nsensor = DigitalInputDevice(17)\nsensor.wait_for_active(timeout=${timeout})\n`);
    assert.ok(bad.runner.lastError);
    assert.match(bad.runner.lastError.message, /timeout/);
  }
});

test('close releases input pull, is idempotent and prevents further public reads or waits', () => {
  const f = fixture();
  f.start('from gpiozero import DigitalInputDevice\nsensor = DigitalInputDevice(17, pull_up=True)\nprint(sensor.closed)\nsensor.close()\nsensor.close()\nprint(sensor.closed)\n');
  assert.equal(f.runner.lastError, null);
  assert.deepEqual(f.logs, ['False', 'True']);
  assert.deepEqual(f.configurations, [{pin: 17, mode: 'in', pull: 'up'}, {pin: 17, mode: 'in', pull: 'none'}]);
  assert.deepEqual(f.outputs, []);
  for (const statement of ['print(sensor.value)', 'print(sensor.is_active)', 'sensor.wait_for_active()', 'sensor.wait_for_inactive()']) {
    const closed = fixture();
    closed.start(`from gpiozero import DigitalInputDevice\nsensor = DigitalInputDevice(17)\nsensor.close()\n${statement}\n`);
    assert.match(closed.runner.lastError?.message || '', /已关闭/, statement);
    assert.deepEqual(closed.outputs, []);
  }
});

test('saved input wait methods also reject use after the device closes', () => {
  for (const method of ['wait_for_active', 'wait_for_inactive']) {
    const f = fixture();
    f.start(`from gpiozero import DigitalInputDevice\nsensor = DigitalInputDevice(17)\nwait = sensor.${method}\nsensor.close()\nwait(timeout=0)\nprint("unreachable")\n`);
    f.runner.tick(0);
    assert.match(f.runner.lastError?.message || '', /已关闭/, method);
    assert.equal(f.logs.includes('unreachable'), false);
    assert.equal(f.runner.wait, null);
  }
});

test('input value and is_active stay read-only and output-only methods remain unavailable', () => {
  for (const statement of ['sensor.value = 1', 'sensor.is_active = True', 'sensor.on()']) {
    const f = fixture();
    f.start(`from gpiozero import DigitalInputDevice\nsensor = DigitalInputDevice(17)\n${statement}\n`);
    assert.equal(f.runner.lastError?.name, 'AttributeError', statement);
    assert.deepEqual(f.outputs, []);
    assert.deepEqual(f.configurations, [{pin: 17, mode: 'in', pull: 'down'}]);
  }
});
