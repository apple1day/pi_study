import test from 'node:test';
import assert from 'node:assert/strict';
import { Circuit } from '../dist/simulator.js';
import { PythonRunner } from '../dist/python.js';
import { LESSONS } from '../dist/lessons.js';

// Run the exact exported lesson source through the real teaching interpreter,
// connected to the real circuit model. There is no per-lesson animation shim.
function openLesson(id, codeTransform = code => code) {
  const lesson = LESSONS.find(item => item.id === id);
  assert.ok(lesson, `lesson ${id} exists`);
  const project = JSON.parse(JSON.stringify(lesson.project));
  const circuit = new Circuit(project);
  const logs = [], stopped = [], lines = [];
  const runner = new PythonRunner({
    configurePin: (pin, mode, pull) => circuit.configurePin(pin, mode, pull),
    setPin: (pin, value) => circuit.setPin(pin, value),
    readPin: pin => circuit.readPin(pin),
    getI2CAddresses: () => circuit.getI2CAddresses(),
    readI2C: (address, register, length) => circuit.readI2C(address, register, length),
    log: message => logs.push(String(message)),
    onLine: line => lines.push(line),
    onStop: reason => stopped.push(reason),
  });
  // These are source-to-circuit behavior tests, not wall-clock budget tests.
  // Allow for parallel test-process scheduling while preserving sleep/yield.
  runner.maxMillisPerTick = 1000;
  runner.start(codeTransform(lesson.code));
  runner.tick(0);
  assert.equal(runner.lastError, null, `lesson ${id} starts without runtime error`);
  return { lesson, project, circuit, runner, logs, stopped, lines, state: () => circuit.evaluate() };
}

const near = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should be close to ${expected}`);

test('blink lesson: Python controls physical pin 11 and the wired LED over time', () => {
  const lab = openLesson('blink');
  assert.equal(lab.state().pins[11].level, 1);
  assert.equal(lab.state().components.led1.on, true);
  assert.ok(lab.state().components.led1.currentMa > 3);
  lab.runner.tick(0.5);
  assert.equal(lab.state().pins[11].level, 0);
  assert.equal(lab.state().components.led1.on, false);
  lab.runner.tick(0.5);
  assert.equal(lab.state().components.led1.on, true);
  assert.ok(lab.logs.some(line => line.includes('GPIO17')));
  assert.ok(new Set(lab.lines).size > 5, 'the runner reports executing different source lines');
  assert.equal(lab.runner.lastError, null);
});

test('editing a lesson GPIO changes its actual circuit behaviour', () => {
  const lab = openLesson('blink', code => code.replace('LED(17)', 'LED(27)'));
  assert.equal(lab.state().pins[13].level, 1, 'modified Python drives GPIO27');
  assert.equal(lab.state().pins[11].mode, 'unconfigured');
  assert.equal(lab.state().components.led1.on, false, 'LED remains connected to GPIO17');
});

test('pausing a live blink lesson preserves its clock and circuit state', () => {
  const lab = openLesson('blink');
  lab.runner.paused = true;
  lab.runner.tick(10);
  assert.equal(lab.runner.time, 0);
  assert.equal(lab.state().components.led1.on, true);
  lab.runner.paused = false;
  lab.runner.tick(0.5);
  assert.equal(lab.state().components.led1.on, false);
});

test('button lesson: a physically connected, pulled-up input changes the LED', () => {
  const lab = openLesson('button');
  const button = lab.project.components.find(item => item.id === 'button1');
  assert.equal(lab.state().pins[13].level, 1);
  assert.equal(lab.state().components.led1.on, false);
  button.props.pressed = true;
  lab.runner.tick(0.021);
  assert.equal(lab.state().pins[13].level, 0);
  assert.equal(lab.state().components.led1.on, true);
  button.props.pressed = false;
  lab.runner.tick(0.021);
  assert.equal(lab.state().pins[13].level, 1);
  assert.equal(lab.state().components.led1.on, false);
  assert.equal(lab.runner.lastError, null);
});

test('button lesson: deleting the input wire prevents a press reaching Python', () => {
  const lab = openLesson('button');
  lab.project.wires = lab.project.wires.filter(item => item.id !== 'w4');
  lab.circuit.setProject(lab.project);
  lab.project.components.find(item => item.id === 'button1').props.pressed = true;
  lab.runner.tick(0.021);
  assert.equal(lab.state().pins[13].level, 1);
  assert.equal(lab.state().components.led1.on, false);
});

test('PWM lesson: running both for loops increases and decreases duty and brightness', () => {
  const lab = openLesson('pwm');
  assert.equal(lab.state().pins[12].duty, 0);
  assert.equal(lab.state().components.led1.on, false);
  for (let i = 0; i < 5; i++) lab.runner.tick(0.101);
  near(lab.state().pins[12].duty, 0.5);
  const half = lab.state().components.led1.brightness;
  assert.ok(half > 0);
  for (let i = 0; i < 5; i++) lab.runner.tick(0.101);
  near(lab.state().pins[12].duty, 1);
  const full = lab.state().components.led1.brightness;
  near(full, 2 * half);
  // The first iteration of the second loop starts at full duty again.
  for (let i = 0; i < 6; i++) lab.runner.tick(0.101);
  near(lab.state().pins[12].duty, 0.5);
  near(lab.state().components.led1.brightness, half);
  assert.equal(lab.runner.lastError, null);
});

test('traffic lesson: only the current phase LED lights, using three real GPIOs', () => {
  const lab = openLesson('traffic');
  const lit = () => ['red', 'yellow', 'green'].filter(id => lab.state().components[id].on);
  assert.deepEqual(lit(), ['red']);
  assert.equal(lab.state().pins[11].level, 1);
  lab.runner.tick(3.001);
  assert.deepEqual(lit(), ['green']);
  assert.equal(lab.state().pins[15].level, 1);
  lab.runner.tick(3.001);
  assert.deepEqual(lit(), ['yellow']);
  assert.equal(lab.state().pins[13].level, 1);
  lab.runner.tick(1.001);
  assert.deepEqual(lit(), ['red']);
  assert.ok(lab.logs.some(line => line.includes('通行')));
  assert.equal(lab.runner.lastError, null);
});

test('servo lesson: Python min/mid/max drives the connected servo; removing ground stops it', () => {
  const lab = openLesson('servo');
  assert.equal(lab.state().components.servo1.connected, true);
  near(lab.state().components.servo1.angle, 0);
  lab.runner.tick(1.001);
  near(lab.state().components.servo1.angle, 90);
  lab.runner.tick(1.001);
  near(lab.state().components.servo1.angle, 180);
  lab.project.wires = lab.project.wires.filter(item => item.id !== 'w3');
  lab.circuit.setProject(lab.project);
  assert.equal(lab.state().components.servo1.on, false);
  assert.ok(lab.state().diagnostics.some(item => item.code === 'SERVO_WIRING'));
  assert.equal(lab.runner.lastError, null);
});

test('I2C lesson: Python reads the BME280 identity through the actual bus callbacks', () => {
  const lab = openLesson('i2c');
  assert.deepEqual(lab.circuit.getI2CAddresses(), [0x76]);
  assert.ok(lab.logs.some(line => line.includes('96')));
  const previousCount = lab.logs.length;
  lab.runner.tick(1.001);
  assert.equal(lab.logs.length, previousCount + 1);
  assert.ok(lab.logs[lab.logs.length - 1].includes('96'));
  assert.equal(lab.runner.lastError, null);
});

test('I2C lesson: disconnecting SDA produces an explicit runtime error, not fake data', () => {
  const lab = openLesson('i2c');
  lab.project.wires = lab.project.wires.filter(item => item.id !== 'w3');
  lab.circuit.setProject(lab.project);
  lab.runner.tick(1.001);
  assert.equal(lab.runner.running, false);
  assert.ok(lab.runner.lastError);
  assert.match(lab.runner.lastError.message, /无应答|接线|I.?C|I²C/);
  assert.ok(lab.runner.lastError.line > 0, 'error identifies a Python source line');
  assert.equal(lab.stopped[lab.stopped.length - 1], 'error');
  assert.ok(lab.logs[lab.logs.length - 1].includes('0x76'));
});

test('I2C lesson: editing the source device address produces a clear missing-device error', () => {
  const lesson = LESSONS.find(item => item.id === 'i2c');
  const circuit = new Circuit(JSON.parse(JSON.stringify(lesson.project)));
  const runner = new PythonRunner({
    getI2CAddresses: () => circuit.getI2CAddresses(),
    readI2C: (...args) => circuit.readI2C(...args),
  });
  runner.maxMillisPerTick = 1000;
  runner.start(lesson.code.replace('read_byte_data(0x76,', 'read_byte_data(0x77,'));
  runner.tick(0);
  assert.equal(runner.running, false);
  assert.ok(runner.lastError);
  assert.match(runner.lastError.message, /0x77/);
});

test('buzzer lesson: Python on/off changes GPIO23 and the connected buzzer state', () => {
  const lab = openLesson('buzzer');
  assert.equal(lab.state().pins[16].level, 1);
  assert.equal(lab.state().components.buzzer1.on, true);
  lab.runner.tick(0.151);
  assert.equal(lab.state().pins[16].level, 0);
  assert.equal(lab.state().components.buzzer1.on, false);
  lab.runner.tick(1.001);
  assert.equal(lab.state().components.buzzer1.on, true);
  assert.equal(lab.runner.lastError, null);
});

test('transistor lesson: Python base drive switches the separately supplied LED load', () => {
  const lab = openLesson('transistor');
  const initial = lab.state();
  assert.equal(initial.pins[11].level, 1, 'GPIO17 supplies the base drive');
  near(initial.pins[1].voltage, 3.3);
  assert.equal(initial.components.q1.on, true);
  assert.equal(initial.components.led1.on, true);
  assert.ok(initial.components.q1.baseCurrentMa > 0);
  assert.ok(initial.components.q1.collectorCurrentMa > 2);
  assert.ok(initial.components.led1.currentMa > 2);

  lab.runner.tick(1.001);
  assert.equal(lab.state().pins[11].level, 0);
  assert.equal(lab.state().components.q1.on, false);
  assert.equal(lab.state().components.led1.on, false);
  near(lab.state().pins[1].voltage, 3.3, 1e-6);

  lab.runner.tick(1.001);
  assert.equal(lab.state().components.q1.on, true);
  assert.equal(lab.state().components.led1.on, true);
  assert.ok(lab.logs.includes('GPIO17 = HIGH'));
  assert.ok(lab.logs.includes('GPIO17 = LOW'));
  assert.equal(lab.runner.lastError, null);
});

test('transistor lesson: an open base wire prevents the load responding to live GPIO code', () => {
  const lab = openLesson('transistor');
  assert.equal(lab.state().components.led1.on, true);
  const baseWire = lab.project.wires.find(w => w.from === 'rb:B' && w.to === 'q1:B');
  assert.ok(baseWire);
  lab.project.wires = lab.project.wires.filter(w => w.id !== baseWire.id);
  lab.circuit.setProject(lab.project);
  assert.equal(lab.state().pins[11].level, 1, 'the Python-controlled GPIO is still HIGH');
  assert.equal(lab.state().components.q1.on, false);
  assert.equal(lab.state().components.led1.on, false);
  lab.runner.tick(1.001);
  lab.runner.tick(1.001);
  assert.equal(lab.state().pins[11].level, 1, 'the script continues its next HIGH phase');
  assert.equal(lab.state().components.led1.on, false);

  lab.project.wires.push(baseWire);
  lab.circuit.setProject(lab.project);
  assert.equal(lab.state().components.q1.on, true);
  assert.equal(lab.state().components.led1.on, true);
  assert.equal(lab.runner.lastError, null);
});
