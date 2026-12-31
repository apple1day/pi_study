import {isPiBoard, pinLayout} from '../dist/board-pins.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {COMPONENTS} from '../dist/simulator.js';
import {normalizeBoardId} from '../dist/board-profiles.js';
import {headerPinPoint,routeWire} from '../dist/wire-routing.js';
import {normalizeWireWaypoints,withWireWaypoints,resetWireWaypoints,MAX_WIRE_WAYPOINTS,WIRE_LAYOUT_BOUNDS} from '../dist/wire-layout.js';

// Execute real interaction, history, endpoint and event-handler functions.
// Only DOM rendering, SVG screen-coordinate conversion, storage scheduling and
// unrelated runtime controls are replaced. This is not a browser hit-test.
const app=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8');
function section(start,end){
  const from=app.indexOf(start),to=app.indexOf(end,from);
  if(from<0||to<from)throw new Error(`Cannot load wire interaction fixture: ${start}`);
  return app.slice(from,to);
}
const functions=[
  section('function pinPoint(','function endpointName('),
  section('function history(','function updateHistoryButtons('),
  section('function supportsWireWaypoints(','function selectWire('),
  section('function releasePointer(',"window.addEventListener('pointerup',releasePointer)"),
  section("document.addEventListener('keydown',e=>{","document.addEventListener('keyup'"),
].join('\n');
const clone=value=>JSON.parse(JSON.stringify(value));
const endpoints=project=>project.wires.map(({id,from,to,color})=>({id,from,to,color}));
const projectFor=()=>({
  board:'pi4b',
  components:[
    {id:'resistor1',type:'resistor',x:700,y:200,props:{ohms:330}},
    {id:'led1',type:'led',x:900,y:360,props:{color:'#ff0000',vf:1.9}},
  ],
  wires:[
    {id:'wire_a',from:'pi:11',to:'resistor1:A',color:'#4b8bb7',waypoints:[{x:550,y:120},{x:650,y:120}]},
    {id:'wire_b',from:'resistor1:B',to:'led1:A',color:'#cf5a68',waypoints:[{x:840,y:330}]},
  ],
});

function event(values={}){
  return {button:0,isPrimary:true,pointerId:1,clientX:0,clientY:0,shiftKey:false,ctrlKey:false,metaKey:false,repeat:false,
    prevented:false,stopped:false,preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;},...values};
}

function fixture(project=projectFor()){
  const nodes=new Map(),handlers=new Map(),captures=new Set();
  const calls={render:0,inspector:0,historyButtons:0,saves:[],toasts:[],focus:[],deletedWires:[],deletedComponents:[]};
  let c;
  const makeNode=(layer,dataset={})=>({
    layer,dataset,open:false,
    focus(){c.document.activeElement=this;calls.focus.push({layer,dataset:{...dataset}});},
    matches(){return false;},
    closest(selector){
      if(selector==='[data-wire-handle]'&&dataset.wireHandle)return this;
      if(selector==='[data-wire]'&&dataset.wire)return this;
      return null;
    },
  });
  const handle=(id='wire_a',key='0')=>makeNode('wireHandleLayer',{wireHandle:id,bendKey:String(key)});
  const $=id=>{
    if(!nodes.has(id))nodes.set(id,{
      ...makeNode(id),
      contains:node=>node?.layer===id,
      setPointerCapture:pointerId=>captures.add(pointerId),
      hasPointerCapture:pointerId=>captures.has(pointerId),
      releasePointerCapture:pointerId=>captures.delete(pointerId),
      querySelector:selector=>{
        const bend=/data-wire-handle="([^"]+)".*data-bend-key="([^"]+)"/.exec(selector);
        if(bend){
          const wire=c.project.wires.find(w=>w.id===bend[1]);
          return wire&&c.wireBendHandles(wire,c.wireGeometry(wire)).some(h=>h.key===bend[2])?handle(bend[1],bend[2]):null;
        }
        const wire=/data-wire="([^"]+)"/.exec(selector);
        return wire&&c.project.wires.some(w=>w.id===wire[1])?makeNode('wireLayer',{wire:wire[1]}):null;
      },
    });
    return nodes.get(id);
  };
  c={
    benchView:'circuit', glassesState:{recording:false}, simpleView:false, isPiBoard, pinLayout, pressTimers:new Map(), bendDrag:null,
    COMPONENTS,normalizeBoardId,headerPinPoint,routeWire,
    normalizeWireWaypoints,withWireWaypoints,resetWireWaypoints,MAX_WIRE_WAYPOINTS,WIRE_LAYOUT_BOUNDS,
    project:clone(project),clone,$,CSS:{escape:value=>String(value)},
    document:{activeElement:null,addEventListener:(name,listener)=>handlers.set(name,listener)},
    wireRoutingCache:new Map(),wireRoutingKey:'',wireDrag:null,activeWireBend:null,
    undoStack:[],redoStack:[],selection:{type:'wire',id:'wire_a'},pendingEndpoint:null,wirePointer:null,
    dirty:false,saveTimer:null,drag:null,pressedPointers:new Map(),keyboardPressed:null,
    runtimeMode:'program',programState:'idle',runner:{running:false},
    svgPoint:e=>({x:e.clientX,y:e.clientY}),
    clearTimeout:()=>{},setTimeout:fn=>fn(),
    circuit:{setProject:()=>{}},configureRover:()=>{},resetRuntime:()=>{},
    renderCircuit:()=>{calls.render++;c.prepareWireRoutes();},
    renderInspector:()=>calls.inspector++,
    renderAll:()=>{c.renderCircuit();c.renderInspector();},
    scheduleSave:()=>calls.saves.push(clone(c.project)),
    updateHistoryButtons:()=>calls.historyButtons++,
    toast:message=>calls.toasts.push(message),
    removeWire:id=>calls.deletedWires.push(id),removeComponent:id=>calls.deletedComponents.push(id),
    press:()=>{},updateHeldButton:()=>{},finishCatalogDrag:()=>{},setTool:()=>{},run:()=>{},
  };
  vm.createContext(c);vm.runInContext(functions,c);
  c.prepareWireRoutes();
  const wire=id=>c.project.wires.find(w=>w.id===id);
  const start=(key='0',id='wire_a',pointerId=1)=>{
    const descriptor=c.wireBendHandles(wire(id),c.wireGeometry(wire(id))).find(h=>h.key===String(key));
    assert.ok(descriptor,`missing handle ${id}/${key}`);
    const target=handle(id,key),down=event({clientX:descriptor.x,clientY:descriptor.y,pointerId,target});
    c.startWireDrag(down,target);return {descriptor,target,down};
  };
  const key=(name,target=handle(),values={})=>{
    const e=event({key:name,target,...values});handlers.get('keydown')(e);return e;
  };
  return {c,calls,captures,nodes,handle,wire,start,key};
}

test('optimizing all manual wires changes only layout and one undo restores the whole layout',()=>{
  const f=fixture(),before=clone(f.c.project),identity=endpoints(before);
  f.c.optimizeWireLayout();
  assert.deepEqual(endpoints(f.c.project),identity);
  assert.ok(f.c.project.wires.every(w=>!Object.hasOwn(w,'waypoints')));
  assert.deepEqual(clone(f.c.project.components),before.components);
  assert.equal(f.c.undoStack.length,1);
  assert.equal(f.calls.saves.length,1);
  f.c.restoreHistory('undo');
  assert.deepEqual(clone(f.c.project),before);
  assert.equal(f.c.undoStack.length,0);
  assert.equal(f.c.redoStack.length,1);
  f.c.restoreHistory('redo');
  assert.ok(f.c.project.wires.every(w=>!Object.hasOwn(w,'waypoints')));
  const count=f.c.undoStack.length;
  f.c.optimizeWireLayout();
  assert.equal(f.c.undoStack.length,count,'recomputing automatic routes creates no fake edit');
});

test('restoring one wire to automatic routing leaves other manual wires independent',()=>{
  const f=fixture(),before=clone(f.c.project);
  f.c.restoreAutomaticWire('wire_a');
  assert.equal(Object.hasOwn(f.wire('wire_a'),'waypoints'),false);
  assert.deepEqual(clone(f.wire('wire_b')),before.wires[1]);
  assert.deepEqual(endpoints(f.c.project),endpoints(before));
  assert.equal(f.c.undoStack.length,1);
  f.c.restoreHistory('undo');
  assert.deepEqual(clone(f.c.project),before);
});

test('continuous pointer movement commits exactly one history entry and never moves electrical endpoints',()=>{
  const f=fixture(),before=clone(f.c.project),{descriptor}=f.start();
  assert.ok(f.captures.has(1));
  for(const [dx,dy] of [[10,5],[20,10],[35,15]])f.c.moveWireDrag(event({clientX:descriptor.x+dx,clientY:descriptor.y+dy}));
  assert.deepEqual(clone(f.wire('wire_a').waypoints[0]),{x:585,y:135});
  assert.equal(f.c.undoStack.length,0);
  assert.equal(f.calls.saves.length,0,'temporary drag positions are not scheduled for persistence');
  assert.deepEqual(endpoints(f.c.project),endpoints(before));
  f.c.releasePointer(event({type:'pointerup'}));
  assert.equal(f.c.wireDrag,null);
  assert.equal(f.captures.has(1),false);
  assert.equal(f.c.undoStack.length,1);
  assert.equal(f.calls.saves.length,1);
  f.c.restoreHistory('undo');
  assert.deepEqual(clone(f.c.project),before);
});

test('Escape, pointercancel and blur restore the original layout without committing the preview',()=>{
  for(const action of ['Escape','pointercancel','blur']){
    const f=fixture(),before=clone(f.c.project),{descriptor,target}=f.start();
    f.c.moveWireDrag(event({clientX:descriptor.x+30,clientY:descriptor.y+20}));
    assert.notDeepEqual(clone(f.c.project),before);
    if(action==='Escape')assert.equal(f.key('Escape',target).prevented,true);
    else f.c.releasePointer(event({type:action}));
    assert.equal(f.c.wireDrag,null);
    assert.deepEqual(clone(f.c.project),before,action);
    assert.equal(f.c.undoStack.length,0,action);
    assert.equal(f.captures.size,0,action);
    assert.ok(f.calls.saves.every(saved=>JSON.stringify(saved)===JSON.stringify(before)),`${action} must never persist an intermediate preview`);
  }
});

test('a different pointer cannot move, finish or cancel the active wire drag',()=>{
  const f=fixture(),before=clone(f.c.project),{descriptor}=f.start('0','wire_a',7);
  const wrong=event({pointerId:8,clientX:descriptor.x+35,clientY:descriptor.y+20});
  f.c.moveWireDrag(wrong);
  f.c.releasePointer(event({pointerId:8,type:'pointerup'}));
  f.c.releasePointer(event({pointerId:8,type:'pointercancel'}));
  assert.equal(wrong.prevented,false);
  assert.equal(f.c.wireDrag.pointerId,7);
  assert.deepEqual(clone(f.c.project),before);
  assert.equal(f.c.undoStack.length,0);
  assert.equal(f.calls.saves.length,0);
  f.c.releasePointer(event({pointerId:7,type:'pointercancel'}));
  assert.equal(f.c.wireDrag,null);
});

test('a second primary pointer cannot replace an active drag or lose its original undo snapshot',()=>{
  const f=fixture(),before=clone(f.c.project),{descriptor}=f.start('0','wire_a',7);
  f.c.moveWireDrag(event({pointerId:7,clientX:descriptor.x+20,clientY:descriptor.y+10}));
  const active=f.c.wireDrag,target=f.handle();
  // Different pointer types (for example mouse and pen) can both be primary.
  f.c.startWireDrag(event({pointerId:8,isPrimary:true,clientX:570,clientY:130}),target);
  assert.equal(f.c.wireDrag,active);
  assert.equal(f.c.wireDrag.pointerId,7);
  assert.deepEqual([...f.captures],[7]);
  f.key('Escape',target);
  assert.deepEqual(clone(f.c.project),before);
  assert.equal(f.c.undoStack.length,0);
});

test('arrow keys move a manual anchor by five pixels and Shift moves it by one',()=>{
  const f=fixture(),identity=endpoints(f.c.project);
  const cases=[['ArrowRight',false,{x:555,y:120}],['ArrowDown',false,{x:555,y:125}],
    ['ArrowLeft',true,{x:554,y:125}],['ArrowUp',true,{x:554,y:124}]];
  for(const [key,shiftKey,expected] of cases){
    assert.equal(f.key(key,f.handle(),{shiftKey}).prevented,true);
    assert.deepEqual(clone(f.wire('wire_a').waypoints[0]),expected);
  }
  assert.equal(f.c.undoStack.length,4);
  assert.deepEqual(endpoints(f.c.project),identity);
  f.c.restoreHistory('undo');
  assert.deepEqual(clone(f.wire('wire_a').waypoints[0]),{x:554,y:125});
});

test('Delete and Backspace on a handle remove only that anchor and never fall through to deleting the wire',()=>{
  for(const key of ['Delete','Backspace']){
    const f=fixture(),identity=endpoints(f.c.project),other=clone(f.wire('wire_b'));
    assert.equal(f.key(key).prevented,true);
    assert.deepEqual(clone(f.wire('wire_a').waypoints),[{x:650,y:120}]);
    assert.equal(f.c.project.wires.length,2);
    assert.deepEqual(endpoints(f.c.project),identity);
    assert.deepEqual(clone(f.wire('wire_b')),other);
    assert.deepEqual(f.calls.deletedWires,[]);
    f.key(key,f.handle());
    assert.equal(Object.hasOwn(f.wire('wire_a'),'waypoints'),false);
    const count=f.c.undoStack.length;
    const addition=f.c.wireBendHandles(f.wire('wire_a'),f.c.wireGeometry(f.wire('wire_a'))).find(h=>h.isNew);
    assert.ok(addition,'the remaining free wire segment needs an add-anchor handle');
    f.key(key,f.handle('wire_a',addition.key));
    assert.equal(f.c.undoStack.length,count,'the add-anchor handle is not a deletable wire');
    assert.deepEqual(f.calls.deletedWires,[]);
  }
});

test('keyboard edits during a pointer drag are consumed without mixing history transactions',()=>{
  const f=fixture(),before=clone(f.c.project),{descriptor,target}=f.start();
  f.c.moveWireDrag(event({clientX:descriptor.x+20,clientY:descriptor.y+10}));
  const preview=clone(f.c.project);
  for(const key of ['Delete','Backspace','Enter',' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown']){
    assert.equal(f.key(key,target).prevented,true);
    assert.deepEqual(clone(f.c.project),preview);
    assert.equal(f.c.undoStack.length,0);
    assert.equal(f.calls.saves.length,0);
  }
  f.key('Escape',target);
  assert.deepEqual(clone(f.c.project),before);
  assert.equal(f.c.undoStack.length,0);
});

test('geometry cache refreshes for component motion and manual edits, keeping the endpoint attached to its terminal',()=>{
  const f=fixture(),wire=f.wire('wire_a'),before=clone(wire);
  const first=f.c.wireGeometry(wire);
  assert.equal(f.c.wireGeometry(wire),first,'unchanged state reuses the route');
  f.c.project.components[0].x+=30;f.c.project.components[0].y+=40;
  const moved=f.c.wireGeometry(wire);
  assert.notEqual(moved,first);
  assert.notEqual(moved.path,first.path);
  assert.deepEqual(clone(moved.points.at(-1)),clone(f.c.endpointPoint(wire.to)));
  assert.deepEqual(clone(wire.waypoints),before.waypoints,'component movement does not translate absolute waypoints');
  f.c.setWireWaypoints(wire.id,[{x:570,y:100},{x:680,y:100}]);
  const edited=f.c.wireGeometry(f.wire('wire_a'));
  assert.notEqual(edited,moved);
  assert.notEqual(edited.path,moved.path);
  for(const anchor of f.wire('wire_a').waypoints)assert.ok(edited.points.some(p=>p.x===anchor.x&&p.y===anchor.y));
  assert.equal(f.wire('wire_a').from,before.from);
  assert.equal(f.wire('wire_a').to,before.to);
  assert.deepEqual(clone(edited.points[0]),headerPinPoint(11));
  assert.deepEqual(clone(edited.points.at(-1)),clone(f.c.endpointPoint(wire.to)));
});

test('a blocked drag target retains the last valid location and reports it without adding another history entry',()=>{
  const f=fixture(),before=clone(f.c.project),{descriptor}=f.start();
  f.c.moveWireDrag(event({clientX:descriptor.x+20,clientY:descriptor.y+10}));
  const valid=clone(f.wire('wire_a').waypoints);
  f.c.moveWireDrag(event({clientX:203,clientY:260}));
  assert.match(f.c.wireDrag.blocked,/排针区域/);
  assert.deepEqual(clone(f.wire('wire_a').waypoints),valid);
  assert.equal(f.c.undoStack.length,0);
  f.c.releasePointer(event({type:'pointerup'}));
  assert.equal(f.c.undoStack.length,1);
  assert.deepEqual(clone(f.wire('wire_a').waypoints),valid);
  assert.match(f.calls.toasts.at(-1),/已保留上一个可用位置/);
  assert.deepEqual(endpoints(f.c.project),endpoints(before));
});

test('a click without movement and ignored secondary-button starts do not create layout history',()=>{
  const f=fixture(),before=clone(f.c.project),target=f.handle();
  for(const values of [{button:2,isPrimary:true},{button:0,isPrimary:false}]){
    f.c.startWireDrag(event({...values,clientX:550,clientY:120}),target);
    assert.equal(f.c.wireDrag,null);
  }
  const {descriptor}=f.start();
  f.c.moveWireDrag(event({clientX:descriptor.x+1,clientY:descriptor.y+1}));
  f.c.releasePointer(event({type:'pointerup'}));
  assert.equal(f.c.undoStack.length,0);
  assert.deepEqual(clone(f.c.project),before);
});

test('dragging the add-anchor handle creates one ordered manual point and undo restores automatic routing',()=>{
  const project=projectFor();project.wires[0]=resetWireWaypoints(project.wires[0]);
  const f=fixture(project),before=clone(f.c.project),{descriptor}=f.start('new');
  f.c.moveWireDrag(event({clientX:descriptor.x+20,clientY:descriptor.y-10}));
  assert.equal(f.wire('wire_a').waypoints.length,1);
  assert.equal(f.c.undoStack.length,0);
  f.c.releasePointer(event({type:'pointerup'}));
  assert.equal(f.c.undoStack.length,1);
  assert.deepEqual(endpoints(f.c.project),endpoints(before));
  f.c.restoreHistory('undo');
  assert.equal(Object.hasOwn(f.wire('wire_a'),'waypoints'),false);
  assert.deepEqual(clone(f.c.project),before);
});
