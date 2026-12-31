/**
 * Virtual forward camera for the rover scenes.
 * Pure logic with no DOM access: frames are plain RGBA pixel buffers, so the
 * same code renders in the browser (canvas viewport) and in Node tests.
 * The camera looks ahead of the rover and renders the scene grid, obstacles,
 * the optional track line and optional QR markers. Analysis helpers turn a
 * frame into the teaching readings exposed by `pi_lab.camera`.
 */

export const CAMERA_VIEW = Object.freeze({
  width: 96,          // frame columns
  height: 72,         // frame rows
  viewWidthCm: 40,    // lateral field of view
  nearCm: 4,          // distance from the rover centre to the first scanned row
  farCm: 44,          // distance from the rover centre to the last scanned row
  lineHalfWidthCm: 2.5, // track half width rendered into the frame
  qrRadiusPx: 6,      // QR marker half size in frame pixels
});

const GROUND = [233, 238, 231];
const OBSTACLE = [101, 124, 115];
const LINE = [30, 36, 34];
const QR_LIGHT = [252, 252, 250];
const QR_DARK = [12, 14, 14];

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** World point seen by frame pixel (px, py). */
export function framePixelToWorld(world, px, py) {
  const forward = CAMERA_VIEW.nearCm + (py / (CAMERA_VIEW.height - 1)) * (CAMERA_VIEW.farCm - CAMERA_VIEW.nearCm);
  const lateral = (px / (CAMERA_VIEW.width - 1) - 0.5) * CAMERA_VIEW.viewWidthCm;
  const cos = Math.cos(world.heading), sin = Math.sin(world.heading);
  return { x: world.x + forward * cos - lateral * sin, y: world.y + forward * sin + lateral * cos };
}

/** Frame pixel of a world point, or null when the point is outside the view. */
export function worldPointToFramePixel(world, x, y) {
  const dx = x - world.x, dy = y - world.y;
  const cos = Math.cos(world.heading), sin = Math.sin(world.heading);
  const forward = dx * cos + dy * sin;
  const lateral = -dx * sin + dy * cos;
  if (forward < CAMERA_VIEW.nearCm || forward > CAMERA_VIEW.farCm) return null;
  const px = (lateral / CAMERA_VIEW.viewWidthCm + 0.5) * (CAMERA_VIEW.width - 1);
  const py = ((forward - CAMERA_VIEW.nearCm) / (CAMERA_VIEW.farCm - CAMERA_VIEW.nearCm)) * (CAMERA_VIEW.height - 1);
  if (px < 0 || px > CAMERA_VIEW.width - 1 || py < 0 || py > CAMERA_VIEW.height - 1) return null;
  return { px, py };
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax, aby = by - ay;
  const lengthSquared = abx * abx + aby * aby;
  const t = lengthSquared > 0 ? clamp(((px - ax) * abx + (py - ay) * aby) / lengthSquared, 0, 1) : 0;
  return Math.hypot(px - (ax + t * abx), py - (ay + t * aby));
}

/**
 * Render one camera frame for the current world state.
 * Returns {width, height, data: Uint8ClampedArray} or null when the world is
 * not a rover scene. Obstacles cover the track; QR markers sit on top.
 */
export function renderCameraFrame(world) {
  if (!world || !world.enabled) return null;
  const c = world.config;
  const W = CAMERA_VIEW.width, H = CAMERA_VIEW.height;
  const data = new Uint8ClampedArray(W * H * 4);
  const width = c.map[0].length * c.cellSize, height = c.map.length * c.cellSize;
  const track = c.track || null, qr = c.qr || [];
  const cos = Math.cos(world.heading), sin = Math.sin(world.heading);
  const qrPixels = qr.map(tag => worldPointToFramePixel(world, tag.x, tag.y)).filter(Boolean);
  let offset = 0;
  for (let py = 0; py < H; py++) {
    const forward = CAMERA_VIEW.nearCm + (py / (H - 1)) * (CAMERA_VIEW.farCm - CAMERA_VIEW.nearCm);
    for (let px = 0; px < W; px++) {
      const lateral = (px / (W - 1) - 0.5) * CAMERA_VIEW.viewWidthCm;
      const x = world.x + forward * cos - lateral * sin;
      const y = world.y + forward * sin + lateral * cos;
      let color = GROUND;
      if (track) {
        for (let i = 1; i < track.length; i++) {
          const [ax, ay] = track[i - 1], [bx, by] = track[i];
          if (x < Math.min(ax, bx) - CAMERA_VIEW.lineHalfWidthCm || x > Math.max(ax, bx) + CAMERA_VIEW.lineHalfWidthCm) continue;
          if (y < Math.min(ay, by) - CAMERA_VIEW.lineHalfWidthCm || y > Math.max(ay, by) + CAMERA_VIEW.lineHalfWidthCm) continue;
          if (distanceToSegment(x, y, ax, ay, bx, by) <= CAMERA_VIEW.lineHalfWidthCm) { color = LINE; break; }
        }
      }
      let row = -1, col = -1;
      if (x >= 0 && y >= 0 && x < width && y < height) { row = Math.floor(y / c.cellSize); col = Math.floor(x / c.cellSize); }
      if (row >= 0 && c.map[row][col] === '1') color = OBSTACLE;
      for (const qp of qrPixels) {
        const dx = Math.abs(px - qp.px), dy = Math.abs(py - qp.py);
        if (dx <= CAMERA_VIEW.qrRadiusPx && dy <= CAMERA_VIEW.qrRadiusPx) { color = dx <= 2 && dy <= 2 ? QR_DARK : QR_LIGHT; break; }
      }
      data[offset++] = color[0]; data[offset++] = color[1]; data[offset++] = color[2]; data[offset++] = 255;
    }
  }
  return { width: W, height: H, data };
}

const pixel = (frame, index) => [frame.data[index], frame.data[index + 1], frame.data[index + 2]];
const luminance = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

/** Mean brightness of the frame, 0 (black) to 1 (white). */
export function frameLuminance(frame) {
  let sum = 0;
  for (let i = 0; i < frame.data.length; i += 4) sum += luminance(pixel(frame, i));
  return sum / (frame.width * frame.height);
}

/** Mean [r, g, b] (0–255 integers) of the normalised region x1..x2, y1..y2. */
export function frameAverageColor(frame, x1, y1, x2, y2) {
  const W = frame.width, H = frame.height;
  const c0 = Math.max(0, Math.floor(x1 * W)), c1 = Math.min(W - 1, Math.ceil(x2 * W) - 1);
  const r0 = Math.max(0, Math.floor(y1 * H)), r1 = Math.min(H - 1, Math.ceil(y2 * H) - 1);
  let r = 0, g = 0, b = 0, count = 0;
  for (let py = r0; py <= r1; py++) for (let px = c0; px <= c1; px++) {
    const [pr, pg, pb] = pixel(frame, (py * W + px) * 4);
    r += pr; g += pg; b += pb; count++;
  }
  return count ? [Math.round(r / count), Math.round(g / count), Math.round(b / count)] : [0, 0, 0];
}

/** Normalised x (0–1) of the dark line in the lower band, or null when no line is visible. */
export function frameLineCenter(frame, threshold = 0.45) {
  const W = frame.width, H = frame.height;
  const startRow = Math.floor(H * 0.55);
  let sum = 0, count = 0;
  for (let px = 0; px < W; px++) {
    for (let py = startRow; py < H; py++) {
      if (luminance(pixel(frame, (py * W + px) * 4)) < threshold) { sum += px; count++; break; }
    }
  }
  return count ? sum / count / (W - 1) : null;
}

/** Normalised [x, y] centroid of pixels within tolerance of the given RGB colour, or null. */
export function frameBlobCenter(frame, r, g, b, tolerance = 60) {
  const W = frame.width, H = frame.height;
  let sx = 0, sy = 0, count = 0;
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const [pr, pg, pb] = pixel(frame, (py * W + px) * 4);
    if (Math.max(Math.abs(pr - r), Math.abs(pg - g), Math.abs(pb - b)) <= tolerance) { sx += px; sy += py; count++; }
  }
  return count >= 16 ? [sx / count / (W - 1), sy / count / (H - 1)] : null;
}

/** Text of the first QR tag fully inside the camera view, or null. */
export function qrTextInView(world) {
  if (!world || !world.enabled) return null;
  const margin = CAMERA_VIEW.qrRadiusPx;
  for (const tag of world.config.qr || []) {
    const p = worldPointToFramePixel(world, tag.x, tag.y);
    if (!p) continue;
    if (p.px >= margin && p.px <= CAMERA_VIEW.width - 1 - margin && p.py >= margin && p.py <= CAMERA_VIEW.height - 1 - margin) return tag.text;
  }
  return null;
}
