import test from 'node:test';
import assert from 'node:assert/strict';
import { Circuit, PINS, COMPONENTS, activateBoardPins } from '../dist/simulator.js';

const part = (id, type, props = {}) => ({ id, type, x: 0, y: 0, props });
const wire = (from, to, id = `${from}_${to}`) => ({ id, from, to, color: '#55aaff' });
const ledProject = () => ({ components: [part('r', 'resistor', { ohms: 330 }), part('led', 'led')], wires: [wire('pi:11', 'r:A'), wire('r:B', 'led:A'), wire('led:K', 'pi:6')] });

const roverProject = () => ({
  components: [part('bat', 'battery'), part('drv', 'tb6612'), part('left', 'dc_motor'), part('right', 'dc_motor')],
  wires: [
    wire('bat:P', 'drv:VM'), wire('bat:N', 'pi:6'), wire('drv:GND', 'pi:6'), wire('drv:VCC', 'pi:1'),
    wire('pi:13', 'drv:STBY'), wire('pi:11', 'drv:AIN1'), wire('pi:12', 'drv:AIN2'),
    wire('pi:15', 'drv:BIN1'), wire('pi:16', 'drv:BIN2'), wire('pi:1', 'drv:PWMA'), wire('pi:1', 'drv:PWMB'),
    wire('drv:AO1', 'left:M1'), wire('drv:AO2', 'left:M2'), wire('drv:BO1', 'right:M1'), wire('drv:BO2', 'right:M2'),
  ],
});
const driveRover = project => {
  const c = new Circuit(project);
  for (const [bcm, value] of [[17, 1], [18, 0], [22, 1], [23, 0], [27, 1]]) c.setPin(bcm, value);
  return c;
};
const sonarProject = () => ({
  components: [part('sonar', 'hc_sr04'), part('upper', 'resistor', { ohms: 330 }), part('lower', 'resistor', { ohms: 470 })],
  wires: [wire('pi:2', 'sonar:VCC'), wire('pi:6', 'sonar:GND'), wire('pi:22', 'sonar:TRIG'), wire('sonar:ECHO', 'upper:A'), wire('upper:B', 'pi:18'), wire('pi:18', 'lower:A'), wire('lower:B', 'pi:6')],
});
const prepareSonar = project => {
  const c = new Circuit(project);
  c.configurePin(25, 'out'); c.configurePin(24, 'in', 'down');
  return c;
};

test('Pi 4 forty physical pins map to the correct BCM numbers and rails', () => {
  assert.equal(PINS.length, 40);
  assert.equal(new Set(PINS.map(p => p.physical)).size, 40);
  assert.deepEqual(PINS.map(p => p.num), [null,null,2,null,3,null,4,14,null,15,17,18,27,null,22,23,null,24,10,null,9,25,11,8,null,7,0,1,5,null,6,12,13,null,19,16,26,20,null,21]);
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

test('the two real wired H-bridge channels follow PWM on their direction inputs', () => {
  const c = driveRover(roverProject());
  c.setPin(17, .35); c.setPin(22, 0); c.setPin(23, .8);
  const r = c.evaluate();
  assert.equal(r.fault, false);
  assert.equal(r.components.left.speed, .35); assert.equal(r.components.right.speed, -.8);
  assert.equal(r.components.left.driverId, 'drv'); assert.equal(r.components.left.channel, 'A');
  assert.equal(r.components.left.on, true); assert.equal(r.components.right.connected, true);
  assert.equal(r.components.left.currentModeled, false); assert.equal(r.components.left.currentMa, null);
  assert.equal(r.diagnostics.filter(d => d.severity === 'error').length, 0);
});

test('H-bridge standby, enable, coast and brake all stop actual motor output', () => {
  const p = roverProject();
  p.wires = p.wires.filter(w => w.to !== 'drv:PWMA'); p.wires.push(wire('pi:32', 'drv:PWMA'));
  const c = driveRover(p); c.setPin(12, 1);
  assert.equal(c.evaluate().components.left.speed, 1);
  c.setPin(17, .6); c.setPin(12, .5);
  assert.equal(c.evaluate().components.left.speed, .3);
  c.setPin(12, 0);
  assert.equal(c.evaluate().components.left.speed, 0); assert.equal(c.evaluate().components.left.state, 'brake');
  c.setPin(12, 1); c.setPin(27, 0);
  assert.equal(c.evaluate().components.left.state, 'standby'); assert.equal(c.evaluate().components.right.speed, 0);
  c.setPin(27, 1); c.setPin(17, 0);
  assert.equal(c.evaluate().components.left.state, 'coast'); assert.equal(c.evaluate().components.left.speed, 0);
  c.setPin(17, 1); c.setPin(18, 1);
  assert.equal(c.evaluate().components.left.state, 'brake'); assert.equal(c.evaluate().components.left.speed, 0);
});

test('swapping the two motor leads reverses its signed speed', () => {
  const p = roverProject();
  p.wires.find(w => w.to === 'left:M1').from = 'drv:AO2';
  p.wires.find(w => w.to === 'left:M2').from = 'drv:AO1';
  const r = driveRover(p).evaluate();
  assert.equal(r.components.left.speed, -1); assert.equal(r.components.right.speed, 1);
});

test('a missing motor lead, VM, common ground, direction input or standby never yields phantom movement', () => {
  for (const removed of ['left:M1', 'left:M2', 'drv:VM', 'bat:N', 'drv:GND', 'drv:AIN1', 'drv:STBY', 'drv:PWMA']) {
    const p = roverProject(); p.wires = p.wires.filter(w => w.from !== removed && w.to !== removed);
    const c = driveRover(p), r = c.evaluate();
    assert.equal(r.components.left.speed, 0, removed);
    assert.equal(r.components.left.on, false, removed);
    assert.ok(r.components.left.error, removed);
  }
});

test('reset and an unconfigured GPIO cannot keep a previously moving motor active', () => {
  const c = driveRover(roverProject());
  assert.equal(c.evaluate().components.left.on, true);
  c.configurePin(17, 'in', 'none');
  assert.equal(c.evaluate().components.left.speed, 0);
  c.reset();
  const r = c.evaluate();
  assert.equal(r.components.left.speed, 0); assert.equal(r.components.right.speed, 0);
});

test('a motor cannot cross H-bridge channels or be driven directly by a Pi pin', () => {
  for (const output of ['drv:BO2', 'pi:11', 'pi:2']) {
    const p = roverProject(); p.wires.find(w => w.to === 'left:M2').from = output;
    const r = driveRover(p).evaluate();
    assert.equal(r.components.left.speed, 0, output); assert.equal(r.components.left.connected, false, output);
    assert.ok(r.diagnostics.some(d => d.code === 'MOTOR_DRIVER_WIRING'));
  }
});

test('battery reversal, shorting and backfeeding Pi rails are explicit faults', () => {
  for (const [from, to, code] of [
    ['bat:P', 'pi:6', 'BATTERY_POLARITY'], ['bat:P', 'bat:N', 'BATTERY_SHORT'],
    ['bat:P', 'pi:1', 'BATTERY_PI_RAIL'], ['bat:P', 'pi:2', 'BATTERY_PI_RAIL'], ['bat:N', 'pi:2', 'BATTERY_PI_RAIL'],
  ]) {
    const p = roverProject(); p.wires.push(wire(from, to));
    const r = driveRover(p).evaluate();
    assert.equal(r.fault, true, code); assert.equal(r.components.left.speed, 0, code);
    assert.ok(r.diagnostics.some(d => d.code === code), code);
  }
});

test('unsupported battery voltage, a Pi-powered VM and 5V VCC do not appear as healthy driving', () => {
  const wrongVoltage = roverProject(); wrongVoltage.components.find(c => c.id === 'bat').props.voltage = 9;
  const wrongVm = roverProject(); wrongVm.wires.find(w => w.to === 'drv:VM').from = 'pi:2';
  const wrongLogic = roverProject(); wrongLogic.wires.find(w => w.from === 'drv:VCC').to = 'pi:2';
  for (const [p, code] of [[wrongVoltage, 'BATTERY_VOLTAGE'], [wrongVm, 'DRIVER_VM'], [wrongLogic, 'DRIVER_LOGIC_SUPPLY']]) {
    const r = driveRover(p).evaluate();
    assert.equal(r.components.left.speed, 0); assert.ok(r.diagnostics.some(d => d.code === code), code);
  }
});

test('shorted driver outputs or motor-side voltage applied to GPIO interrupt motion', () => {
  const short = roverProject(); short.wires.push(wire('drv:AO1', 'drv:AO2'));
  const shortResult = driveRover(short).evaluate();
  assert.equal(shortResult.components.left.speed, 0); assert.ok(shortResult.diagnostics.some(d => d.code === 'DRIVER_OUTPUT_SHORT'));
  const gpio = roverProject(); gpio.wires.push(wire('drv:AO1', 'pi:18'));
  const gpioResult = driveRover(gpio).evaluate();
  assert.equal(gpioResult.fault, true); assert.equal(gpioResult.components.left.speed, 0);
  assert.ok(gpioResult.diagnostics.some(d => d.code === 'DRIVER_OUTPUT_GPIO'));
  const cross = roverProject(); cross.wires.push(wire('drv:AO1', 'drv:BO1'));
  const crossResult = driveRover(cross).evaluate();
  assert.equal(crossResult.fault, true); assert.equal(crossResult.components.left.speed, 0); assert.equal(crossResult.components.right.speed, 0);
  assert.ok(crossResult.diagnostics.some(d => d.code === 'DRIVER_OUTPUT_SHORT'));
});

test('HC-SR04 validates its actual 330/470 divider and returns world distance in metres', () => {
  const c = prepareSonar(sonarProject());
  const r = c.evaluate(), lowerLoaded = 1 / (1 / 470 + 1 / 50000);
  assert.equal(r.fault, false); assert.equal(r.components.sonar.connected, true);
  assert.ok(Math.abs(r.components.sonar.echoVoltage - 5 * lowerLoaded / (330 + lowerLoaded)) < .000001);
  assert.equal(c.readDistance(25, 24), 1);
  c.setDistance('sonar', 137.5); assert.equal(c.readDistance(25, 24), 1.375);
  c.setDistance('sonar', 500); assert.equal(c.readDistance(25, 24), 2);
  assert.throws(() => c.setDistance('sonar', -1), /非负/);
  assert.throws(() => c.setDistance('missing', 10), /不存在/);
});

test('an unplugged sonar supply, ground, trigger or either divider arm throws instead of returning a default reading', () => {
  for (const removed of ['sonar:VCC', 'sonar:GND', 'sonar:TRIG', 'upper:A', 'upper:B', 'lower:A', 'lower:B']) {
    const p = sonarProject(); p.wires = p.wires.filter(w => w.from !== removed && w.to !== removed);
    const c = prepareSonar(p);
    assert.equal(c.evaluate().components.sonar.connected, false, removed);
    assert.throws(() => c.readDistance(25, 24), undefined, removed);
  }
});

test('direct 5V ECHO to GPIO and a divider over 3.3V are rejected electrically', () => {
  const direct = sonarProject(); direct.wires.push(wire('sonar:ECHO', 'pi:18'));
  const tooHigh = sonarProject(); tooHigh.components.find(c => c.id === 'lower').props.ohms = 1000;
  for (const p of [direct, tooHigh]) {
    const c = prepareSonar(p), r = c.evaluate();
    assert.equal(r.fault, true); assert.equal(r.components.sonar.connected, false);
    assert.ok(r.diagnostics.some(d => d.code === 'HC_SR04_ECHO_OVERVOLTAGE'));
    assert.throws(() => c.readDistance(25, 24));
  }
});

test('an echo divider below the logic-high threshold cannot fabricate a distance', () => {
  const p = sonarProject(); p.components.find(c => c.id === 'upper').props.ohms = 4700;
  const c = prepareSonar(p), r = c.evaluate();
  assert.equal(r.components.sonar.connected, false);
  assert.ok(r.diagnostics.some(d => d.code === 'HC_SR04_ECHO_LEVEL'));
  assert.throws(() => c.readDistance(25, 24));
});

test('the sonar requires input ECHO mode and the requested physical trigger/echo pair', () => {
  const c = prepareSonar(sonarProject());
  c.configurePin(24, 'out');
  assert.throws(() => c.readDistance(25, 24), /配置为输入/);
  c.configurePin(24, 'in', 'down'); c.configurePin(23, 'in', 'down');
  assert.throws(() => c.readDistance(25, 23), /未接通|接线/);
  assert.equal(c.readDistance(25, 24), 1);
});

test('a divider cannot silently rely on the internal pull-down as its only ground resistor', () => {
  const p = sonarProject(); p.wires = p.wires.filter(w => w.from !== 'lower:B');
  p.components.find(c => c.id === 'upper').props.ohms = 40000;
  const c = prepareSonar(p), r = c.evaluate();
  assert.ok(r.components.sonar.echoVoltage > 2.31 && r.components.sonar.echoVoltage < 3.3);
  assert.equal(r.components.sonar.connected, false);
  assert.ok(r.diagnostics.some(d => d.code === 'HC_SR04_ECHO_DIVIDER'));
  assert.throws(() => c.readDistance(25, 24));
});

test('glasses camera, TF card and lithium battery report wiring readiness', async () => {
  activateBoardPins('esp32');
  try {
    const project = {
      components: [
        part('cam', 'cam_module'), part('sd', 'sd_card'), part('lipo', 'lipo_battery'),
      ],
      wires: [
        wire('lipo:P', 'cam:VCC'), wire('lipo:N', 'pi:16'), wire('cam:GND', 'pi:16'),
        wire('cam:SDA', 'pi:26'), wire('cam:SCL', 'pi:29'),
        wire('sd:VCC', 'pi:1'), wire('sd:GND', 'pi:16'),
        wire('sd:CLK', 'pi:24'), wire('sd:CMD', 'pi:30'), wire('sd:D0', 'pi:25'),
      ],
    };
    const c = new Circuit(project);
    const out = c.evaluate();
    assert.equal(out.components.cam.powered, true, 'camera powered by the 3.7V battery');
    assert.equal(out.components.cam.ready, true, 'camera SDA/SCL wired to GPIOs');
    assert.equal(out.components.sd.mounted, true, 'TF card mounted with CLK/CMD/D0 wired');
    assert.equal(out.components.lipo.connected, true, 'battery shares ground and supplies 3.7V');
    assert.equal(out.components.lipo.level, 100);
    assert.equal(out.fault, false);
  } finally { activateBoardPins('pi4b'); }
});

test('USB drive mounts as a drop-in replacement for the TF card', async () => {
  activateBoardPins('esp32');
  try {
    const unpowered = new Circuit({
      components: [part('cam', 'cam_module'), part('usb', 'usb_drive'), part('lipo', 'lipo_battery')],
      wires: [wire('lipo:P', 'cam:VCC'), wire('lipo:N', 'pi:16'), wire('cam:GND', 'pi:16'),
        wire('cam:SDA', 'pi:26'), wire('cam:SCL', 'pi:29'),
        wire('usb:GND', 'pi:16'), wire('usb:DP', 'pi:24'), wire('usb:DN', 'pi:25')],
    });
    const out = unpowered.evaluate();
    assert.equal(out.components.usb.mounted, false, 'unpowered USB drive stays unmounted');

    const ready = new Circuit({
      components: [part('cam', 'cam_module'), part('usb', 'usb_drive'), part('lipo', 'lipo_battery')],
      wires: [wire('lipo:P', 'cam:VCC'), wire('lipo:N', 'pi:16'), wire('cam:GND', 'pi:16'),
        wire('cam:SDA', 'pi:26'), wire('cam:SCL', 'pi:29'),
        wire('usb:VCC', 'pi:1'), wire('usb:GND', 'pi:16'), wire('usb:DP', 'pi:24'), wire('usb:DN', 'pi:25')],
    });
    const ok = ready.evaluate();
    assert.equal(ok.components.usb.powered, true);
    assert.equal(ok.components.usb.mounted, true, 'USB drive mounts with 3V3 and D+/D- on GPIOs');
    assert.equal(ok.components.usb.freeMb, 32768);
    assert.equal(ok.fault, false);
  } finally { activateBoardPins('pi4b'); }
});

test('glasses camera refuses to shoot without its data bus and rejects battery onto the 3V3 rail', async () => {
  activateBoardPins('esp32');
  try {
    const noBus = new Circuit({
      components: [part('cam', 'cam_module'), part('sd', 'sd_card'), part('lipo', 'lipo_battery')],
      wires: [wire('lipo:P', 'cam:VCC'), wire('lipo:N', 'pi:16'), wire('cam:GND', 'pi:16'), wire('cam:SDA', 'pi:26'), wire('sd:VCC', 'pi:1'), wire('sd:GND', 'pi:16'), wire('sd:CLK', 'pi:24'), wire('sd:CMD', 'pi:30'), wire('sd:D0', 'pi:25')],
    });
    const out = noBus.evaluate();
    assert.equal(out.components.cam.powered, true);
    assert.equal(out.components.cam.ready, false, 'SCL missing keeps the camera idle');

    const rail = new Circuit({
      components: [part('cam', 'cam_module'), part('lipo', 'lipo_battery')],
      wires: [wire('lipo:P', 'pi:1'), wire('lipo:N', 'pi:16')],
    });
    const faulted = rail.evaluate();
    assert.equal(faulted.fault, true, 'battery onto the 3V3 rail is an electrical fault');
  } finally { activateBoardPins('pi4b'); }
});
