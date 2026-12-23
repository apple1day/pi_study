/**
 * Local SVG routing around the fixed 40-pin teaching header. This is drawing
 * geometry only: callers retain their original electrical endpoint IDs.
 *
 * Pads have an 8px square fill and up to a 1px outer stroke. Routes allow the
 * selected wire's 5px stroke plus a 1px gap; normal wires are 3px wide. Lower
 * (odd) pins leave sideways into a 19px column gap before going up. Upper pins
 * leave upwards. The other end is checked too, including component terminals
 * dragged below, left of, or between the header rows.
 *
 * This does not avoid component bodies, labels or other wires. Coincident
 * endpoints, or an endpoint already overlapping a different pad's clearance,
 * cannot be separated by routing. Such cases keep their exact endpoints and
 * return clear:false with an explanation and a best-effort visible path.
 */
const HEADER_X = 108, PITCH = 19, TOP_Y = 248, BOTTOM_Y = 272;
const PAD_HALF = 5; // 4px half-size + 1px outline.
const CLEARANCE = 3.5; // 5px selected wire / 2 + 1px gap.
const CORNER_RADIUS = 8, EPSILON = 1e-8;

export function headerPinPoint(physical) {
  if (!Number.isInteger(physical) || physical < 1 || physical > 40) {
    throw new RangeError('物理针脚编号必须是 1–40 的整数。');
  }
  return {x: HEADER_X + Math.floor((physical - 1) / 2) * PITCH, y: physical % 2 ? BOTTOM_Y : TOP_Y};
}

const pads = Array.from({length: 40}, (_, index) => {
  const physical = index + 1, point = headerPinPoint(physical);
  return {physical, left: point.x - PAD_HALF, right: point.x + PAD_HALF, top: point.y - PAD_HALF, bottom: point.y + PAD_HALF};
});
const samePoint = (a, b) => Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON;
const midpoint = (a, b) => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2});
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pointPadDistance = (point, pad) => Math.hypot(
  Math.max(pad.left - point.x, point.x - pad.right, 0),
  Math.max(pad.top - point.y, point.y - pad.bottom, 0),
);

function checkedPoint(value, physical) {
  if (!value || !Number.isFinite(value.x) || !Number.isFinite(value.y)
      || Math.abs(value.x) > 1000000 || Math.abs(value.y) > 1000000) {
    throw new RangeError('接线端点需要有效的画布坐标。');
  }
  const point = {x: value.x, y: value.y};
  if (physical !== null && !samePoint(point, headerPinPoint(physical))) {
    throw new RangeError('针脚坐标与物理编号不一致；路由不会移动电气端点。');
  }
  return point;
}

function boxPadDistance(points, pad) {
  const left = Math.min(...points.map(point => point.x)), right = Math.max(...points.map(point => point.x));
  const top = Math.min(...points.map(point => point.y)), bottom = Math.max(...points.map(point => point.y));
  return Math.hypot(Math.max(pad.left - right, left - pad.right, 0), Math.max(pad.top - bottom, top - pad.bottom, 0));
}

// For an axis-aligned line, this box distance is the exact geometric distance.
const lineClear = (from, to, obstacles) => obstacles.every(pad => boxPadDistance([from, to], pad) >= CLEARANCE - EPSILON);
const polylineClear = (points, obstacles) => points.slice(1).every((point, index) => lineClear(points[index], point, obstacles));

function simplify(points) {
  const result = [];
  for (const point of points) {
    if (result.length && samePoint(result.at(-1), point)) continue;
    while (result.length > 1) {
      const a = result.at(-2), b = result.at(-1);
      if ((a.x === b.x && b.x === point.x) || (a.y === b.y && b.y === point.y)) result.pop();
      else break;
    }
    if (!result.length || !samePoint(result.at(-1), point)) result.push({...point});
  }
  return result;
}

function nearestGap(x) {
  const column = Math.max(-1, Math.min(19, Math.floor((x - HEADER_X) / PITCH)));
  return HEADER_X + (column + 0.5) * PITCH;
}

function escapeToLane(point, physical, laneY, obstacles) {
  const xs = physical !== null
    ? [point.x + (physical % 2 ? PITCH / 2 : 0)]
    : [point.x, nearestGap(point.x)];
  for (const x of xs) {
    const candidate = simplify([point, {x, y: point.y}, {x, y: laneY}]);
    if (polylineClear(candidate, obstacles)) return candidate;
  }
  return null;
}

// A quadratic curve is inside its control-point box. Subdivision proves the
// whole curve clear, not just some sampled points. Ambiguous tiny intervals
// are rejected conservatively, causing only this corner's radius to shrink.
function curveClearOfPad(from, control, to, pad, depth = 0) {
  if (boxPadDistance([from, control, to], pad) >= CLEARANCE - EPSILON) return true;
  const left = midpoint(from, control), right = midpoint(control, to), middle = midpoint(left, right);
  if (pointPadDistance(middle, pad) < CLEARANCE - EPSILON || depth >= 12) return false;
  return curveClearOfPad(from, left, middle, pad, depth + 1)
    && curveClearOfPad(middle, right, to, pad, depth + 1);
}

function roundedSegments(points, obstacles) {
  const segments = [];
  if (points.length < 2) return segments;
  let cursor = points[0];
  const lineTo = to => {
    if (!samePoint(cursor, to)) segments.push({type: 'L', from: {...cursor}, to: {...to}});
    cursor = to;
  };
  for (let i = 1; i < points.length - 1; i++) {
    const previous = points[i - 1], corner = points[i], next = points[i + 1];
    const before = distance(previous, corner), after = distance(corner, next);
    let radius = Math.min(CORNER_RADIUS, before / 2, after / 2), entry, exit;
    while (radius >= 0.01) {
      entry = {x: corner.x + (previous.x - corner.x) * radius / before, y: corner.y + (previous.y - corner.y) * radius / before};
      exit = {x: corner.x + (next.x - corner.x) * radius / after, y: corner.y + (next.y - corner.y) * radius / after};
      if (obstacles.every(pad => curveClearOfPad(entry, corner, exit, pad))) break;
      radius /= 2;
    }
    if (radius < 0.01) { lineTo(corner); continue; }
    lineTo(entry);
    segments.push({type: 'Q', from: {...entry}, control: {...corner}, to: {...exit}});
    cursor = exit;
  }
  lineTo(points.at(-1));
  return segments;
}

function svgPath(start, segments) {
  const point = value => `${value.x === 0 ? 0 : value.x} ${value.y === 0 ? 0 : value.y}`;
  return `M${point(start)}` + segments.map(segment => segment.type === 'Q'
    ? `Q${point(segment.control)} ${point(segment.to)}` : `L${point(segment.to)}`).join('');
}

/**
 * routeWire({start,end,startPin=null,endPin=null,lane=0})
 * → {path,points,segments,clear,reason}
 *
 * start/end are exact endpointPoint coordinates; *Pin is a physical number or
 * null for a component/pointer. lane is the wire index (six reusable top lanes).
 * points is the orthogonal polyline. segments has L {from,to} and Q
 * {from,control,to} records matching the SVG path without rounding coordinates.
 * Reversing endpoints reverses the same geometry. Inputs are never mutated.
 */
export function routeWire({start, end, startPin = null, endPin = null, lane = 0} = {}) {
  start = checkedPoint(start, startPin);
  end = checkedPoint(end, endPin);
  if (!Number.isSafeInteger(lane) || lane < 0) throw new RangeError('导线通道需要非负整数。');
  if (samePoint(start, end)) {
    return {path: svgPath(start, []), points: [start, end], segments: [], clear: false, reason: '两个接线端点的位置重合；请移动元件分开端点。'};
  }
  const remaining = pads.filter(pad => pad.physical !== startPin && pad.physical !== endPin);
  const overlapped = remaining.filter(pad => pointPadDistance(start, pad) < CLEARANCE - EPSILON || pointPadDistance(end, pad) < CLEARANCE - EPSILON);
  const obstacles = remaining.filter(pad => !overlapped.includes(pad));
  let reason = overlapped.length ? `端点已压到物理 ${overlapped.map(pad => pad.physical).join('、')} 针的显示范围；请先移动元件，绕线无法消除端点重叠。` : '';
  // Canonical orientation makes input reversal produce the identical route.
  const reverse = start.x > end.x || (start.x === end.x && start.y > end.y);
  const a = reverse ? end : start, b = reverse ? start : end;
  const pinA = reverse ? endPin : startPin, pinB = reverse ? startPin : endPin;
  let points = null;
  if (pinA === null && pinB === null) {
    for (const corner of [{x: b.x, y: a.y}, {x: a.x, y: b.y}]) {
      const candidate = simplify([a, corner, b]);
      if (polylineClear(candidate, obstacles)) { points = candidate; break; }
    }
  }
  if (!points) {
    const laneY = 170 - (lane % 6) * 15;
    const aPath = escapeToLane(a, pinA, laneY, obstacles), bPath = escapeToLane(b, pinB, laneY, obstacles);
    if (aPath && bPath) points = simplify([...aPath, ...bPath.toReversed()]);
    else {
      points = simplify([a, {x: b.x, y: a.y}, b]);
      reason ||= '当前端点位置没有满足针脚间距的局部绕线路径；请移动元件后再检查。';
    }
  }
  if (reverse) points.reverse();
  const segments = roundedSegments(points, obstacles);
  return {path: svgPath(start, segments), points, segments, clear: !reason, reason};
}
