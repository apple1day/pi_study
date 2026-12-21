import test from 'node:test';
import assert from 'node:assert/strict';
import { Circuit, COMPONENTS, PINS } from '../dist/simulator.js';
import { PythonRunner } from '../dist/python.js';
import { MechanismWorld } from '../dist/mechanism-world.js';
import { mechanismCommand } from '../dist/mechanism-controls.js';
import { PRACTICAL_LESSONS } from '../dist/practical-lessons.js';

const clone = value => JSON.parse(JSON.stringify(value));
const near = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' should be close to ' + expected);

/** Use the exported source, GPIO interpreter and electrical network together. */
function openLesson(id, { changeProject = () => {}, changeCode = code => code, productionBudget = false } = {}) {
  const lesson = PRACTICAL_LESSONS.find(item => item.id === id);
  assert.ok(lesson, id);
  const project = clone(lesson.project);
  changeProject(project);
  const circuit = new Circuit(project);
  const world = project.mechanism ? new MechanismWorld(project.mechanism) : null;
  const logs = [];
  const runner = new PythonRunner({
    configurePin: (...args) => circuit.configurePin(...args),
    setPin: (...args) => circuit.setPin(...args),
    readPin: pin => circuit.readPin(pin),
    readDistance: (...args) => circuit.readDistance(...args),
    log: message => logs.push(String(message)),
  });
  if (!productionBudget) runner.maxMillisPerTick = 1000;
  const syncInputs = () => {
    for (const component of project.components) {
      if (component.type === 'hc_sr04') circuit.setDistance(component.id, component.props.distanceCm);
    }
  };
  const state = () => circuit.evaluate();
  const advance = (frames = 1, dt = .051) => {
    for (let frame = 0; frame < frames; frame++) {
      syncInputs();
      runner.tick(dt);
      world?.step(dt, state());
    }
  };
  const input = (componentId, property, value) => {
    const component = project.components.find(item => item.id === componentId);
    assert.ok(component, componentId);
    component.props[property] = value;
    circuit.setProject(project);
  };
  const disconnect = wireId => {
    assert.ok(project.wires.some(item => item.id === wireId), wireId);
    project.wires = project.wires.filter(item => item.id !== wireId);
    circuit.setProject(project);
  };
  const until = (predicate, limit = 300) => {
    let frames = 0;
    while (!predicate() && runner.running && frames < limit) { advance(); frames++; }
    assert.equal(runner.lastError, null, runner.lastError?.toString());
    assert.ok(predicate(), id + ' reaches the expected state within ' + limit + ' frames');
  };
  const finish = () => {
    until(() => !runner.running, 500);
    assert.equal(runner.lastError, null);
  };
  syncInputs();
  runner.start(changeCode(lesson.code, project));
  runner.tick(0);
  world?.step(0, state());
  return { lesson, project, circuit, world, runner, logs, state, advance, input, disconnect, until, finish };
}

test('seven practical scenes have complete learning material and valid, non-overlapping wired parts', () => {
  assert.deepEqual(PRACTICAL_LESSONS.map(item => item.id), [
    'gripper', 'gripper_buttons', 'servo_gate', 'pan_tilt', 'night_light', 'door_alarm', 'rgb_mixer',
  ]);
  for (const lesson of PRACTICAL_LESSONS) {
    for (const field of ['title', 'subtitle', 'concept', 'explanation', 'realWorld', 'code']) assert.ok(typeof lesson[field] === 'string' && lesson[field].trim().length > 0, lesson.id + ':' + field);
    assert.ok(lesson.goals.length >= 3 && lesson.steps.length >= 4);
    const endpoints = new Set(PINS.map(pin => 'pi:' + pin.physical));
    const rectangles = [];
    for (const part of lesson.project.components) {
      const descriptor = COMPONENTS[part.type];
      assert.ok(descriptor, part.type);
      for (const terminal of descriptor.terminals) endpoints.add(part.id + ':' + terminal.id);
      const rect = { id:part.id, x:part.x, y:part.y, right:part.x + descriptor.width, bottom:part.y + descriptor.height };
      assert.ok(rect.x >= 0 && rect.y >= 0 && rect.right <= 1100 && rect.bottom <= 650, part.id + ' inside bench');
      for (const other of rectangles) assert.ok(rect.right <= other.x || other.right <= rect.x || rect.bottom <= other.y || other.bottom <= rect.y, part.id + ' does not overlap ' + other.id);
      rectangles.push(rect);
    }
    assert.equal(new Set(lesson.project.components.map(part => part.id)).size, lesson.project.components.length);
    assert.equal(new Set(lesson.project.wires.map(wire => wire.id)).size, lesson.project.wires.length);
    for (const wire of lesson.project.wires) assert.ok(endpoints.has(wire.from) && endpoints.has(wire.to), lesson.id + ':' + wire.id);
    for (const input of lesson.scene.inputs) assert.ok(lesson.project.components.some(part => part.id === input.id));
    const lab = openLesson(lesson.id, { productionBudget:true });
    assert.equal(lab.runner.maxStepsPerTick, 1500);
    assert.equal(lab.runner.maxMillisPerTick, 6);
    assert.equal(lab.runner.lastError, null);
    assert.equal(lab.runner.running, true);
    assert.equal(lab.state().fault, false);
    lab.runner.stop();
  }
});

test('gripper loop interpolates the actual servo and changes its geometry-contact indicator', () => {
  const lab = openLesson('gripper');
  near(lab.world.angle, 34.5);
  assert.equal(lab.state().components.supply1.on, true);
  assert.equal(lab.world.driven, true);
  lab.until(() => Math.abs(lab.world.angle - 120) < 1e-6);
  near(lab.world.gap, 70);
  assert.equal(lab.world.contact, false);
  lab.until(() => Math.abs(lab.world.angle - 30) < 1e-6);
  near(lab.world.gap, 0);
  assert.equal(lab.world.contact, true);
  assert.ok(lab.logs.some(line => line.includes('闭合夹爪')));
  lab.disconnect('servo_signal');
  const heldAngle = lab.world.angle;
  lab.advance(20);
  near(lab.world.angle, heldAngle);
  assert.equal(lab.world.driven, false);
  assert.equal(lab.world.contact, false);
  lab.runner.stop();
});

test('buttons move only while the wired input is pressed and hold on release or simultaneous presses', () => {
  const lab = openLesson('gripper_buttons');
  near(lab.world.angle, 75);
  lab.input('open_button', 'pressed', true);
  lab.advance(10, .021);
  near(lab.world.angle, 95);
  lab.input('open_button', 'pressed', false);
  lab.advance(10, .021);
  near(lab.world.angle, 95);
  lab.input('close_button', 'pressed', true);
  lab.advance(10, .021);
  near(lab.world.angle, 75);
  lab.input('open_button', 'pressed', true);
  lab.advance(10, .021);
  near(lab.world.angle, 75);
  lab.input('close_button', 'pressed', false);
  lab.advance(50, .021);
  near(lab.world.angle, 120);
  lab.input('open_button', 'pressed', false);
  lab.input('close_button', 'pressed', true);
  lab.advance(60, .021);
  near(lab.world.angle, 30);
  assert.equal(lab.runner.lastError, null);
  lab.runner.stop();
});

test('disconnecting the open-button wire prevents the visual button from controlling the gripper', () => {
  const lab = openLesson('gripper_buttons');
  lab.disconnect('open_input');
  lab.input('open_button', 'pressed', true);
  lab.advance(10, .021);
  near(lab.world.angle, 75);
  assert.equal(lab.circuit.readPin(17), 1);
  lab.runner.stop();
});

test('gate source uses wired distance feedback and retains its target inside the hysteresis interval', () => {
  const lab = openLesson('servo_gate');
  near(lab.world.angle, 0);
  near(lab.circuit.readDistance(25, 24), 1);
  lab.input('sonar1', 'distanceCm', 20);
  lab.advance(30, .031);
  near(lab.world.angle, 90);
  near(lab.circuit.readDistance(25, 24), .2);
  lab.input('sonar1', 'distanceCm', 35);
  lab.advance(5, .031);
  near(lab.world.angle, 90);
  lab.input('sonar1', 'distanceCm', 60);
  lab.advance(30, .031);
  near(lab.world.angle, 0);
  lab.input('sonar1', 'distanceCm', 35);
  lab.advance(5, .031);
  near(lab.world.angle, 0);
  assert.equal(lab.runner.lastError, null);
  lab.runner.stop();
});

test('gate source reports a measurement error after the real ECHO divider connection is broken', () => {
  const lab = openLesson('servo_gate');
  lab.disconnect('echo_input');
  lab.input('sonar1', 'distanceCm', 20);
  lab.advance();
  assert.equal(lab.runner.lastError?.name, 'OSError');
  assert.match(lab.lesson.code.split('\n')[lab.runner.lastError.line - 1], /sonar\.distance/);
  near(lab.world.angle, 0);
});

test('pan-tilt source coordinates two physical servos and a disconnected second axis cannot follow', () => {
  const lab = openLesson('pan_tilt');
  lab.advance(19);
  near(lab.world.angle, 45);
  near(lab.world.secondAngle, 65);
  assert.equal(lab.world.driven, true);
  assert.equal(lab.world.secondDriven, true);
  lab.disconnect('tilt_signal');
  lab.until(() => Math.abs(lab.world.angle - 135) < 1e-6);
  near(lab.world.secondAngle, 65);
  assert.equal(lab.world.secondDriven, false);
  assert.equal(lab.state().components.servo2.on, false);
  lab.runner.stop();
});

test('night light is driven by actual LDR-divider voltage and a digital input, including open LED return', () => {
  const lab = openLesson('night_light');
  lab.input('light_sensor', 'light', 0);
  lab.advance();
  near(lab.state().pins[13].voltage, .3);
  assert.equal(lab.circuit.readPin(27), 0);
  assert.equal(lab.state().components.lamp.on, true);
  lab.input('light_sensor', 'light', 1);
  lab.advance();
  near(lab.state().pins[13].voltage, 3);
  assert.equal(lab.circuit.readPin(27), 1);
  assert.equal(lab.state().components.lamp.on, false);
  lab.input('light_sensor', 'light', 0);
  lab.disconnect('lamp_ground');
  lab.advance();
  assert.equal(lab.circuit.outputs.get(17), 1, 'Python still requests light');
  assert.equal(lab.state().components.lamp.on, false, 'the open electrical return prevents light');
  assert.equal(lab.runner.lastError, null);
  lab.runner.stop();
});

test('door contact controls both warning outputs and a broken input is the same open-loop alarm state', () => {
  const lab = openLesson('door_alarm');
  const outputs = () => [lab.state().components.alarm_led.on, lab.state().components.alarm_buzzer.on];
  assert.deepEqual(outputs(), [false, false]);
  lab.input('door_switch', 'closed', false);
  lab.advance();
  assert.deepEqual(outputs(), [true, true]);
  lab.advance(5);
  assert.deepEqual(outputs(), [true, true], 'the switch retains its state');
  lab.input('door_switch', 'closed', true);
  lab.advance();
  assert.deepEqual(outputs(), [false, false]);
  lab.disconnect('door_input');
  lab.advance();
  assert.deepEqual(outputs(), [true, true]);
  assert.equal(lab.runner.lastError, null);
  lab.runner.stop();
});

test('RGB source values determine independent PWM channels; single-wire and common-return breaks differ', () => {
  const lab = openLesson('rgb_mixer');
  assert.deepEqual([17, 27, 22].map(pin => lab.circuit.outputs.get(pin)), [.8, .25, .05]);
  const original = lab.state().components.rgb1;
  assert.deepEqual(['R','G','B'].map(channel => original.channels[channel].on), [true, true, true]);
  assert.ok(original.channels.R.brightness > original.channels.G.brightness);
  const edited = openLesson('rgb_mixer', { changeCode:code => code.replace('BLUE_LEVEL = 0.05', 'BLUE_LEVEL = 1') });
  near(edited.state().components.rgb1.channels.B.currentMa, original.channels.B.currentMa * 20);
  near(edited.state().components.rgb1.channels.R.currentMa, original.channels.R.currentMa);
  assert.notEqual(edited.state().components.rgb1.color, original.color);
  lab.disconnect('blue_input');
  lab.advance();
  const disconnected = lab.state().components.rgb1.channels;
  assert.equal(disconnected.B.on, false);
  near(disconnected.R.currentMa, original.channels.R.currentMa);
  near(disconnected.G.currentMa, original.channels.G.currentMa);
  lab.disconnect('rgb_ground');
  lab.advance();
  assert.equal(lab.state().components.rgb1.on, false);
  lab.runner.stop(); edited.runner.stop();
});

test('each generated mechanical action runs its inspectable Python and retains its final electrical drive', () => {
  for (const [action, expected] of [['open',120], ['close',30], ['target',90], ['cycle',30]]) {
    const lab = openLesson('gripper', {
      changeCode:(_, project) => mechanismCommand(action, project.mechanism, {angle:60}).code,
    });
    const firstTarget = action === 'close' ? 30 : action === 'target' ? 90 : 120;
    near(lab.world.angle, 60 + (firstTarget - 60) / 20);
    lab.finish();
    near(lab.world.angle, expected);
    assert.equal(lab.world.driven, true, 'completion retains the last requested output');
    assert.ok(lab.logs.some(line => line.includes('动作完成')));
    lab.circuit.reset();
    lab.world.step(0, lab.state());
    assert.equal(lab.world.driven, false, 'the app can release output explicitly on stop');
    near(lab.world.angle, expected);
  }
});

test('generated gimbal target interpolates both axes from their supplied current angles', () => {
  const lab = openLesson('pan_tilt', {
    changeProject(project) { project.mechanism.controls.targetAngle = 140; project.mechanism.controls.secondAngle = 40; },
    changeCode:(_, project) => mechanismCommand('target', project.mechanism, {angle:50,secondAngle:110}).code,
  });
  near(lab.world.angle, 54.5);
  near(lab.world.secondAngle, 106.5);
  lab.finish();
  near(lab.world.angle, 140);
  near(lab.world.secondAngle, 40);
});

test('edited calibration and duration affect generated motion, including reversed gripper linkage', () => {
  const lab = openLesson('gripper', {
    changeProject(project) { Object.assign(project.mechanism.controls, {openAngle:30,closedAngle:120,targetAngle:180,moveSeconds:2,holdSeconds:0}); },
    changeCode:(_, project) => mechanismCommand('open', project.mechanism).code,
  });
  near(lab.world.angle, 115.5);
  lab.advance(5, .101);
  near(lab.world.angle, 93);
  lab.finish();
  near(lab.world.angle, 30);
  near(lab.world.opening, 1);
  assert.ok(lab.runner.time >= 2);
  const boundary = openLesson('gripper', {
    changeProject(project) { project.mechanism.controls.targetAngle = 180; },
    changeCode:(_, project) => mechanismCommand('target', project.mechanism, {angle:52.022}).code,
  });
  boundary.finish();
  near(boundary.world.angle, 180);
});

test('generated commands require matching physical GPIO wiring and real servo power', () => {
  for (const condition of ['wrong-pin', 'no-power']) {
    const lab = openLesson('gripper', {
      changeProject(project) {
        if (condition === 'wrong-pin') project.mechanism.controls.pin = 19;
        else project.wires = project.wires.filter(wire => wire.id !== 'servo_power');
      },
      changeCode:(_, project) => mechanismCommand('open', project.mechanism).code,
    });
    lab.finish();
    near(lab.world.angle, 30);
    assert.equal(lab.world.driven, false, condition);
    assert.equal(lab.state().components.servo1.on, false);
  }
});

test('command generator rejects invalid actions, configuration or current pose without mutating the project', () => {
  const original = clone(PRACTICAL_LESSONS.find(lesson => lesson.id === 'gripper').project.mechanism);
  const before = clone(original);
  const valid = mechanismCommand('target', original, {angle:75});
  assert.match(valid.label, /目标角度/);
  assert.match(valid.code, /initial_value=angle \/ 90 - 1/);
  assert.deepEqual(original, before);
  for (const action of ['__proto__','toString','reset','']) assert.throws(() => mechanismCommand(action, original));
  for (const current of [null,[],{angle:'90'},{angle:-1},{angle:181},{angle:NaN},{secondAngle:Infinity}]) assert.throws(() => mechanismCommand('open', original, current));
  for (const invalid of [undefined,{}, {...original,controls:null}, {...original,controls:{moveSeconds:0}}]) assert.throws(() => mechanismCommand('target', invalid));
  const dual = clone(PRACTICAL_LESSONS.find(lesson => lesson.id === 'pan_tilt').project.mechanism);
  dual.controls.secondPin = dual.controls.pin;
  assert.throws(() => mechanismCommand('target', dual), /GPIO.*不同/);
});

test('generated gimbal interpolation clamps floating-point roundoff at the valid 180-degree limit on both axes', () => {
  const lab = openLesson('pan_tilt', {
    changeProject(project) { Object.assign(project.mechanism.controls, {targetAngle:180,secondAngle:180,holdSeconds:0}); },
    changeCode:(_, project) => mechanismCommand('target', project.mechanism, {angle:52.022,secondAngle:52.022}).code,
  });
  lab.finish();
  near(lab.world.angle, 180);
  near(lab.world.secondAngle, 180);
  assert.equal(lab.world.driven, true);
  assert.equal(lab.world.secondDriven, true);
});

test('a deleted bound servo cannot cause phantom mechanism motion even while the generated source executes', () => {
  const lab = openLesson('gripper', {
    changeProject(project) {
      project.components = project.components.filter(part => part.id !== 'servo1');
      project.wires = project.wires.filter(wire => !wire.from.startsWith('servo1:') && !wire.to.startsWith('servo1:'));
    },
    changeCode:(_, project) => mechanismCommand('open', project.mechanism).code,
  });
  lab.finish();
  near(lab.circuit.outputs.get(18), 120 / 180);
  near(lab.world.angle, 30);
  assert.equal(lab.world.driven, false);
  assert.equal(lab.world.contact, false);
  assert.match(lab.world.status, /未驱动/);
});

test('reusing the button GPIO as a servo output reports a real mode conflict and leaves the bound servo undriven', () => {
  const lab = openLesson('gripper_buttons', {
    changeCode:code => code.replace('Servo(18,', 'Servo(17,'),
  });
  assert.ok(lab.runner.lastError);
  assert.match(lab.runner.lastError.toString(), /GPIO17.*输入/);
  assert.equal(lab.world.driven, false);
  assert.equal(lab.state().components.servo1.on, false);
  near(lab.world.angle, 30);
});

test('paused lessons retain outputs while physical inputs change, then respond on resume', () => {
  const button = openLesson('gripper_buttons');
  const buttonTime = button.runner.time;
  button.runner.paused = true;
  button.input('open_button', 'pressed', true);
  button.advance(5);
  assert.equal(button.runner.time, buttonTime);
  near(button.world.angle, 75);
  assert.equal(button.circuit.readPin(17), 0, 'the input circuit changes even while Python is paused');
  button.runner.paused = false;
  button.advance(1, .021);
  near(button.world.angle, 77);
  button.runner.stop();

  const night = openLesson('night_light');
  night.input('light_sensor', 'light', 1); night.advance();
  assert.equal(night.state().components.lamp.on, false);
  const nightTime = night.runner.time;
  night.runner.paused = true;
  night.input('light_sensor', 'light', 0);
  night.advance(5);
  assert.equal(night.runner.time, nightTime);
  assert.equal(night.circuit.readPin(27), 0);
  assert.equal(night.state().components.lamp.on, false);
  night.runner.paused = false; night.advance();
  assert.equal(night.state().components.lamp.on, true);
  night.runner.stop();

  const gate = openLesson('servo_gate');
  const gateTime = gate.runner.time;
  gate.runner.paused = true;
  gate.input('sonar1', 'distanceCm', 20);
  gate.advance(5);
  assert.equal(gate.runner.time, gateTime);
  near(gate.circuit.readDistance(25, 24), .2);
  near(gate.world.angle, 0);
  gate.runner.paused = false; gate.advance(1, .031);
  near(gate.world.angle, 3);
  gate.runner.stop();
});
