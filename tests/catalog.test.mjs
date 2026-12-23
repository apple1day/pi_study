import test from 'node:test';
import assert from 'node:assert/strict';
import { PART_CATALOG, PART_CATEGORIES } from '../dist/catalog.js';
import { WIRING_COMPONENTS } from '../dist/extra-components.js';
import { DIGITAL_SENSOR_TYPES, PROTOCOL_SENSOR_TYPES } from '../dist/design-components.js';
import { CAMERA_COMPONENTS } from '../dist/camera-design.js';
import { COMPONENTS, Circuit } from '../dist/simulator.js';
import { PythonRunner } from '../dist/python.js';
import { partIcon } from '../dist/part-icons.js';

const copy = value => JSON.parse(JSON.stringify(value));
const near = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should be close to ${expected}`);

function fromCard(card, id) {
  assert.ok(card, 'the requested catalog preset exists');
  return { id, type: card.type, x: 650, y: 220, props: copy({ ...COMPONENTS[card.type].defaults, ...card.props }) };
}

function addWire(project, from, to) {
  project.wires.push({ id: `w${project.wires.length}`, from, to, color: '#557799' });
}

function wirePower(project, component) {
  const meta = COMPONENTS[component.type];
  const positivePin = meta.power.voltage === 5 ? 2 : 1;
  addWire(project, `pi:${positivePin}`, `${component.id}:${meta.power.positive}`);
  addWire(project, 'pi:6', `${component.id}:${meta.power.ground}`);
  if (meta.terminals.some(t => t.id === 'SDA')) addWire(project, 'pi:3', `${component.id}:SDA`);
  if (meta.terminals.some(t => t.id === 'SCL')) addWire(project, 'pi:5', `${component.id}:SCL`);
}

function run(circuit, source) {
  const logs = [];
  const runner = new PythonRunner({
    configurePin: (...args) => circuit.configurePin(...args),
    setPin: (...args) => circuit.setPin(...args),
    readPin: pin => circuit.readPin(pin),
    getI2CAddresses: () => circuit.getI2CAddresses(),
    readI2C: (...args) => circuit.readI2C(...args),
    log: value => logs.push(String(value)),
  });
  // Functional integration is independent of host scheduling; production's
  // 6ms cooperative budget is verified in the runner-specific tests.
  runner.maxMillisPerTick = 1000;
  runner.start(source);
  runner.tick(0);
  return { runner, logs };
}

test('catalog IDs, categories, terminal IDs and preset properties are compatible with persisted Circuit instances', () => {
  const categories = new Set(PART_CATEGORIES.map(c => c.id));
  assert.equal(categories.size, PART_CATEGORIES.length);
  assert.equal(categories.size, 6);
  assert.equal(PART_CATALOG.length, 51);
  assert.equal(new Set(PART_CATALOG.map(card => card.type)).size, 39);
  const ids = new Set();
  for (const card of PART_CATALOG) {
    assert.match(card.id, /^[\w-]{1,60}$/);
    assert.ok(!ids.has(card.id), `duplicate catalog id ${card.id}`);
    ids.add(card.id);
    assert.ok(categories.has(card.category), `${card.id} has a known category`);
    assert.ok(Object.hasOwn(COMPONENTS, card.type), `${card.id} resolves to a real component type`);
    assert.ok(['simulation', 'identification', 'wiring', 'interface'].includes(card.capability));
    assert.equal(card.capability === 'wiring', Object.hasOwn(WIRING_COMPONENTS, card.type) || PROTOCOL_SENSOR_TYPES.includes(card.type));
    assert.equal(card.capability === 'interface', Object.hasOwn(CAMERA_COMPONENTS, card.type));
    if (card.capability === 'interface') assert.equal(card.category, 'cameras');
    const meta = COMPONENTS[card.type];
    const terminals = new Set();
    for (const terminal of meta.terminals) {
      assert.match(terminal.id, /^[\w-]+$/);
      assert.ok(!terminals.has(terminal.id), `${card.type} has unique electrical endpoint IDs`);
      terminals.add(terminal.id);
      assert.ok(Number.isFinite(terminal.x) && terminal.x >= 0 && terminal.x <= meta.width);
      assert.ok(Number.isFinite(terminal.y) && terminal.y >= 0 && terminal.y <= meta.height);
    }
    for (const [key, value] of Object.entries(card.props)) {
      assert.ok(Object.hasOwn(meta.defaults, key), `${card.id}.${key} would survive the UI import whitelist`);
      assert.ok(['string', 'number', 'boolean'].includes(typeof value));
      if (typeof value === 'number') assert.ok(Number.isFinite(value));
    }
  }
});

test('every catalog preset can be serialized, connected by its metadata endpoints and evaluated by the actual model', () => {
  for (const card of PART_CATALOG) {
    const component = fromCard(card, 'part1');
    const project = { components: [component], wires: [] };
    // This intentionally does not claim the wiring is sensible electrically.
    // It verifies that every displayed endpoint is accepted by the real engine.
    for (const terminal of COMPONENTS[card.type].terminals) addWire(project, `${component.id}:${terminal.id}`, 'pi:6');
    const result = new Circuit(copy(project)).evaluate();
    assert.ok(Object.hasOwn(result.components, component.id), `${card.id} produces a model result`);
    assert.ok(!result.diagnostics.some(d => ['UNKNOWN_COMPONENT', 'UNKNOWN_TERMINAL'].includes(d.code)), card.id);
    if (card.capability === 'wiring') assert.equal(result.components.part1.wiringOnly, true, card.id);
  }
});

test('new sensor and camera presets have explicit capabilities and specific icons', () => {
  const newTypes = [...DIGITAL_SENSOR_TYPES, ...PROTOCOL_SENSOR_TYPES, ...Object.keys(CAMERA_COMPONENTS)];
  const icons = new Set();
  for (const type of newTypes) {
    const cards = PART_CATALOG.filter(card => card.type === type);
    assert.equal(cards.length, 1, type);
    const card = cards[0], meta = COMPONENTS[type];
    const expected = DIGITAL_SENSOR_TYPES.includes(type) ? 'simulation' : PROTOCOL_SENSOR_TYPES.includes(type) ? 'wiring' : 'interface';
    assert.equal(card.capability, expected, type);
    assert.ok(card.keywords.length >= 4, type);
    const icon = partIcon(type, card.props, meta);
    assert.match(icon, /^<svg viewBox="0 0 90 64"/);
    assert.notEqual(icon, partIcon('unknown-component'), type);
    assert.notEqual(icon, partIcon('oled'), type);
    assert.ok(!icon.includes('NaN') && !icon.includes('undefined'), type);
    icons.add(icon);
  }
  assert.equal(icons.size, newTypes.length);
  assert.notEqual(partIcon('unknown-component'), partIcon('oled'), 'unknown parts must not appear as a working display');
});

test('catalog digital-sensor presets feed DigitalInputDevice through real power and OUT wires', () => {
  for (const type of DIGITAL_SENSOR_TYPES) {
    const component = fromCard(PART_CATALOG.find(card => card.type === type), 'sensor');
    const project = { board: 'pi5', components: [component], wires: [] };
    wirePower(project, component); addWire(project, 'sensor:OUT', 'pi:11');
    const circuit = new Circuit(project);
    const { runner, logs } = run(circuit, `from gpiozero import DigitalInputDevice\nfrom time import sleep\nsensor = DigitalInputDevice(17, pull_up=${component.props.activeLow ? 'True' : 'False'})\nprint(sensor.value)\nsleep(1)\nprint(sensor.value)`);
    assert.equal(runner.lastError, null, type);
    assert.deepEqual(logs, ['0']);
    component.props.triggered = true;
    runner.tick(1.001);
    assert.equal(runner.lastError, null, type);
    assert.deepEqual(logs, ['0', '1']);
  }
});

test('camera cards persist interface selection without manufacturing GPIO pins or bus responses', () => {
  for (const board of ['pi4b', 'pi5']) for (const card of PART_CATALOG.filter(card => card.capability === 'interface')) {
    const component = fromCard(card, 'camera');
    assert.equal(component.props.port, 'auto');
    assert.deepEqual(COMPONENTS[card.type].terminals, []);
    const project = copy({ board, components: [component], wires: [] });
    const circuit = new Circuit(project), state = circuit.evaluate().components.camera;
    assert.equal(state.connected, true, `${board} ${card.id}`);
    assert.equal(state.wiringOnly, true);
    assert.equal(state.cameraDesign, true);
    assert.equal(state.on, false);
    assert.equal(state.voltage, null);
    assert.deepEqual(circuit.getI2CAddresses(), []);
    assert.deepEqual(project.wires, []);
  }
});

test('wiring-only modules recognize their supply without producing driven outputs or I2C responses', () => {
  for (const card of PART_CATALOG.filter(c => c.capability === 'wiring')) {
    const component = fromCard(card, 'module1');
    const meta = COMPONENTS[card.type];
    assert.ok(meta.terminals.some(t => t.id === meta.power.positive));
    assert.ok(meta.terminals.some(t => t.id === meta.power.ground));
    assert.ok([3.3, 5].includes(meta.power.voltage));
    const project = { components: [component], wires: [] };
    wirePower(project, component);
    const signal = ['DIN', 'RS', 'MOSI'].find(id => meta.terminals.some(t => t.id === id));
    if (signal) addWire(project, 'pi:11', `${component.id}:${signal}`);
    const circuit = new Circuit(project);
    circuit.configurePin(17, 'out');
    circuit.setPin(17, 1);
    const result = circuit.evaluate();
    const state = result.components.module1;
    assert.equal(result.fault, false, card.id);
    assert.equal(state.wiringOnly, true, card.id);
    assert.equal(state.powered, true, card.id);
    assert.equal(state.connected, true, 'connected means supply wiring, not an implemented driver');
    near(state.supplyVoltage, meta.power.voltage);
    assert.equal(state.on, false, card.id);
    assert.equal(state.brightness, 0, card.id);
    assert.equal(state.currentMa, 0, card.id);
    assert.deepEqual(circuit.getI2CAddresses(), [], card.id);
    circuit.setPin(17, 0);
    assert.equal(circuit.evaluate().components.module1.on, false, card.id);
    project.wires = project.wires.filter(w => w.to !== `${component.id}:${meta.power.ground}`);
    circuit.setProject(project);
    assert.equal(circuit.evaluate().components.module1.powered, false, `${card.id} reacts to disconnected power`);
  }
});

test('identification devices keep their actual I2C responses while wiring-only displays add no phantom address', () => {
  const project = { components: [], wires: [] };
  for (const card of PART_CATALOG.filter(c => c.capability === 'wiring')) {
    const component = fromCard(card, `module${project.components.length}`);
    project.components.push(component);
    wirePower(project, component);
  }
  for (const card of PART_CATALOG.filter(c => c.capability === 'identification')) {
    const component = fromCard(card, `device${project.components.length}`);
    project.components.push(component);
    for (const [terminal, pin] of [['VCC', 1], ['GND', 6], ['SDA', 3], ['SCL', 5]]) {
      addWire(project, `pi:${pin}`, `${component.id}:${terminal}`);
    }
  }
  const circuit = new Circuit(project);
  assert.deepEqual(circuit.getI2CAddresses(), [0x3c, 0x76]);
  assert.deepEqual(circuit.readI2C(0x76, 0xd0, 1), [0x60]);
  const { runner } = run(circuit, 'from smbus2 import SMBus\nbus = SMBus(1)\nprint(bus.read_byte(0x27))');
  assert.equal(runner.lastError?.name, 'OSError');
  assert.equal(runner.lastError?.line, 3);
});

test('a catalog RGB LED follows three independent PWMLED outputs and needs its common cathode connection', () => {
  const rgb = fromCard(PART_CATALOG.find(c => c.type === 'rgb_led'), 'rgb1');
  const resistorCard = PART_CATALOG.find(c => c.type === 'resistor' && c.props.ohms === 330);
  const project = { components: [rgb], wires: [] };
  for (const [channel, physical] of [['R', 11], ['G', 13], ['B', 15]]) {
    const resistor = fromCard(resistorCard, `r${channel}`);
    project.components.push(resistor);
    addWire(project, `pi:${physical}`, `${resistor.id}:A`);
    addWire(project, `${resistor.id}:B`, `rgb1:${channel}`);
  }
  addWire(project, 'rgb1:K', 'pi:6');
  const circuit = new Circuit(project);
  const { runner } = run(circuit, `from gpiozero import PWMLED
from time import sleep
red = PWMLED(17)
green = PWMLED(27)
blue = PWMLED(22)
red.value = 1
green.value = 0
blue.value = 0
sleep(1)
red.value = 0
green.value = 0.5
blue.value = 1
`);
  assert.equal(runner.lastError, null);
  let state = circuit.evaluate().components.rgb1;
  assert.equal(state.channels.R.on, true);
  assert.equal(state.channels.G.on, false);
  assert.equal(state.channels.B.on, false);
  runner.tick(1.001);
  assert.equal(runner.lastError, null);
  const result = circuit.evaluate();
  near(result.pins[13].duty, 0.5);
  near(result.pins[15].duty, 1);
  state = result.components.rgb1;
  assert.equal(state.channels.R.on, false);
  assert.equal(state.channels.G.on, true);
  assert.equal(state.channels.B.on, true);
  assert.ok(state.channels.G.currentMa > 0 && state.channels.B.currentMa > 0);
  project.wires = project.wires.filter(w => w.from !== 'rgb1:K');
  circuit.setProject(project);
  state = circuit.evaluate().components.rgb1;
  assert.equal(state.on, false);
  assert.ok(Object.values(state.channels).every(channel => !channel.on && channel.currentMa === 0));
});

test('a catalog potentiometer changes GPIO.input only through the digital voltage threshold', () => {
  const pot = fromCard(PART_CATALOG.find(c => c.type === 'potentiometer'), 'pot1');
  pot.props.position = 0.25;
  const project = { components: [pot], wires: [] };
  for (const [terminal, physical] of [['A', 1], ['B', 6], ['W', 13]]) addWire(project, `pot1:${terminal}`, `pi:${physical}`);
  const circuit = new Circuit(project);
  const { runner, logs } = run(circuit, `import RPi.GPIO as GPIO
from time import sleep
GPIO.setmode(GPIO.BCM)
GPIO.setup(27, GPIO.IN)
print(GPIO.input(27))
sleep(1)
print(GPIO.input(27))
`);
  assert.equal(runner.lastError, null);
  near(circuit.evaluate().pins[13].voltage, 3.3 * 0.25);
  assert.deepEqual(logs, ['0']);
  pot.props.position = 0.75;
  circuit.setProject(project);
  runner.tick(1.001);
  assert.equal(runner.lastError, null);
  near(circuit.evaluate().pins[13].voltage, 3.3 * 0.75);
  assert.deepEqual(logs, ['0', '1'], 'the Python API returns digital states, not ADC samples');
});
