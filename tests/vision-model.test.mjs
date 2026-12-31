import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {DEFAULT_VISION_CONFIG, normalizeVisionConfig, analyzeVisionFrame, drawVisionDemo} from '../dist/vision-model.js';

function frame(width = 20, height = 20, rgb = [255, 255, 255, 255]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set(rgb, i);
  return {width, height, data};
}
function rect(image, x, y, width, height, color) {
  for (let row = y; row < y + height; row++) for (let col = x; col < x + width; col++) {
    image.data.set(color, (row * image.width + col) * 4);
  }
  return image;
}

test('config defaults are independent and malformed settings do not silently survive', () => {
  const first = normalizeVisionConfig();
  assert.deepEqual(first, DEFAULT_VISION_CONFIG);
  first.hueTolerance = 100;
  assert.equal(normalizeVisionConfig().hueTolerance, 25);
  assert.equal(normalizeVisionConfig({targetColor:'#AABBCC'}).targetColor, '#aabbcc');
  assert.equal(normalizeVisionConfig({mode:undefined}).mode, 'color');
  for (const bad of [null, [], 3, 'color', {mode:'recognition'}, {unknown:0}, {targetColor:'red'},
    {minArea:0}, {minArea:1.1}, {motionMinArea:-1}, {motionThreshold:NaN}, {roiTop:1},
    {hueTolerance:Infinity}, {minValue:'0.2'}, {minSaturation:-0.01}]) {
    assert.throws(() => normalizeVisionConfig(bad));
  }
});

test('JSON objects from another realm import correctly while arrays, dates and classes stay invalid', () => {
  const imported = vm.runInNewContext('JSON.parse(\'{"mode":"line","lineThreshold":75,"roiTop":0.7}\')');
  const expected = {...DEFAULT_VISION_CONFIG,mode:'line',lineThreshold:75,roiTop:0.7};
  assert.deepEqual(normalizeVisionConfig(imported), expected);
  assert.deepEqual(normalizeVisionConfig(Object.assign(Object.create(null),{mode:'motion'})), {...DEFAULT_VISION_CONFIG,mode:'motion'});
  for (const source of ['[]', 'new Date()', 'new (class Settings { mode = "line"; })()',
    'new (class Settings extends null { constructor() { return Object.create(new.target.prototype); } })()',
    'JSON.parse(\'{"mode":"line","unexpected":1}\')']) {
    assert.throws(() => normalizeVisionConfig(vm.runInNewContext(source)));
  }
  assert.throws(() => normalizeVisionConfig(new (class Settings {})()));
});

test('hue wraparound includes both red edges and rejects blue and gray pixels', () => {
  const image = frame();
  rect(image, 2, 4, 3, 4, [255,0,20,255]);
  rect(image, 5, 4, 3, 4, [255,20,0,255]);
  rect(image, 11, 4, 5, 6, [0,0,255,255]);
  rect(image, 2, 12, 6, 3, [90,90,90,255]);
  const result = analyzeVisionFrame(image, {targetColor:'#ff0000',hueTolerance:8});
  assert.equal(result.status, 'detected');
  assert.equal(result.pixels, 24);
  assert.deepEqual(result.bbox, {x:2,y:4,width:6,height:4});
  assert.deepEqual(result.centroid, {x:4.5,y:5.5});
  assert.equal(result.coverage, 24 / 400);
  assert.equal(result.steering, 'left');
});

test('the largest four-connected target is located without merging diagonal noise', () => {
  const image = frame();
  rect(image, 13, 5, 4, 5, [228,91,69,255]);
  rect(image, 1, 1, 2, 2, [228,91,69,255]);
  rect(image, 3, 3, 2, 2, [228,91,69,255]);
  const before = new Uint8ClampedArray(image.data);
  const result = analyzeVisionFrame(image);
  assert.equal(result.pixels, 20);
  assert.equal(result.candidatePixels, 28);
  assert.equal(result.coverage, 0.05);
  assert.equal(result.candidateCoverage, 0.07);
  assert.deepEqual(result.bbox, {x:13,y:5,width:4,height:5});
  assert.equal(result.steering, 'right');
  assert.deepEqual(image.data, before);
  assert.equal(result.mask[(1 * 20 + 1) * 4], 255, 'threshold mask keeps the rejected small components visible');
  assert.equal(result.mask[(10 * 20 + 1) * 4], 0);
  for (let i = 3; i < result.mask.length; i += 4) assert.equal(result.mask[i], 255);
});

test('empty, too small, dim and transparent targets yield no stale direction', () => {
  const tiny = rect(frame(), 10, 10, 1, 1, [228,91,69,255]);
  const dim = rect(frame(), 2, 4, 5, 6, [40,8,4,255]);
  const transparent = rect(frame(), 2, 4, 5, 6, [228,91,69,0]);
  for (const input of [frame(), tiny, dim, transparent]) {
    const result = analyzeVisionFrame(input);
    assert.equal(result.status, 'lost');
    assert.equal(result.steering, 'stop');
    assert.equal(result.centroid, null);
    assert.equal(result.bbox, null);
    assert.equal(result.error, null);
  }
});

test('motion needs a compatible preceding frame and never invents movement from an initial image', () => {
  const input = rect(frame(), 4, 4, 10, 10, [0,0,0,255]);
  for (const previous of [null, frame(10,10)]) {
    const result = analyzeVisionFrame(input, {mode:'motion'}, previous);
    assert.equal(result.status, 'waiting');
    assert.equal(result.pixels, 0);
    assert.equal(result.steering, 'stop');
    assert.equal(result.centroid, null);
  }
  const still = analyzeVisionFrame(input, {mode:'motion'}, input);
  assert.equal(still.status, 'clear');
  assert.equal(still.coverage, 0);
});

test('motion measures actual changed area, rejects subthreshold changes and only observes', () => {
  const before = frame(), after = rect(frame(), 2, 7, 4, 3, [100,100,100,255]);
  rect(after, 14, 7, 3, 3, [240,240,240,255]);
  const result = analyzeVisionFrame(after, {mode:'motion'}, before);
  assert.equal(result.status, 'detected');
  assert.equal(result.pixels, 12);
  assert.equal(result.coverage, 0.03);
  assert.deepEqual(result.bbox, {x:2,y:7,width:4,height:3});
  assert.deepEqual(result.centroid, {x:3.5,y:8});
  assert.equal(result.steering, 'stop');
  assert.equal(result.error, null);
  const small = analyzeVisionFrame(rect(frame(), 1, 1, 1, 1, [0,0,0,255]), {mode:'motion'}, before);
  assert.equal(small.status, 'clear');
  assert.equal(small.centroid, null);
  const flash = analyzeVisionFrame(frame(20,20,[0,0,0,255]), {mode:'motion'}, before);
  assert.equal(flash.status, 'detected');
  assert.match(flash.message, /光照/);
});

test('line detection considers only the lower ROI and reports left, centered and right positions', () => {
  for (const [x, steering] of [[2,'left'], [9,'straight'], [16,'right']]) {
    const input = frame();
    rect(input, 0, 0, 20, 10, [0,0,0,255]);
    rect(input, x, 12, 2, 8, [20,20,20,255]);
    const result = analyzeVisionFrame(input, {mode:'line'});
    assert.equal(result.status, 'detected');
    assert.deepEqual(result.roi, {x:0,y:12,width:20,height:8});
    assert.equal(result.pixels, 16);
    assert.equal(result.coverage, 0.1);
    assert.equal(result.steering, steering);
    assert.deepEqual(result.bbox, {x,y:12,width:2,height:8});
    assert.equal(result.mask[0], 0, 'dark pixels above ROI do not count');
  }
});

test('a missing line, black screen or multiple equally strong lines cannot produce steering', () => {
  const absent = analyzeVisionFrame(frame(), {mode:'line'});
  assert.equal(absent.status, 'lost');
  const black = analyzeVisionFrame(frame(20,20,[0,0,0,255]), {mode:'line'});
  assert.equal(black.status, 'ambiguous');
  assert.equal(black.coverage, 1);
  const split = frame();
  rect(split, 2, 12, 2, 8, [0,0,0,255]);
  rect(split, 16, 12, 2, 8, [0,0,0,255]);
  const fork = analyzeVisionFrame(split, {mode:'line'});
  assert.equal(fork.status, 'ambiguous');
  for (const result of [absent, black, fork]) {
    assert.equal(result.steering, 'stop');
    assert.equal(result.error, null);
    assert.equal(result.centroid, null);
  }
});

test('bad frame dimensions and pixel lengths are rejected before processing', () => {
  for (const input of [null, {width:0,height:10,data:new Uint8ClampedArray()},
    {width:1.5,height:2,data:new Uint8ClampedArray(12)},
    {width:100000,height:100000,data:new Uint8ClampedArray()},
    {width:2,height:2,data:new Uint8ClampedArray(15)},
    {width:1,height:1,data:[255,255,255,255]}]) assert.throws(() => analyzeVisionFrame(input));
  assert.throws(() => analyzeVisionFrame(frame(), {mode:'motion'}, {width:20,height:20,data:new Uint8Array(1)}));
  const narrow = analyzeVisionFrame(rect(frame(1,4),0,1,1,1,[228,91,69,255]));
  assert.equal(narrow.error, 0);
  assert.equal(narrow.steering, 'straight');
});

test('demo drawing is deterministic, bounded to supported scenes and restores canvas state', () => {
  function recordingContext() {
    const calls = [];
    const target = Object.fromEntries(['save','restore','fillRect','beginPath','moveTo','lineTo','stroke','arc','fill'].map(name => [name, (...args) => calls.push([name,...args])]));
    return {calls, context:new Proxy(target,{set(object,key,value){calls.push([key,value]);object[key]=value;return true;}})};
  }
  for (const mode of ['color','motion','line']) for (const scenario of ['normal','missing','dim','noise']) {
    const a = recordingContext(), b = recordingContext();
    drawVisionDemo(a.context,{mode,scenario,time:1.25});
    drawVisionDemo(b.context,{mode,scenario,time:1.25});
    assert.deepEqual(a.calls,b.calls);
    assert.deepEqual(a.calls[0],['save']);
    assert.deepEqual(a.calls.at(-1),['restore']);
  }
  assert.throws(() => drawVisionDemo(recordingContext().context,{mode:'ai'}));
  assert.throws(() => drawVisionDemo(recordingContext().context,{time:NaN}));
});
