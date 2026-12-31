/**
 * Local SVG routing around the fixed 40-pin teaching header. This is drawing
 * geometry only: callers retain their original electrical endpoint IDs.
 *
 * Pads have an 8px square fill and up to a 1px outer stroke. Routes allow the
 * selected wire's 5px stroke plus a 1px gap; normal wires are 3px wide. Short
 * orthogonal candidates are tried first; column gaps and nearby obstacle edges
 * provide local detours. There are no compulsory top lanes or global search.
 *
 * Supplied component boxes are hard obstacles. Earlier wires are soft spacing
 * hints, so crossings remain possible. Labels are not obstacles. Coincident
 * endpoints, or an endpoint already overlapping a different pad's clearance,
 * cannot be separated by routing. Such cases keep their exact endpoints and
 * return clear:false with an explanation and a best-effort visible path.
 */
import {normalizeWireWaypoints} from './wire-layout.js?v=1.16.0';

const HEADER_X = 108, PITCH = 19, TOP_Y = 248, BOTTOM_Y = 272;
const PAD_HALF = 5; // 4px half-size + 1px outline.
const CLEARANCE = 3.5; // 5px selected wire / 2 + 1px gap.
const CORNER_RADIUS = 8, EPSILON = 1e-8;
const WIRE_SPACING = 8, BEND_COST = 12, EDGE_GAP = CLEARANCE + 2;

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

// For an axis-aligned line this is its exact squared distance to the rectangle.
// Keep this hot path allocation-free: every candidate checks the same boxes.
function lineClear(from, to, obstacles) {
  const left = Math.min(from.x, to.x), right = Math.max(from.x, to.x);
  const top = Math.min(from.y, to.y), bottom = Math.max(from.y, to.y);
  const minimum = (CLEARANCE - EPSILON) ** 2;
  for (const box of obstacles) {
    const dx = Math.max(box.left - right, left - box.right, 0);
    const dy = Math.max(box.top - bottom, top - box.bottom, 0);
    if (dx * dx + dy * dy < minimum) return false;
  }
  return true;
}
function polylineClear(points, obstacles) {
  for (let i = 1; i < points.length; i++) if (!lineClear(points[i - 1], points[i], obstacles)) return false;
  return true;
}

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

function checkedObstacles(value) {
  if (!Array.isArray(value) || value.length > 200) throw new RangeError('元件避让区域需要不超过 200 项的矩形列表。');
  return value.map(box => {
    if (!box || !['left', 'right', 'top', 'bottom'].every(key => Number.isFinite(box[key]) && Math.abs(box[key]) <= 1000000)
        || box.left >= box.right || box.top >= box.bottom) throw new RangeError('元件避让区域需要有效的矩形边界。');
    return {left: box.left, right: box.right, top: box.top, bottom: box.bottom, id: typeof box.id === 'string' ? box.id : ''};
  });
}

function priorSegments(value) {
  if (!Array.isArray(value) || value.length > 180) throw new RangeError('已有导线路径需要不超过 180 项的列表。');
  const segments = [];
  for (const route of value) {
    if (!Array.isArray(route) || route.length > 200) throw new RangeError('已有导线路径需要有效的折线点列表。');
    const points = route.map(point => checkedPoint(point, null));
    for (let i = 1; i < points.length; i++) {
      const from = points[i - 1], to = points[i];
      if (samePoint(from, to)) continue;
      // Soft hints may contain an older non-orthogonal drawing: ignore that
      // segment instead of treating its entire bounding box as an obstacle.
      const horizontal = from.y === to.y;
      if (!horizontal && from.x !== to.x) continue;
      segments.push({horizontal, position: horizontal ? from.y : from.x,
        low: horizontal ? Math.min(from.x, to.x) : Math.min(from.y, to.y),
        high: horizontal ? Math.max(from.x, to.x) : Math.max(from.y, to.y),
        start: points[0], end: points.at(-1)});
    }
  }
  return segments;
}

function lengthOf(points) {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.abs(points[i].x - points[i - 1].x) + Math.abs(points[i].y - points[i - 1].y);
  return length;
}

function softCost(points, previous, stopAt = Infinity) {
  let cost = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], horizontal = a.y === b.y;
    const position = horizontal ? a.y : a.x;
    const low = horizontal ? Math.min(a.x, b.x) : Math.min(a.y, b.y);
    const high = horizontal ? Math.max(a.x, b.x) : Math.max(a.y, b.y);
    for (const other of previous) {
      if (other.horizontal === horizontal) {
        const separation = Math.abs(position - other.position);
        if (separation >= WIRE_SPACING) continue;
        const overlap = Math.min(high, other.high) - Math.max(low, other.low);
        if (overlap > 0) cost += overlap * 2 * (1 - separation / WIRE_SPACING);
      } else if (other.position >= low && other.position <= high && position >= other.low && position <= other.high) {
        const crossing = horizontal ? {x: other.position, y: position} : {x: position, y: other.position};
        const sharedEnd = (samePoint(crossing, points[0]) || samePoint(crossing, points.at(-1)))
          && (samePoint(crossing, other.start) || samePoint(crossing, other.end));
        if (!sharedEnd) cost += 18;
      }
      if (cost > stopAt) return cost;
    }
  }
  return cost;
}

function channels(a, b, bodies, previous) {
  const xs = [a.x, b.x, (a.x + b.x) / 2, nearestGap(a.x), nearestGap(b.x)];
  const ys = [a.y, b.y, (a.y + b.y) / 2, TOP_Y - PAD_HALF - EDGE_GAP, (TOP_Y + BOTTOM_Y) / 2, BOTTOM_Y + PAD_HALF + EDGE_GAP];
  const softXs = [], softYs = [];
  for (const point of [a, b]) {
    xs.push(point.x - WIRE_SPACING, point.x + WIRE_SPACING);
    ys.push(point.y - WIRE_SPACING, point.y + WIRE_SPACING);
  }
  const window = {left: Math.min(a.x, b.x) - 24, right: Math.max(a.x, b.x) + 24, top: Math.min(a.y, b.y) - 24, bottom: Math.max(a.y, b.y) + 24};
  const nearby = bodies.filter(box => box.left <= window.right && box.right >= window.left && box.top <= window.bottom && box.bottom >= window.top);
  for (const box of nearby) {
    xs.push(box.left - EDGE_GAP, box.right + EDGE_GAP);
    ys.push(box.top - EDGE_GAP, box.bottom + EDGE_GAP);
  }
  for (const segment of previous) {
    if (segment.horizontal && segment.high >= window.left && segment.low <= window.right && segment.position >= window.top && segment.position <= window.bottom) softYs.push(segment.position - WIRE_SPACING, segment.position + WIRE_SPACING);
    if (!segment.horizontal && segment.high >= window.top && segment.low <= window.bottom && segment.position >= window.left && segment.position <= window.right) softXs.push(segment.position - WIRE_SPACING, segment.position + WIRE_SPACING);
  }
  const rank = (values, from, to) => {
    const low = Math.min(from, to), high = Math.max(from, to);
    const detour = value => Math.max(low - value, value - high, 0);
    return [...new Set(values)].sort((x, y) => detour(x) - detour(y)
      || Math.min(Math.abs(x - from), Math.abs(x - to)) - Math.min(Math.abs(y - from), Math.abs(y - to)) || x - y).slice(0, 12);
  };
  const xValues = rank(xs, a.x, b.x), yValues = rank(ys, a.y, b.y);
  // Congested wire hints must never evict a gap needed to get past real pins.
  // Rank hard-geometry channels independently, then add just a few soft offsets.
  xValues.push(nearestGap(a.x), nearestGap(b.x));
  yValues.push((TOP_Y + BOTTOM_Y) / 2, TOP_Y - PAD_HALF - EDGE_GAP, BOTTOM_Y + PAD_HALF + EDGE_GAP);
  const hintXs = rank(softXs, a.x, b.x).slice(0, 4), hintYs = rank(softYs, a.y, b.y).slice(0, 4);
  xValues.push(...hintXs); yValues.push(...hintYs);
  if (nearby.length) {
    // Two cluster edges remain available even if many internal body edges
    // filled the small candidate list. They are tried only if useful/required.
    xValues.push(Math.min(...nearby.map(box => box.left)) - EDGE_GAP, Math.max(...nearby.map(box => box.right)) + EDGE_GAP);
    yValues.push(Math.min(...nearby.map(box => box.top)) - EDGE_GAP, Math.max(...nearby.map(box => box.bottom)) + EDGE_GAP);
  }
  return {xs: [...new Set(xValues)], ys: [...new Set(yValues)], hintXs, hintYs};
}

function routeLeg(start, end, obstacles, bodies, previous, lane, statistics) {
  if (samePoint(start, end)) return [start];
  const reverse = start.x > end.x || (start.x === end.x && start.y > end.y);
  const a = reverse ? end : start, b = reverse ? start : end;
  const seen = new Set(), candidates = [];
  const add = points => {
    points = simplify(points);
    const key = points.map(point => `${point.x},${point.y}`).join(';');
    if (seen.has(key)) return;
    seen.add(key);
    const length = lengthOf(points), bends = Math.max(0, points.length - 2);
    candidates.push({points, length, bends, primary: length + bends * BEND_COST, order: seen.size});
  };
  const corners = [{x: b.x, y: a.y}, {x: a.x, y: b.y}];
  if (lane % 2) corners.reverse();
  for (const corner of corners) add([a, corner, b]);
  let best = null, minimumLength = Infinity;
  const consider = () => {
    candidates.sort((x, y) => x.primary - y.primary || x.order - y.order);
    for (const candidate of candidates.splice(0)) {
      if (best && candidate.primary >= best.score - EPSILON) break;
      if (candidate.length > minimumLength + Math.max(32, Math.min(80, minimumLength * 0.2))) continue;
      statistics.candidatesTested++;
      if (!polylineClear(candidate.points, obstacles)) continue;
      minimumLength = Math.min(minimumLength, candidate.length);
      const penalty = previous.length ? softCost(candidate.points, previous, (best?.score ?? Infinity) - candidate.primary) : 0;
      const score = candidate.primary + penalty;
      if (!best || score < best.score - EPSILON) best = {...candidate, score, penalty};
    }
  };
  consider();
  if (best && (!previous.length || best.penalty === 0)) return reverse ? best.points.slice().reverse() : best.points;
  const axes = channels(a, b, bodies, previous);
  for (let i = 0; i < Math.max(axes.xs.length, axes.ys.length); i++) {
    if (i < axes.xs.length) { const x = axes.xs[i]; add([a, {x, y: a.y}, {x, y: b.y}, b]); }
    if (i < axes.ys.length) { const y = axes.ys[i]; add([a, {x: a.x, y}, {x: b.x, y}, b]); }
  }
  consider();
  const shortestThreeBendScore = Math.abs(b.x - a.x) + Math.abs(b.y - a.y) + 3 * BEND_COST;
  if (!best || best.penalty > BEND_COST || best.score > shortestThreeBendScore + EPSILON) {
    // Bounded three-bend fallback, not a visibility graph or global router.
    // Also separates a shared stem AND a shared horizontal run when useful.
    const limit = best ? 6 : 8;
    const xs = [...new Set([...(best ? axes.hintXs : []), ...axes.xs])].slice(0, limit);
    const ys = [...new Set([...(best ? axes.hintYs : []), ...axes.ys])].slice(0, limit);
    if (!best) { xs.push(...axes.xs.slice(-2)); ys.push(...axes.ys.slice(-2)); }
    for (const x of new Set(xs)) for (const y of new Set(ys)) {
      add([a, {x, y: a.y}, {x, y}, {x: b.x, y}, b]);
      add([a, {x: a.x, y}, {x, y}, {x, y: b.y}, b]);
    }
    consider();
  }
  if (!best) return null;
  return reverse ? best.points.slice().reverse() : best.points;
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

function roundedSegments(points, obstacles, anchors = new Set()) {
  const segments = [];
  if (points.length < 2) return segments;
  let cursor = points[0];
  const lineTo = to => {
    if (!samePoint(cursor, to)) segments.push({type: 'L', from: {...cursor}, to: {...to}});
    cursor = to;
  };
  for (let i = 1; i < points.length - 1; i++) {
    const previous = points[i - 1], corner = points[i], next = points[i + 1];
    // User anchors are exact points on the actual path, not just Bezier control
    // points. SVG's round linejoin still softens a user-chosen corner visually.
    if (anchors.has(i)) { lineTo(corner); continue; }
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
 * routeWire({start,end,startPin=null,endPin=null,lane=0,
 *            waypoints=[],obstacles=[],otherRoutes=[]})
 * → {path,points,segments,clear,reason}
 *
 * start/end are exact endpointPoint coordinates; *Pin is a physical number or
 * null for a component/pointer. lane breaks ties only; it never fixes a lane.
 * obstacles are body rectangles {left,right,top,bottom,id?}, with both endpoint
 * owners excluded by the caller. otherRoutes is an array of prior points arrays.
 * Ordered waypoints are exact intermediate stops. Reverse them when reversing
 * endpoints. Invalid/on-obstacle anchors return clear:false; none are relocated.
 * points is the orthogonal polyline. segments has L {from,to} and Q
 * {from,control,to} records matching the SVG path without rounding coordinates.
 * Reversing endpoints reverses the same geometry. Inputs are never mutated.
 */
export function routeWire({start, end, startPin = null, endPin = null, lane = 0, waypoints = [], obstacles = [], otherRoutes = []} = {}) {
  start = checkedPoint(start, startPin);
  end = checkedPoint(end, endPin);
  if (!Number.isSafeInteger(lane) || lane < 0) throw new RangeError('导线通道需要非负整数。');
  const bodies = checkedObstacles(obstacles), previous = priorSegments(otherRoutes);
  let reason = '', anchors;
  try { anchors = normalizeWireWaypoints(waypoints, {strict: true}); }
  catch (error) { anchors = []; reason = error.message || '手动折点格式无效，请调整后再确认。'; }
  if (samePoint(start, end) && !anchors.length) {
    return {path: svgPath(start, []), points: [start, end], segments: [], clear: false, reason: reason || '两个接线端点的位置重合；请移动元件分开端点。', info: {length: 0, bends: 0, candidatesTested: 0}};
  }
  const remaining = [...pads.filter(pad => pad.physical !== startPin && pad.physical !== endPin), ...bodies];
  const overlapped = remaining.filter(pad => pointPadDistance(start, pad) < CLEARANCE - EPSILON || pointPadDistance(end, pad) < CLEARANCE - EPSILON);
  const hard = remaining.filter(box => !overlapped.includes(box));
  if (overlapped.length) reason ||= `端点已压到${overlapped.map(box => box.physical ? `物理 ${box.physical} 针` : `元件${box.id ? ' '+box.id : ''}`).join('、')}的显示范围；请先移动元件，绕线无法消除端点重叠。`;
  for (let i = 0; i < anchors.length; i++) {
    const blocked = [...pads, ...bodies].find(box => pointPadDistance(anchors[i], box) < CLEARANCE - EPSILON);
    if (blocked) reason ||= `第 ${i + 1} 个手动折点压到${blocked.physical ? `物理 ${blocked.physical} 针` : `元件${blocked.id ? ' '+blocked.id : ''}`}，请移动折点后再确认。`;
  }
  const stops = [start, ...anchors, end], points = [], exactAnchors = new Set(), statistics = {candidatesTested: 0};
  for (let i = 1; i < stops.length; i++) {
    let leg = routeLeg(stops[i - 1], stops[i], hard, bodies, previous, lane, statistics);
    if (!leg) {
      reason ||= '局部自动绕线没有找到避开针脚和元件的短路径；请增加折点或移动元件。';
      const a = stops[i - 1], b = stops[i], reverse = a.x > b.x || (a.x === b.x && a.y > b.y);
      leg = reverse ? simplify([b, {x: a.x, y: b.y}, a]).reverse() : simplify([a, {x: b.x, y: a.y}, b]);
    }
    for (const point of leg) if (!points.length || !samePoint(points.at(-1), point)) points.push({...point});
    if (i < stops.length - 1) exactAnchors.add(points.length - 1);
  }
  if (!points.length) points.push({...start});
  const segments = roundedSegments(points, hard, exactAnchors);
  const length = lengthOf(points), bends = points.slice(1, -1).filter((point, i) =>
    !((points[i].x === point.x && point.x === points[i + 2].x) || (points[i].y === point.y && point.y === points[i + 2].y))).length;
  return {path: svgPath(start, segments), points, segments, clear: !reason, reason,
    info: {length, bends, candidatesTested: statistics.candidatesTested, manual: anchors.length > 0}};
}
