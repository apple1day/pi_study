import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ROVER_CONTROLS, validateRoverControls, roverCommand } from '../dist/rover-controls.js';
import { PythonRunner } from '../dist/python.js';
import { Circuit } from '../dist/simulator.js';
import { RoverWorld, validateRoverConfig } from '../dist/rover-world.js';
import { ROVER_LESSONS } from '../dist/rover-lessons.js';

const clone = value => JSON.parse(JSON.stringify(value));
const near = (actual, expected, tolerance = 1e-8) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should be close to ${expected}`);

function setup(action, controls = {}, changeProject = () => {}) {
  const project = clone(ROVER_LESSONS.find(lesson => lesson.id === 'rover_drive').project);
  changeProject(project);
  const circuit = new Circuit(project), world = new RoverWorld(project.rover);
  const command = roverCommand(action, controls);
  const runner = new PythonRunner({ configurePin: (...args) => circuit.configurePin(...args), setPin: (...args) => circuit.setPin(...args) });
  runner.maxMillisPerTick = 1000;
  const speeds = () => {
    const result = circuit.evaluate();
    return [result.components[project.rover.leftMotorId].speed, result.components[project.rover.rightMotorId].speed];
  };
  const advance = (frames = 1) => {
    for (let frame = 0; frame < frames; frame++) { world.step(0.02, ...speeds()); runner.tick(0.02); }
  };
  runner.start(command.code); runner.tick(0);
  assert.equal(runner.lastError, null);
  return { command, circuit, world, project, runner, speeds, advance };
}

test('control validation supplies independent defaults and preserves numeric settings in JSON', () => {
  assert.deepEqual(validateRoverControls(), DEFAULT_ROVER_CONTROLS);
  const value = validateRoverControls({ speed: 25, duration: 0.75, leftSpeed: -35, rightSpeed: 65 });
  assert.equal(value.leftForward, 17);
  assert.equal(value.speed, 25);
  assert.deepEqual(validateRoverControls(clone(value)), value);
  value.speed = 0;
  assert.equal(DEFAULT_ROVER_CONTROLS.speed, 40);
  assert.equal(validateRoverControls().speed, 40);
});

test('control validation rejects collisions, invalid pins, non-finite values and values outside the limits', () => {
  for (const raw of [
    [], 'bad', { leftForward: 18 }, { standby: 22 }, { leftBackward: -1 }, { rightBackward: 28 },
    { leftForward: 17.5 }, { standby: '27' }, { speed: true }, { speed: NaN }, { duration: Infinity },
    { speed: -1 }, { speed: 101 }, { duration: 0 }, { duration: 10.01 }, { leftSpeed: -101 }, { rightSpeed: 101 },
  ]) assert.throws(() => validateRoverControls(raw));
  assert.equal(validateRoverControls({ leftForward: 0, leftBackward: 1 }).leftForward, 0);
  assert.throws(() => roverCommand('__proto__'));
  assert.throws(() => roverCommand('forward; run()'));
});

test('an older rover project without controls opens with independent defaults', () => {
  const old = clone(ROVER_LESSONS.find(lesson => lesson.id === 'rover_drive').project.rover);
  delete old.controls;
  const world = new RoverWorld(old);
  assert.deepEqual(world.config.controls, DEFAULT_ROVER_CONTROLS);
  assert.equal(old.controls, undefined, 'opening an old project does not mutate its source document');
  world.config.controls.speed = 75;
  assert.equal(new RoverWorld(old).config.controls.speed, 40);
});

test('rover configuration retains edited controls through JSON export and import', () => {
  const raw = clone(ROVER_LESSONS.find(lesson => lesson.id === 'rover_drive').project.rover);
  raw.controls = { leftForward: 5, leftBackward: 6, rightForward: 12, rightBackward: 13, standby: 26, speed: 55, duration: 2.25, leftSpeed: -25, rightSpeed: 65 };
  const normalized = validateRoverConfig(raw);
  const imported = new RoverWorld(clone(normalized));
  assert.deepEqual(imported.config.controls, raw.controls);
  assert.deepEqual(validateRoverConfig(clone(normalized)), normalized);
  raw.controls.speed = 5;
  assert.equal(imported.config.controls.speed, 55, 'imported controls are independent of caller data');
  assert.match(roverCommand('custom', imported.config.controls).code, /robot\.value = \[-0\.25, 0\.65\]/);
});

test('world import rejects invalid persisted controls before a rover can start', () => {
  const base = clone(ROVER_LESSONS.find(lesson => lesson.id === 'rover_drive').project.rover);
  for (const controls of [{ leftForward: 18 }, { duration: 0 }, { rightSpeed: 1000 }, { standby: '27' }]) {
    assert.throws(() => validateRoverConfig({ ...base, controls }));
    assert.throws(() => new RoverWorld({ ...base, controls }));
  }
});

test('forward and backward commands produce signed GPIO drive, timed travel and explicit motor shutdown', () => {
  for (const [action, sign] of [['forward', 1], ['backward', -1]]) {
    const lab = setup(action, { speed: 50, duration: 0.5 }), start = { x: lab.world.x, y: lab.world.y };
    assert.deepEqual(lab.speeds(), [sign * 0.5, sign * 0.5]);
    lab.advance(25);
    near(lab.world.x - start.x, sign * 7.5); near(lab.world.y, start.y); near(lab.world.heading, 0);
    assert.equal(lab.runner.running, false);
    assert.equal(lab.runner.lastError, null);
    assert.deepEqual(lab.speeds(), [0, 0]);
    assert.equal(lab.circuit.outputs.get(27), 0, 'generated source also lowers STBY');
    const parked = lab.world.x; lab.advance(20); near(lab.world.x, parked);
  }
});

test('left and right commands rotate in opposite directions without translating', () => {
  for (const [action, signs] of [['left', [-1, 1]], ['right', [1, -1]]]) {
    const lab = setup(action, { speed: 40, duration: 0.5 }), start = { x: lab.world.x, y: lab.world.y };
    assert.deepEqual(lab.speeds(), signs.map(sign => sign * 0.4));
    lab.advance(25);
    near(lab.world.x, start.x); near(lab.world.y, start.y);
    near(lab.world.heading, (signs[0] - signs[1]) * 0.4 * 30 / 16 * 0.5);
    assert.deepEqual(lab.speeds(), [0, 0]);
    assert.equal(lab.runner.running, false);
  }
});

test('custom differential speed follows generated Python values and bends the integrated path', () => {
  const lab = setup('custom', { leftSpeed: 20, rightSpeed: 60, duration: 0.5 });
  assert.deepEqual(lab.speeds(), [0.2, 0.6]);
  assert.match(lab.command.code, /robot\.value = \[0\.2, 0\.6\]/);
  const start = { x: lab.world.x, y: lab.world.y };
  lab.advance(25);
  assert.ok(lab.world.x > start.x);
  assert.ok(lab.world.y < start.y);
  near(lab.world.heading, -0.375);
  assert.deepEqual(lab.speeds(), [0, 0]);
});

test('a stop command never enables the driver or advances the vehicle', () => {
  const lab = setup('stop');
  assert.deepEqual([lab.command.left, lab.command.right], [0, 0]);
  assert.doesNotMatch(lab.command.code, /standby\.on\(\)/);
  assert.equal(lab.runner.running, false);
  assert.equal(lab.circuit.outputs.get(27), 0);
  lab.advance(20); near(lab.world.travelled, 0);
});

test('VM and STBY disconnections block a manual action despite active GPIO commands', () => {
  for (const endpoint of ['driver1:VM', 'driver1:STBY']) {
    const lab = setup('forward', {}, project => { project.wires = project.wires.filter(w => w.from !== endpoint && w.to !== endpoint); });
    assert.equal(lab.circuit.outputs.get(17), 0.4);
    assert.equal(lab.circuit.outputs.get(22), 0.4);
    assert.deepEqual(lab.speeds(), [0, 0]);
    lab.advance(25); near(lab.world.travelled, 0);
    assert.equal(lab.runner.lastError, null);
  }
});

test('reversing a physical motor pair reverses that wheel instead of following a hardcoded direction', () => {
  const lab = setup('forward', { duration: 0.5 }, project => {
    for (const wire of project.wires) {
      if (wire.to === 'motor_left:M1') wire.to = 'motor_left:M2';
      else if (wire.to === 'motor_left:M2') wire.to = 'motor_left:M1';
    }
  });
  assert.deepEqual(lab.speeds(), [-0.4, 0.4]);
  lab.advance(25);
  assert.ok(lab.world.heading < 0);
  near(lab.world.travelled, 0);
  assert.deepEqual(lab.speeds(), [0, 0]);
});

test('edited BCM assignments only drive the motors when actual wiring matches', () => {
  const controls = { leftForward: 5, leftBackward: 6, rightForward: 12, rightBackward: 13, standby: 26, speed: 55, duration: 0.5 };
  const wrong = setup('forward', controls);
  assert.deepEqual(wrong.speeds(), [0, 0]);
  wrong.advance(25); near(wrong.world.travelled, 0);
  const physical = new Map([['pi:11', 'pi:29'], ['pi:12', 'pi:31'], ['pi:15', 'pi:32'], ['pi:16', 'pi:33'], ['pi:13', 'pi:37']]);
  const lab = setup('forward', controls, project => {
    project.wires.forEach(wire => { wire.from = physical.get(wire.from) || wire.from; wire.to = physical.get(wire.to) || wire.to; });
  });
  assert.deepEqual(lab.speeds(), [0.55, 0.55]);
  lab.advance(25); near(lab.world.travelled, 8.25);
  assert.deepEqual(lab.speeds(), [0, 0]);
  assert.equal(lab.circuit.outputs.get(26), 0);
  assert.equal(lab.runner.lastError, null);
});
