import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../dist/python.js', import.meta.url), 'utf8');
const { PythonRunner, API_SUPPORTED, PythonError } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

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
