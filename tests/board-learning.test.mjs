import test from 'node:test';
import assert from 'node:assert/strict';
import { boardConnectionRows, boardGuideMarkdown } from '../dist/board-learning.js';

const clone=value=>JSON.parse(JSON.stringify(value));
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
const projectFor=board=>({
  board,
  components:[
    {id:'servo1',type:'servo',x:850,y:160,props:{}},
    {id:'supply1',type:'supply_5v',x:650,y:110,props:{voltage:5}},
    {id:'r1',type:'resistor',x:650,y:350,props:{ohms:330}},
    {id:'led1',type:'led',x:850,y:350,props:{color:'#ff5968',vf:1.9}},
  ],
  wires:[
    {id:'signal',from:'pi:12',to:'servo1:SIG',color:'#5aadd7'},
    {id:'servo_power',from:'supply1:P',to:'servo1:VCC',color:'#dc6d70'},
    {id:'servo_ground',from:'servo1:GND',to:'supply1:N',color:'#64778a'},
    {id:'common',from:'supply1:N',to:'pi:6',color:'#64778a'},
    {id:'led_signal',from:'pi:11',to:'r1:A',color:'#5aadd7'},
    {id:'led_series',from:'r1:B',to:'led1:A',color:'#dc6d70'},
    {id:'led_ground',from:'led1:K',to:'pi:9',color:'#64778a'},
  ],
});

test('both boards describe the same real 40-pin endpoints while their pin-function notes remain board-specific',()=>{
  const pi4=boardConnectionRows(projectFor('pi4b')),pi5=boardConnectionRows(projectFor('pi5'));
  const wiring=rows=>rows.map(({id,endpoint,to,physical,num,kind})=>({id,endpoint,to,physical,num,kind}));
  assert.deepEqual(wiring(pi4),wiring(pi5));
  assert.deepEqual(pi5.map(row=>row.physical),[6,9,11,12]);
  assert.equal(pi5.find(row=>row.physical===12).num,18);
  assert.match(pi4.find(row=>row.physical===12).functions.join(' / '),/PWM0 通道 0/);
  assert.match(pi5.find(row=>row.physical===12).functions.join(' / '),/PWM0 通道 2/);
});

test('connection rows contain only direct Pi wires and change immediately when a wire is removed or retargeted',()=>{
  const project=projectFor('pi5');
  const rows=boardConnectionRows(project);
  assert.deepEqual(rows.map(row=>row.id),['common','led_ground','led_signal','signal']);
  assert.ok(!rows.some(row=>['servo_power','servo_ground','led_series'].includes(row.id)),'component-to-component and inferred paths are not reported as direct Pi wires');
  assert.equal(rows.find(row=>row.id==='led_signal').to,'r1:A','the actual resistor endpoint is retained instead of pretending the LED is directly wired');
  project.wires=project.wires.filter(wire=>wire.id!=='signal');
  assert.equal(boardConnectionRows(project).length,3);
  assert.ok(!boardConnectionRows(project).some(row=>row.physical===12));
  project.wires.push({id:'new_signal',from:'pi:35',to:'servo1:SIG'});
  const moved=boardConnectionRows(project).find(row=>row.id==='new_signal');
  assert.equal(moved.physical,35);assert.equal(moved.num,19);assert.equal(moved.to,'servo1:SIG');
});

test('reversing a wire does not reverse or lose the Pi-side teaching identity',()=>{
  const forward=projectFor('pi5'),backward=clone(forward);
  backward.wires=backward.wires.map(wire=>({...wire,from:wire.to,to:wire.from}));
  assert.deepEqual(boardConnectionRows(forward),boardConnectionRows(backward));
});

test('Pi-to-Pi wires are recorded once with both actual endpoint labels and empty projects have no invented recommendations',()=>{
  const rows=boardConnectionRows({board:'pi5',components:[],wires:[{id:'rail',from:'pi:1',to:'pi:17'}]});
  assert.equal(rows.length,1);assert.equal(rows[0].endpoint,'pi:1');assert.equal(rows[0].to,'pi:17');
  assert.equal(rows[0].physical,1);assert.match(rows[0].target,/3\.3V.*物理 17/);
  assert.deepEqual(boardConnectionRows({board:'pi5',components:[],wires:[]}),[]);
  assert.deepEqual(boardConnectionRows(),[]);
  assert.match(boardGuideMarkdown({project:{board:'pi5',components:[],wires:[]}}),/当前没有直接连接排针的导线/);
});

test('board selection is validated consistently for connection tables and generated Markdown',()=>{
  for(const board of [null,'pi5b','unknown',false,{},['pi5']]){
    assert.throws(()=>boardConnectionRows({board,components:[],wires:[]}),/主板版本/);
    assert.throws(()=>boardGuideMarkdown({project:{board,components:[],wires:[]}}),/主板版本/);
  }
  assert.match(boardGuideMarkdown(),/^# Raspberry Pi 4B/);
});

test('Markdown is bound to the current board and current direct wires, with no source-code or secret-string export',()=>{
  const project=projectFor('pi5'),code='from gpiozero import Servo\n# PRIVATE_SOURCE_MARKER\nsecret = "DO_NOT_COPY_THIS_STRING"\n';
  const guide=boardGuideMarkdown({project,code,lessonTitle:'机械夹爪 | 自定义\n第二行'});
  assert.match(guide,/^# Raspberry Pi 5 · 实机操作说明/);
  assert.match(guide,/GPIO 控制器：RP1 I\/O 控制器/);
  assert.match(guide,/当前课程：机械夹爪 \\\| 自定义 第二行/);
  assert.match(guide,/\| 12 \| GPIO18 \| 舵机[^\n]*servo1:SIG/);
  assert.match(guide,/\| 11 \| GPIO17 \| 电阻[^\n]*r1:A/);
  assert.doesNotMatch(guide,/servo_power|servo1:VCC/,'independent power connection is not fabricated as a direct header connection');
  assert.doesNotMatch(guide,/PRIVATE_SOURCE_MARKER|DO_NOT_COPY_THIS_STRING/);
  assert.match(guide,/下载 .py/);
  project.wires=project.wires.filter(wire=>wire.id!=='signal');
  assert.doesNotMatch(boardGuideMarkdown({project,code}),/\| 12 \| GPIO18 \|/);
});

test('Markdown source guidance distinguishes GPIO Zero, unsupported Pi 5 RPi.GPIO, I2C and simulator-only imports',()=>{
  const code='import RPi.GPIO as GPIO\nfrom gpiozero import Servo\nfrom smbus2 import SMBus\nfrom pi_lab import arena\n';
  const guide=boardGuideMarkdown({project:projectFor('pi5'),code});
  const currentCodeNotes=guide.split('## 当前源码的实机迁移提示')[1].split('## 实机操作')[0];
  assert.match(currentCodeNotes,/检测到 RPi.GPIO 导入/);
  assert.match(currentCodeNotes,/原 RPi.GPIO 不直接支持 Pi 5/);
  assert.match(currentCodeNotes,/GPIOZERO_PIN_FACTORY=lgpio 只影响 gpiozero，不能转换这段代码/);
  assert.match(currentCodeNotes,/检测到 gpiozero 导入/);
  assert.match(currentCodeNotes,/检测到 smbus2 导入/);
  assert.match(currentCodeNotes,/检测到模拟器专用 pi_lab/);
  assert.match(currentCodeNotes,/不分析动态导入或证明整段源码可在实机运行/);
  const noImports=boardGuideMarkdown({project:projectFor('pi5'),code:'# import RPi.GPIO\ntext = "from pi_lab import arena"\n'}).split('## 当前源码的实机迁移提示')[1].split('## 实机操作')[0];
  assert.doesNotMatch(noImports,/### 检测到/);
});

test('generated board information never mutates or caches the supplied project and code',()=>{
  const project=freeze(projectFor('pi5')),before=clone(project),code='from gpiozero import LED\nled = LED(17)\n';
  const rows=boardConnectionRows(project);const guide=boardGuideMarkdown({project,code,lessonTitle:'冻结项目'});
  rows[0].functions.push('caller-only annotation');
  assert.deepEqual(project,before);
  assert.ok(!boardConnectionRows(project)[0].functions.includes('caller-only annotation'));
  assert.equal(boardGuideMarkdown({project,code,lessonTitle:'冻结项目'}),guide);
});
