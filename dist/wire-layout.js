/** Drawing-only, absolute SVG coordinates. Electrical endpoints remain from/to. */
export const MAX_WIRE_WAYPOINTS = 12;
export const WIRE_LAYOUT_BOUNDS = Object.freeze({minX:0, maxX:1100, minY:0, maxY:650});

function invalidLayout(strict, ErrorType, message) {
  if (strict) throw new ErrorType(message);
  return [];
}

/**
 * Return detached, ordered coordinates without rounding or moving them.
 * Omitted/empty means automatic routing. A malformed layout is rejected in
 * strict mode, or dropped as a whole in permissive mode; no partial repair.
 */
export function normalizeWireWaypoints(value, {strict=false}={}) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return invalidLayout(strict, TypeError, '导线折点必须是由 {x, y} 坐标组成的数组。');
  if (value.length > MAX_WIRE_WAYPOINTS) return invalidLayout(strict, RangeError, `每根导线最多允许 ${MAX_WIRE_WAYPOINTS} 个手动折点。`);
  const points = [];
  for (let i=0; i<value.length; i++) {
    const point = value[i];
    if (!point || typeof point !== 'object' || Array.isArray(point)
        || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      return invalidLayout(strict, TypeError, `导线第 ${i+1} 个折点需要有限数字 x、y。`);
    }
    const {x,y} = point;
    if (x < WIRE_LAYOUT_BOUNDS.minX || x > WIRE_LAYOUT_BOUNDS.maxX
        || y < WIRE_LAYOUT_BOUNDS.minY || y > WIRE_LAYOUT_BOUNDS.maxY) {
      return invalidLayout(strict, RangeError, `导线第 ${i+1} 个折点超出画布范围：x 应为 0–1100，y 应为 0–650。`);
    }
    points.push({x,y});
  }
  return points;
}

/** Keep id/from/to/color and other wire data; empty layout omits the field. */
export function withWireWaypoints(wire, value, {strict=true}={}) {
  if (!wire || typeof wire !== 'object' || Array.isArray(wire)) throw new TypeError('请选择有效的导线对象。');
  const waypoints = normalizeWireWaypoints(value, {strict});
  const next = {...wire};
  delete next.waypoints;
  if (waypoints.length) next.waypoints = waypoints;
  return next;
}

/** Restore automatic routing without changing electrical connections. */
export function resetWireWaypoints(wire) {
  return withWireWaypoints(wire, []);
}
