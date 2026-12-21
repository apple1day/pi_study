import test from 'node:test';
import assert from 'node:assert/strict';
import { roverWiringModel, roverWiringSVG } from '../dist/rover-wiring.js';
import { ROVER_LESSONS } from '../dist/rover-lessons.js';
const project=()=>structuredClone(ROVER_LESSONS[0].project);
const row=(m,id)=>m.rows.find(r=>r.id===id);

test('all 22 wiring connections derive from project wires with physical and BCM labels',()=>{
  const m=roverWiringModel(project());
  assert.equal(m.summary.total,22);assert.equal(m.summary.connected,22);
  assert.deepEqual(m.groups.map(g=>[g.id,g.count,g.connected]),[['power',5,5],['left',5,5],['right',5,5],['sensor',7,7]]);
  assert.equal(row(m,'left_forward').from,'pi:11');assert.equal(row(m,'left_forward').fromLabel,'GPIO17 · 物理 11');
  assert.deepEqual(row(m,'left_forward').wireIds,['w8']);assert.equal(m.motorStates.left.orientation,'forward');
});
test('removing VM supply changes its connection status without changing unrelated rows',()=>{
  const p=project();p.wires=p.wires.filter(w=>w.id!=='w3');const m=roverWiringModel(p);
  assert.equal(row(m,'battery').connected,false);assert.equal(m.summary.connected,21);assert.equal(row(m,'logic').connected,true);
});
test('multi-wire paths and closed switches conduct; open switches disconnect',()=>{
  const p=project();p.components.push({id:'enable_switch',type:'switch',props:{closed:true}});p.wires=p.wires.filter(w=>w.id!=='w7');p.wires.push({id:'stby-a',from:'pi:13',to:'enable_switch:A'},{id:'stby-b',from:'enable_switch:B',to:'driver1:STBY'});
  assert.deepEqual(row(roverWiringModel(p),'standby').wireIds,['stby-a','stby-b']);
  p.components.at(-1).props.closed=false;assert.equal(row(roverWiringModel(p),'standby').connected,false);
});
test('alternate physical ground and 3.3V pins share internal Pi rails',()=>{
  const p=project();p.wires.find(w=>w.id==='w1').from='pi:17';p.wires.find(w=>w.id==='w2').from='pi:39';const m=roverWiringModel(p);
  assert.equal(m.summary.connected,22);assert.deepEqual(row(m,'logic').wireIds,['w1']);
});
test('reversed motor outputs report actual terminals and reversed wheel orientation',()=>{
  const p=project();p.wires.find(w=>w.id==='w12').to='motor_left:M2';p.wires.find(w=>w.id==='w13').to='motor_left:M1';const m=roverWiringModel(p);
  assert.equal(m.motorStates.left.orientation,'reversed');assert.equal(row(m,'left_output_1').status,'changed');assert.equal(row(m,'left_output_2').status,'changed');
  assert.ok(row(m,'left_output_1').actual.some(peer=>peer.endpoint==='driver1:AO2'));assert.match(roverWiringSVG(m),/当前两根电机线反接/);
});
test('edited control BCM updates code and physical pin expectations while stale wiring stays mismatched',()=>{
  const p=project();let m=roverWiringModel(p,null,{leftForward:5});
  assert.equal(row(m,'left_forward').from,'pi:29');assert.equal(row(m,'left_forward').connected,false);assert.ok(row(m,'left_forward').actual.some(peer=>peer.endpoint==='pi:11'));assert.match(row(m,'left_forward').code,/Motor\(5, 18\)/);
  p.wires.find(w=>w.id==='w8').from='pi:29';m=roverWiringModel(p,null,{leftForward:5});assert.equal(row(m,'left_forward').connected,true);assert.match(roverWiringSVG(m),/GPIO5 · 物理 29/);
});
test('resistors do not create wire shorts and either resistor orientation is supported',()=>{
  const p=project();for(const w of p.wires)for(const key of ['from','to'])w[key]=w[key].replace(/echo_series:([AB])/,(_,t)=>`echo_series:${t==='A'?'B':'A'}`).replace(/echo_ground:([AB])/,(_,t)=>`echo_ground:${t==='A'?'B':'A'}`);
  let m=roverWiringModel(p);assert.equal(m.summary.connected,22);assert.equal(row(m,'echo_series').to,'echo_series:B');assert.equal(row(m,'echo_lower').to,'echo_ground:B');
  p.wires=p.wires.filter(w=>w.id!=='w20');m=roverWiringModel(p);assert.equal(row(m,'echo_gpio').connected,false);assert.equal(row(m,'echo_lower').connected,true);
});
test('renamed bound components are found through wire topology',()=>{
  const p=project(),names={driver1:'motor_driver',battery1:'pack',motor_left:'wheel_l',motor_right:'wheel_r',sonar1:'distance',echo_series:'r_top',echo_ground:'r_bottom'};
  for(const c of p.components)c.id=names[c.id];for(const w of p.wires)for(const key of ['from','to']){const[id,pin]=w[key].split(':');w[key]=`${names[id]||id}:${pin}`;}for(const key of ['leftMotorId','rightMotorId','sensorId'])p.rover[key]=names[p.rover[key]];
  const m=roverWiringModel(p);assert.equal(m.summary.connected,22);assert.equal(m.ids.driver,'motor_driver');assert.equal(m.ids.series,'r_top');
});
test('deleted bound motor stays missing and is not replaced by another motor',()=>{
  const p=project();p.components=p.components.filter(c=>c.id!=='motor_left');p.wires=p.wires.filter(w=>!w.from.startsWith('motor_left:')&&!w.to.startsWith('motor_left:'));const m=roverWiringModel(p);
  assert.equal(row(m,'left_output_1').status,'missing');assert.equal(row(m,'left_output_2').status,'missing');assert.equal(m.motorStates.left.orientation,'unwired');
});
test('SVG has accessible targets, escapes external ids, and model leaves project unchanged',()=>{
  const p=project(),before=structuredClone(p),m=roverWiringModel(p,{components:{motor_left:{speed:.4},motor_right:{speed:-.3}}});assert.deepEqual(p,before);
  for(const group of ['all','power','left','right','sensor']){const svg=roverWiringSVG(m,{group});assert.match(svg,/role="button"/);assert.match(svg,/tabindex="0"/);assert.doesNotMatch(svg,/<script|undefined|NaN/);}
  const svg=roverWiringSVG(m,{group:'left',selectedRow:'left_forward'});assert.match(svg,/data-wiring-endpoint="pi:11"/);assert.match(svg,/data-wiring-row="left_forward"/);assert.match(svg,/stroke-width="4"/);
  m.ids.driver='evil"><script>alert(1)</script>';const safe=roverWiringSVG(m,{group:'power'});assert.doesNotMatch(safe,/<script>/);assert.match(safe,/&lt;script&gt;/);
});

test('deleting the upper divider resistor does not relabel the lower resistor as both parts',()=>{
  const p=project();p.components=p.components.filter(c=>c.id!=='echo_series');p.wires=p.wires.filter(w=>!w.from.startsWith('echo_series:')&&!w.to.startsWith('echo_series:'));const m=roverWiringModel(p);
  assert.equal(m.ids.series,'echo_series');assert.equal(m.ids.ground,'echo_ground');assert.equal(row(m,'echo_series').status,'missing');assert.equal(row(m,'echo_gpio').status,'missing');assert.equal(row(m,'echo_lower').connected,true);
});
