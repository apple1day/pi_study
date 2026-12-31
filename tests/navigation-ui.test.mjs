import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { NAVIGATION_LESSON } from '../dist/navigation-lesson.js';
import { RoverWorld } from '../dist/rover-world.js';
import { Circuit } from '../dist/simulator.js';
import { PythonRunner } from '../dist/python.js';
import { roverCommand, validateRoverControls } from '../dist/rover-controls.js';

// Execute the app's actual event code with narrow DOM stubs. This is not a
// browser layout/rendering test; the physics, generated source and runner are real.
const app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
const manualHandler = app.slice(app.indexOf('function runRoverCommand('), app.indexOf('function writeRoverCode('));
const obstacleHandler = app.match(/\$\('navigationAddObstacle'\)\.onclick=\(\)=>\{[\s\S]*?\n\};/)[0];

function context() {
  const project=structuredClone(NAVIGATION_LESSON.project);project.rover.navigation.rightGain=1;
  const world=new RoverWorld(project.rover),circuit=new Circuit(project),nodes=new Map(),notices=[];
  const controls=validateRoverControls({speed:40,duration:1});
  const runner=new PythonRunner({configurePin:(...args)=>circuit.configurePin(...args),setPin:(...args)=>circuit.setPin(...args),onStop:()=>circuit.reset()});runner.maxMillisPerTick=1000;
  const fields={obstacleRow:{value:'3'},obstacleCol:{value:'5'}};
  const c={
    roverWorld:world,circuit,runner,roverCommand,runtimeMode:'program',programState:'idle',startedSource:'',roverEditMode:'observe',roverPane:'drive',manualAction:'',dirty:false,
    $:id=>{if(!nodes.has(id))nodes.set(id,{value:'',onclick:null});return nodes.get(id);},
    document:{querySelector:selector=>fields[selector.match(/data-navigation-param="([^"]+)"/)[1]]},
    saveRoverControls:()=>controls,readRoverControls:()=>controls,refreshRoverCommand:()=>{},roverBindingError:()=>'',syncRoverSensor:()=>{},
    renderCircuit:()=>{},renderRover:()=>{},renderCode:()=>{},renderLogs:()=>{},addLog:()=>{},
    roverFormError:error=>notices.push(error.message),toast:message=>notices.push(message),
  };
  let resets=0;
  c.resetRuntime=()=>{resets++;runner.stop();circuit.reset();c.runtimeMode='program';};
  c.handleRuntimeError=error=>{notices.push(error.message);runner.stop();circuit.reset();};
  vm.createContext(c);vm.runInContext(manualHandler+'\n'+obstacleHandler,c);
  return {world,circuit,runner,fields,nodes,notices,c,get resets(){return resets;}};
}

test('manual trial after navigation sampling lasts its full duration and stops through generated GPIO code',()=>{
  const l=context();l.world.sensors.read();assert.equal(l.world.sensors.feedbackActive,true);
  const start=l.world.x;l.c.runRoverCommand('forward');
  assert.equal(l.world.sensors.feedbackActive,false);assert.equal(l.runner.running,true);
  for(let i=0;i<55;i++){
    const state=l.circuit.evaluate();l.world.step(.02,state.components.motor_left.speed,state.components.motor_right.speed);l.runner.tick(.02);
  }
  assert.equal(l.world.navigationStop,'');assert.equal(l.runner.running,false);assert.equal(l.runner.lastError,null);
  assert.ok(Math.abs(l.world.x-start-12)<.3,`full one-second trial moved ${l.world.x-start} cm`);
  assert.equal(l.circuit.evaluate().components.motor_left.speed,0);assert.equal(l.circuit.evaluate().components.motor_right.speed,0);
  assert.deepEqual(l.notices,[]);
});

test('switching to manual does not clear an already latched navigation fault',()=>{
  const l=context();l.world.sensors.read();l.world.navigationStop='反馈超时';
  l.c.runRoverCommand('forward');
  assert.equal(l.runner.running,false);assert.equal(l.world.navigationStop,'反馈超时');assert.equal(l.circuit.outputs.size,0);
  assert.ok(l.notices.some(message=>message.includes('先复位位置')));
});

test('immediate obstacle uses current row/column fields and does not stop the running program or edit its mission map',()=>{
  const l=context();l.fields.obstacleRow.value='4';l.fields.obstacleCol.value='4';
  l.runner.start('from time import sleep\nsleep(10)\n');l.runner.tick(0);
  l.nodes.get('navigationAddObstacle').onclick();
  assert.equal(l.world.groundMap[3][3],'1');assert.equal(l.world.groundMap[2][4],'0');assert.equal(l.world.config.map[3][3],'0');
  assert.equal(l.resets,0);assert.equal(l.runner.running,true);assert.deepEqual(l.notices,[]);
  assert.match(l.world.obstacleNotice,/第 4 行、第 4 列/);
});

test('invalid immediate-obstacle fields leave environment and active program unchanged',()=>{
  for(const [row,col] of [['','5'],['Infinity','5'],['3','NaN'],['0','5'],['9','5'],['3','13'],['3.5','5']]){
    const l=context(),before=[...l.world.groundMap];l.fields.obstacleRow.value=row;l.fields.obstacleCol.value=col;
    l.runner.start('from time import sleep\nsleep(10)\n');l.runner.tick(0);
    l.nodes.get('navigationAddObstacle').onclick();
    assert.deepEqual(l.world.groundMap,before);assert.equal(l.resets,0);assert.equal(l.runner.running,true);assert.match(l.notices[0],/障碍行列应为整数/);
  }
});
