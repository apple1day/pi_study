import test from 'node:test';
import assert from 'node:assert/strict';
import { Circuit, COMPONENTS } from '../dist/simulator.js';
import { PythonRunner } from '../dist/python.js';
import { MechanismWorld, validateMechanismConfig, DEFAULT_MECHANISM_CONTROLS } from '../dist/mechanism-world.js';

const clone = value => JSON.parse(JSON.stringify(value));
const part = (id,type,props={}) => ({id,type,x:0,y:0,props});
const wire = (from,to) => ({id:`${from}_${to}`,from,to,color:'#226644'});
const fixture = () => ({components:[part('supply','supply_5v'),part('servo','servo')],wires:[wire('supply:P','servo:VCC'),wire('supply:N','pi:6'),wire('servo:GND','pi:6'),wire('pi:12','servo:SIG')]});
const config = (extra={}) => ({kind:'gripper',servoId:'servo',...extra});
const near = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-7,`${actual} expected ${expected}`);
const command = (c,angle) => {c.configurePin(18,'out');c.setPin(18,angle/180);return c.evaluate();};

test('independent 5V supply powers a connected servo from actual Python GPIO output', () => {
  assert.equal(COMPONENTS.supply_5v.defaults.voltage,5);
  assert.deepEqual(COMPONENTS.supply_5v.terminals.map(t=>t.id),['P','N']);
  const c=new Circuit(fixture()),world=new MechanismWorld(config());
  const runner=new PythonRunner({configurePin:(...a)=>c.configurePin(...a),setPin:(...a)=>c.setPin(...a)});
  // This single-tick assertion tests GPIO semantics, independent of the UI frame budget.
  runner.maxMillisPerTick = 1000;
  runner.start('from gpiozero import Servo\nfrom time import sleep\nservo = Servo(18, initial_value=-1)\nservo.value = 0.5\nsleep(1)\n');
  runner.tick(0);const result=c.evaluate();world.step(.1,result);
  assert.equal(runner.lastError,null);assert.equal(result.fault,false);
  assert.equal(result.components.supply.on,true);assert.equal(result.components.supply.voltage,5);
  assert.equal(result.components.supply.currentModeled,false);
  assert.equal(result.components.servo.on,true);near(world.angle,135);assert.equal(world.driven,true);
});

test('removing servo power, ground, signal or the supply common ground prevents phantom motion', () => {
  for (let i=0;i<fixture().wires.length;i++) {
    const p=fixture();p.wires.splice(i,1);const c=new Circuit(p),world=new MechanismWorld(config());
    world.step(.1,command(c,150));assert.equal(world.driven,false,`removed wire ${i}`);near(world.angle,30);
    assert.equal(c.evaluate().components.servo.on,false);
  }
  const c=new Circuit(fixture());assert.equal(c.evaluate().components.servo.on,false,'unconfigured SIG cannot drive');
  c.configurePin(18,'in');assert.equal(c.evaluate().components.servo.on,false,'input mode cannot drive');
});

test('5V supply rejects reversed terminals, short circuits, Pi power backfeed and unsupported voltage', () => {
  const changes=[
    p=>p.wires.push(wire('supply:P','supply:N')),
    p=>p.wires.push(wire('supply:P','pi:6')),
    p=>p.wires.push(wire('supply:P','pi:2')),
    p=>p.wires.push(wire('supply:P','pi:1')),
    p=>p.wires.push(wire('supply:N','pi:2')),
    p=>p.components[0].props.voltage=6,
  ];
  for (const change of changes) {
    const p=fixture();change(p);const c=new Circuit(p),r=command(c,120);
    assert.equal(r.fault,true);assert.equal(r.components.servo.on,false);assert.equal(r.components.supply.on,false);
    assert.ok(r.diagnostics.some(d=>d.severity==='error'&&d.code.startsWith('SUPPLY_5V')));
  }
});

test('external supplies cannot share positive terminals or form an unsupported series chain', () => {
  for(const type of ['supply_5v','battery'])for(const [a,b] of [['P','P'],['P','N'],['N','P']]){
    const p=fixture();p.components.push(part('other',type));p.wires.push(wire(`supply:${a}`,`other:${b}`));
    const r=command(new Circuit(p),80);
    assert.equal(r.fault,true);assert.equal(r.components.servo.on,false);
    assert.ok(r.diagnostics.some(d=>d.code==='SUPPLY_5V_MULTIPLE'));
  }
});

test('two independent supply outputs may share ground while driving separate loads', () => {
  const p=fixture();p.components.push(part('other','supply_5v'),part('servo2','servo'));
  p.wires.push(wire('other:N','pi:6'),wire('other:P','servo2:VCC'),wire('servo2:GND','pi:6'),wire('pi:35','servo2:SIG'));
  const c=new Circuit(p);command(c,45);c.setPin(19,.75);const r=c.evaluate();
  assert.equal(r.fault,false);assert.equal(r.components.servo.on,true);assert.equal(r.components.servo2.on,true);
  near(r.components.servo.angle,45);near(r.components.servo2.angle,135);
});

test('feeding external 5V into a GPIO is a fault and a 6V battery cannot power this servo model', () => {
  const shorted=fixture();shorted.wires.push(wire('supply:P','pi:12'));
  const r=command(new Circuit(shorted),90);assert.equal(r.fault,true);assert.equal(r.components.servo.on,false);
  const battery=fixture();battery.components[0].type='battery';const high=command(new Circuit(battery),90);
  assert.equal(high.components.servo.on,false);assert.equal(high.components.servo.connected,false);
  assert.ok(high.diagnostics.some(d=>d.code==='SERVO_VOLTAGE'));
});

test('existing direct Pi 5V servo lesson remains functional within the teaching voltage range', () => {
  const p=fixture();p.components.shift();p.wires=[wire('pi:2','servo:VCC'),wire('pi:6','servo:GND'),wire('pi:12','servo:SIG')];
  const r=command(new Circuit(p),90);assert.equal(r.fault,false);assert.equal(r.components.servo.on,true);near(r.components.servo.angle,90);
});

test('shorting two servo output GPIOs is a fault even when their average PWM or logic levels match', () => {
  for(const [first,second] of [[.25,.75],[.5,.5],[0,0],[1,1]]){
    const p=fixture();p.components.unshift(part('indicator','led'),part('limit','resistor',{ohms:330}));p.components.push(part('servo2','servo'));
    p.wires.push(wire('pi:1','limit:A'),wire('limit:B','indicator:A'),wire('indicator:K','pi:6'),wire('supply:P','servo2:VCC'),wire('servo2:GND','pi:6'),wire('pi:35','servo2:SIG'),wire('pi:12','pi:35'));
    const c=new Circuit(p);c.setPin(18,first);c.setPin(19,second);const r=c.evaluate();
    assert.equal(r.fault,true);assert.equal(r.components.servo.on,false);assert.equal(r.components.servo2.on,false);assert.equal(r.components.indicator.on,false);
    assert.equal(r.components.servo.connected,false);assert.equal(r.components.servo2.connected,false);
    assert.equal(r.diagnostics.filter(d=>d.code==='SERVO_SIGNAL_CONFLICT').length,2);
    assert.match(r.components.servo.error,/GPIO18.*GPIO19/);
  }
});

test('one GPIO source may drive two servo inputs without being mistaken for two output sources', () => {
  const p=fixture();p.components.push(part('servo2','servo'));
  p.wires.push(wire('supply:P','servo2:VCC'),wire('servo2:GND','pi:6'),wire('servo:SIG','servo2:SIG'));
  const r=command(new Circuit(p),135);assert.equal(r.fault,false);assert.equal(r.components.servo.on,true);assert.equal(r.components.servo2.on,true);
  near(r.components.servo.angle,135);near(r.components.servo2.angle,135);
});

test('a shared input GPIO does not hide the single configured servo output source', () => {
  const p=fixture();p.wires.push(wire('pi:11','servo:SIG'));const c=new Circuit(p);c.configurePin(17,'in');
  const r=command(c,135);assert.equal(r.fault,false);assert.equal(r.components.servo.on,true);near(r.components.servo.angle,135);
});

test('gripper geometry and contact follow driven angles and support inverted linkage calibration', () => {
  const c=new Circuit(fixture()),normal=new MechanismWorld(config());
  normal.step(.1,command(c,120));near(normal.opening,1);near(normal.gap,70);assert.equal(normal.contact,false);
  normal.step(.1,command(c,60));near(normal.gap,70/3);assert.equal(normal.contact,true);
  const reverse=new MechanismWorld(config({controls:{closedAngle:120,openAngle:30}}));
  reverse.step(.1,command(c,30));near(reverse.opening,1);near(reverse.gap,70);
  reverse.step(.1,command(c,120));near(reverse.gap,0);assert.equal(reverse.contact,true);
  const empty=new MechanismWorld(config({controls:{objectPresent:false}}));empty.step(.1,command(c,30));assert.equal(empty.contact,false);
});

test('loss of drive retains the last visible pose but clears powered-contact claims', () => {
  const p=fixture(),c=new Circuit(p),world=new MechanismWorld(config());
  world.step(.1,command(c,60));assert.equal(world.contact,true);
  p.wires=p.wires.filter(w=>!w.from.startsWith('supply:P'));c.setProject(p);world.step(.1,c.evaluate());
  near(world.angle,60);assert.equal(world.driven,false);assert.equal(world.contact,false);
  assert.match(world.status,/未驱动/);
  world.step(.1,{fault:true,components:{servo:{on:true,connected:true,angle:150}}});near(world.angle,60);
  world.step(.1,{fault:false,components:{servo:{on:false,connected:true,angle:20}}});near(world.angle,60);
  world.reset();near(world.angle,30);assert.equal(world.contact,false);
});

test('gimbal axes require their own actual servo drive and never inherit the other angle', () => {
  const p=fixture();p.components.push(part('servo2','servo'));
  p.wires.push(wire('supply:P','servo2:VCC'),wire('servo2:GND','pi:6'),wire('pi:35','servo2:SIG'));
  const c=new Circuit(p),world=new MechanismWorld(config({kind:'gimbal',secondServoId:'servo2'}));
  near(world.angle,90);near(world.secondAngle,90);command(c,45);c.setPin(19,.75);world.step(.1,c.evaluate());
  near(world.angle,45);near(world.secondAngle,135);assert.equal(world.driven,true);assert.equal(world.secondDriven,true);
  c.configurePin(19,'in');world.step(.1,c.evaluate());near(world.secondAngle,135);assert.equal(world.secondDriven,false);
  assert.match(world.status,/第二轴未驱动/);
});

test('gate lift uses the connected servo angle without inheriting gripper contact', () => {
  const c=new Circuit(fixture()),world=new MechanismWorld(config({kind:'gate',controls:{closedAngle:0,openAngle:90}}));
  near(world.angle,0);assert.equal(world.driven,false);
  world.step(.1,command(c,45));near(world.opening,.5);near(world.angle,45);assert.equal(world.contact,false);
  world.step(.1,command(c,180));near(world.opening,1);near(world.angle,180);
  c.reset();world.step(.1,c.evaluate());near(world.angle,180);assert.equal(world.driven,false);
});

test('mechanism configuration defaults and all persisted parameters round-trip without aliasing', () => {
  assert.equal(validateMechanismConfig(undefined),undefined);
  const raw=config(),validated=validateMechanismConfig(raw);assert.deepEqual(validated.controls,DEFAULT_MECHANISM_CONTROLS);assert.equal(raw.controls,undefined);
  const custom=config({kind:'gimbal',secondServoId:'servo2',controls:{pin:5,secondPin:6,openAngle:150,closedAngle:20,targetAngle:42,secondAngle:123,moveSeconds:2.2,holdSeconds:1.1,maxGap:100,objectWidth:70,objectPresent:false}});
  const world=new MechanismWorld(custom);assert.deepEqual(world.config,validateMechanismConfig(clone(custom)));
  world.config.controls.pin=21;assert.equal(custom.controls.pin,5);
  const snapshot=world.snapshot();snapshot.angle=0;near(world.angle,90);
});

test('invalid imported geometry, GPIO settings, types and aliased axes are rejected', () => {
  const bad=[
    {},[],{kind:'robot',servoId:'servo'},config({servoId:'pi'}),config({servoId:'servo:SIG'}),
    config({kind:'gimbal'}),config({kind:'gimbal',secondServoId:'servo'}),
    config({kind:'gimbal',secondServoId:'servo2',controls:{pin:18,secondPin:18}}),
    config({controls:{pin:1.2}}),config({controls:{pin:28}}),config({controls:{pin:'18'}}),
    config({controls:{openAngle:181}}),config({controls:{targetAngle:NaN}}),
    config({controls:{closedAngle:119}}),config({controls:{moveSeconds:0}}),
    config({controls:{holdSeconds:6}}),config({controls:{maxGap:30,objectWidth:30}}),
    config({controls:{objectPresent:1}}),config({controls:[]}),config({controls:null}),
  ];
  for(const raw of bad)assert.throws(()=>validateMechanismConfig(raw));
  const w=new MechanismWorld(config());for(const dt of [-1,NaN,Infinity])assert.throws(()=>w.step(dt,{}));
});
