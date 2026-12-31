import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PythonRunner, API_SUPPORTED, PythonError } from '../dist/python.js';

const source = await readFile(new URL('../dist/python.js', import.meta.url), 'utf8');

function fixture(extra = {}) {
  const outputs = new Map(), configs = new Map(), readings = new Map(), logs = [], stops = [], lines = [];
  const runner = new PythonRunner({
    configurePin(pin, mode, pull) { configs.set(pin, { mode, pull }); },
    setPin(pin, value) { outputs.set(pin, value); },
    readPin(pin) { return readings.has(pin) ? readings.get(pin) : outputs.has(pin) ? outputs.get(pin) : configs.get(pin)?.pull === 'up' ? 1 : 0; },
    log(message) { logs.push(message); },
    onStop(reason) { stops.push(reason); },
    onLine(line) { lines.push(line); },
    ...extra,
  });
  return { runner, outputs, configs, readings, logs, stops, lines };
}

function run(code, extra = {}) {
  const f = fixture(extra);
  // Functional assertions should not depend on how the host schedules parallel
  // Node test files. Budget-specific tests use fixture() and keep the default.
  f.runner.maxMillisPerTick = 1000;
  f.runner.start(code); f.runner.tick(0); return f;
}

test('LED blink executes source and sleeps between pin changes', () => {
  const f = run('from gpiozero import LED\nfrom time import sleep\nled = LED(17)\nwhile True:\n    led.on()\n    sleep(0.5)\n    led.off()\n    sleep(0.5)');
  assert.equal(f.outputs.get(17), 1);
  f.runner.tick(0.49); assert.equal(f.outputs.get(17), 1);
  f.runner.tick(0.01); assert.equal(f.outputs.get(17), 0);
  f.runner.tick(0.5); assert.equal(f.outputs.get(17), 1);
  assert.equal(f.runner.lastError, null);
});

test('pause freezes simulated time and resumes remaining sleep', () => {
  const f = run('from gpiozero import LED\nimport time\nled = LED(17)\nled.on()\ntime.sleep(1)\nled.off()');
  f.runner.tick(0.3); f.runner.paused = true; f.runner.tick(20);
  assert.equal(f.runner.time, 0.3); assert.equal(f.outputs.get(17), 1);
  f.runner.paused = false; f.runner.tick(0.7);
  assert.equal(f.outputs.get(17), 0); assert.equal(f.runner.running, false);
});

test('button pull-up reads live wiring input and drives an LED', () => {
  const f = run('from gpiozero import LED, Button\nfrom time import sleep\nled = LED(17)\nbutton = Button(27)\nwhile True:\n    if button.is_pressed:\n        led.on()\n    else:\n        led.off()\n    sleep(0.05)');
  assert.equal(f.configs.get(27).pull, 'up'); assert.equal(f.outputs.get(17), 0);
  f.readings.set(27, 0); f.runner.tick(0.05); assert.equal(f.outputs.get(17), 1);
  f.readings.set(27, 1); f.runner.tick(0.05); assert.equal(f.outputs.get(17), 0);
});

test('wait_for_press and release suspend without busy blocking', () => {
  const f = run('from gpiozero import Button\nbutton = Button(27)\nbutton.wait_for_press()\nprint("pressed")\nbutton.wait_for_release()\nprint("released")');
  assert.deepEqual(f.logs, []); assert.equal(f.runner.running, true);
  f.readings.set(27, 0); f.runner.tick(0.1); assert.deepEqual(f.logs, ['pressed']);
  f.readings.set(27, 1); f.runner.tick(0.1); assert.deepEqual(f.logs, ['pressed', 'released']);
  assert.equal(f.runner.running, false);
});

test('wait timeout permits code to continue', () => {
  const f = run('from gpiozero import Button\nb = Button(27)\nb.wait_for_press(timeout=1)\nprint("done")');
  f.runner.tick(0.5); assert.deepEqual(f.logs, []);
  f.runner.tick(0.5); assert.deepEqual(f.logs, ['done']);
});

test('PWMLED source-controlled values and range arithmetic', () => {
  const f = run('from gpiozero import PWMLED\nfrom time import sleep\nled = PWMLED(18)\nfor step in range(11):\n    led.value = step / 10\n    sleep(0.1)');
  const values = [f.outputs.get(18)];
  for (let i = 0; i < 10; i++) { f.runner.tick(0.1); values.push(f.outputs.get(18)); }
  assert.deepEqual(values, [0,0.1,0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.9,1]);
});

test('servo min, mid, max map to normalized physical model signals', () => {
  const f = run('from gpiozero import Servo\nfrom time import sleep\nservo = Servo(18)\nservo.min()\nsleep(0.1)\nservo.mid()\nsleep(0.1)\nservo.max()');
  assert.equal(f.outputs.get(18), 0); f.runner.tick(0.1); assert.equal(f.outputs.get(18), 0.5);
  f.runner.tick(0.1); assert.equal(f.outputs.get(18), 1);
});

test('RPi.GPIO BOARD maps physical 11 to BCM17 and controls PWM', () => {
  const f = run('import RPi.GPIO as GPIO\nGPIO.setmode(GPIO.BOARD)\nGPIO.setup(11, GPIO.OUT)\npwm = GPIO.PWM(11, 100)\npwm.start(25)\nprint(GPIO.input(11))');
  assert.equal(f.outputs.get(17), 0.25); assert.equal(f.runner.lastError, null);
});

test('RPi.GPIO GPIO21 is physical40 and cleanup releases pin', () => {
  const f = run('import RPi.GPIO as GPIO\nGPIO.setmode(GPIO.BOARD)\nGPIO.setup(40, GPIO.OUT)\nGPIO.output(40, GPIO.HIGH)\nGPIO.cleanup()');
  assert.equal(f.outputs.get(21), 1); assert.deepEqual(f.configs.get(21), { mode:'in', pull:'none' });
});

test('physical power pin cannot be configured as GPIO', () => {
  const f = run('import RPi.GPIO as GPIO\nGPIO.setmode(GPIO.BOARD)\nGPIO.setup(2, GPIO.OUT)');
  assert.equal(f.runner.lastError.name, 'ValueError'); assert.equal(f.runner.lastError.line, 3);
});

test('RPi.GPIO requires setmode and checks output mode', () => {
  const f = run('import RPi.GPIO as GPIO\nGPIO.setup(17, GPIO.OUT)');
  assert.equal(f.runner.lastError.line, 2);
  const g = run('import RPi.GPIO as GPIO\nGPIO.setmode(GPIO.BCM)\nGPIO.setup(17, GPIO.IN)\nGPIO.output(17, True)');
  assert.equal(g.runner.lastError.line, 4);
});

test('I2C reads connected model device id', () => {
  const f = run('from smbus2 import SMBus\nbus = SMBus(1)\nchip = bus.read_byte_data(0x76, 0xD0)\nprint("BME280", hex(chip))', { getI2CAddresses:()=>[0x76], readI2C:()=>[0x60] });
  assert.deepEqual(f.logs,['BME280 0x60']); assert.equal(f.runner.lastError,null);
});

test('disconnected I2C raises OSError with source line', () => {
  const f = run('from smbus2 import SMBus\nbus = SMBus(1)\nprint(bus.read_byte_data(0x76, 0xD0))',{getI2CAddresses:()=>[]});
  assert.equal(f.runner.lastError.name,'OSError'); assert.equal(f.runner.lastError.line,3);
});

test('finite loops, branches, break, continue and augmentation', () => {
  const f = run('n = 0\nfor i in range(10):\n    if i == 1:\n        continue\n    elif i == 5:\n        break\n    else:\n        n += i\nprint(n)');
  assert.deepEqual(f.logs,['9']); assert.equal(f.runner.running,false);
});

test('boolean operators short-circuit and chained comparisons follow Python', () => {
  const f = run('print(False and missing)\nprint(True or missing)\nprint(0 < 2 < 3, 0 < 3 < 2, not 1 == 2)');
  assert.deepEqual(f.logs,['False','True','True False True']);
});

test('lists, indexing, append and nested imports are contained values', () => {
  const f = run('from gpiozero import LED as Light\na = [1, 2, 3]\na.append(4)\na[-1] = 5\nprint(a, len(a), 5 in a)\nlight = Light(17)\nlight.value = True');
  assert.deepEqual(f.logs,['[1, 2, 3, 5] 4 True']); assert.equal(f.outputs.get(17),1);
});

test('negative modulo and exponent precedence', () => {
  const f = run('print(-3 % 2, 3 % -2, -2 ** 2, 2 ** -2)');
  assert.deepEqual(f.logs,['1 -1 -4 0.25']);
});

test('literal punctuation and keywords remain ordinary strings', () => {
  const f = run('print(")", "(", ":", "=", "if", "and")\nx = "("\nprint(x)');
  assert.deepEqual(f.logs, [') ( : = if and', '(']);
  assert.equal(f.runner.lastError, null);
});

test('a tight infinite loop yields at a fixed instruction budget', () => {
  const f = fixture(); f.runner.maxMillisPerTick = Infinity;
  f.runner.start('while True:\n    pass'); f.runner.tick(0);
  assert.equal(f.runner.running,true); assert.equal(f.runner.stepCount,f.runner.maxStepsPerTick);
  f.runner.stop(); assert.equal(f.runner.running,false); assert.equal(f.stops.at(-1),'stopped');
});

test('wall-clock budget cooperatively yields while preserving program progress', () => {
  const f = fixture();
  assert.equal(f.runner.maxMillisPerTick, 6);
  f.runner.maxMillisPerTick = 0;
  f.runner.start('print("done")');
  f.runner.tick(0);
  assert.equal(f.runner.running, true);
  assert.equal(f.runner.stepCount, 1);
  assert.deepEqual(f.logs, []);
  f.runner.tick(0);
  assert.deepEqual(f.logs, ['done']);
  assert.equal(f.runner.running, false);
  assert.equal(f.runner.lastError, null);
});

test('unsupported syntax rejects clearly instead of acting like a Python runtime', () => {
  for (const code of ['def f():\n    pass','try:\n    pass\nexcept:\n    pass','x = [i for i in range(3)]','print(f"x")']) {
    assert.throws(()=>new PythonRunner().start(code),PythonError);
  }
  const f=run('import os'); assert.equal(f.runner.lastError.name,'ImportError');
});

test('source cannot access host prototypes or execute JavaScript', () => {
  assert.throws(()=>new PythonRunner().start('x = LED.__proto__'),PythonError);
  const f=run('from gpiozero import LED\nx = LED.constructor'); assert.equal(f.runner.lastError.name,'AttributeError');
});

test('syntax and runtime errors preserve exact line number', () => {
  assert.throws(()=>new PythonRunner().start('# blank\n\nif True\n    pass'),e=>e.line===3&&e.name==='SyntaxError');
  const f=run('a = 1\nprint(a / 0)');assert.equal(f.runner.lastError.line,2);assert.equal(f.runner.lastError.name,'ZeroDivisionError');
});

test('out-of-range PWM is reported and never drives an invalid level', () => {
  const f=run('from gpiozero import PWMLED\nled=PWMLED(18)\nled.value=1.5');
  assert.equal(f.runner.lastError.name,'ValueError');assert.equal(f.outputs.get(18),0);
});

test('help declares limits and simulator source does not use eval', () => {
  assert.ok(API_SUPPORTED.unsupported.includes('def / class'));
  assert.ok(!/\beval\s*\(/.test(source)); assert.ok(!/new\s+Function\s*\(/.test(source));
});

test('DigitalOutputDevice drives a standby pin, inverts active_low and releases it on close', () => {
  const f = run('from gpiozero import DigitalOutputDevice\nfrom time import sleep\nstandby = DigitalOutputDevice(27, active_high=False)\nstandby.on()\nsleep(1)\nstandby.toggle()\nprint(standby.value)\nstandby.close()\nprint(standby.closed)');
  assert.equal(f.outputs.get(27), 0);
  f.runner.tick(1);
  assert.deepEqual(f.logs, ['0', 'True']);
  assert.equal(f.outputs.get(27), 1, 'inactive logical state is HIGH for active-low output');
  assert.deepEqual(f.configs.get(27), { mode: 'in', pull: 'none' });
  assert.equal(f.runner.lastError, null);
});

test('Motor PWM uses the direction pins while enable stays digital and reversal first clears the opposite pin', () => {
  const levels = new Map(), snapshots = [];
  const f = run(`from gpiozero import Motor
from time import sleep
m = Motor(17, 18, enable=12)
m.forward(0.4)
sleep(1)
m.backward(0.6)
sleep(1)
m.stop()
sleep(1)
m.close()
print(m.closed)
`, { setPin(pin, value) { levels.set(pin, value); snapshots.push(new Map(levels)); } });
  assert.equal(levels.get(17), 0.4); assert.equal(levels.get(18), 0); assert.equal(levels.get(12), 1);
  f.runner.tick(1);
  assert.equal(levels.get(17), 0); assert.equal(levels.get(18), 0.6); assert.equal(levels.get(12), 1);
  f.runner.tick(1);
  assert.equal(levels.get(17), 0); assert.equal(levels.get(18), 0); assert.equal(levels.get(12), 1, 'stop preserves the digital enable');
  f.runner.tick(1);
  assert.equal(levels.get(12), 0); assert.equal(f.configs.get(12).mode, 'in');
  assert.ok(snapshots.every(state => !((state.get(17) || 0) > 0 && (state.get(18) || 0) > 0)), 'no intermediate opposing HIGH directions');
  assert.ok(snapshots.every(state => state.get(12) === undefined || [0, 1].includes(state.get(12))));
  assert.deepEqual(f.logs, ['True']); assert.equal(f.runner.lastError, null);
});

test('Motor rejects unsupported construction and invalid speeds before driving an invalid output', () => {
  for (const [code, line] of [
    ['m = Motor(17, 18, pwm=False)\nm.forward(0.5)', 3],
    ['m = Motor(17, 18)\nm.backward(-0.2)', 3],
    ['m = Motor(17, 18)\nm.value = 2', 3],
    ['m = Motor(17, 17)', 2],
    ['m = Motor(17, 18, enable=17)', 2],
    ['m = Motor(17, 18, initial_value=1)', 2],
  ]) {
    const f = run('from gpiozero import Motor\n' + code);
    assert.ok(f.runner.lastError); assert.equal(f.runner.lastError.line, line);
    assert.ok([...f.outputs.values()].every(value => value === 0));
  }
  const closed = run('from gpiozero import Motor\nm = Motor(17, 18)\nm.close()\nm.forward()');
  assert.equal(closed.runner.lastError.line, 4);
  assert.equal(closed.outputs.get(17), 0); assert.equal(closed.outputs.get(18), 0);
});

test('Robot drives differential turns, exposes its actual Motor objects and closes both wheels', () => {
  const f = run(`from gpiozero import Motor, Robot
from time import sleep
left = Motor(17, 18)
right = Motor(22, 23)
robot = Robot(left=left, right=right)
robot.forward(0.5)
print(robot.value)
sleep(1)
robot.left(0.25)
print(robot.value)
sleep(1)
robot.right(0.75)
print(robot.value)
robot.left_motor.value = 0.1
print(left.value)
robot.value = [-0.2, -0.3]
print(robot.value)
robot.close()
print(left.closed, right.closed, robot.closed)
`);
  assert.equal(f.outputs.get(17), 0.5); assert.equal(f.outputs.get(22), 0.5);
  f.runner.tick(1);
  assert.equal(f.outputs.get(18), 0.25); assert.equal(f.outputs.get(22), 0.25);
  f.runner.tick(1);
  assert.deepEqual(f.logs, ['[0.5, 0.5]', '[-0.25, 0.25]', '[0.75, -0.75]', '0.1', '[-0.2, -0.3]', 'True True True']);
  for (const pin of [17, 18, 22, 23]) { assert.equal(f.outputs.get(pin), 0); assert.equal(f.configs.get(pin).mode, 'in'); }
  assert.equal(f.runner.lastError, null);
});

test('Robot validates both values before changing either running wheel', () => {
  const f = run('from gpiozero import Motor, Robot\nr = Robot(left=Motor(17,18), right=Motor(22,23))\nr.forward(0.4)\nr.value = [-0.2, 2]');
  assert.equal(f.runner.lastError.name, 'ValueError'); assert.equal(f.runner.lastError.line, 4);
  assert.equal(f.outputs.get(17), 0.4); assert.equal(f.outputs.get(22), 0.4);
  assert.equal(f.outputs.get(18), 0); assert.equal(f.outputs.get(23), 0);
});

test('DistanceSensor reads live meters, normalizes, handles threshold boundaries and closes the trigger', () => {
  let meters = 0.3; const calls = [];
  const f = run(`from gpiozero import DistanceSensor
from time import sleep
sonar = DistanceSensor(echo=24, trigger=25, max_distance=2)
print(sonar.distance, sonar.value, sonar.in_range)
sleep(1)
print(sonar.distance, sonar.value, sonar.in_range)
sonar.close()
print(sonar.closed)
`, { readDistance(trigger, echo) { calls.push([trigger, echo]); return meters; } });
  assert.deepEqual(f.logs, ['0.3 0.15 True']);
  assert.deepEqual(f.configs.get(24), { mode: 'in', pull: 'down' });
  assert.equal(f.outputs.get(25), 0);
  meters = 1.2; f.runner.tick(1);
  assert.deepEqual(f.logs, ['0.3 0.15 True', '1.2 0.6 False', 'True']);
  assert.ok(calls.every(args => args[0] === 25 && args[1] === 24));
  assert.equal(f.configs.get(25).mode, 'in');
  const defaultRange = run('from gpiozero import DistanceSensor\ns = DistanceSensor(24,25)\nprint(s.max_distance, s.distance, s.value)', { readDistance: () => 2.5 });
  assert.deepEqual(defaultRange.logs, ['1 1 1']);
});

test('DistanceSensor connection failures and invalid callback measurements raise source-line OSError', () => {
  const code = 'from gpiozero import DistanceSensor\ns = DistanceSensor(24,25)\nprint(s.distance)';
  for (const value of [undefined, null, NaN, Infinity, -1, '0.4', { distance: 0.4 }]) {
    const f = run(code, { readDistance: () => value });
    assert.equal(f.runner.lastError.name, 'OSError'); assert.equal(f.runner.lastError.line, 3);
  }
  const f = run(code, { readDistance() { throw new Error('ECHO 分压未连接'); } });
  assert.equal(f.runner.lastError.name, 'OSError'); assert.match(f.runner.lastError.message, /ECHO/);
  assert.equal(run(code).runner.lastError.name, 'OSError');
});

test('list pop and reverse support path reconstruction and keep Python return/index behavior', () => {
  const f = run('path = [[0,0], [0,1], [1,1]]\nlast = path.pop()\nfirst = path.pop(0)\npath.append(last)\nprint(first, path.reverse(), path)');
  assert.deepEqual(f.logs, ['[0, 0] None [[1, 1], [0, 1]]']);
  for (const code of ['x = []\nx.pop()', 'x = [1]\nx.pop(1)', 'x = [1]\nx.pop(-2)']) {
    const g = run(code); assert.equal(g.runner.lastError.name, 'IndexError'); assert.equal(g.runner.lastError.line, 2);
  }
});

test('restricted math performs waypoint calculations and rejects domain errors without exposing Math', () => {
  const f = run('from math import atan2, pi, sin, cos, sqrt, hypot, floor, ceil\nprint(round(atan2(1,0) / pi, 6), round(sin(pi/2),6), round(cos(pi),6), sqrt(9), hypot(3,4), floor(-0.2), ceil(-0.2))');
  assert.deepEqual(f.logs, ['0.5 1 -1 3 5 -1 0']);
  const invalid = run('import math\nprint(math.sqrt(-1))');
  assert.equal(invalid.runner.lastError.name, 'ValueError'); assert.equal(invalid.runner.lastError.line, 2);
  assert.equal(run('import math\nmath.random()').runner.lastError.name, 'AttributeError');
});

function arenaFixture() {
  return { grid: [[0, 0, 1], [0, 0, 0]], rows: 2, cols: 3, goal_row: 1, goal_col: 2, x: 10, y: 10, heading: 0, row: 0, col: 0, cell_size: 20 };
}

test('pi_lab exposes dynamic scene fields and forwards only copied path data and bounded status text', () => {
  const state = arenaFixture(), paths = [], statuses = [];
  const f = run(`from pi_lab import arena, show_path, status
from time import sleep
print(arena.rows, arena.cols, arena.grid[0][2], arena.goal_row, arena.goal_col, arena.cell_size)
print(arena.x, arena.y, arena.heading, arena.row, arena.col)
path = [[0,0], [0,1], [1,1], [1,2]]
show_path(path)
arena.status("planning")
print(path[0][0])
sleep(1)
print(arena.x, arena.row)
arena.show_path([])
status("done")
`, {
    getArena: () => state,
    showPath(path) { paths.push(path.map(cell => [...cell])); if (path.length) path[0][0] = 99; return { unexpected: true }; },
    arenaStatus(text) { statuses.push(text); return { unexpected: true }; },
  });
  assert.deepEqual(f.logs, ['2 3 1 1 2 20', '10 10 0 0 0', '0']);
  state.x = 30; state.row = 1; f.runner.tick(1);
  assert.deepEqual(f.logs.slice(-1), ['30 1']);
  assert.deepEqual(paths, [[[0, 0], [0, 1], [1, 1], [1, 2]], []]);
  assert.deepEqual(statuses, ['planning', 'done']); assert.equal(f.runner.lastError, null);
});

test('arena fields and nested grid rows cannot mutate the host scene', () => {
  for (const statement of ['arena.x = 9', 'arena.grid[0][0] = 1', 'arena.grid.append([0,0,0])', 'arena.grid[0].pop()', 'arena.grid.reverse()']) {
    const state = arenaFixture(), before = JSON.stringify(state);
    const f = run('from pi_lab import arena\n' + statement, { getArena: () => state });
    assert.ok(f.runner.lastError); assert.equal(f.runner.lastError.line, 2);
    assert.equal(JSON.stringify(state), before);
  }
});

test('arena refuses missing scenes, malformed grids and invalid paths instead of fabricating a world', () => {
  const missing = run('from pi_lab import arena\nprint(arena.row)');
  assert.equal(missing.runner.lastError.name, 'RuntimeError'); assert.equal(missing.runner.lastError.line, 2);
  const malformed = run('from pi_lab import arena\nprint(arena.grid)', { getArena: () => ({ rows: 2, cols: 2, grid: [[0, 0]] }) });
  assert.equal(malformed.runner.lastError.name, 'RuntimeError');
  let calls = 0;
  for (const path of ['[[5,0]]', '[[0]]', '[[0,0.5]]', '["cell"]']) {
    const f = run('from pi_lab import show_path\nshow_path(' + path + ')', { getArena: arenaFixture, showPath: () => calls++ });
    assert.ok(f.runner.lastError); assert.equal(f.runner.lastError.line, 2);
  }
  assert.equal(calls, 0);
});

test('new modules and device objects do not expose host prototypes or native callbacks', () => {
  const cases = [
    'import constructor',
    'import math\nmath.constructor',
    'from math import atan2\natan2.call',
    'from pi_lab import arena\narena.methods',
    'from pi_lab import arena\narena.grid.constructor',
    'from gpiozero import Motor\nm = Motor(17,18)\nm.methods',
    'from gpiozero import Motor, Robot\nr = Robot(left=Motor(17,18),right=Motor(22,23))\nr.left_motor.constructor',
    'from gpiozero import DistanceSensor\ns = DistanceSensor(24,25)\ns.callbacks',
  ];
  for (const code of cases) {
    const f = run(code, { getArena: arenaFixture });
    assert.ok(f.runner.lastError, code);
    assert.ok(['ImportError', 'AttributeError'].includes(f.runner.lastError.name), code);
  }
});

test('pi_lab.glasses exposes the wearable-camera state machine and validates host results', () => {
  let photos = 0, recording = false;
  const calls = { start: 0, stop: 0, state: 0 };
  const code = `from pi_lab import glasses
name = glasses.take_photo()
print(name, glasses.photo_count(), glasses.storage_free_mb())
glasses.start_recording()
seconds = glasses.stop_recording()
print(seconds, glasses.battery_level(), glasses.recording())`;
  const f = run(code, {
    glassesPhoto: () => { photos += 1; return { name: `IMG_${String(photos).padStart(4, '0')}.JPG`, photos }; },
    glassesRecordStart: () => { recording = true; calls.start += 1; return { seconds: 0 }; },
    glassesRecordStop: () => { recording = false; calls.stop += 1; return { seconds: 3.14 }; },
    glassesState: () => { calls.state += 1; return { photos, recording, storageFreeMb: 32000, batteryLevel: 87 }; },
  });
  assert.equal(f.runner.error, null);
  assert.equal(calls.start, 1);
  assert.equal(calls.stop, 1);
  assert.ok(calls.state >= 3, 'attribute reads consult the host state');
  assert.equal(f.logs[0], 'IMG_0001.JPG 1 32000');
  assert.equal(f.logs[1], '3.1 87 False');
  assert.equal(photos, 1);
});

test('pi_lab.glasses fails with a teaching message when the glasses parts are missing', () => {
  const f = run('from pi_lab import glasses\nglasses.take_photo()');
  assert.ok(f.runner.lastError);
  assert.match(f.runner.lastError.message, /没有眼镜相机元件/);
});

test('pi_lab.glasses rejects malformed host results and negative record times', () => {
  const bad = run('from pi_lab import glasses\nglasses.take_photo()', { glassesPhoto: () => ({ name: 'x', photos: 0 }) });
  assert.equal(bad.runner.lastError.name, 'RuntimeError');
  const missing = run('from pi_lab import glasses\nglasses.start_recording()', { glassesRecordStart: () => null });
  assert.equal(missing.runner.lastError.name, 'RuntimeError');
});
