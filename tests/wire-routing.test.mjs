import test from 'node:test';
import assert from 'node:assert/strict';
import {headerPinPoint, routeWire} from '../dist/wire-routing.js';

const point = physical => ({x: 108 + Math.floor((physical - 1) / 2) * 19, y: physical % 2 ? 272 : 248});
const copy = value => structuredClone(value);
const nearPoint = (actual, expected, label = '') => {
  assert.ok(Math.hypot(actual.x - expected.x, actual.y - expected.y) < 1e-7, `${label}: ${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);
};

// Parse the rendered SVG geometry independently; testing only the returned
// polyline would miss a rounded corner that cuts back across another pin.
function segmentsOf(path) {
  const tokens = path.match(/[MLQ]|[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi) || [];
  let i = 0, cursor;
  const readPoint = () => ({x: Number(tokens[i++]), y: Number(tokens[i++])});
  const segments = [];
  while (i < tokens.length) {
    const command = tokens[i++];
    if (command === 'M') cursor = readPoint();
    else if (command === 'L') {
      const to = readPoint(); segments.push({type: 'L', from: cursor, to}); cursor = to;
    } else if (command === 'Q') {
      const control = readPoint(), to = readPoint();
      segments.push({type: 'Q', from: cursor, control, to}); cursor = to;
    } else throw new Error(`Unexpected SVG command ${command}`);
  }
  return segments;
}

function pointRectDistance(p, rectangle) {
  return Math.hypot(Math.max(rectangle.x - 4 - p.x, p.x - rectangle.x - 4, 0), Math.max(rectangle.y - 4 - p.y, p.y - rectangle.y - 4, 0));
}
function lineRectDistance(segment, rectangle) {
  assert.ok(segment.from.x === segment.to.x || segment.from.y === segment.to.y, 'straight pieces stay orthogonal');
  const left = Math.min(segment.from.x, segment.to.x), right = Math.max(segment.from.x, segment.to.x);
  const top = Math.min(segment.from.y, segment.to.y), bottom = Math.max(segment.from.y, segment.to.y);
  return Math.hypot(Math.max(rectangle.x - 4 - right, left - rectangle.x - 4, 0), Math.max(rectangle.y - 4 - bottom, top - rectangle.y - 4, 0));
}
function quadraticRectLowerBound(segment, rectangle) {
  const {from, control, to} = segment, steps = 32;
  let smallest = Infinity;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    smallest = Math.min(smallest, pointRectDistance({
      x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
      y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
    }, rectangle));
  }
  // A quadratic's speed is bounded by twice its longest control edge.
  // Distance to a rectangle is 1-Lipschitz, so subtracting this nearest-sample
  // bound certifies the entire curve, not just these finite sampled positions.
  const speedBound = 2 * Math.max(Math.hypot(control.x - from.x, control.y - from.y), Math.hypot(to.x - control.x, to.y - control.y));
  return smallest - speedBound / (2 * steps);
}

function assertSafe(route, endpoints, label) {
  assert.equal(route.clear, true, `${label}: ${route.reason}`);
  const segments = segmentsOf(route.path);
  assert.deepEqual(segments, route.segments, 'exported geometry matches the actual SVG');
  for (let physical = 1; physical <= 40; physical++) {
    if (endpoints.includes(physical)) continue;
    const pin = point(physical);
    for (const segment of segments) {
      const clearance = segment.type === 'L' ? lineRectDistance(segment, pin) : quadraticRectLowerBound(segment, pin);
      // Actual visible pin fill ±4 plus its 1px outline and selected 5px wire.
      assert.ok(clearance >= 3.5 - 1e-7, `${label}: ${segment.type} approaches physical ${physical} to ${clearance}px`);
    }
  }
}

function assertReversed(forward, backward, start, end) {
  assert.equal(backward.clear, forward.clear);
  assert.deepEqual(backward.points, forward.points.toReversed());
  const a = segmentsOf(forward.path), b = segmentsOf(backward.path).toReversed();
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) {
    assert.equal(a[i].type, b[i].type);
    nearPoint(a[i].from, b[i].to);
    nearPoint(a[i].to, b[i].from);
    if (a[i].type === 'Q') nearPoint(a[i].control, b[i].control);
  }
  nearPoint(a[0].from, start);
  nearPoint(a.at(-1).to, end);
}

test('physical header positions are unchanged, detached and validated', () => {
  for (let physical = 1; physical <= 40; physical++) assert.deepEqual(headerPinPoint(physical), point(physical));
  const p = headerPinPoint(11); p.x = 0;
  assert.deepEqual(headerPinPoint(11), {x: 203, y: 272});
  assert.deepEqual(headerPinPoint(12), {x: 203, y: 248});
  for (const value of [0, 41, 1.5, null, '11', NaN]) assert.throws(() => headerPinPoint(value), /1–40/);
});

test('physical 11 leaves through the column gap instead of crossing physical 12', () => {
  const start = point(11), end = {x: 650, y: 180};
  const route = routeWire({start, end, startPin: 11});
  assert.deepEqual(route.points.slice(0, 3), [start, {x: 212.5, y: 272}, {x: 212.5, y: 170}]);
  assert.ok(route.segments.some(segment => segment.type === 'Q'), 'bends remain smooth');
  assertSafe(route, [11], 'GPIO17 / physical 11');
  const upper = routeWire({start: point(12), end, startPin: 12});
  assert.equal(upper.points[0].x, upper.points[1].x);
  assert.ok(upper.points[1].y < upper.points[0].y);
  assertSafe(upper, [12], 'physical 12');
});

test('all 40 pins avoid other pins for targets above, below, left, right and between rows', () => {
  const targets = [
    {x: 650, y: 180}, {x: 800, y: 590}, {x: 20, y: 100}, {x: 15, y: 500},
    {x: 108, y: 520}, {x: 203, y: 420}, {x: 469, y: 550},
    {x: 203, y: 120}, {x: 300, y: 260}, {x: 212.5, y: 310},
    {x: 98.5, y: 400}, {x: 500, y: 260}, {x: 203, y: 236},
  ];
  for (let physical = 1; physical <= 40; physical++) for (let index = 0; index < targets.length; index++) {
    const start = point(physical), end = targets[index], lane = index % 6;
    const forward = routeWire({start, end, startPin: physical, lane});
    const backward = routeWire({start: end, end: start, endPin: physical, lane});
    const label = `physical ${physical}, target ${end.x}/${end.y}, lane ${lane}`;
    assertSafe(forward, [physical], label);
    assertReversed(forward, backward, start, end);
  }
});

test('every distinct Pi-to-Pi pair safely handles both header endpoints and reversal', () => {
  for (let from = 1; from <= 40; from++) for (let to = from + 1; to <= 40; to++) {
    const start = point(from), end = point(to), lane = (from + to) % 6;
    const forward = routeWire({start, end, startPin: from, endPin: to, lane});
    const backward = routeWire({start: end, end: start, startPin: to, endPin: from, lane});
    assertSafe(forward, [from, to], `Pi ${from} → ${to}`);
    assertReversed(forward, backward, start, end);
  }
});

test('target-side vertical stems avoid a column even when a component is dragged below the board', () => {
  const start = point(1), end = {x: point(12).x, y: 500};
  const route = routeWire({start, end, startPin: 1});
  assert.ok(route.points.some(p => p.x === 212.5 && p.y === 500));
  assertSafe(route, [1], 'component below physical 11/12');
  nearPoint(segmentsOf(route.path).at(-1).to, end);
});

test('component-to-component routes stay compact when possible and avoid the header when necessary', () => {
  const cases = [
    [{x: 650, y: 200}, {x: 850, y: 200}],
    [{x: 650, y: 200}, {x: 850, y: 400}],
    [{x: 203, y: 120}, {x: 203, y: 500}],
    [{x: 15, y: 248}, {x: 650, y: 248}],
    [{x: 15, y: 272}, {x: 650, y: 272}],
  ];
  for (const [start, end] of cases) {
    const route = routeWire({start, end});
    assertSafe(route, [], `components ${JSON.stringify(start)} / ${JSON.stringify(end)}`);
    assertReversed(route, routeWire({start: end, end: start}), start, end);
  }
  assert.equal(routeWire({start: cases[0][0], end: cases[0][1]}).segments.length, 1);
});

test('tight bends near a pad retain enough geometric clearance after rounding', () => {
  for (const end of [{x: 203, y: 256.5}, {x: 203, y: 263.5}, {x: 210.5, y: 255.5}, {x: 210.5, y: 264.5}]) {
    const start = point(1), route = routeWire({start, end, startPin: 1});
    assertSafe(route, [1], `near-pad endpoint ${end.x}/${end.y}`);
  }
});

test('overlapping endpoints are reported explicitly without moving them or changing their identity', () => {
  const start = point(11), end = point(12);
  const input = {start, end, startPin: 11}, before = copy(input);
  const blocked = routeWire(input);
  assert.equal(blocked.clear, false, 'component endpoint already lies on non-endpoint physical 12');
  assert.match(blocked.reason, /12.*重叠/);
  nearPoint(segmentsOf(blocked.path)[0].from, start);
  nearPoint(segmentsOf(blocked.path).at(-1).to, end);
  assert.deepEqual(input, before);
  const coincident = routeWire({start, end: {...start}, startPin: 11});
  assert.equal(coincident.clear, false);
  assert.match(coincident.reason, /位置重合/);
  assert.deepEqual(coincident.points, [start, start]);
  assert.deepEqual(coincident.segments, []);
});

test('invalid geometry is rejected and returned routes never share mutable endpoint state', () => {
  const start = point(11), end = {x: 650, y: 300};
  for (const options of [
    {}, {start, end: {x: NaN, y: 100}}, {start, end: {x: 10, y: Infinity}},
    {start, end, startPin: 12}, {start, end, startPin: '11'},
    {start, end, lane: -1}, {start, end, lane: 0.5},
  ]) assert.throws(() => routeWire(options), RangeError);
  const options = {start, end, startPin: 11, lane: 8}, before = copy(options);
  const route = routeWire(options), again = routeWire(options);
  assert.deepEqual(route, again);
  route.points[0].x = 0; route.segments[0].from.x = 0;
  assert.deepEqual(options, before);
  assert.deepEqual(routeWire(options), again);
});
