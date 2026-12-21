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

const npnProject = () => ({
  components: [part('rb', 'resistor', { ohms: 1000 }), part('r', 'resistor', { ohms: 330 }), part('led', 'led'), part('q', 'npn')],
  wires: [wire('pi:11', 'rb:A'), wire('rb:B', 'q:B'), wire('q:E', 'pi:6'), wire('pi:1', 'r:A'), wire('r:B', 'led:A'), wire('led:K', 'q:C')],
});

test('NPN base drive changes the actual collector/LED circuit, with separate Ib and Ic', () => {
  const c = new Circuit(npnProject()); c.setPin(17, 0);
  let result = c.evaluate();
  assert.equal(result.components.q.state, 'off');
  assert.equal(result.components.led.on, false);
  c.setPin(17, 1); result = c.evaluate();
  assert.equal(result.components.q.state, 'on');
  assert.equal(result.components.q.connected, true);
  assert.equal(result.components.led.on, true);
  assert.ok(Math.abs(result.components.q.baseCurrentMa - 2.6 / 1001 * 1000) < .01);
  assert.ok(Math.abs(result.components.q.collectorCurrentMa - 1.2 / 332 * 1000) < .01);
  assert.ok(Math.abs(result.components.q.collectorCurrentMa - result.components.led.currentMa) < .01);
  assert.ok(result.components.q.vbe > .7 && result.components.q.vbe < .71);
  assert.ok(result.components.q.vce > .2 && result.components.q.vce < .21);
  assert.equal(result.diagnostics.filter(d => d.severity === 'error').length, 0);
  c.setPin(17, 0); result = c.evaluate();
  assert.equal(result.components.q.on, false);
  assert.equal(result.components.led.on, false);
  assert.ok(result.components.q.baseCurrentMa < .001);
  assert.ok(result.components.q.collectorCurrentMa < .001);
});

test('NPN load current responds to the collector resistor without changing base current', () => {
  const p = npnProject(), c = new Circuit(p); c.setPin(17, 1);
  const before = c.evaluate();
  p.components.find(c => c.id === 'r').props.ohms = 2200;
  const after = c.evaluate();
  assert.equal(after.components.led.on, true);
  assert.ok(after.components.led.currentMa < before.components.led.currentMa / 5);
  assert.ok(Math.abs(after.components.q.baseCurrentMa - before.components.q.baseCurrentMa) < .001);
});

test('disconnecting the NPN base shuts the load off while the GPIO remains high', () => {
  const p = npnProject(), c = new Circuit(p); c.setPin(17, 1);
  assert.equal(c.evaluate().components.led.on, true);
  p.wires = p.wires.filter(w => w.to !== 'q:B');
  const result = c.evaluate();
  assert.equal(result.pins[11].level, 1);
  assert.equal(result.components.q.state, 'unwired');
  assert.equal(result.components.led.on, false);
  assert.ok(result.diagnostics.some(d => d.code === 'NPN_BASE_OPEN'));
});

test('disconnecting the NPN emitter prevents phantom collector current', () => {
  const p = npnProject(); p.wires = p.wires.filter(w => w.from !== 'q:E');
  const c = new Circuit(p); c.setPin(17, 1);
  const result = c.evaluate();
  assert.equal(result.components.q.state, 'unwired');
  assert.equal(result.components.led.on, false);
  assert.ok(result.components.q.collectorCurrentMa < .001);
  assert.ok(result.diagnostics.some(d => d.code === 'NPN_EMITTER_GROUND'));
});

test('swapping NPN collector and emitter is rejected rather than emulated as successful switching', () => {
  const p = npnProject();
  p.wires.find(w => w.from === 'q:E').from = 'q:C';
  p.wires.find(w => w.to === 'q:C').to = 'q:E';
  const c = new Circuit(p); c.setPin(17, 1);
  const result = c.evaluate();
  assert.equal(result.components.q.state, 'error');
  assert.equal(result.components.led.on, false);
  assert.ok(result.diagnostics.some(d => d.code === 'NPN_EMITTER_GROUND' && d.severity === 'error'));
});

test('direct GPIO-to-base wiring is diagnosed, even when another unused resistor exists', () => {
  const p = npnProject(); p.wires = p.wires.filter(w => w.to !== 'rb:A' && w.to !== 'q:B');
  p.wires.push(wire('pi:11', 'q:B'));
  const c = new Circuit(p); c.setPin(17, 1);
  const result = c.evaluate();
  assert.equal(result.components.q.state, 'error');
  assert.equal(result.components.q.currentValid, false);
  assert.equal(result.components.led.on, false);
  assert.ok(result.diagnostics.some(d => d.code === 'NPN_BASE_LIMIT'));
});

test('too small a base resistor triggers the model base-current limit', () => {
  const p = npnProject(); p.components.find(c => c.id === 'rb').props.ohms = 220;
  const c = new Circuit(p); c.setPin(17, 1);
  const result = c.evaluate();
  assert.equal(result.components.q.state, 'error');
  assert.equal(result.components.led.on, false);
  assert.ok(result.diagnostics.some(d => d.code === 'NPN_BASE_OVERCURRENT'));
});

test('very weak base current cannot pretend to saturate the transistor for the same LED load', () => {
  const p = npnProject(); p.components.find(c => c.id === 'rb').props.ohms = 100000;
  const c = new Circuit(p); c.setPin(17, 1);
  const result = c.evaluate();
  assert.equal(result.components.q.state, 'error');
  assert.equal(result.components.led.on, false);
  assert.ok(result.diagnostics.some(d => d.code === 'NPN_BASE_DRIVE'));
});

test('an NPN collector directly tied to a positive rail is not treated as a healthy load', () => {
  const p = npnProject(); p.wires.push(wire('q:C', 'pi:1'));
  const c = new Circuit(p); c.setPin(17, 1);
  const result = c.evaluate();
  assert.equal(result.components.q.state, 'error');
  assert.equal(result.components.q.on, false);
  assert.ok(result.diagnostics.some(d => d.code === 'NPN_COLLECTOR_SHORT'));
});

test('unsupported intermediate PWM base drive is explicit and does not light the load', () => {
  const c = new Circuit(npnProject()); c.setPin(17, .5);
  const result = c.evaluate();
  assert.equal(result.components.q.state, 'error');
  assert.equal(result.components.led.on, false);
  assert.ok(result.diagnostics.some(d => d.code === 'NPN_PWM_UNSUPPORTED'));
});

const rgbProject = () => ({
  components: [part('rgb', 'rgb_led'), ...['R', 'G', 'B'].map(ch => part(`r${ch}`, 'resistor', { ohms: 330 }))],
  wires: [wire('pi:11', 'rR:A'), wire('rR:B', 'rgb:R'), wire('pi:13', 'rG:A'), wire('rG:B', 'rgb:G'), wire('pi:15', 'rB:A'), wire('rB:B', 'rgb:B'), wire('rgb:K', 'pi:6')],
});

test('common-cathode RGB channels follow independent GPIO and PWM values', () => {
  const c = new Circuit(rgbProject()); c.setPin(17, 1); c.setPin(27, 0); c.setPin(22, 0);
  let rgb = c.evaluate().components.rgb;
  assert.equal(rgb.channels.R.on, true); assert.equal(rgb.channels.G.on, false); assert.equal(rgb.channels.B.on, false);
  assert.equal(rgb.color, '#ff0000');
  const redCurrent = rgb.channels.R.currentMa;
  c.setPin(27, 1); c.setPin(22, 1); c.setPin(17, .25);
  rgb = c.evaluate().components.rgb;
  assert.ok(Math.abs(rgb.channels.R.currentMa - redCurrent * .25) < .001);
  assert.equal(rgb.channels.G.on, true); assert.equal(rgb.channels.B.on, true);
  assert.ok(Math.abs(rgb.currentMa - Object.values(rgb.channels).reduce((sum, ch) => sum + ch.currentMa, 0)) < .001);
  assert.notEqual(rgb.color, '#ff0000');
});

test('disconnecting the RGB common cathode interrupts every lit channel', () => {
  const p = rgbProject(), c = new Circuit(p); c.setPin(17, 1); c.setPin(27, 1); c.setPin(22, 1);
  assert.equal(c.evaluate().components.rgb.on, true);
  p.wires = p.wires.filter(w => w.from !== 'rgb:K');
  const rgb = c.evaluate().components.rgb;
  assert.equal(rgb.on, false);
  assert.ok(Object.values(rgb.channels).every(ch => ch.currentMa < .001));
});

test('a common cathode resistor does not satisfy the RGB independent channel resistor rule', () => {
  const p = { components: [part('rgb', 'rgb_led'), part('r', 'resistor', { ohms: 330 })], wires: [wire('pi:11','rgb:R'),wire('pi:13','rgb:G'),wire('pi:15','rgb:B'),wire('rgb:K','r:A'),wire('r:B','pi:6')] };
  const c = new Circuit(p); c.setPin(17, 1); c.setPin(27, 1); c.setPin(22, 1);
  const result = c.evaluate();
  assert.equal(result.components.rgb.on, false);
  assert.equal(result.components.rgb.currentValid, false);
  assert.ok(result.diagnostics.some(d => d.code === 'RGB_CHANNEL_LIMIT'));
});

test('a maintained switch changes connectivity and keeps its selected state', () => {
  const p = ledProject(); p.components.push(part('s', 'switch'));
  p.wires[p.wires.length - 1] = wire('led:K', 's:A'); p.wires.push(wire('s:B', 'pi:6'));
  const c = new Circuit(p); c.setPin(17, 1);
  assert.equal(c.evaluate().components.led.on, false);
  p.components.find(p => p.id === 's').props.closed = true;
  assert.equal(c.evaluate().components.led.on, true);
  assert.equal(c.evaluate().components.s.closed, true);
  p.components.find(p => p.id === 's').props.closed = false;
  assert.equal(c.evaluate().components.led.on, false);
});

test('potentiometer wiper interpolates B to A and affects a real connected GPIO input', () => {
  const p = { components: [part('pot', 'potentiometer', { ohms:10000, position:0 })], wires: [wire('pi:1','pot:A'),wire('pot:B','pi:6'),wire('pot:W','pi:11')] };
  const c = new Circuit(p); c.configurePin(17, 'in', 'none');
  for (const position of [0, .25, .75, 1]) {
    p.components[0].props.position = position;
    const result = c.evaluate();
    assert.ok(Math.abs(result.components.pot.wiperVoltage - position * 3.3) < .00001);
    assert.equal(c.readPin(17), position < .5 ? 0 : 1);
  }
});

test('loading the potentiometer wiper changes the solved divider voltage', () => {
  const p = { components:[part('pot','potentiometer',{ohms:10000,position:.5}),part('load','resistor',{ohms:1000})], wires:[wire('pi:1','pot:A'),wire('pot:B','pi:6')] };
  const c = new Circuit(p);
  assert.ok(Math.abs(c.evaluate().components.pot.wiperVoltage - 1.65) < .001);
  p.wires.push(wire('pot:W','load:A'),wire('load:B','pi:6'));
  const result = c.evaluate();
  assert.ok(Math.abs(result.components.pot.wiperVoltage - 3.3 / 7) < .001);
  assert.ok(result.components.load.currentMa > .4);
});

test('LDR light changes resistance and the divider input reading', () => {
  const p = { components:[part('light','ldr',{light:0}),part('r','resistor',{ohms:10000})], wires:[wire('pi:1','light:A'),wire('light:B','r:A'),wire('r:B','pi:6'),wire('light:B','pi:11')] };
  const c = new Circuit(p); c.configurePin(17, 'in', 'none');
  assert.equal(c.evaluate().components.light.resistance, 100000);
  assert.equal(c.readPin(17), 0);
  p.components[0].props.light = 1;
  assert.equal(c.evaluate().components.light.resistance, 1000);
  assert.equal(c.readPin(17), 1);
  assert.ok(Math.abs(c.evaluate().pins[11].voltage - 3) < .001);
});

test('a diode conducts in its forward direction and blocks the same LED loop when reversed', () => {
  const p = ledProject(); p.components.push(part('d','diode'));
  p.wires[1] = wire('r:B','d:A'); p.wires.push(wire('d:K','led:A'));
  const c = new Circuit(p); c.setPin(17, 1);
  let result = c.evaluate();
  assert.equal(result.components.d.on, true); assert.equal(result.components.led.on, true);
  assert.ok(Math.abs(result.components.led.currentMa - .7 / 332 * 1000) < .01);
  p.wires[1] = wire('r:B','d:K'); p.wires[p.wires.length - 1] = wire('d:A','led:A');
  result = c.evaluate();
  assert.equal(result.components.d.on, false); assert.equal(result.components.led.on, false);
  assert.ok(result.components.d.currentMa < .001);
});

test('a diode without a limiting load does not claim a valid GPIO short-circuit current', () => {
  const c = new Circuit({components:[part('d','diode')],wires:[wire('pi:11','d:A'),wire('d:K','pi:6')]}); c.setPin(17,1);
  const result = c.evaluate();
  assert.equal(result.components.d.currentValid,false); assert.equal(result.components.d.on,false);
  assert.ok(result.diagnostics.some(d=>d.code==='DIODE_OVERCURRENT'));
});

test('wiring-only modules report supply connectivity without pretending to drive displays or answer I2C', () => {
  const modules = Object.entries(COMPONENTS).filter(([,meta]) => meta.capability === 'wiring');
  assert.ok(modules.length > 0);
  for (const [type, meta] of modules) {
    const powerPin = meta.power.voltage === 5 ? 'pi:2' : 'pi:1';
    const p = {components:[part('m',type)],wires:[wire(powerPin,`m:${meta.power.positive}`),wire(`m:${meta.power.ground}`,'pi:6')]};
    if(meta.terminals.some(t=>t.id==='SDA'))p.wires.push(wire('pi:3','m:SDA'));
    if(meta.terminals.some(t=>t.id==='SCL'))p.wires.push(wire('pi:5','m:SCL'));
    const c = new Circuit(p), result = c.evaluate();
    assert.equal(result.components.m.wiringOnly,true,type); assert.equal(result.components.m.powered,true,type);
    assert.equal(result.components.m.on,false,type); assert.deepEqual(c.getI2CAddresses(),[],type);
    assert.ok(result.diagnostics.some(d=>d.code==='WIRING_ONLY'),type);
    p.wires = p.wires.filter(w=>w.from!==powerPin);
    assert.equal(c.evaluate().components.m.powered,false,type);
  }
});
