import test from 'node:test';
import assert from 'node:assert/strict';
import { NAVIGATION_COMPONENTS, navigationWiringModel, navigationWiringSVG } from '../dist/navigation-sensors.js';
import { ROVER_LESSONS } from '../dist/rover-lessons.js';

function project(board = 'pi4b') {
  const p = structuredClone(ROVER_LESSONS[2].project);
  p.board = board; p.rover.scenario = 'navigation'; p.rover.navigation = {useImu:true};
  p.components.push(
    {id:'encoder_left',type:'wheel_encoder',props:{}},
    {id:'encoder_right',type:'wheel_encoder',props:{}},
    {id:'imu1',type:'imu_gyro',props:{}},
  );
  for (const [id, pins] of [['encoder_left',{VCC:1,GND:6,A:29,B:31}],['encoder_right',{VCC:1,GND:6,A:36,B:37}],['imu1',{VCC:1,GND:6,SDA:3,SCL:5}]]) {
    for (const [pin,physical] of Object.entries(pins)) p.wires.push({id:`${id}_${pin}`,from:`pi:${physical}`,to:`${id}:${pin}`});
  }
  return p;
}
const row = (model,id) => model.rows.find(r=>r.id===id);

test('new component contracts expose only 3.3V quadrature and relative-rate gyro terminals', () => {
  assert.deepEqual(NAVIGATION_COMPONENTS.wheel_encoder.terminals.map(t=>t.id), ['VCC','GND','A','B']);
  assert.deepEqual(NAVIGATION_COMPONENTS.imu_gyro.terminals.map(t=>t.id), ['VCC','GND','SDA','SCL']);
  assert.match(NAVIGATION_COMPONENTS.imu_gyro.description, /不提供真实位置或绝对航向/);
});

test('12 valid actual-wire sensor connections work on Pi 4B and Pi 5', () => {
  for (const board of ['pi4b','pi5']) {
    const p = project(board), before = structuredClone(p), m = navigationWiringModel(p);
    assert.deepEqual(p,before);
    assert.equal(m.active,true); assert.equal(m.validEncoders,true); assert.equal(m.validImu,true);
    assert.deepEqual(m.errors,[]); assert.equal(m.summary.total,12); assert.equal(m.summary.connected,12);
    assert.deepEqual(m.groups.map(g=>[g.id,g.count,g.connected]), [['encoder',8,8],['imu',4,4]]);
    assert.equal(row(m,'encoder_left_a').fromLabel,'GPIO5 · 物理 29');
    assert.equal(row(m,'encoder_right_b').fromLabel,'GPIO26 · 物理 37');
    assert.deepEqual(row(m,'encoder_left_a').wireIds,['encoder_left_A']);
    assert.match(m.boardName,board==='pi5'?/Pi 5/:/Pi 4B/);
  }
});

test('every missing encoder power, ground, or phase wire makes its side unavailable', () => {
  for (const side of ['left','right']) for (const pin of ['VCC','GND','A','B']) {
    const p = project(); p.wires = p.wires.filter(w=>w.id!==`encoder_${side}_${pin}`);
    const m = navigationWiringModel(p);
    assert.equal(m.validEncoders,false, `${side} ${pin}`);
    assert.equal(side==='left'?m.validLeft:m.validRight,false);
    assert.equal(side==='left'?m.validRight:m.validLeft,true);
    assert.equal(m.validImu,true); assert.ok(m.encoderErrors.length>0);
  }
});

test('IMU missing lines or swapped SDA/SCL do not corrupt the independent encoder contract', () => {
  for (const pin of ['VCC','GND','SDA','SCL']) {
    const p=project();p.wires=p.wires.filter(w=>w.id!==`imu1_${pin}`);
    const m=navigationWiringModel(p);assert.equal(m.validEncoders,true);assert.equal(m.validImu,false);assert.ok(m.imuErrors.length>0);
  }
  const p=project();p.wires.find(w=>w.id==='imu1_SDA').from='pi:5';p.wires.find(w=>w.id==='imu1_SCL').from='pi:3';
  const m=navigationWiringModel(p);assert.equal(m.validImu,false);assert.equal(m.validEncoders,true);
  assert.equal(row(m,'imu_sda').status,'changed');
});

test('swapped or crossed A/B phases fail safe even when a valid path still exists', () => {
  let p=project();p.wires.find(w=>w.id==='encoder_left_A').from='pi:31';p.wires.find(w=>w.id==='encoder_left_B').from='pi:29';
  assert.equal(navigationWiringModel(p).validEncoders,false);
  p=project();p.wires.push({id:'phase_short',from:'encoder_left:A',to:'encoder_left:B'});
  let m=navigationWiringModel(p);assert.equal(m.validLeft,false);assert.equal(row(m,'encoder_left_a').connected,false);assert.equal(row(m,'encoder_left_a').status,'changed');
  assert.ok(row(m,'encoder_left_a').wireIds.includes('encoder_left_A'));
  p=project();p.wires.push({id:'cross_side',from:'encoder_left:A',to:'encoder_right:A'});
  m=navigationWiringModel(p);assert.equal(m.validLeft,false);assert.equal(m.validRight,false);
});

test('additional GPIO, power rail and H-bridge output shorts are rejected', () => {
  for (const endpoint of ['pi:1','pi:2','pi:6','pi:11','driver1:AO1','driver1:VM','motor_left:M1','battery1:P']) {
    const p=project();p.wires.push({id:'unexpected',from:'encoder_left:A',to:endpoint});
    const m=navigationWiringModel(p);assert.equal(m.validEncoders,false,endpoint);assert.equal(row(m,'encoder_left_a').connected,false,endpoint);
    assert.match(row(m,'encoder_left_a').note,/冲突/);
  }
});

test('5V sensor supply or conflicting 3.3V and 5V rails is not labelled connected', () => {
  let p=project();p.wires.find(w=>w.id==='encoder_left_VCC').from='pi:2';
  let m=navigationWiringModel(p);assert.equal(m.validEncoders,false);assert.equal(row(m,'encoder_left_power').connected,false);
  p=project();p.wires.push({id:'rail_short',from:'pi:1',to:'pi:4'});
  m=navigationWiringModel(p);assert.equal(m.validEncoders,false);assert.equal(m.validImu,false);
  assert.equal(row(m,'imu_power').connected,false);assert.match(row(m,'imu_power').note,/5V/);
});

test('equivalent Pi rails and a closed series switch preserve actual wire paths', () => {
  const p=project();
  for (const w of p.wires) {if(w.from==='pi:1')w.from='pi:17';if(w.from==='pi:6')w.from='pi:39';}
  p.components.push({id:'sense_switch',type:'switch',props:{closed:true}});
  p.wires.find(w=>w.id==='encoder_left_A').from='sense_switch:B';
  p.wires.push({id:'sense_pi',from:'pi:29',to:'sense_switch:A'});
  let m=navigationWiringModel(p);assert.equal(m.validEncoders,true);assert.equal(m.validImu,true);
  assert.deepEqual(row(m,'encoder_left_a').wireIds,['sense_pi','encoder_left_A']);
  p.components.at(-1).props.closed=false;m=navigationWiringModel(p);assert.equal(m.validLeft,false);assert.equal(m.validRight,true);
});

test('missing, wrongly typed and duplicate bound sensors are rejected', () => {
  let p=project();p.components=p.components.filter(c=>c.id!=='encoder_left');
  assert.equal(row(navigationWiringModel(p),'encoder_left_a').status,'missing');
  p=project();p.components.find(c=>c.id==='encoder_left').type='dc_motor';
  assert.equal(navigationWiringModel(p).validEncoders,false);
  p=project();p.components.push({id:'encoder_left',type:'wheel_encoder',props:{}});
  const m=navigationWiringModel(p);assert.equal(m.validEncoders,false);assert.match(row(m,'encoder_left_a').note,/ID 重复/);
  p=project();p.components.find(c=>c.id==='imu1').type='wheel_encoder';assert.equal(navigationWiringModel(p).validImu,false);
});

test('ordinary lessons have no additional sensor diagnostics', () => {
  for(const lesson of ROVER_LESSONS){const m=navigationWiringModel(lesson.project);assert.equal(m.active,false);assert.deepEqual(m.rows,[]);assert.deepEqual(m.errors,[]);assert.equal(navigationWiringSVG(m),'');}
});

test('accessible diagrams use real row and endpoint IDs, physical labels and escaped data', () => {
  const m=navigationWiringModel(project('pi5'));
  for(const group of ['encoder','imu']){
    const svg=navigationWiringSVG(m,{group});assert.match(svg,/role="button"/);assert.match(svg,/tabindex="0"/);assert.doesNotMatch(svg,/undefined|NaN|<script/);assert.match(svg,/Raspberry Pi 5/);
  }
  const svg=navigationWiringSVG(m,{group:'encoder',selectedRow:'encoder_left_a'});
  assert.match(svg,/data-wiring-endpoint="pi:29"/);assert.match(svg,/data-wiring-row="encoder_left_a"/);assert.match(svg,/stroke-width="4"/);assert.match(svg,/GPIO26 · 物理 37/);
  m.boardName='<script>bad</script>';m.rows.find(r=>r.id==='imu_sda').to='evil"><script>bad</script>';
  const safe=navigationWiringSVG(m,{group:'imu'});assert.doesNotMatch(safe,/<script>/);assert.match(safe,/&lt;script&gt;/);
});
