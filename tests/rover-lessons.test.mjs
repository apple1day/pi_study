import test from 'node:test';
import assert from 'node:assert/strict';
import { PythonRunner } from '../dist/python.js';
import { Circuit } from '../dist/simulator.js';
import { RoverWorld } from '../dist/rover-world.js';
import { ROVER_LESSONS } from '../dist/rover-lessons.js';
import { renderCameraFrame, qrTextInView } from '../dist/camera-bridge.js';

const clone = value => JSON.parse(JSON.stringify(value));
const near = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should be close to ${expected}`);

function openRover(id, { changeProject = () => {}, changeCode = code => code, productionBudget = false } = {}) {
  const lesson = ROVER_LESSONS.find(item => item.id === id);
  assert.ok(lesson, id);
  const project = clone(lesson.project);
  changeProject(project);
  const circuit = new Circuit(project), world = new RoverWorld(project.rover);
  const logs = [], paths = [];
  const runner = new PythonRunner({
    configurePin: (...args) => circuit.configurePin(...args),
    setPin: (...args) => circuit.setPin(...args),
    readPin: pin => circuit.readPin(pin),
    readDistance: (...args) => circuit.readDistance(...args),
    getArena: () => world.getArena(),
    cameraFrame: () => renderCameraFrame(world),
    cameraQRText: () => qrTextInView(world),
    showPath: path => { paths.push(clone(path)); world.setPath(path); },
    arenaStatus: text => world.setStatus(text),
    log: text => logs.push(String(text)),
  });
  if (!productionBudget) runner.maxMillisPerTick = 1000;
  circuit.setDistance(project.rover.sensorId, world.distanceCm);
  runner.start(changeCode(lesson.code));
  const started = performance.now();
  runner.tick(0);
  const firstTickMillis = performance.now() - started, firstTickSteps = runner.stepCount;
  const state = () => circuit.evaluate();
  const speeds = () => {
    const result = state();
    return [result.components[project.rover.leftMotorId].speed, result.components[project.rover.rightMotorId].speed];
  };
  const advance = (frames = 1) => {
    for (let frame = 0; frame < frames; frame++) {
      const [left, right] = speeds();
      world.step(0.04, left, right);
      circuit.setDistance(project.rover.sensorId, world.distanceCm);
      runner.tick(0.04);
    }
  };
  const finish = (limit = 8000) => {
    let frames = 0;
    while (runner.running && frames < limit) { advance(); frames++; }
    assert.equal(runner.lastError, null, runner.lastError?.toString());
    assert.equal(runner.running, false, `${id} should finish within ${limit} frames`);
    return frames;
  };
  return { lesson, project, circuit, world, runner, logs, paths, state, speeds, advance, finish, firstTickMillis, firstTickSteps };
}

function assertValidPath(lab) {
  const path = lab.world.path, config = lab.world.config;
  assert.ok(path.length > 1);
  assert.deepEqual(path[0], [config.start.row, config.start.col]);
  assert.deepEqual(path.at(-1), [config.goal.row, config.goal.col]);
  path.forEach(([row, col], index) => {
    assert.equal(config.map[row][col], '0');
    if (index) assert.equal(Math.abs(row - path[index - 1][0]) + Math.abs(col - path[index - 1][1]), 1);
  });
}

test('all rover lesson first ticks keep the production 1500-step and 6ms cooperative budgets', t => {
  for (const lesson of ROVER_LESSONS) {
    const lab = openRover(lesson.id, { productionBudget: true });
    assert.equal(lab.runner.maxStepsPerTick, 1500);
    assert.equal(lab.runner.maxMillisPerTick, 6);
    assert.ok(lab.firstTickSteps >= 1 && lab.firstTickSteps <= 1500);
    assert.equal(lab.runner.lastError, null);
    assert.equal(lab.runner.running, true, 'waiting or budget yield preserves progress');
    t.diagnostic(`${lesson.id}: first tick ${lab.firstTickSteps} steps, ${lab.firstTickMillis.toFixed(2)}ms observed`);
    lab.runner.stop();
  }
});

test('drive lesson translates, turns and stops from actual Motor outputs', () => {
  const lab = openRover('rover_drive'), start = { x: lab.world.x, y: lab.world.y };
  assert.deepEqual(lab.speeds(), [0.4, 0.4]);
  lab.advance(25);
  near(lab.world.x - start.x, 12);
  near(lab.world.y, start.y); near(lab.world.heading, 0);
  lab.advance(26);
  assert.ok(lab.world.heading < 0, 'left turn rotates toward negative screen heading');
  assert.deepEqual(lab.speeds(), [-0.35, 0.35]);
  lab.finish(300);
  assert.deepEqual(lab.speeds(), [0, 0]);
  assert.ok(lab.world.travelled > 30);
  assert.equal(lab.world.collisionCount, 0);
  assert.ok(lab.logs.includes('差速演示结束，电机已停止'));
});

test('editing the actual drive source changes travelled distance instead of replaying a course animation', () => {
  const normal = openRover('rover_drive');
  const slow = openRover('rover_drive', { changeCode: code => code.replace('robot.forward(0.4)', 'robot.forward(0.2)') });
  const origin = normal.world.x;
  normal.advance(25); slow.advance(25);
  near(normal.world.x - origin, 12); near(slow.world.x - origin, 6);
  normal.runner.stop(); slow.runner.stop();
});

test('avoidance lesson turns in response to the world distance fed through the wired sensor', () => {
  const lab = openRover('rover_avoid'), startX = lab.world.x;
  let turning = false, frames = 0;
  while (frames++ < 600 && !turning && lab.runner.running) {
    lab.advance();
    const [left, right] = lab.speeds(); turning = left < 0 && right > 0;
  }
  assert.equal(lab.runner.lastError, null);
  assert.equal(turning, true);
  assert.ok(lab.world.x > startX + 40, 'the rover approached the obstacle before turning');
  assert.ok(lab.world.distanceCm < 30, 'the current obstacle lies inside the source threshold');
  const before = lab.world.heading; lab.advance();
  assert.ok(lab.world.heading < before);
  assert.equal(lab.world.collisionCount, 0);
  assert.equal(lab.world.path.length, 0, 'reactive avoidance does not invent a global path');
  lab.runner.stop();
});

test('A* lesson reaches the goal through its computed path with production execution budgets', () => {
  const lab = openRover('rover_path', { productionBudget: true });
  const frames = lab.finish();
  assertValidPath(lab);
  assert.ok(lab.world.path.some(([row, col]) => row === 7 && col === 5), 'source search uses the available wall opening');
  assert.equal(lab.world.arrived, true);
  assert.equal(lab.world.collisionCount, 0);
  assert.deepEqual(lab.speeds(), [0, 0]);
  assert.ok(lab.world.travelled > 250);
  assert.ok(frames > 100, 'the world integrates the driven wheels over time');
  assert.equal(lab.paths.length, 1);
  assert.match(lab.world.status, /已到达终点/);
});

test('changing the A* map changes the Python-computed route and still reaches the goal', () => {
  const lab = openRover('rover_path', { changeProject(project) {
    const row = [...project.rover.map[2]]; row[5] = '0'; project.rover.map[2] = row.join('');
  } });
  lab.finish();
  assertValidPath(lab);
  assert.ok(lab.world.path.some(([row, col]) => row === 2 && col === 5));
  assert.ok(!lab.world.path.some(([row, col]) => row === 7 && col === 5));
  assert.equal(lab.world.arrived, true);
  assert.deepEqual(lab.speeds(), [0, 0]);
  assert.equal(lab.world.collisionCount, 0);
});

test('an unreachable A* map reports failure, draws no false path and never moves', () => {
  const lab = openRover('rover_path', { changeProject(project) {
    const row = [...project.rover.map[7]]; row[5] = '1'; project.rover.map[7] = row.join('');
  } });
  lab.finish(600);
  assert.deepEqual(lab.paths, []);
  near(lab.world.travelled, 0);
  assert.equal(lab.world.arrived, false);
  assert.deepEqual(lab.speeds(), [0, 0]);
  assert.match(lab.world.status, /没有可达路径/);
  assert.ok(lab.logs.some(line => line.includes('A* 无路可达')));
});

test('line lesson steers from camera.line_center readings and stops at the FINISH QR tag', () => {
  const lab = openRover('rover_line', { productionBudget: true });
  const frames = lab.finish();
  assert.equal(lab.world.collisionCount, 0);
  assert.ok(lab.world.travelled > 150, 'the rover follows the visible track');
  assert.ok(frames > 100, 'the wheels integrate the camera-driven speeds over time');
  assert.ok(lab.logs.some(line => line.includes('FINISH')), 'the camera reads the terminal QR text');
  assert.deepEqual(lab.speeds(), [0, 0]);
  assert.ok(Math.abs(lab.world.heading) < 0.5, 'the final straight segment settles the heading');
  const track = lab.project.rover.track;
  const distanceToSegment = (px, py, ax, ay, bx, by) => {
    const abx = bx - ax, aby = by - ay, lengthSquared = abx * abx + aby * aby;
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lengthSquared));
    return Math.hypot(px - (ax + t * abx), py - (ay + t * aby));
  };
  const minDistance = Math.min(...track.slice(1).map(([bx, by], index) => distanceToSegment(lab.world.x, lab.world.y, track[index][0], track[index][1], bx, by)));
  assert.ok(minDistance < 12, `the rover finishes near the track (${minDistance.toFixed(1)} cm)`);
});

test('disconnecting VM or standby stops world motion despite live forward commands and restoring the wire resumes it', () => {
  for (const endpoint of ['driver1:VM', 'driver1:STBY']) {
    let missing;
    const lab = openRover('rover_drive', { changeProject(project) {
      missing = project.wires.find(w => w.to === endpoint);
      project.wires = project.wires.filter(w => w !== missing);
    } });
    assert.ok(missing);
    assert.equal(lab.circuit.outputs.get(17), 0.4);
    assert.equal(lab.circuit.outputs.get(22), 0.4);
    assert.deepEqual(lab.speeds(), [0, 0]);
    lab.advance(10); near(lab.world.travelled, 0);
    lab.project.wires.push(missing); lab.circuit.setProject(lab.project);
    lab.advance(10);
    assert.ok(lab.world.travelled > 1);
    assert.equal(lab.runner.lastError, null);
    lab.runner.stop();
  }
});

test('disconnecting the echo divider makes the real avoidance source fail with OSError on its measurement line', () => {
  const lab = openRover('rover_avoid', { changeProject(project) {
    project.wires = project.wires.filter(w => !(w.from === 'echo_series:B' && w.to === 'pi:18'));
  } });
  assert.equal(lab.runner.lastError?.name, 'OSError');
  assert.match(lab.lesson.code.split('\n')[lab.runner.lastError.line - 1], /sonar\.distance/);
  assert.deepEqual(lab.speeds(), [0, 0]);
  near(lab.world.travelled, 0);
});
