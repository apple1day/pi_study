import test from 'node:test';
import assert from 'node:assert/strict';
import { PINS } from '../dist/simulator.js';
import { pinNumberingInfo, PIN_NUMBERING_SOURCES, boardConnectionRows, boardGuideMarkdown } from '../dist/board-learning.js';

test('physical positions 11 and 12 map to BCM code parameters 17 and 18',()=>{
  for (const [physical,bcm] of [[11,17],[12,18]]) {
    const info=pinNumberingInfo(physical);
    assert.equal(info.physical,physical);
    assert.equal(info.bcm,bcm);
    assert.equal(info.codeNumber,bcm);
    assert.equal(info.isGpio,true);
    assert.equal(info.codeExample,`LED(${bcm})`);
    assert.equal(info.inputExample,`DigitalInputDevice(${bcm})`);
    assert.match(info.explanation,/裸整数参数按 BCM/);
    assert.match(info.exampleNote,/不表示当前程序实际使用/);
  }
});

test('physical 17 is a power rail and never gets the misleading LED(17) example',()=>{
  const info=pinNumberingInfo(17);
  assert.equal(info.label,'3.3V');
  assert.equal(info.isGpio,false);
  assert.match(info.explanation,/物理针脚 17 是3\.3V 电源/);
  assert.match(info.codeLabel,/无代码 GPIO/);
  for (const field of ['bcm','codeNumber','codeExample','inputExample','rpiGpioBcmExample','rpiGpioBoardExample']) assert.equal(info[field],null,field);
  assert.doesNotMatch(JSON.stringify(info),/LED\(17\)|GPIO\.setup\(17/);
});

test('all supply and ground positions have no code GPIO, while BCM0 remains a valid number',()=>{
  for (const physical of [1,2,4,6,9,14,17,20,25,30,34,39]) {
    const info=pinNumberingInfo(physical);
    assert.equal(info.isGpio,false);
    assert.equal(info.codeNumber,null);
    assert.equal(info.codeExample,null);
  }
  const zero=pinNumberingInfo(27);
  assert.equal(zero.isGpio,true);
  assert.equal(zero.bcm,0);
  assert.equal(zero.codeNumber,0);
  assert.equal(zero.codeExample,'LED(0)');
  assert.equal(pinNumberingInfo(28).codeNumber,1);
});

test('object inputs are resolved from canonical PINS rather than forged BCM or power metadata',()=>{
  assert.deepEqual(pinNumberingInfo({physical:11,bcm:11,kind:'power3',label:'3.3V'}),pinNumberingInfo(11));
  assert.deepEqual(pinNumberingInfo({physical:17,bcm:17,kind:'gpio',label:'GPIO17'}),pinNumberingInfo(17));
  for (const pin of PINS) {
    const info=pinNumberingInfo(pin);
    assert.equal(info.physical,pin.physical);
    assert.equal(info.bcm,pin.bcm);
    assert.equal(info.label,pin.label);
    assert.equal(info.kind,pin.kind);
  }
});

test('invalid physical identifiers are rejected instead of coerced to another numbering system',()=>{
  for (const input of [undefined,null,false,true,'11','GPIO17',0,41,-1,1.5,NaN,Infinity,{},[],{physical:'11'},{physical:41}]) {
    assert.throws(()=>pinNumberingInfo(input),/物理针脚号必须是 1–40 的整数/);
  }
});

test('RPi.GPIO examples select their mode explicitly and identify the same physical pin',()=>{
  const info=pinNumberingInfo(11);
  assert.equal(info.rpiGpioBcmExample,'GPIO.setmode(GPIO.BCM)\nGPIO.setup(17, GPIO.OUT)');
  assert.equal(info.rpiGpioBoardExample,'GPIO.setmode(GPIO.BOARD)\nGPIO.setup(11, GPIO.OUT)');
});

test('numbering metadata is fresh and its citations resolve to immutable primary sources',()=>{
  const info=pinNumberingInfo(11);
  info.codeNumber=11; info.sourceIds.push('caller-only');
  assert.equal(pinNumberingInfo(11).codeNumber,17);
  assert.ok(!pinNumberingInfo(11).sourceIds.includes('caller-only'));
  assert.ok(Object.isFrozen(PIN_NUMBERING_SOURCES));
  for (const source of PIN_NUMBERING_SOURCES) {
    assert.ok(Object.isFrozen(source));
    assert.ok(pinNumberingInfo(11).sourceIds.includes(source.id));
    assert.match(source.url,/^https:\/\/(gpiozero\.readthedocs\.io|www\.raspberrypi\.com|sourceforge\.net)\//);
  }
});

test('connection rows keep both header endpoints without duplicating Pi-to-Pi wires',()=>{
  for (const board of ['pi4b','pi5']) {
    const rows=boardConnectionRows({board,components:[],wires:[
      {id:'gpio',from:'pi:11',to:'pi:12'},
      {id:'power',from:'pi:1',to:'pi:17'},
    ]});
    assert.equal(rows.length,2);
    const gpio=rows.find(row=>row.id==='gpio'),power=rows.find(row=>row.id==='power');
    assert.equal(gpio.codeNumber,17);
    assert.equal(gpio.codeExample,'LED(17)');
    assert.equal(gpio.numbering.physical,11);
    assert.equal(gpio.targetNumbering.physical,12);
    assert.equal(gpio.targetNumbering.codeNumber,18);
    assert.equal(power.codeNumber,null);
    assert.equal(power.targetNumbering.physical,17);
    assert.equal(power.targetNumbering.codeNumber,null);
  }
});

test('generated guides distinguish general examples, actual wires, power rails and RPi.GPIO modes',()=>{
  const project={board:'pi5',components:[],wires:[{id:'rail',from:'pi:1',to:'pi:17'}]};
  const guide=boardGuideMarkdown({project,code:'# PRIVATE_NUMBERING_TEST\n'});
  assert.match(guide,/\| 物理 11 \| BCM GPIO17 \|[^\n]*`LED\(17\)`/);
  assert.match(guide,/\| 物理 12 \| BCM GPIO18 \|[^\n]*`LED\(18\)`/);
  assert.match(guide,/\| 物理 17 \| 3\.3V 电源 \| 无代码 GPIO \| 不传给 gpiozero \|/);
  assert.match(guide,/不表示当前程序实际使用了这些 GPIO/);
  assert.match(guide,/GPIO\.setmode\(GPIO\.BCM\)/);
  assert.match(guide,/GPIO\.setmode\(GPIO\.BOARD\)/);
  assert.match(guide,/终点物理 17：无代码 GPIO/);
  assert.doesNotMatch(guide,/\| 11 \| GPIO17 \|/,'a numbering example is not an actual circuit row');
  assert.doesNotMatch(guide,/PRIVATE_NUMBERING_TEST/);
  for (const source of PIN_NUMBERING_SOURCES) assert.ok(guide.includes(source.url));
});
