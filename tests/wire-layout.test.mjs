import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_WIRE_WAYPOINTS, WIRE_LAYOUT_BOUNDS, normalizeWireWaypoints,
  withWireWaypoints, resetWireWaypoints,
} from '../dist/wire-layout.js';

const clone = value => JSON.parse(JSON.stringify(value));
const baseWire = () => ({id:'wire1', from:'pi:11', to:'resistor1:A', color:'#4b8bb7'});

test('legacy wires and empty layouts stay automatic and return detached arrays',()=>{
  assert.deepEqual(normalizeWireWaypoints(),[]);
  assert.deepEqual(normalizeWireWaypoints(undefined,{strict:true}),[]);
  const empty=[];
  const normalized=normalizeWireWaypoints(empty,{strict:true});
  assert.deepEqual(normalized,[]);
  assert.notEqual(normalized,empty);
  assert.equal(Object.hasOwn(withWireWaypoints(baseWire(),undefined),'waypoints'),false);
  assert.equal(Object.hasOwn(withWireWaypoints(baseWire(),[]),'waypoints'),false);
});

test('valid layouts preserve point order, exact fractional coordinates and inclusive canvas edges',()=>{
  const input=Object.freeze([
    Object.freeze({x:1100,y:650,annotation:'not stored'}),
    Object.freeze({x:0,y:0}),
    Object.freeze({x:73.125,y:92.875}),
    Object.freeze({x:73.125,y:92.875}),
  ]);
  const points=normalizeWireWaypoints(input,{strict:true});
  assert.deepEqual(points,[{x:1100,y:650},{x:0,y:0},{x:73.125,y:92.875},{x:73.125,y:92.875}]);
  assert.notEqual(points[0],input[0]);
  points[0].x=1;
  assert.equal(input[0].x,1100);
  assert.deepEqual(WIRE_LAYOUT_BOUNDS,{minX:0,maxX:1100,minY:0,maxY:650});
  assert.ok(Object.isFrozen(WIRE_LAYOUT_BOUNDS));
});

test('malformed point data rejects the whole layout and never coerces string or missing coordinates',()=>{
  const malformed=[null,{},'',[null],[undefined],[{x:'1',y:2}],[{x:1,y:null}],
    [{x:NaN,y:2}],[{x:1,y:Infinity}],[[1,2]],[{x:1}],new Array(1),
    [{x:10,y:20},{x:false,y:30}]];
  for (const input of malformed) {
    assert.throws(()=>normalizeWireWaypoints(input,{strict:true}),/导线.*折点/);
    assert.deepEqual(normalizeWireWaypoints(input),[]);
  }
});

test('out-of-bounds points are neither clamped nor retained as a partially valid route',()=>{
  for (const bad of [{x:-0.1,y:20},{x:1100.1,y:20},{x:20,y:-0.1},{x:20,y:650.1}]) {
    const points=[{x:10,y:10},bad,{x:30,y:30}];
    assert.throws(()=>normalizeWireWaypoints(points,{strict:true}),/第 2 个折点.*画布范围/);
    assert.deepEqual(normalizeWireWaypoints(points),[]);
    assert.equal(points[1],bad);
  }
});

test('twelve manual points are accepted and a thirteenth rejects the layout without truncation',()=>{
  assert.equal(MAX_WIRE_WAYPOINTS,12);
  const points=Array.from({length:12},(_,i)=>({x:i*10,y:i*20}));
  assert.deepEqual(normalizeWireWaypoints(points,{strict:true}),points);
  points.push({x:600,y:600});
  assert.throws(()=>normalizeWireWaypoints(points,{strict:true}),/最多允许 12 个手动折点/);
  assert.deepEqual(normalizeWireWaypoints(points),[]);
  assert.equal(points.length,13);
});

test('setting and resetting layout preserves electrical endpoints and all unrelated wire data',()=>{
  const original=Object.freeze({...baseWire(), note:'keep this wire metadata'});
  const points=Object.freeze([Object.freeze({x:440,y:130}),Object.freeze({x:580,y:350})]);
  const manual=withWireWaypoints(original,points);
  assert.notEqual(manual,original);
  assert.deepEqual(resetWireWaypoints(manual),original);
  assert.equal(manual.from,'pi:11');
  assert.equal(manual.to,'resistor1:A');
  assert.equal(manual.color,original.color);
  assert.equal(manual.note,original.note);
  assert.notEqual(manual.waypoints,points);
  assert.notEqual(manual.waypoints[0],points[0]);
  assert.equal(Object.hasOwn(original,'waypoints'),false);
  assert.deepEqual(manual.waypoints,points,'reset did not mutate the manual wire');
});

test('editing helpers reject invalid layout by default and explicit permissive reset keeps endpoints',()=>{
  const manual=withWireWaypoints(baseWire(),[{x:420,y:100}]);
  const before=clone(manual);
  assert.throws(()=>withWireWaypoints(manual,[{x:-1,y:20}]),/画布范围/);
  assert.deepEqual(manual,before);
  assert.deepEqual(withWireWaypoints(manual,[{x:-1,y:20}],{strict:false}),baseWire());
  assert.deepEqual(resetWireWaypoints({...baseWire(),waypoints:'malformed legacy layout'}),baseWire());
  for (const invalid of [undefined,null,false,'wire1',[]]) assert.throws(()=>resetWireWaypoints(invalid),/有效的导线对象/);
});

test('JSON round trip keeps absolute layout and moving a component does not reassign either endpoint',()=>{
  const wire=withWireWaypoints(baseWire(),[{x:450.5,y:140},{x:700,y:140}]);
  const project={components:[{id:'resistor1',type:'resistor',x:650,y:300}],wires:[wire]};
  const reloaded=clone(project);
  reloaded.components[0].x=800;
  reloaded.components[0].y=400;
  reloaded.wires[0]=withWireWaypoints(reloaded.wires[0],reloaded.wires[0].waypoints);
  assert.deepEqual(reloaded.wires[0],wire);
  assert.deepEqual(reloaded.wires[0].waypoints,[{x:450.5,y:140},{x:700,y:140}]);
  assert.equal(reloaded.wires[0].to,`${reloaded.components[0].id}:A`);
  assert.equal(project.components[0].x,650);
  assert.deepEqual(resetWireWaypoints(reloaded.wires[0]),baseWire());
});
