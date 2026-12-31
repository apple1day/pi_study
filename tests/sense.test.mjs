import test from 'node:test';
import assert from 'node:assert/strict';
import { activateBoardPins, Circuit, COMPONENTS } from '../dist/simulator.js';
import { GLASSES_LESSONS, glassesProject } from '../dist/lessons.js';
import { PythonRunner } from '../dist/python.js';
import { Capture } from '../dist/capture.js';
import { boardConnectionRows, boardGuideMarkdown } from '../dist/board-learning.js';
import { boardDrawingSVG } from '../dist/board-drawing.js';

function lab(body, storage='usb') {
  const [lesson]=GLASSES_LESSONS;
  activateBoardPins(lesson.board);
  try {
    const p=storage==='sd' ? structuredClone(lesson.project) : glassesProject(storage);
    const c=new Circuit(p), capture=new Capture(c);
    const part=id=>p.components.find(x=>x.id===id);
    const state=id=>c.evaluate().components[id];
    const replace=(terminal,to)=>{
      const w=p.wires.find(w=>w.to===terminal || w.from===terminal);
      assert.ok(w,terminal);
      if(w.to===terminal) w.from=to; else w.to=to;
    };
    const lit=()=>{c.setPin(4,1);assert.ok(c.evaluate().captureLight);};
    body({p,c,capture,part,state,replace,lit,lesson});
  } finally { activateBoardPins('pi4b'); }
}

test('one camera lesson defaults to TF and offers independent TF and USB circuits',()=>{
  assert.deepEqual(GLASSES_LESSONS.map(l=>l.id),['glasses-photo']);
  const [lesson]=GLASSES_LESSONS;
  assert.deepEqual(lesson.project,glassesProject());
  assert.deepEqual(lesson.project,glassesProject('sd'));
  for (const [storage,type] of [['sd','sd_card'],['usb','usb_drive']]) {
    const p=glassesProject(storage);
    assert.equal(p.board,lesson.board);
    const media=p.components.filter(c=>['sd_card','usb_drive'].includes(c.type));
    assert.deepEqual(media.map(c=>c.type),[type]);
    assert.ok(p.wires.some(w=>w.from==='pi:2' && w.to==='button1:B'));
    assert.ok(p.wires.some(w=>w.from==='pi:4' && w.to==='r1:B'));
    assert.equal(p.components.find(c=>c.id==='r1').props.ohms,470);
    media[0].props.freeMb=0;
    assert.equal(glassesProject(storage).components.find(c=>c.type===type).props.freeMb,32768);
  }
});

test('hardware guide selects the matching standalone ESP-IDF project',()=>{
  const tf=boardGuideMarkdown({project:glassesProject('sd')});
  const usb=boardGuideMarkdown({project:glassesProject('usb')});
  assert.match(tf,/cd examples\/xiao_tf_camera\nidf.py set-target esp32s3/);
  assert.match(tf,/FAT32.*静音 MOV/);
  assert.match(tf,/不会格式化/);
  assert.doesNotMatch(tf,/xiao_usb_camera/);
  assert.match(usb,/cd examples\/xiao_usb_camera/);
  assert.doesNotMatch(usb,/xiao_tf_camera/);
});

test('Sense board, dedicated USB nets, protected power and current hardware export',()=>lab(({p,c,state})=>{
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

test('TF uses the four SPI signals including CS, no shared status LED',()=>lab(({p,c,state,replace})=>{
  assert.equal(state('sd1').mounted,true);
  assert.equal(state('sd1').voltage,3.3);
  c.setPin(7,1);
  assert.equal(state('sd1').mounted,false);
  c.reset();
  replace('sd1:CS','pi:1');
  assert.equal(state('sd1').stage,'SD_BUS');
  assert.ok(!p.components.some(x=>x.type==='usb_power'));
},'sd'));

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
  ['ordinary GPIO',({replace})=>replace('usb1:DP','pi:1')],
  ['swapped DP/DN',({replace})=>{replace('usb1:DP','pi:17');replace('usb1:DN','pi:18');}],
  ['shorted pair',({p})=>p.wires.push({from:'usb1:DP',to:'usb1:DN'})],
  ['extra GPIO on D+',({p})=>p.wires.push({from:'usb1:DP',to:'pi:1'})],
]) test('USB: no mount with '+name,()=>lab(x=>{
  mutate(x);
  assert.equal(x.state('usb1').mounted,false);
  assert.throws(()=>x.capture.start());
}));

for(const [flag,code] of Object.entries({
  host:'USB_HOST',present:'USB_REMOVED',enumerated:'USB_ENUM',msc:'USB_MSC',fat:'USB_FAT',writable:'USB_READONLY'
}))test('USB: '+code+' invalidates an active write',()=>lab(({lit,part,state,capture})=>{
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

// Exercise the actual lesson code, circuit solver and capture callbacks together.
function runKey({lesson,c,capture,part}) {
  const logs=[];
  const r=new PythonRunner({
    configurePin:(...args)=>c.configurePin(...args),setPin:(...args)=>c.setPin(...args),readPin:n=>c.readPin(n),
    glassesPhoto:()=>capture.photo(),glassesRecordStart:()=>capture.start(),
    glassesRecordStop:()=>capture.stop(),glassesState:()=>capture.state(),log:s=>logs.push(s),
    onStop:()=>{capture.abort();c.reset();},
  });
  // Do not let CPU contention move simulated input edges between samples.
  r.maxMillisPerTick=Infinity;
  function hold(pressed,ms){
    part('button1').props.pressed=pressed;
    for(let i=0;i<ms;i+=10){capture.tick(0.01);r.tick(0.01);assert.ifError(r.lastError);}
  }
  r.start(lesson.code);
  hold(false,60);
  return {hold,logs,r};
}

for(const storage of ['sd','usb']) {
  test(storage+': a 120 ms click shoots on release, a 2 s hold records, the next click saves once',()=>lab(x=>{
    const {capture,state}=x;
    const {hold,logs,r}=runKey(x);
    const media=storage==='sd'?'sd1':'usb1';
    const before=state(media).freeMb;
    hold(true,120);
    assert.equal(capture.photos,0);
    hold(false,60);
    assert.equal(capture.photos,1);
    assert.ok(state('led1').on);
    assert.ok(state(media).freeMb<before);
    hold(false,200);
    assert.equal(state('led1').on,false);

    // The first 10 ms tick samples the press. Wait exactly 2 s from that edge.
    hold(true,10);
    hold(true,1990);
    assert.equal(capture.recording,false);
    hold(true,10);
    assert.ok(capture.recording && state('led1').on);
    const left=state(media).freeMb;
    hold(true,800);
    hold(false,300);
    assert.ok(state(media).freeMb<left);
    assert.equal(capture.photos,1);
    assert.ok(capture.recording && state('led1').on);
    assert.equal(logs.filter(s=>s.includes('开始录像')).length,1);
    hold(true,120);
    hold(false,100);
    assert.equal(capture.recording,false);
    assert.equal(state('led1').on,false);
    assert.equal(capture.photos,1);
    assert.equal(logs.filter(s=>s.includes('保存录像')).length,1);
    hold(true,2100);
    assert.equal(capture.recording,true);
    r.stop();
    assert.equal(capture.recording,false);
    assert.equal(state('led1').on,false);
    assert.equal(logs.filter(s=>s.includes('保存录像')).length,1);
  },storage));
}

test('contact bounce on both edges is ignored, without blocking subsequent clicks',()=>lab(x=>{
  const {hold}=runKey(x);
  hold(true,20);hold(false,80);
  assert.equal(x.capture.photos,0);
  hold(true,20);hold(false,10);hold(true,120);
  hold(false,20);hold(true,10);
  assert.equal(x.capture.photos,0);
  hold(false,60);
  assert.equal(x.capture.photos,1);
  hold(true,80);hold(false,60);
  assert.equal(x.capture.photos,2,'a click during the photo LED pulse must be accepted');
  hold(false,220);
  assert.equal(x.state('led1').on,false);
},'sd'));

test('1990 ms plus release debounce stays a photo, exactly 2000 ms counts as a hold',()=>lab(x=>{
  const {hold,logs}=runKey(x);
  hold(true,1990);hold(false,100);
  assert.equal(x.capture.photos,1);
  assert.equal(x.capture.recording,false);
  hold(true,2000);hold(false,100);
  assert.equal(x.capture.recording,true);
  hold(true,20);hold(false,60);
  assert.equal(x.capture.recording,true,'contact noise must not stop recording');
  hold(true,2200);hold(false,100);
  assert.equal(x.capture.recording,false,'a held stop cannot restart recording');
  assert.equal(x.capture.photos,1);
  assert.equal(logs.filter(s=>s.includes('保存录像')).length,1);
},'sd'));
