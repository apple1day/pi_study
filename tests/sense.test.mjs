import test from 'node:test';
import assert from 'node:assert/strict';
import { activateBoardPins, Circuit, COMPONENTS } from '../dist/simulator.js';
import { GLASSES_LESSONS } from '../dist/lessons.js';
import { PythonRunner } from '../dist/python.js';
import { Capture } from '../dist/capture.js';
import { boardConnectionRows, boardGuideMarkdown } from '../dist/board-learning.js';
import { boardDrawingSVG } from '../dist/board-drawing.js';

function lab(body, index=1) {
  const lesson=GLASSES_LESSONS[index];
  activateBoardPins(lesson.board);
  try {
    const p=structuredClone(lesson.project);
    const c=new Circuit(p), capture=new Capture(c);
    const part=id=>p.components.find(x=>x.id===id);
    const state=id=>c.evaluate().components[id];
    const replace=(terminal,to)=>{
      const w=p.wires.find(w=>w.to===terminal || w.from===terminal);
      assert.ok(w,terminal);
      if(w.to===terminal) w.from=to; else w.to=to;
    };
    const lit=()=>{c.setPin(2,1);assert.ok(c.evaluate().captureLight);};
    body({p,c,capture,part,state,replace,lit,lesson});
  } finally { activateBoardPins('pi4b'); }
}

test('25: Sense board, dedicated USB nets, protected power and current hardware export',()=>lab(({p,c,state})=>{
  assert.match(boardDrawingSVG(p.board),/XIAO ESP32-S3 Sense/);
  assert.equal(c.evaluate().fault,false);
  assert.equal(state('cam1').ready,true);
  assert.equal(state('usb1').voltage,5);
  assert.equal(state('usb1').mounted,true);
  assert.equal(c.evaluate().pins[14].voltage,null);
  assert.equal(boardConnectionRows(p).find(row=>row.to==='usb1:DP').label,'D+ / IO20');
  assert.match(boardGuideMarkdown({project:p}),/D− \/ IO19/);
  const drive=p.components.find(x=>x.type==='usb_drive');
  drive.props={...COMPONENTS.usb_drive.defaults};
  assert.equal(state('usb1').stage,'USB_HOST','wires alone do not mount');
}));

test('24: TF uses the four SPI signals including CS, no shared status LED',()=>lab(({p,c,state,replace})=>{
  assert.equal(state('sd1').mounted,true);
  assert.equal(state('sd1').voltage,3.3);
  c.setPin(7,1);
  assert.equal(state('sd1').mounted,false);
  c.reset();
  replace('sd1:CS','pi:4');
  assert.equal(state('sd1').stage,'SD_BUS');
  assert.ok(!p.components.some(x=>x.type==='usb_power'));
},0));

for (const [name,mutate] of [
  ['3V3',({replace})=>replace('usb1:VCC','pi:12')],
  ['raw LiPo',({replace})=>replace('usb1:VCC','lipo1:P')],
  ['missing ground',({replace})=>replace('usb1:GND','pi:7')],
  ['disabled boost',({part})=>part('boost1').props.enabled=false],
  ['unprotected port',({part})=>part('boost1').props.protected=false],
  ['overcurrent',({part})=>part('boost1').props.overcurrent=true],
  ['non-isolated VBUS',({part})=>part('boost1').props.isolated=false],
  ['backfeed',({p})=>p.wires.push({from:'boost1:OUT',to:'pi:14'})],
  ['empty battery',({part})=>part('lipo1').props.level=0],
  ['missing battery protection',({part})=>part('lipo1').props.protected=false],
  ['swapped polarity',({replace})=>{replace('lipo1:P','pi:16');replace('lipo1:N','pi:15');}],
  ['ordinary GPIO',({replace})=>replace('usb1:DP','pi:4')],
  ['swapped DP/DN',({replace})=>{replace('usb1:DP','pi:17');replace('usb1:DN','pi:18');}],
  ['shorted pair',({p})=>p.wires.push({from:'usb1:DP',to:'usb1:DN'})],
  ['extra GPIO on D+',({p})=>p.wires.push({from:'usb1:DP',to:'pi:4'})],
]) test('25: no mount with '+name,()=>lab(x=>{
  mutate(x);
  assert.equal(x.state('usb1').mounted,false);
  assert.throws(()=>x.capture.start());
}));

for(const [flag,code] of Object.entries({
  host:'USB_HOST',present:'USB_REMOVED',enumerated:'USB_ENUM',msc:'USB_MSC',fat:'USB_FAT',writable:'USB_READONLY'
}))test('25: '+code+' invalidates an active write',()=>lab(({lit,part,state,capture})=>{
  lit();
  capture.start();
  capture.tick(1);
  const left=state('usb1').freeMb;
  assert.ok(left<32768);
  part('usb1').props[flag]=false;
  assert.equal(state('usb1').stage,code);
  assert.throws(()=>capture.tick(0.05),/录像中断/);
  assert.equal(capture.recording,false);
  assert.equal(state('usb1').freeMb,left);
  assert.equal(state('led1').on,false);
  assert.throws(()=>capture.stop(),/没有在录像/);
}));

test('camera requires Sense power, SCCB and DVP',()=>{
  for(const net of ['VCC','SCCB','DVP','GND'])lab(({replace,state})=>{
    replace('cam1:'+net,net==='VCC'?'lipo1:P':'pi:3');
    assert.equal(state('cam1').ready,false);
  });
});

test('no dark capture, no phantom photos or successful clips after full volume',()=>lab(({p,lit,capture,part,state})=>{
  assert.throws(()=>capture.photo(),/LED/);
  lit();
  part('usb1').props.freeMb=0;
  assert.throws(()=>capture.photo(),/空间/);
  assert.equal(capture.photos,0);
  assert.throws(()=>capture.start(),/空间/);
  part('usb1').props.freeMb=1;
  capture.start();
  capture.tick(1);
  assert.throws(()=>capture.tick(1),/空间/);
  assert.equal(capture.recording,false);
  assert.ok(state('usb1').freeMb>=0);
  part('usb1').props.freeMb=10;
  lit();
  capture.start();
  p.wires=p.wires.filter(w=>w.to!=='led1:A');
  assert.throws(()=>capture.stop(),/LED/);
  assert.equal(capture.recording,false);
}));

test('power loss aborts the active recording even on the final tick',()=>lab(({lit,capture,part})=>{
  lit();
  capture.start();
  capture.tick(0.2);
  part('boost1').props.overcurrent=true;
  assert.throws(()=>capture.stop(),/录像中断/);
  assert.equal(capture.recording,false);
}));

for(const index of [0,1])test('lesson '+(24+index)+': run the actual Python button and LED loop',()=>lab(({lesson,c,capture,part,state})=>{
  const logs=[];
  const r=new PythonRunner({
    configurePin:(...args)=>c.configurePin(...args),setPin:(...args)=>c.setPin(...args),readPin:n=>c.readPin(n),
    glassesPhoto:()=>capture.photo(),glassesRecordStart:()=>capture.start(),
    glassesRecordStop:()=>capture.stop(),glassesState:()=>capture.state(),log:s=>logs.push(s),
    onStop:()=>{capture.abort();c.reset();},
  });
  function hold(pressed,ticks){
    part('button1').props.pressed=pressed;
    for(let i=0;i<ticks;i++){capture.tick(0.02);r.tick(0.02);assert.ifError(r.lastError);}
  }
  r.start(lesson.code);
  hold(false,3);hold(true,5);hold(false,20);
  assert.equal(capture.photos,1);
  assert.equal(state('led1').on,false);
  if(index===1){
    hold(true,115);hold(false,10);
    assert.equal(capture.photos,1);
    assert.ok(capture.recording && state('led1').on);
    hold(true,4);hold(false,10);
    assert.equal(capture.recording,false);
    assert.equal(state('led1').on,false);
    assert.equal(capture.photos,1);
    assert.equal(logs.filter(x=>x.includes('保存录像')).length,1);
    hold(true,115);
    r.stop();
    assert.equal(capture.recording,false);
    assert.equal(state('led1').on,false);
    assert.equal(logs.filter(x=>x.includes('保存录像')).length,1);
  }
},index));
