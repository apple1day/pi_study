import test from 'node:test';
import assert from 'node:assert/strict';
import { CM_PER_TICK, NAVIGATION_DEFAULTS, NavigationSensors, navigationMission, validateNavigationConfig } from '../dist/navigation-model.js';
import { NAVIGATION_LESSON } from '../dist/navigation-lesson.js';
import { ROVER_LESSONS } from '../dist/rover-lessons.js';
import { EncoderOdometry } from '../dist/encoder-navigation.js';
import { RoverWorld, validateRoverConfig } from '../dist/rover-world.js';
import { navigationCallbacks } from '../dist/navigation-bridge.js';
import { Circuit } from '../dist/simulator.js';
import { PythonRunner } from '../dist/python.js';

const clone = value => structuredClone(value);
const near = (actual, expected, tolerance=1e-8) => assert.ok(Math.abs(actual-expected)<=tolerance, `${actual} ≈ ${expected} (±${tolerance})`);
function world(options={}) {
  const config=clone(NAVIGATION_LESSON.project.rover);
  config.navigation={...config.navigation,leftGain:1,rightGain:1,...options};
  return new RoverWorld(config);
}
function lab(navigation={}) {
  const project=clone(NAVIGATION_LESSON.project);
  Object.assign(project.rover.navigation,navigation);
  const circuit=new Circuit(project),rover=new RoverWorld(project.rover),stops=[];
  const callbacks={
    configurePin:(...args)=>circuit.configurePin(...args),setPin:(...args)=>circuit.setPin(...args),readPin:pin=>circuit.readPin(pin),
    ...navigationCallbacks(rover,circuit),
    onStop:reason=>{stops.push(reason);circuit.reset();},
  };
  const runner=new PythonRunner(callbacks);runner.maxMillisPerTick=1000;
  return {project,circuit,world:rover,callbacks,runner,stops};
}

test('signed encoder counts accumulate fractional rotation and reverse without inventing distance',()=>{
  const s=new NavigationSensors({...NAVIGATION_DEFAULTS,rightGain:1});
  s.step(.1,.7*CM_PER_TICK,.7*CM_PER_TICK,0);
  assert.deepEqual(s.read().slice(1,3),[0,0]);
  s.step(.1,.7*CM_PER_TICK,.7*CM_PER_TICK,0);
  assert.deepEqual(s.read().slice(1,3),[1,1]);
  s.step(.1,-3*CM_PER_TICK,-3*CM_PER_TICK,0);
  assert.deepEqual(s.read().slice(1,3),[-1,-1]);
  near(s.read()[0],.3);
  const before=s.read();s.step(.1,0,0,0);
  assert.deepEqual(s.read().slice(1),before.slice(1));
});

test('motor gains affect shaft counts and true motion only while a wheel is driven',()=>{
  const rover=world({leftGain:1,rightGain:.6}),start={x:rover.x,y:rover.y,heading:rover.heading};
  rover.step(.4,0,0);
  near(rover.x,start.x);near(rover.y,start.y);assert.deepEqual(rover.sensors.sample().slice(1,3),[0,0]);
  rover.step(.4,.5,.5);
  const frame=rover.sensors.sample();
  near(frame[1]*CM_PER_TICK,6,CM_PER_TICK);near(frame[2]*CM_PER_TICK,3.6,CM_PER_TICK);
  near(rover.heading-start.heading,(6-3.6)/rover.config.wheelBase);
  assert.ok(rover.x>start.x);assert.ok(rover.y>start.y);
  const after=rover.sensors.sample();rover.step(.4,0,0);
  assert.deepEqual(rover.sensors.sample().slice(1,3),after.slice(1,3));
});

test('slip changes ground displacement while encoders still measure shaft rotation',()=>{
  const clean=world(),slipping=world({slip:30}),x=clean.x;
  for(let i=0;i<4;i++){clean.step(.25,.4,.4);slipping.step(.25,.4,.4);}
  near(clean.x-x,12);near(slipping.x-x,8.4);
  assert.deepEqual(clean.sensors.sample().slice(1,3),slipping.sensors.sample().slice(1,3));
  near(slipping.sensors.sample()[1]*CM_PER_TICK,12,CM_PER_TICK);
});

test('encoder scale error creates odometry drift without changing the true straight-line trajectory',()=>{
  const clean=world(),biased=world({encoderBias:10});
  const odometry=new EncoderOdometry({x:biased.x,y:biased.y,heading:biased.heading,wheelbase:biased.config.wheelBase});
  for(let i=0;i<3;i++){clean.step(.4,1,1);biased.step(.4,1,1);}
  near(biased.x,clean.x);near(biased.y,clean.y);near(biased.heading,0);
  const [,left,right]=biased.sensors.sample(),estimated=odometry.update(left,right);
  assert.ok(right>left);assert.ok(estimated.heading<-.15);
  assert.ok(Math.hypot(estimated.x-biased.x,estimated.y-biased.y)>3);
});

test('gyro returns biased angular rate in radians per second, never absolute heading',()=>{
  const rover=world({useImu:true,imuBias:2});
  rover.step(.4,.5,0);
  const expected=.5*rover.config.maxSpeed/rover.config.wheelBase+2*Math.PI/180;
  near(rover.sensors.sample()[3],expected);
  assert.notEqual(rover.sensors.sample()[3],rover.heading);
  rover.step(.4,.5,0);near(rover.sensors.sample()[3],expected);
  rover.step(.4,0,0);near(rover.sensors.sample()[3],2*Math.PI/180);
  const disabled=world({useImu:false,imuBias:2});disabled.step(.4,.5,0);assert.equal(disabled.sensors.sample()[3],0);
});

test('mission is a detached static map and surveyed starting pose even after movement and new obstacles',()=>{
  const rover=world(),before=navigationMission(rover.config);
  rover.step(.5,.4,.4);rover.setDynamicObstacle(2,4,true);
  const after=navigationMission(rover.config);
  assert.deepEqual(after,before);assert.equal(rover.groundMap[2][4],'1');assert.equal(after.grid[2][4],0);
  after.grid[2][4]=1;
  assert.equal(navigationMission(rover.config).grid[2][4],0);
  for(const forbidden of ['x','y','heading','row','col','true_pose'])assert.equal(Object.hasOwn(after,forbidden),false);
});

test('new lesson refuses arena truth access and pose publishing cannot move the plant',()=>{
  const rover=world();assert.throws(()=>rover.getArena(),/不提供 arena/);
  const before={x:rover.x,y:rover.y,heading:rover.heading},circuit=new Circuit(clone(NAVIGATION_LESSON.project));
  const bridge=navigationCallbacks(rover,circuit);bridge.navigationPose(before.x+40,before.y-30,1,5,6);
  assert.deepEqual({x:rover.x,y:rover.y,heading:rover.heading},before);
  assert.equal(rover.estimate.x,before.x+40);assert.equal(rover.estimatedTrace.length,1);
  assert.throws(()=>bridge.navigationPose(Infinity,0,0,0,0),/有效/);
});

test('dynamic obstacles reject occupied chassis, start, goal and invalid indices without mutating mission',()=>{
  const rover=world(),original=clone(rover.config.map);
  assert.throws(()=>rover.setDynamicObstacle(rover.config.start.row,rover.config.start.col,true),/起点和终点/);
  assert.throws(()=>rover.setDynamicObstacle(rover.config.goal.row,rover.config.goal.col,true),/起点和终点/);
  for(const cell of [[-1,0],[0,99],[1.1,2]])assert.throws(()=>rover.setDynamicObstacle(...cell,true),/超出地图/);
  // Move one grid cell east into another initial free cell.
  for(let i=0;i<4;i++)rover.step(.5,2/3,2/3);
  assert.equal(Math.floor(rover.x/rover.config.cellSize),2);
  assert.throws(()=>rover.setDynamicObstacle(6,2,true),/车身/);
  rover.setDynamicObstacle(2,4,true);assert.equal(rover.groundMap[2][4],'1');
  rover.setDynamicObstacle(2,4,false);assert.equal(rover.groundMap[2][4],'0');
  assert.deepEqual(rover.config.map,original);
});

test('scheduled obstacle changes only the environment and reports a rejected body overlap',()=>{
  const rover=world({obstacleAt:.2,obstacleRow:2,obstacleCol:4});
  rover.step(.25,0,0);assert.equal(rover.obstacleApplied,true);assert.equal(rover.groundMap[2][4],'1');assert.equal(rover.config.map[2][4],'0');
  const blocked=world({obstacleAt:2,obstacleRow:6,obstacleCol:2});
  for(let i=0;i<4;i++)blocked.step(.5,2/3,2/3);
  assert.equal(blocked.obstacleApplied,true);assert.equal(blocked.groundMap[6][2],'0');assert.match(blocked.obstacleNotice,/未放置/);
});

test('invalid navigation options are rejected before simulation state is created',()=>{
  const config=clone(NAVIGATION_LESSON.project.rover),{map,start,goal}=config;
  for(const raw of [null,[],{leftGain:true},{rightGain:NaN},{encoderBias:Infinity},{slip:-1},{imuBias:6},{useImu:'yes'},{obstacleAt:-1},{obstacleRow:1.5},{obstacleCol:40}])assert.throws(()=>validateNavigationConfig(raw,map,start,goal));
  assert.throws(()=>validateNavigationConfig({obstacleAt:1,obstacleRow:start.row,obstacleCol:start.col},map,start,goal),/初始空地/);
  assert.throws(()=>validateNavigationConfig({obstacleAt:1,obstacleRow:0,obstacleCol:5},map,start,goal),/初始空地/);
  assert.throws(()=>validateRoverConfig({...config,navigation:{useImu:1}}),/布尔值/);
  const small=validateNavigationConfig({},['000','000','000'],{row:0,col:0},{row:2,col:2});assert.ok(small.obstacleRow<3&&small.obstacleCol<3);
});

test('frozen channels retain their count but fresh timestamps advance; stale faults freeze the entire frame',()=>{
  const s=new NavigationSensors({...NAVIGATION_DEFAULTS,useImu:true});s.step(.2,1,2,.3);
  for(const fault of ['left','right','both']){
    s.setFault(fault);const frozen=s.read();s.step(.2,2,3,.4);const live=s.read();
    assert.ok(live[0]>frozen[0]);
    if(fault==='left'||fault==='both')assert.equal(live[1],frozen[1]);else assert.ok(live[1]>frozen[1]);
    if(fault==='right'||fault==='both')assert.equal(live[2],frozen[2]);else assert.ok(live[2]>frozen[2]);
  }
  s.setFault('stale');const frozen=s.read();s.step(.2,1,1,.2);assert.deepEqual(s.read(),frozen);
  s.setFault('none');assert.ok(s.read()[0]>frozen[0]);
  s.setFault('gyro');assert.throws(()=>s.read(),/IMU 读取超时/);
  assert.throws(()=>s.setFault('unknown'),/未知/);
});

test('feedback watchdog latches zero applied drive after missing reads and never starts idle wheels',()=>{
  const rover=world();rover.sensors.read();
  for(let i=0;i<20;i++)rover.step(.04,.4,.4);
  assert.match(rover.navigationStop,/反馈超时/);assert.equal(rover.leftSpeed,0);assert.equal(rover.rightSpeed,0);
  const x=rover.x,counts=rover.sensors.sample().slice(1,3);
  rover.sensors.read();rover.step(.4,.7,.7);
  near(rover.x,x);assert.deepEqual(rover.sensors.sample().slice(1,3),counts);
  const idle=world();idle.sensors.read();for(let i=0;i<20;i++)idle.step(.04,0,0);
  near(idle.travelled,0);assert.deepEqual(idle.sensors.sample().slice(1,3),[0,0]);
});

test('sensor wire errors at the bridge stop a running circuit and reset GPIO',()=>{
  const l=lab();l.circuit.configurePin(27,'out');l.circuit.setPin(27,1);l.circuit.configurePin(17,'out');l.circuit.setPin(17,.4);
  assert.equal(l.callbacks.readNavigationSensors().length,4);
  l.project.wires=l.project.wires.filter(w=>w.from!=='encoder_left:A'&&w.to!=='encoder_left:A');
  assert.throws(()=>l.callbacks.readNavigationSensors(),/编码器接线异常/);
  assert.equal(l.circuit.outputs.size,0);assert.equal(l.circuit.configs.size,0);assert.match(l.world.navigationStop,/编码器接线异常/);
});

test('malformed raw frames stop the Python program and app-equivalent output cleanup runs',()=>{
  for(const sample of [[0,1],[0,NaN,0,0],[-1,0,0,0],[0,.5,0,0],[0,0,0,Infinity]]){
    const l=lab();l.world.sensors.read=()=>sample;
    l.runner.start('from gpiozero import DigitalOutputDevice\nfrom pi_lab import navigation\nstandby = DigitalOutputDevice(27)\nstandby.on()\nsample = navigation.read()\n');l.runner.tick(0);
    assert.equal(l.runner.running,false);assert.equal(l.runner.lastError?.name,'OSError');assert.match(l.runner.lastError.message,/传感器帧无效/);
    assert.equal(l.circuit.outputs.size,0);assert.ok(l.stops.includes('error'));
  }
});

test('sensor GPIO output reconfiguration after an earlier successful sample fails on the next read',()=>{
  for(const pin of [5,6,16,26]){
    const l=lab();
    l.runner.start(`from gpiozero import DigitalOutputDevice\nfrom pi_lab import navigation\nsample = navigation.read()\noutput = DigitalOutputDevice(${pin})\noutput.on()\nsample = navigation.read()\n`);l.runner.tick(0);
    assert.equal(l.runner.lastError?.name,'OSError');assert.match(l.runner.lastError.message,/不能配置为输出/);assert.equal(l.circuit.outputs.size,0);
  }
});

test('enabled IMU rejects SDA or SCL reused as a generic GPIO output after sampling',()=>{
  for(const pin of [2,3]){
    const l=lab({useImu:true});
    l.runner.start(`from gpiozero import DigitalOutputDevice\nfrom pi_lab import navigation\nsample = navigation.read()\noutput = DigitalOutputDevice(${pin})\noutput.on()\nsample = navigation.read()\n`);l.runner.tick(0);
    assert.equal(l.runner.lastError?.name,'OSError',`GPIO${pin} must remain available to the enabled I²C sensor`);
    assert.equal(l.circuit.outputs.size,0);assert.ok(l.stops.includes('error'));
  }
});

test('old rover scenarios keep their legacy arena API and have no navigation sensor model',()=>{
  for(const lesson of ROVER_LESSONS){const rover=new RoverWorld(lesson.project.rover);assert.equal(rover.sensors,null);assert.equal(rover.getArena().x,rover.x);assert.throws(()=>navigationMission(rover.config),/编码器反馈/);}
  const disabled=new RoverWorld();assert.equal(disabled.sensors,null);assert.equal(disabled.enabled,false);
});
