// Local direct-drive comparison. This path models the two ILI9341 bus writes,
// not the Uno's UART, instruction timing or the display's physical scanout.
const streamPixels = 240 * 135;
const streamBytes = new Uint8Array(streamPixels * 2);
const streamWindow = [
  Uint8Array.of(0x2a), Uint8Array.of(0, 0, 0, 239),
  Uint8Array.of(0x2b), Uint8Array.of(0, 80, 0, 214),
  Uint8Array.of(0x2c), streamBytes
];

function streamPanel(bench, cs) {
  for (let i = 0; i < streamWindow.length; i++) {
    bench.send(cs, 9, (i & 1) === 1, streamWindow[i]);
  }
}

export function streamRGB(bench, rgba) {
  if (rgba.length !== streamPixels * 4) throw new RangeError('需要 240×135 RGBA 图像');
  const run = bench.runner;
  // Check live pins as well as firmware state. A switch can change between
  // samples, leaving the sketch's previous mode stale until the next loop.
  if (!run?.running || run.paused || bench.fault || run.env.get('mode') !== 3 ||
      (!bench.cells.L.plug && !bench.cells.R.plug) || (bench.input(2) && bench.input(3)) ||
      bench.input(4) || !bench.input(5) || !bench.input(6)) return false;

  const { L, R } = bench.screens;
  if (!L.visible || !R.visible || !bench.powered('lcdL') || !bench.powered('lcdR')) return false;
  const left = L.revision, right = R.revision;
  for (let i = 0, j = 0; i < rgba.length; i += 4) {
    const g = rgba[i + 1];
    streamBytes[j++] = (rgba[i] & 0xf8) | (g >> 5);
    streamBytes[j++] = ((g & 0x1c) << 3) | (rgba[i + 2] >> 3);
  }

  // Both synchronous transfers reuse one buffer. A missing clock, data line,
  // or CS drops bytes in Bench.send. Count only full updates to both RAMs.
  streamPanel(bench, 10);
  streamPanel(bench, 8);
  streamBytes.fill(0);
  return L.revision - left === streamPixels && R.revision - right === streamPixels;
}

// 9600 baud sketch protocol. A frame has one channel byte and 96 RGB111 digits.
export function encodeFrame(rgba, channel = 'M') {
  if (channel !== 'M' && channel !== 'E') throw new RangeError('通道应为 M 或 E');
  if (rgba.length !== 12 * 8 * 4) throw new RangeError('需要 12×8 RGBA 图像');
  let frame = channel;
  for (let i = 0; i < rgba.length; i += 4) {
    frame += ((rgba[i] >> 7) << 2) | ((rgba[i + 1] >> 7) << 1) | (rgba[i + 2] >> 7);
  }
  return frame;
}

// All timestamps come from the caller's monotonic clock, never simulation time.
function trimFrameTimes(times, nowMs) {
  while (times.length && times[0] <= nowMs - 2000) times.shift();
}

export class FrameMeter {
  constructor() { this.reset(0); }
  reset(nowMs) {
    this.started = nowMs;
    this.frames = 0;
    this.captured = [];
    this.completed = [];
  }
  capture(nowMs) {
    trimFrameTimes(this.captured, nowMs);
    this.captured.push(nowMs);
  }
  complete(nowMs) {
    trimFrameTimes(this.completed, nowMs);
    this.completed.push(nowMs);
    this.frames++;
  }
  read(nowMs) {
    trimFrameTimes(this.captured, nowMs);
    trimFrameTimes(this.completed, nowMs);
    const elapsed = Math.max(0, nowMs - this.started) / 1000;
    // A single initial frame should not produce a spike of hundreds of FPS.
    const seconds = Math.min(2, Math.max(1, elapsed));
    return {
      captureFPS: this.captured.length / seconds,
      displayFPS: this.completed.length / seconds,
      frames: this.frames,
      elapsed
    };
  }
}
