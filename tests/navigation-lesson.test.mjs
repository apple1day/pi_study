import test from 'node:test';
import assert from 'node:assert/strict';
import {PythonRunner} from '../dist/python.js';
import {Circuit,COMPONENTS} from '../dist/simulator.js';
import {RoverWorld} from '../dist/rover-world.js';
import {navigationCallbacks} from '../dist/navigation-bridge.js';
import {NAVIGATION_LESSON} from '../dist/navigation-lesson.js';

const clone=value=>JSON.parse(JSON.stringify(value));
function openNavigation({board='pi4b',parameters={},changeProject=()=>{},code=NAVIGATION_LESSON.code,productionBudget=false}={}) {
  const project=clone(NAVIGATION_LESSON.project);project.board=board;
  Object.assign(project.rover.navigation,parameters);changeProject(project);
  const circuit=new Circuit(project),world=new RoverWorld(project.rover),logs=[],paths=[];
  const callbacks=navigationCallbacks(world,circuit);
  let arenaReads=0;
  const runner=new PythonRunner({
    ...callbacks,configurePin:(...args)=>circuit.configurePin(...args),setPin:(...args)=>circuit.setPin(...args),readPin:p=>circuit.readPin(p),
    readDistance:(...args)=>circuit.readDistance(...args),
    navigationPath:path=>{paths.push(clone(path));callbacks.navigationPath(path);},
    getArena:()=>{arenaReads++;throw new Error('Truth pose is forbidden');},
    log:text=>logs.push(String(text)),onStop:()=>{circuit.reset();world.leftSpeed=0;world.rightSpeed=0;},
  });
  if(!productionBudget)runner.maxMillisPerTick=1000;
  circuit.setDistance(project.rover.sensorId,world.distanceCm);
  runner.start(code);runner.tick(0);
  const speeds=()=>{const state=circuit.evaluate();return [state.components.motor_left.speed,state.components.motor_right.speed];};
  const step=(dt=.04)=>{const [left,right]=speeds();world.step(dt,left,right);circuit.setDistance(project.rover.sensorId,world.distanceCm);runner.tick(dt);};
  const until=(predicate,limit=5000)=>{let count=0;while(runner.running&&!predicate()&&count++<limit)step();return count;};
  const finish=(limit=8000)=>{const count=until(()=>!runner.running,limit);assert.equal(runner.running,false,'navigation must terminate');return count;};
  return {project,circuit,world,runner,logs,paths,speeds,step,until,finish,arenaReads:()=>arenaReads};
}
function stopped(lab){assert.deepEqual(lab.speeds(),[0,0]);assert.equal(lab.circuit.outputs.get(27)||0,0);}

test('new lesson component bounds and source keep feedback wiring and truth separation explicit',()=>{
  for(const part of NAVIGATION_LESSON.project.components){const c=COMPONENTS[part.type];assert.ok(c,part.type);assert.ok(part.x>=15&&part.x+c.width<=1050,part.id+' x');assert.ok(part.y>=60&&part.y+c.height<=590,part.id+' y');}
  assert.doesNotMatch(NAVIGATION_LESSON.code,/\barena\b|\bworld\b/);
  assert.match(NAVIGATION_LESSON.code,/navigation\.read\(\)/);
  assert.match(NAVIGATION_LESSON.code,/robot\.value = outputs/);
});

test('Pi 4B navigation reaches goal from encoder feedback with production interpreter budgets',()=>{
  const lab=openNavigation({productionBudget:true});
  assert.equal(lab.runner.maxStepsPerTick,1500);assert.equal(lab.runner.maxMillisPerTick,6);
  lab.finish();
  assert.equal(lab.runner.lastError,null,lab.runner.lastError?.toString());
  assert.equal(lab.arenaReads(),0);assert.equal(lab.world.arrived,true);assert.equal(lab.world.collisionCount,0);
  assert.ok(Math.hypot(lab.world.x-lab.world.estimate.x,lab.world.y-lab.world.estimate.y)<.5);
  assert.ok(lab.world.travelled>400);assert.equal(lab.paths.length,1);
  assert.match(lab.world.status,/估算已到达/);stopped(lab);
});

test('Pi 5 with IMU replans around an unseen dynamic obstacle and still reaches the goal',()=>{
  const lab=openNavigation({board:'pi5',parameters:{useImu:true,obstacleAt:5,leftGain:.8,rightGain:1.2}});
  lab.finish();
  assert.equal(lab.runner.lastError,null,lab.runner.lastError?.toString());
  assert.equal(lab.world.arrived,true);assert.equal(lab.world.collisionCount,0);assert.equal(lab.arenaReads(),0);
  assert.equal(lab.project.rover.map[2][4],'0','surveyed mission map is not magically updated');
  assert.equal(lab.world.groundMap[2][4],'1');assert.equal(lab.runner.env.get('grid')[2][4],1,'robot adds the obstacle through sonar observation');
  assert.ok(lab.paths.length>=2);assert.ok(lab.paths[0].some(([r,c])=>r===2&&c===4));
  assert.ok(!lab.paths.at(-1).some(([r,c])=>r===2&&c===4));
  assert.ok(lab.paths.at(-1).some(([r,c])=>r===3&&c===5),'new route uses the alternative opening');
  stopped(lab);
});

test('slip produces a genuine divergence between truth and estimate',()=>{
  const lab=openNavigation({parameters:{slip:15,useImu:true}});
  lab.until(()=>lab.world.travelled>50);
  assert.ok(lab.world.travelled>50);assert.equal(lab.runner.lastError,null);
  assert.ok(Math.hypot(lab.world.x-lab.world.estimate.x,lab.world.y-lab.world.estimate.y)>5);
  assert.ok(lab.world.trace.length>10&&lab.world.estimatedTrace.length>10);
  lab.runner.stop();stopped(lab);
});

test('no reachable path stops before any motion or falsely drawn route',()=>{
  const lab=openNavigation({changeProject(project){project.rover.map=project.rover.map.map(row=>row.slice(0,5)+'1'+row.slice(6));}});
  lab.finish();assert.equal(lab.runner.lastError,null);
  assert.match(lab.world.status,/没有可达路径/);assert.equal(lab.world.travelled,0);assert.equal(lab.paths.length,0);stopped(lab);
});

test('missing encoder or required IMU wires fail closed through the real bridge',()=>{
  for(const terminal of ['encoder_left:A','encoder_right:B','encoder_left:VCC','imu1:SDA']){
    const lab=openNavigation({parameters:{useImu:true},changeProject(project){project.wires=project.wires.filter(w=>w.from!==terminal&&w.to!==terminal);}});
    lab.finish(30);assert.equal(lab.runner.lastError?.name,'OSError',terminal);
    assert.equal(lab.world.travelled,0);stopped(lab);
  }
});

test('frozen and stale encoder feedback causes timely stopping during real motion',()=>{
  for(const fault of ['both','left','stale']){
    const lab=openNavigation();lab.until(()=>lab.world.travelled>10);
    assert.ok(lab.world.travelled>10);const start=lab.world.elapsed;
    lab.world.sensors.setFault(fault);lab.finish(150);
    assert.ok(lab.world.elapsed-start<6);assert.match(lab.world.status,/无反馈|时间戳|周期超时|停止|停车/);stopped(lab);
  }
});

test('navigation and arena cannot expose the live truth pose in this lesson',()=>{
  for(const code of ['from pi_lab import navigation\nprint(navigation.x)','from pi_lab import navigation\nprint(navigation.heading)','from pi_lab import arena\nprint(arena.x)']){
    const lab=openNavigation({code});lab.finish(10);
    assert.ok(lab.runner.lastError);assert.equal(lab.world.travelled,0);stopped(lab);
  }
});
