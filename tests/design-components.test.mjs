import test from 'node:test';
import assert from 'node:assert/strict';
import { Circuit, COMPONENTS } from '../dist/simulator.js';
import { DESIGN_COMPONENTS, DIGITAL_SENSOR_TYPES, PROTOCOL_SENSOR_TYPES } from '../dist/design-components.js';
import { PythonRunner } from '../dist/python.js';
import { createDesignDocument } from '../dist/design-templates.js';

const part = (id, type, props = {}) => ({ id, type, x: 650, y: 100, props });
const wire = (from, to) => ({ id: `${from}_${to}`, from, to, color: '#55aaff' });
const inactiveLevel = type => Number(DESIGN_COMPONENTS[type].defaults.activeLow);
const powerPin = type => DESIGN_COMPONENTS[type].power.voltage === 5 ? 'pi:2' : 'pi:1';
const sensorProject = (type = 'pir_sensor', board = 'pi4b', props = {}) => ({
  board, components: [part('sensor', type, props)],
  wires: [wire(powerPin(type), 'sensor:VCC'), wire('pi:6', 'sensor:GND'), wire('sensor:OUT', 'pi:11')],
});
const prepare = project => {
  const circuit = new Circuit(project), sensor = project.components.find(c => DIGITAL_SENSOR_TYPES.includes(c.type));
  circuit.configurePin(17, 'in', DESIGN_COMPONENTS[sensor.type].defaults.activeLow ? 'up' : 'down');
  return circuit;
};

for (const board of ['pi4b', 'pi5']) for (const type of DIGITAL_SENSOR_TYPES) {
  test(`${board} ${type}: a powered trigger drives the real input net, then returns idle`, () => {
    const project = sensorProject(type, board), circuit = prepare(project);
    const inactive = inactiveLevel(type);
    assert.equal(circuit.readPin(17), inactive);
    assert.equal(circuit.evaluate().components.sensor.connected, true);
    project.components[0].props.triggered = true;
    const result = circuit.evaluate(), state = result.components.sensor;
    assert.equal(result.fault, false);
    assert.equal(state.on, true);
    assert.equal(state.outputLevel, 1 - inactive);
    assert.equal(state.outputVoltage, (1 - inactive) * 3.3);
    assert.equal(state.voltage, DESIGN_COMPONENTS[type].power.voltage);
    assert.equal(result.pins[11].voltage, (1 - inactive) * 3.3);
    assert.equal(circuit.readPin(17), 1 - inactive);
    assert.deepEqual(state.inputBcMs, [17]);
    assert.equal(result.diagnostics.some(d => d.severity === 'error'), false);
    project.components[0].props.triggered = false;
    assert.equal(circuit.readPin(17), inactive);
    assert.equal(circuit.evaluate().components.sensor.on, false);
  });
}

test('each broken power, ground or signal wire removes the sensor influence on the input', () => {
  for (const type of DIGITAL_SENSOR_TYPES) for (const terminal of ['VCC', 'GND', 'OUT']) {
    const project = sensorProject(type, 'pi4b', { triggered: true }), circuit = prepare(project);
    assert.equal(circuit.readPin(17), 1 - inactiveLevel(type));
    project.wires = project.wires.filter(w => w.from !== `sensor:${terminal}` && w.to !== `sensor:${terminal}`);
    const result = circuit.evaluate();
    assert.equal(result.components.sensor.connected, false, `${type} ${terminal}`);
    assert.equal(circuit.readPin(17), inactiveLevel(type), `${type} ${terminal}`);
    if (terminal !== 'OUT') {
      assert.equal(result.components.sensor.powered, false);
      assert.equal(result.components.sensor.outputLevel, null);
    }
    project.components[0].props.triggered = false;
    assert.equal(circuit.readPin(17), inactiveLevel(type));
  }
});

test('PIR supply is 5V but OUT remains 3.3V; a wrong supply does not create a digital signal', () => {
  for (const type of DIGITAL_SENSOR_TYPES) {
    const project = sensorProject(type, 'pi5', { triggered: true }), circuit = prepare(project);
    const valid = circuit.evaluate();
    assert.ok(valid.pins[11].voltage <= 3.3);
    project.wires[0].from = powerPin(type) === 'pi:2' ? 'pi:1' : 'pi:2';
    const result = circuit.evaluate();
    assert.equal(result.components.sensor.powered, false, type);
    assert.equal(result.components.sensor.connected, false, type);
    assert.equal(result.components.sensor.outputLevel, null, type);
    assert.equal(circuit.readPin(17), inactiveLevel(type), type);
    assert.ok(result.diagnostics.some(d => d.code === 'DIGITAL_SENSOR_SUPPLY'), type);
  }
});

test('alternate rail pins, a common-ground 5V supply and a switched return participate in real topology', () => {
  for (const type of DIGITAL_SENSOR_TYPES) {
    const project = sensorProject(type, 'pi5', { triggered: true });
    project.wires[0].from = powerPin(type) === 'pi:2' ? 'pi:4' : 'pi:17';
    project.components.push(part('return', 'switch', { closed: true }));
    project.wires[1] = wire('sensor:GND', 'return:A');
    project.wires.push(wire('return:B', 'pi:39'));
    const circuit = prepare(project);
    assert.equal(circuit.evaluate().components.sensor.connected, true, type);
    project.components[1].props.closed = false;
    assert.equal(circuit.readPin(17), inactiveLevel(type), type);
  }
  const project = sensorProject('pir_sensor', 'pi4b', { triggered: true });
  project.components.push(part('supply', 'supply_5v'));
  project.wires[0] = wire('supply:P', 'sensor:VCC');
  project.wires.push(wire('supply:N', 'pi:9'));
  const circuit = prepare(project);
  assert.equal(circuit.readPin(17), 1);
  assert.equal(circuit.evaluate().components.sensor.powered, true);
  project.wires.pop();
  assert.equal(circuit.readPin(17), 0);
});

test('GPIO output mode is a conflict even when it matches the sensor voltage; input mode recovers', () => {
  for (const type of DIGITAL_SENSOR_TYPES) for (const gpioLevel of [0, 1]) {
    const project = sensorProject(type, 'pi4b', { triggered: true }), circuit = prepare(project);
    circuit.configurePin(17, 'out'); circuit.setPin(17, gpioLevel);
    const result = circuit.evaluate();
    assert.equal(result.fault, true, `${type} ${gpioLevel}`);
    assert.equal(result.components.sensor.connected, false);
    assert.equal(result.components.sensor.outputLevel, null);
    assert.ok(result.diagnostics.some(d => d.code === 'DIGITAL_SENSOR_GPIO_MODE'));
    circuit.configurePin(17, 'in', inactiveLevel(type) ? 'up' : 'down');
    assert.equal(circuit.evaluate().fault, false);
    assert.equal(circuit.readPin(17), 1 - inactiveLevel(type));
  }
});

test('shorting OUT to any power rail or ground fails regardless of trigger polarity', () => {
  for (const type of DIGITAL_SENSOR_TYPES) for (const rail of ['pi:1', 'pi:2', 'pi:6']) for (const triggered of [false, true]) {
    const project = sensorProject(type, 'pi4b', { triggered });
    project.wires.push(wire('sensor:OUT', rail));
    const result = prepare(project).evaluate();
    assert.equal(result.fault, true, `${type} ${rail} ${triggered}`);
    assert.equal(result.components.sensor.on, false);
    assert.equal(result.components.sensor.outputLevel, null);
    assert.equal(result.pins[11].voltage, null);
    assert.ok(result.diagnostics.some(d => d.code === 'DIGITAL_SENSOR_OUTPUT_SHORT'));
  }
});

test('two sensor outputs and motor driver outputs cannot be combined into one reading', () => {
  const project = sensorProject('ir_sensor', 'pi4b');
  project.components.push(part('second', 'hall_sensor'));
  project.wires.push(wire('pi:1', 'second:VCC'), wire('pi:6', 'second:GND'), wire('second:OUT', 'sensor:OUT'));
  const result = prepare(project).evaluate();
  assert.equal(result.fault, true);
  assert.equal(result.components.sensor.outputLevel, null);
  assert.equal(result.components.second.outputLevel, null);
  assert.equal(result.diagnostics.filter(d => d.code === 'DIGITAL_SENSOR_OUTPUT_CONFLICT').length, 2);
  const motorProject = sensorProject('pir_sensor', 'pi4b', { triggered: true });
  motorProject.components.push(part('driver', 'tb6612'));
  motorProject.wires.push(wire('driver:AO1', 'sensor:OUT'));
  assert.ok(prepare(motorProject).evaluate().diagnostics.some(d => d.code === 'DIGITAL_SENSOR_OUTPUT_CONFLICT'));
});

test('the solved resistor network changes the input voltage instead of returning the trigger prop', () => {
  const project = sensorProject('pir_sensor', 'pi4b', { triggered: true });
  project.components.push(part('upper', 'resistor', { ohms: 100000 }), part('lower', 'resistor', { ohms: 10000 }));
  project.wires[2] = wire('sensor:OUT', 'upper:A');
  project.wires.push(wire('upper:B', 'pi:11'), wire('pi:11', 'lower:A'), wire('lower:B', 'pi:6'));
  const circuit = new Circuit(project); circuit.configurePin(17, 'in', 'none');
  const result = circuit.evaluate();
  assert.equal(result.fault, false);
  assert.equal(result.components.sensor.outputLevel, 1);
  assert.ok(Math.abs(result.pins[11].voltage - 0.3) < 1e-8);
  assert.equal(circuit.readPin(17), 0);
});

test('invalid trigger parameters and duplicate component IDs cannot inject a signal', () => {
  for (const props of [{ triggered: 'true' }, { triggered: 1 }, { triggered: null }, { activeLow: 'false' }]) {
    const project = sensorProject('pir_sensor', 'pi4b', props), circuit = prepare(project);
    assert.equal(circuit.readPin(17), 0);
    assert.equal(circuit.evaluate().components.sensor.outputLevel, null);
    assert.ok(circuit.evaluate().diagnostics.some(d => d.code === 'DIGITAL_SENSOR_CONFIG'));
  }
  const project = sensorProject('pir_sensor', 'pi4b', { triggered: true });
  project.components.push(part('sensor', 'pir_sensor', { triggered: true }));
  const result = prepare(project).evaluate();
  assert.equal(result.fault, true);
  assert.equal(result.components.sensor.outputLevel, null);
  assert.ok(result.diagnostics.some(d => d.code === 'DIGITAL_SENSOR_ID'));
});

test('activeLow changes signal polarity explicitly; editable properties cannot raise OUT to 5V', () => {
  const project = sensorProject('pir_sensor', 'pi4b', { triggered: true, outputVoltage: 5 });
  const circuit = prepare(project);
  assert.equal(circuit.evaluate().pins[11].voltage, 3.3);
  project.components[0].props.activeLow = true;
  assert.equal(circuit.readPin(17), 0);
  project.components[0].props.triggered = false;
  assert.equal(circuit.readPin(17), 1);
  assert.equal(circuit.evaluate().pins[11].voltage, 3.3);
});

test('protocol-only sensors show power connectivity without data, GPIO drive or I2C responses', () => {
  for (const type of PROTOCOL_SENSOR_TYPES) {
    const meta = COMPONENTS[type];
    const project = { board: 'pi5', components: [part('module', type, { triggered: true, temperature: 99, distance: 12, address: 0x23 })], wires: [wire('pi:1', 'module:VCC'), wire('pi:6', 'module:GND')] };
    if (meta.terminals.some(t => t.id === 'DATA')) project.wires.push(wire('module:DATA', 'pi:11'));
    else project.wires.push(wire('module:SDA', 'pi:3'), wire('module:SCL', 'pi:5'));
    const circuit = new Circuit(project); circuit.configurePin(17, 'in', 'down');
    const result = circuit.evaluate(), state = result.components.module;
    assert.equal(state.wiringOnly, true, type);
    assert.equal(state.powered, true, type);
    assert.equal(state.connected, true, type);
    assert.equal(state.on, false, type);
    assert.match(state.info, /未实现/);
    for (const key of ['temperature', 'humidity', 'lux', 'distance', 'distanceCm', 'address']) assert.equal(Object.hasOwn(state, key), false, `${type} ${key}`);
    assert.equal(circuit.readPin(17), 0);
    assert.deepEqual(circuit.getI2CAddresses(), []);
    assert.throws(() => circuit.readI2C(0x23), /无应答/);
    project.wires[0].from = 'pi:2';
    assert.equal(circuit.evaluate().components.module.powered, false);
    assert.ok(circuit.evaluate().diagnostics.some(d => d.code === 'WIRING_SUPPLY'));
    project.wires.shift();
    assert.equal(circuit.evaluate().components.module.powered, false);
  }
});

test('camera component states report dedicated port assignments without GPIO or video behaviour', () => {
  for (const board of ['pi4b', 'pi5']) {
    const project = { board, components: [part('csi', 'csi_camera'), part('usb', 'usb_camera')], wires: [] };
    const circuit = new Circuit(project), result = circuit.evaluate();
    assert.equal(result.fault, false);
    for (const id of ['csi', 'usb']) {
      const state = result.components[id];
      assert.equal(state.connected, true);
      assert.equal(state.cameraDesign, true);
      assert.equal(state.wiringOnly, true);
      assert.equal(state.on, false);
      assert.equal(state.state, 'assigned');
      assert.equal(state.voltage, null);
      assert.equal(state.currentMa, null);
      assert.match(state.info, /未模拟 USB\/CSI 数据、视频/);
    }
    assert.deepEqual(circuit.getI2CAddresses(), []);
    project.components[1].props.port = board === 'pi5' ? 'cam0' : 'csi';
    assert.equal(circuit.evaluate().components.usb.connected, false);
    assert.equal(circuit.evaluate().components.usb.state, 'incompatible');
  }
});

test('camera conflicts retain diagnostics and never imply capture or reserve a GPIO', () => {
  const project = { board: 'pi4b', components: [part('one', 'csi_camera', { port: 'csi' }), part('two', 'csi_camera', { port: 'csi' })], wires: [] };
  const result = new Circuit(project).evaluate();
  assert.equal(result.components.one.connected, false);
  assert.equal(result.components.two.connected, false);
  assert.equal(result.components.one.state, 'conflict');
  assert.equal(result.components.two.on, false);
  assert.ok(result.diagnostics.some(d => d.componentId === 'one' && d.severity === 'error'));
  assert.equal(result.pins[11].mode, 'unconfigured');
});

for (const board of ['pi4b', 'pi5']) for (const template of ['pir_led', 'ir_led']) {
  test(`${board} ${template}: actual DigitalInputDevice code follows sensor wires and powers the LED`, () => {
    const document = createDesignDocument({ board, template });
    const circuit = new Circuit(document.project);
    const runner = new PythonRunner({
      configurePin: (pin, mode, pull) => circuit.configurePin(pin, mode, pull),
      setPin: (pin, value) => circuit.setPin(pin, value),
      readPin: pin => circuit.readPin(pin),
    });
    runner.maxMillisPerTick = 1000;
    runner.start(document.code); runner.tick(0);
    assert.equal(runner.lastError, null);
    assert.equal(circuit.evaluate().components.led1.on, false);
    const sensor = document.project.components.find(c => c.id === 'sensor1');
    sensor.props.triggered = true; runner.tick(0.05);
    assert.equal(runner.lastError, null);
    assert.equal(circuit.evaluate().components.led1.on, true);
    const power = document.project.wires.find(w => w.from === 'sensor1:VCC');
    document.project.wires = document.project.wires.filter(w => w !== power);
    runner.tick(0.05);
    assert.equal(circuit.evaluate().components.led1.on, false);
    document.project.wires.push(power); runner.tick(0.05);
    assert.equal(circuit.evaluate().components.led1.on, true);
    document.project.wires = document.project.wires.filter(w => w.from !== 'sensor1:OUT');
    runner.tick(0.05);
    assert.equal(circuit.evaluate().components.led1.on, false);
    assert.equal(runner.lastError, null);
    runner.stop();
  });
}
