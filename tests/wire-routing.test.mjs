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
  const halfWidth = rectangle.halfWidth ?? 4, halfHeight = rectangle.halfHeight ?? 4;
  return Math.hypot(Math.max(rectangle.x - halfWidth - p.x, p.x - rectangle.x - halfWidth, 0), Math.max(rectangle.y - halfHeight - p.y, p.y - rectangle.y - halfHeight, 0));
}
function lineRectDistance(segment, rectangle) {
  assert.ok(segment.from.x === segment.to.x || segment.from.y === segment.to.y, 'straight pieces stay orthogonal');
  const left = Math.min(segment.from.x, segment.to.x), right = Math.max(segment.from.x, segment.to.x);
  const top = Math.min(segment.from.y, segment.to.y), bottom = Math.max(segment.from.y, segment.to.y);
  const halfWidth = rectangle.halfWidth ?? 4, halfHeight = rectangle.halfHeight ?? 4;
  return Math.hypot(Math.max(rectangle.x - halfWidth - right, left - rectangle.x - halfWidth, 0), Math.max(rectangle.y - halfHeight - bottom, top - rectangle.y - halfHeight, 0));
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

function assertSafe(route, endpoints, label, obstacles = []) {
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
  for (const box of obstacles) {
    const rectangle = {x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2, halfWidth: (box.right - box.left) / 2, halfHeight: (box.bottom - box.top) / 2};
    for (const segment of segments) {
      const clearance = segment.type === 'L' ? lineRectDistance(segment, rectangle) : quadraticRectLowerBound(segment, rectangle);
      assert.ok(clearance >= 2.5 - 1e-7, `${label}: selected wire approaches body ${box.id || ''} to ${clearance}px`);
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
  assert.deepEqual(route.points.slice(0, 3), [start, {x: 212.5, y: 272}, {x: 212.5, y: end.y}]);
  assert.equal(route.info.length, Math.abs(end.x - start.x) + Math.abs(end.y - start.y));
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

test('a target below the board can be reached directly without routing back above the header', () => {
  const start = point(1), end = {x: point(12).x, y: 500};
  const route = routeWire({start, end, startPin: 1});
  assert.ok(route.points.every(p => p.y >= start.y));
  assert.equal(route.info.length, Math.abs(end.x - start.x) + Math.abs(end.y - start.y));
  assert.equal(route.info.bends, 1);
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
    {start, end, obstacles: [{left: 4, right: 1, top: 0, bottom: 5}]},
    {start, end, obstacles: [{left: 0, right: 1, top: NaN, bottom: 5}]},
    {start, end, otherRoutes: [[{x: NaN, y: 1}]]},
  ]) assert.throws(() => routeWire(options), RangeError);
  const options = {start, end, startPin: 11, lane: 8}, before = copy(options);
  const route = routeWire(options), again = routeWire(options);
  assert.deepEqual(route, again);
  route.points[0].x = 0; route.segments[0].from.x = 0;
  assert.deepEqual(options, before);
  assert.deepEqual(routeWire(options), again);
});

test('the Pi24-to-resistor screenshot uses a one-bend path inside useful bounds for every lane index', () => {
  const start = point(24), end = {x: 596, y: 113};
  for (const lane of [0, 1, 5, 17, 179]) {
    const route = routeWire({start, end, startPin: 24, lane});
    assertSafe(route, [24], `screenshot lane ${lane}`);
    assert.equal(route.info.length, 414);
    assert.equal(route.info.bends, 1);
    assert.ok(route.points.every(p => p.x >= 317 && p.x <= 596 && p.y >= 113 && p.y <= 248));
  }
});

test('component bodies block both straight and rounded pieces without changing the endpoints', () => {
  const cases = [
    {start: {x: 550, y: 100}, end: {x: 900, y: 100}, obstacles: [{id: 'middle', left: 620, right: 810, top: 70, bottom: 140}]},
    {start: {x: 550, y: 100}, end: {x: 900, y: 400}, obstacles: [
      {id: 'upper', left: 600, right: 850, top: 80, bottom: 150},
      {id: 'lower', left: 530, right: 580, top: 180, bottom: 360},
    ]},
    {start: point(24), startPin: 24, end: {x: 900, y: 113}, obstacles: [{id: 'sensor', left: 450, right: 660, top: 80, bottom: 230}]},
  ];
  for (const options of cases) {
    const before = copy(options), route = routeWire(options);
    assertSafe(route, options.startPin ? [options.startPin] : [], 'component detour', options.obstacles);
    assertReversed(route, routeWire({...options, start: options.end, end: options.start, startPin: null, endPin: options.startPin ?? null}), options.start, options.end);
    assert.deepEqual(options, before);
    assert.ok(route.segments.some(segment => segment.type === 'Q'));
  }
});

test('a bounded three-bend candidate can leave an obstructed pocket without a global router', () => {
  const start = {x: 550, y: 200}, end = {x: 900, y: 400};
  const obstacles = [
    {id: 'above', left: 500, right: 600, top: 100, bottom: 150},
    {id: 'below', left: 500, right: 600, top: 250, bottom: 300},
    {id: 'right', left: 600, right: 700, top: 150, bottom: 250},
    {id: 'end-left', left: 800, right: 850, top: 350, bottom: 450},
  ];
  const route = routeWire({start, end, obstacles});
  assertSafe(route, [], 'three-bend escape', obstacles);
  assert.ok(route.info.bends <= 3);
});

function collinearOverlap(a, b) {
  let total = 0;
  for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) {
    const p = a[i - 1], q = a[i], r = b[j - 1], s = b[j];
    if (p.y === q.y && r.y === s.y && p.y === r.y) total += Math.max(0, Math.min(Math.max(p.x, q.x), Math.max(r.x, s.x)) - Math.max(Math.min(p.x, q.x), Math.min(r.x, s.x)));
    if (p.x === q.x && r.x === s.x && p.x === r.x) total += Math.max(0, Math.min(Math.max(p.y, q.y), Math.max(r.y, s.y)) - Math.max(Math.min(p.y, q.y), Math.min(r.y, s.y)));
  }
  return total;
}

test('nearby parallel wires separate their long shared runs with a small local offset', () => {
  const first = routeWire({start: point(24), end: {x: 596, y: 113}, startPin: 24});
  const options = {start: point(26), end: {x: 640, y: 113}, startPin: 26};
  const plain = routeWire(options), separated = routeWire({...options, otherRoutes: [first.points]});
  assert.ok(collinearOverlap(first.points, plain.points) > 200);
  assert.equal(collinearOverlap(first.points, separated.points), 0);
  const firstRun = first.segments.find(segment => segment.type === 'L' && Math.abs(segment.to.x - segment.from.x) > 200);
  const secondRun = separated.segments.find(segment => segment.type === 'L' && Math.abs(segment.to.x - segment.from.x) > 200);
  assert.ok(Math.abs(firstRun.from.y - secondRun.from.y) >= 8);
  assert.ok(separated.info.length <= plain.info.length + 16);
  assert.ok(separated.info.bends <= 3);
  assertSafe(separated, [26], 'separated parallel wire');
  assertReversed(separated, routeWire({start: options.end, end: options.start, endPin: 26, otherRoutes: [first.points]}), options.start, options.end);
});

test('wires sharing a pin can separate both a long stem and a long horizontal run', () => {
  const start = point(24), first = routeWire({start, end: {x: 596, y: 113}, startPin: 24});
  const end = {x: 640, y: 113}, route = routeWire({start, end, startPin: 24, otherRoutes: [first.points]});
  assert.equal(collinearOverlap(first.points, route.points), 0);
  assert.ok(route.info.bends <= 3);
  assert.ok(route.info.length <= Math.abs(end.x - start.x) + Math.abs(end.y - start.y) + 16);
  assertSafe(route, [24], 'shared pin, separated runs');
});

test('valid manual waypoints appear in order on the actual path and reverse with their wire', () => {
  const options = {
    start: point(24), end: {x: 850, y: 400}, startPin: 24,
    waypoints: [{x: 500, y: 180}, {x: 620, y: 300}],
    obstacles: [{id: 'body', left: 550, right: 600, top: 190, bottom: 280}],
  };
  const before = copy(options), route = routeWire(options);
  assertSafe(route, [24], 'manual ordered waypoints', options.obstacles);
  let pointIndex = -1, segmentIndex = -1;
  for (const anchor of options.waypoints) {
    pointIndex = route.points.findIndex((p, index) => index > pointIndex && p.x === anchor.x && p.y === anchor.y);
    segmentIndex = route.segments.findIndex((segment, index) => index > segmentIndex && segment.to.x === anchor.x && segment.to.y === anchor.y);
    assert.ok(pointIndex >= 0, 'anchor remains an ordered route point');
    assert.ok(segmentIndex >= 0, 'SVG actually reaches the anchor instead of rounding past it');
  }
  assert.equal(route.info.manual, true);
  assertReversed(route, routeWire({...options, start: options.end, end: options.start, startPin: null, endPin: 24, waypoints: options.waypoints.toReversed()}), options.start, options.end);
  assert.deepEqual(options, before);
});

test('manual waypoints on pins, inside bodies or outside the canvas are rejected explicitly', () => {
  const start = point(24), end = {x: 850, y: 400};
  const body = {id: 'sensor', left: 600, right: 700, top: 300, bottom: 360};
  for (const options of [
    {waypoints: [point(12)]},
    {waypoints: [point(24)]},
    {waypoints: [{x: 650, y: 330}], obstacles: [body]},
    {waypoints: [{x: -1, y: 100}]},
    {waypoints: [{x: NaN, y: 100}]},
  ]) {
    const input = {start, end, startPin: 24, ...options}, before = copy(input), route = routeWire(input);
    assert.equal(route.clear, false);
    assert.match(route.reason, /折点/);
    nearPoint(route.points[0], start);
    nearPoint(route.points.at(-1), end);
    assert.deepEqual(input, before);
  }
});

test('dense soft hints cannot remove the hard-clearance route through a header gap', () => {
  const otherRoutes = [];
  for (let i = 0; i < 180; i++) {
    const physical = i % 40 + 1, start = point(physical), end = {x: 590 + i % 6 * 65, y: 75 + i % 15 * 35};
    const route = routeWire({start, end, startPin: physical, lane: i, otherRoutes});
    assert.equal(route.clear, true, `wire ${i}: ${route.reason}`);
    if (i >= 175) assertSafe(route, [physical], `dense wire ${i}`);
    otherRoutes.push(route.points);
  }
});
