import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateCameraDrafts, cameraWires, switchCameraMedia, cameraMode, wiringImage } from '../dist/camera-lesson.js';
import { cameraJournal, Capture } from '../dist/capture.js';
import { glassesProject } from '../dist/lessons.js';
import { Circuit, activateBoardPins } from '../dist/simulator.js';

const find=(p,id)=>p.components.find(c=>c.id===id);
const source=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');

test('both camera lesson IDs migrate once without overwriting prior archives or a new draft',()=>{
  const old={current:'glasses-video',drafts:{blink:1,'glasses-photo':2,'glasses-video':3},
    completed:['blink','glasses-photo','glasses-video'],legacyGlasses:{'glasses-photo':4}};
  migrateCameraDrafts(old);
  assert.equal(old.current,'glasses-photo');
  assert.deepEqual(old.completed,['blink','glasses-photo']);
  assert.deepEqual(old.drafts,{blink:1});
  assert.deepEqual(old.legacyGlasses,{'glasses-photo':4,'glasses-photo-2':2,'glasses-video':3});
  old.drafts['glasses-photo']=5;
  migrateCameraDrafts(old);
  assert.equal(old.drafts['glasses-photo'],5);
});

test('switching storage replaces just its branch and maintains two independent capacities',()=>{
  const p=glassesProject();
  find(p,'lipo1').props.level=63;
  find(p,'sd1').props.freeMb=87;
  find(p,'r1').props.ohms=680;
  p.wires[0].bend=13;
  p.wires[1].id='g12';
  const usb=switchCameraMedia(p,'usb');
  assert.equal(cameraMode(usb),'usb');
  assert.equal(find(usb,'usb1').props.freeMb,32768);
  assert.equal(find(usb,'sd1'),undefined);
  assert.equal(usb.wires.length,17);
  assert.equal(new Set(usb.wires.map(w=>w.id)).size,17);
  assert.equal(usb.wires[0].bend,13);
  find(usb,'usb1').props.freeMb=30;
  const sd=switchCameraMedia(usb,'sd');
  assert.equal(cameraMode(sd),'sd');
  assert.equal(find(sd,'sd1').props.freeMb,87);
  assert.equal(find(sd,'r1').props.ohms,680);
  assert.equal(find(sd,'lipo1').props.level,63);
  assert.equal(find(switchCameraMedia(sd,'usb'),'usb1').props.freeMb,30);
  sd.components=sd.components.filter(c=>c.id!=='lipo1');
  assert.throws(()=>switchCameraMedia(sd,'usb'),/lipo1/);
});

test('both wiring guides correspond to the 17 actual connections and detect a missing wire',()=>{
  for (const storage of ['sd','usb']) {
    const p=glassesProject(storage);
    const guide=source(wiringImage(storage).split('?')[0]);
    assert.match(guide,/D1 .*GPIO2/);
    assert.match(guide,/D3 .*GPIO4/);
    assert.match(guide,/470/);
    const first=p.wires[0];
    [first.from,first.to]=[first.to,first.from];
    const rows=cameraWires(p,storage);
    assert.equal(rows.length,17);
    assert.ok(rows.every(row=>row.id));
    p.wires.pop();
    assert.equal(cameraWires(p,storage).filter(row=>!row.id).length,1);
  }
  const frame=source('camera-frame.svg');
  for (const id of ['pi','fpc','sd1','boost1','usb1','cam1','lipo1','r1','led1','button1'])
    assert.ok(frame.includes('data-part="'+id+'"'));
});

test('only completed files enter the saved journal, which survives media swaps and reloads',()=>{
  activateBoardPins('xiao_s3');
  try {
    const sd=glassesProject(), c=new Circuit(sd), capture=new Capture(c);
    const light=()=>{c.configurePin(4,'out');c.setPin(4,1);};
    light();capture.photo();
    capture.start();capture.tick(.12);capture.abort();
    assert.deepEqual(sd.cameraLog.files.map(f=>f.name),['IMG_0001.JPG']);
    const usb=switchCameraMedia(sd,'usb');
    c.setProject(usb);light();
    capture.start();capture.tick(1.25);
    assert.deepEqual(capture.stop(),{seconds:1.25,name:'VID_0001.AVI'});
    const restored=cameraJournal(JSON.parse(JSON.stringify(usb.cameraLog)));
    assert.deepEqual(restored.files,[
      {name:'VID_0001.AVI',storage:'usb',seconds:1.25},
      {name:'IMG_0001.JPG',storage:'sd',seconds:0}
    ]);
    light();
    for(let i=0;i<23;i++)capture.photo();
    assert.equal(usb.cameraLog.files.length,20);
    assert.equal(usb.cameraLog.files[0].name,'IMG_0024.JPG');
    capture.start();capture.tick(.1);find(usb,'usb1').props.present=false;
    assert.throws(()=>capture.stop(),/中断/);
    assert.equal(usb.cameraLog.videos,1);
    assert.equal(usb.cameraLog.files[0].name,'IMG_0024.JPG');
  } finally {activateBoardPins('pi4b');}
});

test('imported file history accepts only supported media, counters and generated names',()=>{
  assert.deepEqual(cameraJournal({photos:-1,videos:NaN,spare:-10,
    files:[{name:'<script>',storage:'usb',seconds:5},null]}),cameraJournal());
});
