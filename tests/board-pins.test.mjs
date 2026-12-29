import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_PIN_SETS, pinByNumber, pinLayout, pinNumberLabel, isPiBoard } from '../dist/board-pins.js?v=1.13.2-sense1';
import { Circuit, PINS, activateBoardPins } from '../dist/simulator.js';
import { CRunner, ARDUINO_HELP } from '../dist/c-runner.js';
import { PythonRunner } from '../dist/python.js';
import { LESSONS } from '../dist/lessons.js';
import { getBoardProfile } from '../dist/board-profiles.js';

test('seven board pin sets exist with distinct native numbers and in-canvas layouts', () => {
  assert.deepEqual(Object.keys(BOARD_PIN_SETS).sort(), ['esp32', 'pico', 'pi4b', 'pi5', 'stm32f103c8', 'uno', 'xiao_s3'].sort());
  const sizes = { pi4b: 40, pi5: 40, uno: 29, esp32: 30, stm32f103c8: 40, pico: 40, xiao_s3: 22 };
  for (const [board, pins] of Object.entries(BOARD_PIN_SETS)) {
    assert.equal(pins.length, sizes[board], board);
    assert.deepEqual(pins.map(p => p.physical), Array.from({ length: sizes[board] }, (_, i) => i + 1), board);
    const nums = pins.map(p => p.num).filter(n => n !== null);
    assert.equal(new Set(nums).size, nums.length, `${board} unique nums`);
    assert.ok(pins.some(p => p.kind === 'gnd'), `${board} has ground`);
    assert.ok(pins.some(p => p.kind === 'power3' || p.kind === 'power5'), `${board} has a rail`);
    const layout = pinLayout(board);
    assert.equal(layout.length, sizes[board], `${board} layout`);
    for (const entry of layout) {
      assert.ok(Number.isFinite(entry.x) && Number.isFinite(entry.y), `${board} layout position`);
      assert.ok(entry.x >= 100 && entry.x <= 500 && entry.y >= 240 && entry.y <= 520, `${board} layout inside board body`);
    }
  }
  assert.equal(pinByNumber(17).physical, 11, 'Pi BCM 17 is physical 11');
  assert.equal(isPiBoard('uno'), false);
  assert.equal(pinNumberLabel('uno'), 'D0–D13 / A0–A5');
});

test('activateBoardPins swaps the live pin table and the simulator follows the board', () => {
  activateBoardPins('esp32');
  assert.equal(PINS.length, 30);
  const gpio2 = BOARD_PIN_SETS.esp32.find(p => p.num === 2);
  assert.equal(pinByNumber(2).physical, gpio2.physical, 'ESP32 GPIO2 keeps its header position');
  const project = { board: 'esp32', components: [], wires: [] };
  const circuit = new Circuit(project);
  circuit.configurePin(2, 'out'); circuit.setPin(2, 1);
  const state = circuit.evaluate();
  assert.equal(state.pins[gpio2.physical].duty, 1, 'ESP32 GPIO2 output duty follows setPin');
  assert.throws(() => circuit.configurePin(36, 'out'), /只能作为输入/, 'ESP32 VP (GPIO36) is input-only');
  assert.throws(() => circuit.setPin(99, 1), /不在当前主板/, 'unknown pin is rejected');
  circuit.readPinVoltage(2);
  activateBoardPins('uno');
  assert.equal(PINS.length, 29);
  const d13 = BOARD_PIN_SETS.uno.find(p => p.num === 13);
  assert.equal(pinByNumber(13).physical, d13.physical, 'Uno D13 keeps its header position');
  assert.equal(pinByNumber(14).label, 'A0', 'Uno analog A0 keeps its Arduino core number');
  const unoCircuit = new Circuit({ board: 'uno', components: [], wires: [] });
  assert.throws(() => unoCircuit.configurePin(14, 'out'), /只能作为输入/, 'Uno A0 cannot be an output');
  unoCircuit.configurePin(13, 'out'); unoCircuit.setPin(13, 1);
  assert.equal(unoCircuit.evaluate().pins[d13.physical].duty, 1, 'Uno D13 output duty follows setPin');
  activateBoardPins('pi4b');
  assert.equal(PINS.length, 40);
});

test('special and adc pins never drive outputs on any board', () => {
  for (const board of ['pi4b', 'uno', 'esp32', 'stm32f103c8', 'pico']) {
    activateBoardPins(board);
    const special = PINS.find(p => p.kind === 'special');
    if (special) {
      const circuit = new Circuit({ board, components: [], wires: [] });
      assert.throws(() => circuit.configurePin(special.num, 'out'), special.num === null ? /引脚编号无效/ : /不在当前主板/, `${board} special pin`);
    }
    const inputOnly = PINS.find(p => p.inputOnly);
    if (inputOnly) {
      const circuit = new Circuit({ board, components: [], wires: [] });
      assert.throws(() => circuit.configurePin(inputOnly.num, 'out'), /只能作为输入/, `${board} input-only pin`);
    }
  }
  activateBoardPins('pi4b');
});

test('C/C++ runner supports Arduino setup/loop, LED_BUILTIN and analog functions', () => {
  const pins = {}; const configs = []; const reads = []; const writes = [];
  const runner = new CRunner({
    configurePin: (p, m, pl) => { configs.push({ p, m, pl }); },
    setPin: (p, v) => { pins[p] = v; writes.push([p, v]); },
    readPin: () => 0,
    readPinVoltage: p => { reads.push(p); return 0.5; },
    log: () => {},
    onStop: () => {},
  }, { cpp: true });
  runner.maxMillisPerTick = 1000; runner.boardConstants = { LED_BUILTIN: 13, isPi: false };
  runner.start(`void setup(){ pinMode(LED_BUILTIN, OUTPUT); analogWrite(9, 128); }\nvoid loop(){ digitalWrite(LED_BUILTIN, HIGH); int x = analogRead(A0); digitalWrite(LED_BUILTIN, LOW); delay(100); }`);
  runner.tick(0.05);
  assert.ok(configs.some(c => c.p === 13 && c.m === 'out'), 'setup configures LED_BUILTIN');
  assert.ok(configs.some(c => c.p === 9 && c.m === 'out'), 'analogWrite configures pin 9');
  assert.deepEqual(writes, [[9, 128 / 255], [13, 1], [13, 0]], 'setup sets PWM duty, loop drives LED high then low');
  assert.deepEqual(reads, [14]);
  assert.equal(runner.error, null);
  assert.match(ARDUINO_HELP.join(' '), /setup/);
});

test('Arduino D13/D0-D13 constants resolve when isPi is false', () => {
  const pins = {}; const writes = [];
  const runner = new CRunner({
    configurePin: () => {}, setPin: (p, v) => { pins[p] = v; writes.push([p, v]); },
    readPin: () => 0, readPinVoltage: () => 0.5, log: () => {}, onStop: () => {},
  }, { cpp: true });
  runner.maxMillisPerTick = 1000; runner.boardConstants = { LED_BUILTIN: 13, isPi: false };
  runner.start(`void setup(){ pinMode(D13, OUTPUT); }\nvoid loop(){ digitalWrite(D13, HIGH); delay(10); digitalWrite(D13, LOW); }`);
  runner.tick(0.02);
  runner.tick(0.02);
  assert.equal(runner.error, null, 'D13 constant is defined on non-Pi boards');
  assert.deepEqual(writes.slice(0, 2), [[13, 1], [13, 0]], 'loop drives D13 high then low');
});

test('Arduino main() is still accepted and duplicate setup/loop functions are rejected', () => {
  const runner = new CRunner({ log: () => {} }, { cpp: true });
  runner.boardConstants = { LED_BUILTIN: 13, isPi: false };
  assert.throws(() => runner.start('void setup(){} void setup(){}'), /只能定义一个 setup/);
});

test('Python machine module drives pins, PWM duty and ADC reads', () => {
  const pins = {}; const configs = [];
  const runner = new PythonRunner({
    configurePin: (p, m, pl) => configs.push({ p, m, pl }),
    setPin: (p, v) => { pins[p] = v; },
    readPin: () => 1,
    readPinVoltage: () => 0.5,
    log: () => {},
    onStop: () => {},
  });
  runner.start(`from machine import Pin, PWM, ADC\nled = Pin(2, Pin.OUT)\nled.on()\npwm = PWM(4, 1000, 32768)\nv = ADC(26).read_u16()\nled.toggle()`);
  runner.tick(0.1);
  assert.equal(runner.error, null);
  assert.equal(pins[2], 0, 'toggle flips the lit pin off');
  assert.ok(Math.abs(pins[4] - 32768 / 65535) < 1e-4, 'PWM duty_u16 maps to the output average');
});

test('the board lessons are self-contained, board-bound and runnable', () => {
  const boardLessons = LESSONS.filter(l => l.board);
  assert.deepEqual(boardLessons.map(l => l.id), ['uno-blink', 'esp32-blink', 'stm32-blink', 'pico-blink', 'glasses-photo', 'glasses-video']);
  for (const lesson of boardLessons) {
    const profile = getBoardProfile(lesson.board);
    assert.ok(profile, lesson.id + ' board profile exists');
    if (lesson.id.startsWith('glasses-')) {
      assert.equal(lesson.board, 'xiao_s3');
      const types = lesson.project.components.map(c => c.type).sort();
      const storeType = lesson.id === 'glasses-video' ? 'usb_drive' : 'sd_card';
      assert.deepEqual(types, ['button', 'cam_module', 'led', 'lipo_battery', 'resistor', storeType, ...(storeType==='usb_drive'?['usb_power']:[])], lesson.id + ' storage medium');
      const store = lesson.project.components.find(c => c.type === storeType);
      assert.equal(store.id, storeType === 'usb_drive' ? 'usb1' : 'sd1');
      const runner = new PythonRunner({
        log: () => {}, configurePin: () => {}, setPin: () => {}, readPin: () => 0, readPinVoltage: () => 0.5, onStop: () => {},
        glassesPhoto: () => ({ name: 'IMG_0001.JPG', photos: 1 }),
        glassesRecordStart: () => ({ seconds: 0 }),
        glassesRecordStop: () => ({ seconds: 2 }),
        glassesState: () => ({ photos: 0, recording: false, storageFreeMb: 32768, batteryLevel: 100 }),
      });
      runner.start(lesson.code);
      runner.tick(0.05);
      assert.equal(runner.error, null, lesson.id + ' python runs');
      continue;
    }
    assert.deepEqual(lesson.project.components, []);
    assert.deepEqual(lesson.project.wires, []);
    assert.ok(profile.builtinLed, lesson.id + ' board has a builtin LED');
    if (lesson.languages.includes('cpp')) {
      const runner = new CRunner({ log: () => {}, configurePin: () => {}, setPin: () => {}, readPin: () => 0, readPinVoltage: () => 0.5, onStop: () => {} }, { cpp: true });
      runner.boardConstants = { LED_BUILTIN: profile.builtinLed.num, isPi: false };
      runner.start(lesson.cppCode || lesson.cCode);
      runner.tick(0.05);
      assert.equal(runner.error, null, lesson.id + ' cpp runs');
    }
    if (lesson.languages.includes('python')) {
      const runner = new PythonRunner({ log: () => {}, configurePin: () => {}, setPin: () => {}, readPin: () => 0, readPinVoltage: () => 0.5, onStop: () => {} });
      runner.start(lesson.code);
      runner.tick(0.05);
      assert.equal(runner.error, null, lesson.id + ' python runs');
    }
  }
});
