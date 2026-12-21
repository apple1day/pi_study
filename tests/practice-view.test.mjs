import test from 'node:test';
import assert from 'node:assert/strict';
import { Circuit } from '../dist/simulator.js';
import { MechanismWorld } from '../dist/mechanism-world.js';
import { PRACTICAL_LESSONS } from '../dist/practical-lessons.js';
import { practiceSceneSVG, mechanismConnections, mechanismWiringSVG } from '../dist/practice-view.js';

const clone = value => JSON.parse(JSON.stringify(value));
const lesson = id => clone(PRACTICAL_LESSONS.find(l => l.id === id));
const part = (id,type,props={}) => ({id,type,x:0,y:0,props});
const wire = (id,from,to) => ({id,from,to,color:'#498976'});
const command = (c,pin,angle) => {c.configurePin(pin,'out');c.setPin(pin,angle/180);return c.evaluate();};

test('mechanical connection views are empty without a configured mechanism', () => {
  assert.deepEqual(mechanismConnections(),[]);
  assert.equal(mechanismWiringSVG({}), '');
  assert.equal(practiceSceneSVG({kind:'unknown'},{}), '');
  assert.match(practiceSceneSVG({kind:'mechanism'},{}), /未配置机械场景/);
});

test('single-servo connections identify actual GPIO, power and ground wire paths', () => {
  const p=lesson('gripper').project, rows=mechanismConnections(p);
  assert.equal(rows.length,4);assert.ok(rows.every(r=>r.connected));
  assert.deepEqual(rows[0],{from:'pi:12',to:'servo1:SIG',label:'主舵机 SIG · BCM18 / 物理 12',code:'servo = Servo(18)',connected:true,wireIds:['servo_signal']});
  assert.equal(rows[1].from,'supply1:P');assert.equal(rows[1].to,'servo1:VCC');
  assert.deepEqual(rows[3].wireIds,['servo_ground','supply_ground']);
  const svg=mechanismWiringSVG(p,rows);
  for(const endpoint of ['pi:12','pi:6','supply1:P','supply1:N','servo1:SIG','servo1:VCC','servo1:GND'])assert.ok(svg.includes(`data-practice-endpoint="${endpoint}"`));
  assert.ok(svg.includes('BCM18 · 物理 12'));assert.ok(!svg.includes('stroke-dasharray='));
});

test('missing components and wrong part types cannot appear connected or create clickable phantom terminals', () => {
  const p=lesson('gripper').project;p.components=p.components.filter(c=>c.type!=='supply_5v');
  const rows=mechanismConnections(p),svg=mechanismWiringSVG(p,rows);
  assert.equal(rows[1].connected,false);assert.equal(rows[2].connected,false);assert.equal(rows[1].from,'');
  assert.ok(!svg.includes('data-practice-endpoint="supply1:P"'));assert.ok(!svg.includes('data-practice-endpoint=""'));
  assert.match(svg,/缺少 5V 电源/);assert.match(svg,/stroke-dasharray="6 5"/);
  const missing=lesson('gripper').project;missing.components=missing.components.filter(c=>c.type!=='servo');
  const absent=mechanismConnections(missing);for(const index of [0,1,3])assert.equal(absent[index].connected,false);
  assert.equal(absent[2].connected,true,'the existing supply ground remains an actual connection');
  const wrong=lesson('gripper').project;wrong.components.find(c=>c.id==='servo1').type='bme280';
  for(const index of [0,1,3])assert.equal(mechanismConnections(wrong)[index].connected,false);
});

test('changing BCM settings updates expected physical pins and detects unchanged wiring', () => {
  const p=lesson('gripper').project;p.mechanism.controls.pin=17;
  let rows=mechanismConnections(p);assert.equal(rows[0].from,'pi:11');assert.equal(rows[0].connected,false);assert.equal(rows[0].code,'servo = Servo(17)');
  p.wires.find(w=>w.id==='servo_signal').from='pi:11';rows=mechanismConnections(p);assert.equal(rows[0].connected,true);
  const svg=mechanismWiringSVG(p,rows);assert.match(svg,/BCM17 · 物理 11/);assert.ok(svg.includes('data-practice-endpoint="pi:11"'));assert.ok(!svg.includes('data-practice-endpoint="pi:12"'));
});

test('Pi ground pins share an internal net while returned wire IDs remain actual project wires', () => {
  const p=lesson('gripper').project;p.wires.find(w=>w.id==='supply_ground').to='pi:39';
  const rows=mechanismConnections(p);assert.ok(rows.every(r=>r.connected));
  assert.deepEqual(rows[2].wireIds,['supply_ground']);assert.deepEqual(rows[3].wireIds,['servo_ground','supply_ground']);
  assert.ok(rows.flatMap(r=>r.wireIds).every(id=>p.wires.some(w=>w.id===id)));
});

test('removing each actual servo wire produces a missing connection and a dashed diagram path', () => {
  for(const [id,index] of [['servo_signal',0],['servo_power',1],['supply_ground',2],['servo_ground',3]]){
    const p=lesson('gripper').project;p.wires=p.wires.filter(w=>w.id!==id);const rows=mechanismConnections(p);
    assert.equal(rows[index].connected,false,id);assert.deepEqual(rows[index].wireIds,[]);assert.match(mechanismWiringSVG(p,rows),/stroke-dasharray="6 5"/);
  }
});

test('two axes keep separate GPIO expectations and separate missing-wire states', () => {
  const p=lesson('pan_tilt').project;let rows=mechanismConnections(p);
  assert.equal(rows.length,8);assert.ok(rows.every(r=>r.connected));assert.equal(rows[4].from,'pi:35');assert.equal(rows[4].to,'servo2:SIG');
  p.wires=p.wires.filter(w=>w.id!=='tilt_signal');rows=mechanismConnections(p);
  assert.equal(rows[4].connected,false);assert.equal(rows.filter(r=>r.connected).length,7);
  assert.ok(mechanismWiringSVG(p,rows).includes('BCM19 · 物理 35'));
});

test('supply selection follows real servo wiring and can show two independently powered axes', () => {
  const p=lesson('pan_tilt').project;p.components.unshift(part('unused','supply_5v'));
  assert.equal(mechanismConnections(p)[1].from,'supply1:P');
  p.components.push(part('second_supply','supply_5v'));
  p.wires.find(w=>w.id==='tilt_power').from='second_supply:P';p.wires.find(w=>w.id==='tilt_ground').from='second_supply:N';
  p.wires.push(wire('second_ground','second_supply:N','pi:9'));
  const rows=mechanismConnections(p);assert.equal(rows[5].from,'second_supply:P');assert.ok(rows.every(r=>r.connected));
  const svg=mechanismWiringSVG(p,rows);assert.ok(svg.includes('data-practice-endpoint="supply1:P"'));assert.ok(svg.includes('data-practice-endpoint="second_supply:P"'));assert.ok(!svg.includes('data-practice-endpoint="unused:P"'));
});

test('gripper rendering follows the world snapshot and keeps object geometry independent of the gap', () => {
  const l=lesson('gripper'),c=new Circuit(l.project),world=new MechanismWorld(l.project.mechanism);
  let result=command(c,18,30);world.step(.1,result);const snapshot=world.snapshot();
  l.project.mechanism.controls.targetAngle=180;
  const before=clone({project:l.project,result,snapshot}),svg=practiceSceneSVG(l.scene,l.project,result,snapshot);
  assert.ok(svg.includes('data-angle="30"'));assert.ok(svg.includes('data-gap="0"'));assert.ok(svg.includes('data-width="30"'));assert.ok(svg.includes('data-contact="true"'));
  assert.ok(!svg.includes(' mm'));assert.match(svg,/场景单位/);assert.deepEqual({project:l.project,result,snapshot},before,'rendering is read-only');
  c.reset();result=c.evaluate();world.step(.1,result);const stopped=practiceSceneSVG(l.scene,l.project,result,world.snapshot());
  assert.ok(stopped.includes('data-angle="30"'));assert.ok(stopped.includes('data-driven="false"'));assert.ok(stopped.includes('data-contact="false"'));
});

test('gate and gimbal show actual independent servo geometry, including an unpowered second axis', () => {
  const gate=lesson('servo_gate'),gc=new Circuit(gate.project),gw=new MechanismWorld(gate.project.mechanism),gr=command(gc,18,45);gw.step(.1,gr);
  const gateSvg=practiceSceneSVG(gate.scene,gate.project,gr,gw.snapshot());assert.ok(gateSvg.includes('data-opening="0.5"'));assert.ok(gateSvg.includes('rotate(-45 159 250)'));
  const l=lesson('pan_tilt'),c=new Circuit(l.project),world=new MechanismWorld(l.project.mechanism);command(c,18,45);let r=command(c,19,135);world.step(.1,r);
  let svg=practiceSceneSVG(l.scene,l.project,r,world.snapshot());assert.ok(svg.includes('data-angle="45"'));assert.ok(svg.includes('data-second-angle="135"'));assert.ok(svg.includes('data-second-driven="true"'));
  c.configurePin(19,'in');r=c.evaluate();world.step(.1,r);svg=practiceSceneSVG(l.scene,l.project,r,world.snapshot());assert.ok(svg.includes('data-second-angle="135"'));assert.ok(svg.includes('data-second-driven="false"'));assert.ok(svg.includes('data-driven="true"'));
});

test('night scene never turns the lamp on solely because the environment is dark', () => {
  const l=lesson('night_light');l.project.components.find(c=>c.id==='light_sensor').props.light=0;
  const c=new Circuit(l.project);let svg=practiceSceneSVG(l.scene,l.project,c.evaluate());assert.ok(svg.includes('data-lamp-on="false"'));assert.ok(!svg.includes('data-practice-light="lamp"'));
  c.setPin(17,1);svg=practiceSceneSVG(l.scene,l.project,c.evaluate());assert.ok(svg.includes('data-lamp-on="true"'));
  l.project.wires=l.project.wires.filter(w=>w.id!=='lamp_ground');c.setProject(l.project);svg=practiceSceneSVG(l.scene,l.project,c.evaluate());assert.ok(svg.includes('data-lamp-on="false"'));
});

test('door geometry follows the switch while LED and buzzer each follow their actual circuit outputs', () => {
  const l=lesson('door_alarm'),c=new Circuit(l.project),input=l.project.components.find(c=>c.id==='door_switch');
  input.props.closed=false;let svg=practiceSceneSVG(l.scene,l.project,c.evaluate());assert.ok(svg.includes('data-door-closed="false"'));assert.ok(svg.includes('data-led-on="false"'));assert.ok(svg.includes('data-buzzer-on="false"'));
  c.setPin(17,1);c.setPin(22,1);input.props.closed=true;svg=practiceSceneSVG(l.scene,l.project,c.evaluate());assert.ok(svg.includes('data-door-closed="true"'));assert.ok(svg.includes('data-led-on="true"'));assert.ok(svg.includes('data-buzzer-on="true"'));
  l.project.wires=l.project.wires.filter(w=>w.id!=='alarm_ground');c.setProject(l.project);svg=practiceSceneSVG(l.scene,l.project,c.evaluate());assert.ok(svg.includes('data-led-on="false"'));assert.ok(svg.includes('data-buzzer-on="true"'));
});

test('RGB channels, color and fault suppression derive from actual component output', () => {
  const l=lesson('rgb_mixer'),c=new Circuit(l.project);c.setPin(17,.8);c.setPin(27,.25);c.setPin(22,.05);
  let r=c.evaluate(),svg=practiceSceneSVG(l.scene,l.project,r);assert.ok(svg.includes(`data-color="${r.components.rgb1.color}"`));
  for(const channel of ['R','G','B'])assert.ok(svg.includes(`data-practice-channel="${channel}" data-level="${r.components.rgb1.channels[channel].brightness}"`));
  l.project.wires=l.project.wires.filter(w=>w.id!=='blue_output');c.setProject(l.project);r=c.evaluate();svg=practiceSceneSVG(l.scene,l.project,r);assert.ok(svg.includes('data-practice-channel="B" data-level="0"'));assert.ok(svg.includes('data-rgb-on="true"'));
  svg=practiceSceneSVG(l.scene,l.project,{...r,fault:true});assert.ok(svg.includes('data-rgb-on="false"'));assert.ok(!svg.includes('data-practice-light="rgb"'));
});

test('SVG content escapes identifiers and row labels and rejects arbitrary color attributes', () => {
  const p=lesson('gripper').project,unsafe='servo" onclick="bad<>&\'';
  p.components.find(c=>c.id==='servo1').id=unsafe;p.mechanism.servoId=unsafe;
  for(const w of p.wires)for(const end of ['from','to'])w[end]=w[end].replace('servo1:',unsafe+':');
  const rows=mechanismConnections(p);rows[0].label='<script>alert("x")</script>';rows[0].code='"><svg onload="bad">';
  const svg=mechanismWiringSVG(p,rows);assert.ok(!svg.includes('<script>'));assert.ok(!svg.includes('<svg onload='));assert.ok(!svg.includes(' onclick="bad'));
  assert.ok(svg.includes('&lt;script&gt;'));assert.ok(svg.includes('&quot; onclick=&quot;bad&lt;&gt;&amp;&#39;'));
  const l=lesson('rgb_mixer'),out={on:true,brightness:1,color:'url("javascript:alert(1)")',channels:{R:{on:true,brightness:1,currentMa:8}}};
  const rgb=practiceSceneSVG(l.scene,l.project,{components:{rgb1:out}});assert.ok(!rgb.includes('javascript:'));assert.ok(rgb.includes('data-color="#d2ddd2"'));
});

test('stale result entries for removed scene components never light missing lamps or alarms', () => {
  const l=lesson('door_alarm');l.project.components=l.project.components.filter(c=>!['switch','led','buzzer'].includes(c.type));
  const svg=practiceSceneSVG(l.scene,l.project,{components:{alarm_led:{on:true,brightness:1},alarm_buzzer:{on:true}}});
  assert.ok(svg.includes('data-door-closed="unknown"'));assert.ok(svg.includes('data-led-on="false"'));assert.ok(svg.includes('data-buzzer-on="false"'));
});
