import test from 'node:test';
import assert from 'node:assert/strict';
import { Circuit, PINS, COMPONENTS } from '../dist/simulator.js';

const part = (id, type, props = {}) => ({ id, type, x: 0, y: 0, props });
const wire = (from, to, id = `${from}_${to}`) => ({ id, from, to, color: '#55aaff' });
const ledProject = () => ({ components: [part('r', 'resistor', { ohms: 330 }), part('led', 'led')], wires: [wire('pi:11', 'r:A'), wire('r:B', 'led:A'), wire('led:K', 'pi:6')] });

test('Pi 4 forty physical pins map to the correct BCM numbers and rails', () => {
  assert.equal(PINS.length, 40);
  assert.equal(new Set(PINS.map(p => p.physical)).size, 40);
  assert.deepEqual(PINS.map(p => p.bcm), [null,null,2,null,3,null,4,14,null,15,17,18,27,null,22,23,null,24,10,null,9,25,11,8,null,7,0,1,5,null,6,12,13,null,19,16,26,20,null,21]);
  assert.equal(PINS.filter(p => p.kind === 'gnd').length, 8);
  assert.equal(PINS[0].kind, 'power3'); assert.equal(PINS[1].kind, 'power5');
  assert.ok(COMPONENTS.led.terminals.find(t => t.id === 'A'));
});

test('GPIO17 actually drives a correctly wired resistor and LED loop', () => {
  const c = new Circuit(ledProject()); c.configurePin(17, 'out');
  assert.equal(c.evaluate().components.led.on, false);
  c.setPin(17, 1);
  const result = c.evaluate();
  assert.equal(result.components.led.on, true);
  assert.ok(Math.abs(result.components.led.currentMa - (3.3 - 1.9) / 331 * 1000) < 0.01);
  assert.equal(result.pins[11].level, 1);
  assert.equal(result.diagnostics.filter(d => d.severity === 'error').length, 0);
});

test('a disconnected return wire produces no LED current', () => {
  const project = ledProject(); project.wires.pop();
  const c = new Circuit(project); c.setPin(17, 1);
  const led = c.evaluate().components.led;
  assert.equal(led.on, false); assert.equal(led.connected, false); assert.ok(led.currentMa < 0.001);
});

test('LED polarity matters', () => {
  const project = ledProject();
  project.wires[1] = wire('r:B', 'led:K'); project.wires[2] = wire('led:A', 'pi:6');
  const c = new Circuit(project); c.setPin(17, 1);
  const result = c.evaluate();
  assert.equal(result.components.led.on, false);
  assert.ok(result.diagnostics.some(d => d.code === 'LED_REVERSED'));
});

test('the series resistor can be on either side of the LED', () => {
  const project = ledProject();
  project.wires = [wire('pi:11', 'led:A'), wire('led:K', 'r:A'), wire('r:B', 'pi:6')];
  const c = new Circuit(project); c.setPin(17, 1);
  assert.equal(c.evaluate().components.led.on, true);
  assert.ok(c.evaluate().components.led.currentMa > 4);
});

test('missing current limiting resistor is diagnosed instead of shown as healthy', () => {
  const project = { components: [part('led', 'led')], wires: [wire('pi:11', 'led:A'), wire('led:K', 'pi:6')] };
  const c = new Circuit(project); c.setPin(17, 1);
  const result = c.evaluate();
  assert.equal(result.components.led.on, false);
  assert.ok(result.diagnostics.some(d => d.code === 'LED_OVERCURRENT'));
});

test('PWM reduces average LED current and brightness in proportion to duty', () => {
  const c = new Circuit(ledProject()); c.setPin(17, 1);
  const full = c.evaluate().components.led;
  c.setPin(17, .25);
  const quarter = c.evaluate();
  assert.ok(Math.abs(quarter.components.led.currentMa - full.currentMa * .25) < .001);
  assert.ok(Math.abs(quarter.components.led.brightness - full.brightness * .25) < .001);
  assert.ok(Math.abs(quarter.pins[11].voltage - .825) < .001);
});

test('button grounding a pulled-up input changes the input reading', () => {
  const p = { components: [part('button', 'button')], wires: [wire('pi:13', 'button:A'), wire('button:B', 'pi:9')] };
  const c = new Circuit(p); c.configurePin(27, 'in', 'up');
  assert.equal(c.readPin(27), 1);
  p.components[0].props.pressed = true;
  assert.equal(c.readPin(27), 0);
  p.components[0].props.pressed = false;
  assert.equal(c.readPin(27), 1);
});

test('a rail-to-ground short interrupts the component model', () => {
  const p = ledProject(); p.wires.push(wire('pi:2', 'pi:6'));
  const c = new Circuit(p); c.setPin(17, 1);
  const result = c.evaluate();
  assert.equal(result.fault, true); assert.equal(result.components.led.on, false);
  assert.ok(result.diagnostics.some(d => d.code === 'POWER_SHORT'));
});

test('5V wired into a GPIO is detected even when no script has configured it', () => {
  const c = new Circuit({ components: [], wires: [wire('pi:2', 'pi:11')] });
  assert.ok(c.evaluate().diagnostics.some(d => d.code === 'FIVE_VOLT_GPIO'));
});

test('two opposing GPIO outputs cannot be wired together silently', () => {
  const c = new Circuit({ components: [], wires: [wire('pi:11', 'pi:13')] });
  c.setPin(17, 1); c.setPin(27, 0);
  assert.ok(c.evaluate().diagnostics.some(d => d.code === 'SOURCE_CONFLICT'));
});

const bmeProject = () => ({ components: [part('bme', 'bme280')], wires: [wire('pi:1', 'bme:VCC'), wire('pi:6', 'bme:GND'), wire('pi:3', 'bme:SDA'), wire('pi:5', 'bme:SCL')] });

test('a powered correctly wired I2C sensor responds at 0x76', () => {
  const c = new Circuit(bmeProject());
  assert.deepEqual(c.getI2CAddresses(), [0x76]);
  assert.deepEqual(c.readI2C(0x76, 0xd0, 1), [0x60]);
  assert.equal(c.evaluate().components.bme.temperature, 24);
});

test('an unplugged or swapped I2C bus stops responding', () => {
  const p = bmeProject(); p.wires[3].to = 'bme:SDA';
  const c = new Circuit(p);
  assert.deepEqual(c.getI2CAddresses(), []);
  assert.throws(() => c.readI2C(0x76, 0xd0, 1), /无应答/);
  p.wires[3].to = 'bme:SCL'; p.wires.shift();
  assert.deepEqual(c.getI2CAddresses(), []);
});

test('unsupported sensor registers fail explicitly', () => {
  const c = new Circuit(bmeProject());
  assert.throws(() => c.readI2C(0x76, 0xfa, 3), /尚未实现/);
});

test('servo needs 5V, common ground and an active signal configuration', () => {
  const p = { components: [part('s', 'servo')], wires: [wire('pi:2','s:VCC'),wire('pi:6','s:GND'),wire('pi:12','s:SIG')] };
  const c = new Circuit(p); assert.equal(c.evaluate().components.s.connected, false);
  c.setPin(18, .5); assert.equal(c.evaluate().components.s.angle, 90);
  c.setPin(18, 1); assert.equal(c.evaluate().components.s.angle, 180);
  p.wires.pop(); assert.equal(c.evaluate().components.s.on, false);
});

test('reset/cleanup removes configured outputs and respects input mode', () => {
  const c = new Circuit(ledProject()); c.setPin(17, 1);
  c.configurePin(17, 'in', 'none');
  assert.throws(() => c.setPin(17, 1), /输入/);
  assert.equal(c.evaluate().components.led.on, false);
  c.reset(); assert.equal(c.evaluate().pins[11].mode, 'unconfigured');
});
