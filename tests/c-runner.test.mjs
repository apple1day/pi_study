import test from 'node:test';
import assert from 'node:assert/strict';
import { CRunner, C_SUBSET_HELP, CError } from '../dist/c-runner.js';

function fixture(cpp = false, extra = {}) {
  const outputs = new Map(), configs = new Map(), logs = [], stops = [], lines = [];
  const runner = new CRunner({
    configurePin(pin, mode, pull) { configs.set(pin, { mode, pull }); },
    setPin(pin, value) { outputs.set(pin, value); },
    readPin(pin) { return outputs.has(pin) ? outputs.get(pin) : configs.get(pin)?.pull === 'up' ? 1 : 0; },
    log(message) { logs.push(message); },
    onStop(reason) { stops.push(reason); },
    onLine(line) { lines.push(line); },
    ...extra,
  }, { cpp });
  return { runner, outputs, configs, logs, stops, lines };
}
function run(code, cpp = false, extra = {}) {
  const f = fixture(cpp, extra);
  f.runner.maxMillisPerTick = 1000;
  f.runner.start(code); f.runner.tick(0);
  return f;
}

test('LED blink runs wiringPi subset with printf and delays', () => {
  const f = run(`#include <wiringPi.h>
// GPIO17 闪烁
int main(void) {
    wiringPiSetupGpio();
    pinMode(17, OUTPUT);
    printf("start %d\\n", 42);
    for (int i = 0; i < 3; i++) {
        digitalWrite(17, HIGH);
        delay(500);
        digitalWrite(17, LOW);
        delay(500);
    }
    return 0;
}`);
  assert.equal(f.outputs.get(17), 1);
  assert.deepEqual(f.logs, ['start 42\n']);
  f.runner.tick(1.01);
  assert.equal(f.outputs.get(17), 0);
  assert.equal(f.runner.running, true);
  for (let s = 0; s < 6; s++) f.runner.tick(0.5);
  assert.equal(f.runner.running, false);
  assert.equal(f.stops.at(-1), 'completed');
  assert.equal(f.runner.lastError, null);
  assert.ok(f.lines.includes(4));
});

test('softPwmWrite maps 0-100 to duty and drives a servo sweep', () => {
  const f = run(`#include <wiringPi.h>
int main(){ softPwmCreate(18, 0, 100); softPwmWrite(18, 75); }`);
  assert.equal(Math.abs(f.outputs.get(18) - 0.75) < 1e-9, true);
  const g = run(`#include <wiringPi.h>
int main(){ wiringPiSetupGpio(); softPwmCreate(18, 0, 100); softPwmWrite(18, 50); delay(1000); softPwmWrite(18, 0); }`);
  assert.equal(g.outputs.get(18), 0.5);
  g.runner.tick(1.01);
  assert.equal(g.outputs.get(18), 0);
  assert.equal(g.runner.running, false);
});

test('button reads pull-up input and controls LED', () => {
  const f = run(`#include <wiringPi.h>
int main() {
    wiringPiSetupGpio();
    pinMode(17, OUTPUT);
    pinMode(27, INPUT);
    pullUpDnControl(27, PUD_UP);
    while (1) {
        if (digitalRead(27) == LOW) digitalWrite(17, HIGH);
        else digitalWrite(17, LOW);
    }
}`);
  assert.equal(f.configs.get(27).pull, 'up');
  assert.equal(f.outputs.get(17), 0);
});

test('I2C setup and register read through callbacks', () => {
  let reads = 0;
  const f = run(`#include <wiringPiI2C.h>
int main() {
    int fd = wiringPiI2CSetup(0x76);
    int chip = wiringPiI2CReadReg8(fd, 0xD0);
    printf("chip %d\\n", chip);
}`, false, { readI2C: (addr, reg) => { reads++; return addr === 0x76 && reg === 0xD0 ? 96 : -1; } });
  assert.equal(reads, 1);
  assert.deepEqual(f.logs, ['chip 96\n']);
});

test('C++ cout chains strings, numbers and endl', () => {
  const f = run(`#include <iostream>
using namespace std;
int main() {
    int x = 5;
    float y = 0.5;
    cout << "x=" << x << " y=" << y << " end" << endl;
    return 0;
}`, true);
  assert.deepEqual(f.logs, ['x=5 y=0.5 end\n']);
  assert.equal(f.stops.at(-1), 'completed');
});

test('break, continue and return terminate loops correctly', () => {
  const f = run(`#include <wiringPi.h>
int main(){ wiringPiSetupGpio(); int i = 0; while (i < 10) { i++; if (i < 5) continue; digitalWrite(17, HIGH); delay(10); digitalWrite(17, LOW); break; } }`);
  f.runner.tick(0.02);
  assert.equal(f.stops.at(-1), 'completed');
  assert.equal(f.outputs.get(17), 0);
});

test('millis reflects simulated time', () => {
  const f = run(`#include <wiringPi.h>
int main(){ wiringPiSetupGpio(); delay(250); printf("%d\\n", millis()); }`);
  assert.equal(f.runner.time, 0);
  f.runner.tick(0.25);
  assert.equal(f.runner.time >= 0.25, true);
  assert.ok(f.logs.length === 1 && /2\d\d/.test(f.logs[0]));
});

test('runtime errors carry line numbers and stop the program', () => {
  const f = run(`int main() { digitalWrite(99, HIGH); }`);
  assert.ok(f.runner.lastError instanceof CError);
  assert.equal(f.runner.lastError.line, 1);
  assert.match(f.runner.lastError.message, /GPIO99/);
  assert.equal(f.stops.at(-1), 'error');

  const g = run(`int main() { int x; x = 5;
digitalWrite(99, HIGH); }`);
  assert.equal(g.runner.lastError.line, 2);
});

test('compile errors are thrown at start with line numbers', () => {
  let err = null;
  try { const f = fixture(); f.runner.start('int x = 1;'); } catch (e) { err = e; }
  assert.ok(err instanceof CError);
  assert.match(err.message, /main/);

  try { const f = fixture(); f.runner.start(`#define LED 17
int main() { return 0; }`); } catch (e) { err = e; }
  assert.match(err.message, /预处理指令/);

  try { const f = fixture(); f.runner.start(`int main() { int x = ; }`); } catch (e) { err = e; }
  assert.equal(err.category, '编译错误');
  assert.equal(err.line, 1);
});

test('const variables cannot be modified', () => {
  const f = run(`int main() { const int X = 5; X = 6; }`);
  assert.match(f.runner.lastError.message, /const/);
  const g = run(`int main() { const int X = 5; X++; }`);
  assert.match(g.runner.lastError.message, /const/);
});

test('unsupported constructs fail with teaching messages', () => {
  let err = null;
  try { const f = fixture(); f.runner.start(`int main() { int arr[3]; }`); } catch (e) { err = e; }
  assert.ok(err instanceof CError);
  assert.match(err.message, /数组/);
  try { const f = fixture(); f.runner.start(`void foo() { }
int main() { foo(); }`); } catch (e) { err = e; }
  assert.match(err.message, /main/);
  const h = run(`int main() { break; }`);
  assert.match(h.runner.lastError.message, /不在循环/);
});

test('help text describes the teaching subset', () => {
  assert.equal(Array.isArray(C_SUBSET_HELP), true);
  assert.ok(C_SUBSET_HELP.length >= 6);
  assert.match(C_SUBSET_HELP.join('\n'), /BCM/);
});
