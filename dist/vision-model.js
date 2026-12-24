/** Pixel-based teaching experiments. No network, device access or motor output. */
export const DEFAULT_VISION_CONFIG = Object.freeze({
  mode: 'color',
  targetColor: '#e45b45',
  hueTolerance: 25,
  minSaturation: 0.35,
  minValue: 0.2,
  minArea: 0.004,
  motionThreshold: 28,
  motionMinArea: 0.015,
  lineThreshold: 90,
  roiTop: 0.6,
});

const MODES = new Set(['color', 'motion', 'line']);
const SCENARIOS = new Set(['normal', 'missing', 'dim', 'noise']);
const MAX_PIXELS = 4_194_304;

/** Normalize only serializable settings; unknown keys never silently survive import. */
export function normalizeVisionConfig(config = {}) {
  const prototype = config && typeof config === 'object' ? Object.getPrototypeOf(config) : undefined;
  // A JSON object from another realm has that realm's Object.prototype. Check
  // its root constructor rather than comparing prototype identities; retain
  // support for Object.create(null), but exclude Date, arrays and class instances.
  const plainPrototype = prototype === null || (prototype
    && Object.getPrototypeOf(prototype) === null
    && Object.hasOwn(prototype, 'constructor')
    && typeof prototype.constructor === 'function'
    && Function.prototype.toString.call(prototype.constructor) === Function.prototype.toString.call(Object));
  if (!config || typeof config !== 'object' || Array.isArray(config)
      || Object.prototype.toString.call(config) !== '[object Object]' || !plainPrototype) {
    throw new TypeError('视觉参数必须是一个对象。');
  }
  for (const key of Object.keys(config)) {
    if (!Object.hasOwn(DEFAULT_VISION_CONFIG, key)) throw new TypeError(`未知视觉参数：${key}。`);
  }
  const result = {...DEFAULT_VISION_CONFIG};
  for (const key of Object.keys(result)) if (config[key] !== undefined) result[key] = config[key];
  if (!MODES.has(result.mode)) throw new TypeError('视觉模式必须是 color、motion 或 line。');
  if (typeof result.targetColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(result.targetColor)) {
    throw new TypeError('目标颜色需要使用 #RRGGBB 格式。');
  }
  result.targetColor = result.targetColor.toLowerCase();
  const bounds = {
    hueTolerance: [0, 180], minSaturation: [0, 1], minValue: [0, 1],
    minArea: [0, 1], motionThreshold: [0, 255], motionMinArea: [0, 1],
    lineThreshold: [0, 255], roiTop: [0, 0.95],
  };
  for (const [key, [min, max]] of Object.entries(bounds)) {
    const value = result[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max
        || ((key === 'minArea' || key === 'motionMinArea') && value === 0)) {
      throw new RangeError(`视觉参数 ${key} 超出范围：${min}～${max}${key.endsWith('Area') ? '（面积必须大于 0）' : ''}。`);
    }
  }
  return result;
}

function validateFrame(frame, label = '图像') {
  if (!frame || !Number.isSafeInteger(frame.width) || !Number.isSafeInteger(frame.height)
      || frame.width < 1 || frame.height < 1 || frame.width * frame.height > MAX_PIXELS) {
    throw new RangeError(`${label}宽高必须为正整数，且总像素不超过 ${MAX_PIXELS}。`);
  }
  if (!ArrayBuffer.isView(frame.data) || frame.data.BYTES_PER_ELEMENT !== 1
      || !(frame.data instanceof Uint8Array || frame.data instanceof Uint8ClampedArray)
      || frame.data.length !== frame.width * frame.height * 4) {
    throw new TypeError(`${label}需要与宽高一致的 RGBA 8 位像素数组。`);
  }
}

function hsv(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  let h = 0;
  if (delta) {
    if (max === r) h = 60 * (((g - b) / delta) % 6);
    else if (max === g) h = 60 * ((b - r) / delta + 2);
    else h = 60 * ((r - g) / delta + 4);
  }
  return {h: (h + 360) % 360, s: max ? delta / max : 0, v: max / 255};
}

const luminance = (data, offset) => 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2];

function maskImage(bits) {
  const rgba = new Uint8ClampedArray(bits.length * 4);
  for (let i = 0; i < bits.length; i++) {
    const offset = i * 4, value = bits[i] ? 255 : 0;
    rgba[offset] = value; rgba[offset + 1] = value; rgba[offset + 2] = value; rgba[offset + 3] = 255;
  }
  return rgba;
}

/** Four-connected components; ties keep the first component in scan order. */
function largestRegion(bits, width, height) {
  const queue = new Int32Array(bits.length);
  let largest = null, secondPixels = 0;
  for (let seed = 0; seed < bits.length; seed++) {
    if (bits[seed] !== 1) continue;
    let head = 0, tail = 1, sumX = 0, sumY = 0;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    queue[0] = seed; bits[seed] = 2;
    while (head < tail) {
      const point = queue[head++], x = point % width, y = Math.floor(point / width);
      sumX += x; sumY += y;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      if (x > 0 && bits[point - 1] === 1) {bits[point - 1] = 2; queue[tail++] = point - 1;}
      if (x + 1 < width && bits[point + 1] === 1) {bits[point + 1] = 2; queue[tail++] = point + 1;}
      if (y > 0 && bits[point - width] === 1) {bits[point - width] = 2; queue[tail++] = point - width;}
      if (y + 1 < height && bits[point + width] === 1) {bits[point + width] = 2; queue[tail++] = point + width;}
    }
    const region = {pixels: tail, centroid: {x: sumX / tail, y: sumY / tail}, bbox: {x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1}};
    if (!largest || region.pixels > largest.pixels) {
      if (largest) secondPixels = largest.pixels;
      largest = region;
    } else secondPixels = Math.max(secondPixels, region.pixels);
  }
  return {largest, secondPixels};
}

function locationResult(region, width) {
  const error = width === 1 ? 0 : Math.max(-1, Math.min(1, (region.centroid.x - (width - 1) / 2) / ((width - 1) / 2)));
  return {...region, error, steering: error < -0.12 ? 'left' : error > 0.12 ? 'right' : 'straight'};
}

/**
 * Analyze current pixel bytes. coverage is a measured area ratio, never confidence.
 * color: largest color component / frame; line: largest dark component / ROI;
 * motion: changed pixels / frame. A motion result never authorizes steering.
 * The mask shows every threshold match, including noise rejected by minArea.
 */
export function analyzeVisionFrame(frame, config, previousFrame = null) {
  validateFrame(frame);
  const settings = normalizeVisionConfig(config), {width, height, data} = frame;
  const count = width * height, bits = new Uint8Array(count);
  const roiY = settings.mode === 'line' ? Math.floor(height * settings.roiTop) : 0;
  const roi = {x: 0, y: roiY, width, height: height - roiY};
  const analyzedPixels = roi.width * roi.height;
  const base = {
    mode: settings.mode, status: 'lost', message: '', mask: null,
    centroid: null, bbox: null, coverage: 0, error: null, steering: 'stop', pixels: 0,
    candidatePixels: 0, candidateCoverage: 0, analyzedPixels, roi,
  };

  if (settings.mode === 'motion') {
    if (previousFrame !== null && previousFrame !== undefined) validateFrame(previousFrame, '上一帧');
    if (!previousFrame || previousFrame.width !== width || previousFrame.height !== height) {
      return {...base, status: 'waiting', message: '已记录基准帧，等待同一图像来源的下一帧。', mask: maskImage(bits)};
    }
    let pixels = 0, sumX = 0, sumY = 0, minX = width, minY = height, maxX = -1, maxY = -1;
    for (let i = 0; i < count; i++) {
      const offset = i * 4;
      if (data[offset + 3] < 128 || previousFrame.data[offset + 3] < 128) continue;
      if (Math.abs(luminance(data, offset) - luminance(previousFrame.data, offset)) <= settings.motionThreshold) continue;
      bits[i] = 1; pixels++;
      const x = i % width, y = Math.floor(i / width);
      sumX += x; sumY += y;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    const coverage = pixels / count, detected = pixels > 0 && coverage >= settings.motionMinArea;
    return {
      ...base, status: detected ? 'detected' : 'clear', mask: maskImage(bits), pixels, coverage,
      candidatePixels: pixels, candidateCoverage: coverage,
      centroid: detected ? {x: sumX / pixels, y: sumY / pixels} : null,
      bbox: detected ? {x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1} : null,
      message: detected
        ? coverage > 0.65 ? '大范围画面变化；可能是相机移动、光照突变或物体运动。' : '检测到连续帧中的像素变化；请结合原图判断原因。'
        : '变化面积未达到阈值。',
    };
  }

  const target = hsv(parseInt(settings.targetColor.slice(1, 3), 16), parseInt(settings.targetColor.slice(3, 5), 16), parseInt(settings.targetColor.slice(5, 7), 16));
  let candidates = 0;
  for (let i = roiY * width; i < count; i++) {
    const offset = i * 4;
    if (data[offset + 3] < 128) continue;
    let hit;
    if (settings.mode === 'line') hit = luminance(data, offset) < settings.lineThreshold;
    else {
      const value = hsv(data[offset], data[offset + 1], data[offset + 2]);
      const delta = Math.abs(value.h - target.h);
      hit = Math.min(delta, 360 - delta) <= settings.hueTolerance
        && value.s >= settings.minSaturation && value.v >= settings.minValue;
    }
    if (hit) {bits[i] = 1; candidates++;}
  }
  const {largest, secondPixels} = largestRegion(bits, width, height);
  const pixels = largest?.pixels || 0, coverage = pixels / analyzedPixels;
  const measured = {...base, mask: maskImage(bits), pixels, coverage, candidatePixels: candidates, candidateCoverage: candidates / analyzedPixels};
  if (!largest || coverage < settings.minArea) {
    return {...measured, message: settings.mode === 'line' ? '未找到足够大的暗色线段，停止转向建议。' : '未找到足够大的目标色块，请调整颜色、阈值或光照。'};
  }
  if (settings.mode === 'line' && (candidates / analyzedPixels > 0.6 || secondPixels >= pixels * 0.8)) {
    return {...measured, status: 'ambiguous', message: candidates / analyzedPixels > 0.6
      ? '暗色区域覆盖过大，无法判断线的位置；请检查黑屏、阴影或阈值。'
      : '出现多个大小接近的暗色区域，线的位置不明确，停止转向建议。'};
  }
  return {...measured, ...locationResult(largest, width), status: 'detected', message: settings.mode === 'line'
    ? '已定位底部观察区内的暗色线段；方向仅供实验观察。'
    : '已定位最大的连通色块；色块不代表物体类别。'};
}

/** Deterministic synthetic pixels for trying each experiment without a camera. */
export function drawVisionDemo(context, {mode = 'color', time = 0, width = 320, height = 240, scenario = 'normal'} = {}) {
  if (!MODES.has(mode) || !SCENARIOS.has(scenario)) throw new TypeError('演示模式或场景无效。');
  if (!Number.isFinite(time) || !Number.isSafeInteger(width) || !Number.isSafeInteger(height)
      || width < 1 || height < 1 || width * height > MAX_PIXELS) throw new RangeError('演示时间或图像尺寸无效。');
  if (!context || typeof context.fillRect !== 'function' || typeof context.save !== 'function') throw new TypeError('演示需要 Canvas 2D 绘图上下文。');
  const dim = scenario === 'dim';
  context.save();
  context.globalAlpha = 1;
  context.fillStyle = dim ? '#24282b' : '#e8efeb';
  context.fillRect(0, 0, width, height);
  if (!dim) {
    context.strokeStyle = '#d8e4dc'; context.lineWidth = 1;
    for (let x = 0; x <= width; x += 32) {context.beginPath(); context.moveTo(x, 0); context.lineTo(x, height); context.stroke();}
    for (let y = 0; y <= height; y += 32) {context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke();}
  }
  if (scenario !== 'missing') {
    if (mode === 'color') {
      context.fillStyle = dim ? '#17302e' : '#2c917f';
      context.fillRect(width * 0.14, height * 0.22, width * 0.13, height * 0.23);
      context.fillStyle = dim ? '#2a1510' : '#e45b45';
      context.beginPath();
      context.arc(width * (0.53 + 0.29 * Math.sin(time * 0.85)), height * (0.5 + 0.13 * Math.cos(time * 0.9)), Math.min(width, height) * 0.11, 0, Math.PI * 2);
      context.fill();
    } else if (mode === 'motion') {
      context.fillStyle = dim ? '#151a1c' : '#327d6e';
      context.fillRect(width * (0.35 + 0.25 * Math.sin(time * 1.8)), height * (0.32 + 0.08 * Math.cos(time * 1.1)), width * 0.25, height * 0.32);
    } else {
      context.strokeStyle = dim ? '#101519' : '#303b38';
      context.lineWidth = Math.max(6, width * 0.045);
      context.lineCap = 'round'; context.lineJoin = 'round';
      context.beginPath();
      for (let y = 0; y <= height; y += 4) {
        const x = width * (0.5 + 0.23 * Math.sin(time * 0.7 + y / height * 0.6));
        if (y === 0) context.moveTo(x, y); else context.lineTo(x, y);
      }
      context.stroke();
    }
  }
  if (scenario === 'noise') {
    for (let i = 0; i < 45; i++) {
      const x = (i * 73 + 11) % width, y = (i * 41 + 17) % height;
      context.fillStyle = mode === 'color' ? '#e45b45' : i % 2 ? '#3b423d' : '#8cb7aa';
      context.fillRect(x, y, 2, 2);
    }
  }
  context.restore();
}
