import { navigationCallbacks } from '../dist/navigation-bridge.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BOARD_ID, BOARD_PROFILES, BOARD_COMPARISON_ROWS, BOARD_SOURCES,
  normalizeBoardId, getBoardProfile, boardPinInfo, hardwareGuidanceForBoard,
} from '../dist/board-profiles.js';
import { PINS, Circuit, activateBoardPins } from '../dist/simulator.js';
import { boardConnectionRows, boardGuideMarkdown, pinNumberingInfo } from '../dist/board-learning.js';
import { LESSONS } from '../dist/lessons.js';
import { PythonRunner } from '../dist/python.js';
import { RoverWorld } from '../dist/rover-world.js';
import { MechanismWorld } from '../dist/mechanism-world.js';
import { renderCameraFrame, qrTextInView } from '../dist/camera-bridge.js';

const clone=value=>JSON.parse(JSON.stringify(value));
const pinFor=num=>PINS.find(pin=>pin.num===num);

test('old projects default to Pi 4B while explicit malformed or unsupported boards are rejected',()=>{
  assert.equal(DEFAULT_BOARD_ID,'pi4b');
  assert.equal(normalizeBoardId(undefined),'pi4b');
  assert.equal(normalizeBoardId('pi4b'),'pi4b');
  assert.equal(normalizeBoardId('pi5'),'pi5');
  for(const value of [null,false,5,'','pi5b','Pi5','PI4B','__proto__',{},['pi5']])assert.throws(()=>normalizeBoardId(value),/pi4b.*pi5/);
  assert.equal(getBoardProfile().id,'pi4b');
});

test('profiles are isolated immutable metadata and distinguish real I/O backends from shared teaching GPIO',()=>{
  assert.deepEqual(BOARD_PROFILES.map(board=>board.id),['pi4b','pi5','uno','esp32','stm32f103c8','pico','xiao_s3']);
  const pi4=getBoardProfile('pi4b'),pi5=getBoardProfile('pi5');
  assert.equal(pi4.soc,'BCM2711');assert.equal(pi5.soc,'BCM2712');
  assert.match(pi5.ioController,/RP1/);
  assert.equal(pi4.ramLabel,'4 GB');assert.equal(pi5.ramLabel,'4 GB');
  assert.match(pi5.simulationNote,/不模拟/);
  assert.ok(pi5.runtime.guidance.some(note=>/原 RPi.GPIO/.test(note)&&/不能/.test(note)));
  assert.ok(pi5.runtime.guidance.some(note=>/不要固定 gpiochip4 或 gpiochip0/.test(note)));
  assert.throws(()=>{pi5.runtime.guidance.push('change');},TypeError);
  assert.throws(()=>{pi5.soc='BCM2711';},TypeError);
  assert.notEqual(pi4.runtime.commands,pi5.runtime.commands);
  for(const id of ['uno','esp32','stm32f103c8','pico']){
    const board=getBoardProfile(id);
    assert.ok(board.soc&&board.cpu&&board.ioController&&board.powerInput&&board.headerNote&&board.simulationNote,id);
    assert.ok([5,3.3].includes(board.vref),id+' vref');
    assert.ok(Number.isInteger(board.builtinLed?.num),id+' builtinLed');
    assert.ok(board.runtime.recommendedApi&&board.runtime.apiFile&&board.runtime.toolchain&&board.runtime.commands.length,id+' runtime');
  }
  assert.equal(getBoardProfile('uno').builtinLed.num,13);
  assert.equal(getBoardProfile('esp32').builtinLed.num,2);
  assert.equal(getBoardProfile('stm32f103c8').builtinLed.num,32);
  assert.ok(getBoardProfile('stm32f103c8').builtinLed.activeLow);
  assert.equal(getBoardProfile('pico').builtinLed.num,25);
  assert.equal(getBoardProfile('uno').vref,5);
  assert.equal(getBoardProfile('esp32').vref,3.3);
  assert.deepEqual(getBoardProfile('uno').runtime.recommendedApi,'Arduino C++（setup / loop）');
  assert.match(getBoardProfile('pico').runtime.recommendedApi,/MicroPython/);
  const references=new Set(BOARD_SOURCES.map(source=>source.id));
  for(const row of BOARD_COMPARISON_ROWS){assert.ok(row.action);assert.ok(row.sourceIds.every(id=>references.has(id)));}
});

test('all 40 physical positions retain the same BCM/power/ground identity on both boards without changing the base map',()=>{
  const before=clone(PINS);
  const expectedNum=[null,null,2,null,3,null,4,14,null,15,17,18,27,null,22,23,null,24,10,null,9,25,11,8,null,7,0,1,5,null,6,12,13,null,19,16,26,20,null,21];
  for(const board of BOARD_PROFILES){
    const pins=PINS.map(pin=>boardPinInfo(board.id,pin));
    assert.equal(pins.length,40);
    assert.deepEqual(pins.map(pin=>pin.physical),Array.from({length:40},(_,i)=>i+1));
    if(board.id==='pi4b'||board.id==='pi5'){
      assert.deepEqual(pins.map(pin=>pin.num),expectedNum);
      assert.deepEqual(pins.filter(pin=>pin.kind==='power3').map(pin=>pin.physical),[1,17]);
      assert.deepEqual(pins.filter(pin=>pin.kind==='power5').map(pin=>pin.physical),[2,4]);
      assert.deepEqual(pins.filter(pin=>pin.kind==='gnd').map(pin=>pin.physical),[6,9,14,20,25,30,34,39]);
    }
    pins[2].functions.push('local view annotation');
  }
  assert.deepEqual(PINS,before);
  for(const value of [null,{}, {physical:0,kind:'gpio'},{physical:41,kind:'gpio'},{physical:3,kind:'unknown'}])assert.throws(()=>boardPinInfo('pi5',value),/排针/);
});

test('digital sensor wiring follows the active board while BCM examples remain Pi-specific', t => {
  t.after(() => activateBoardPins(DEFAULT_BOARD_ID));
  for (const {id:board} of BOARD_PROFILES) {
    activateBoardPins(board);
    const pi = board === 'pi4b' || board === 'pi5';
    const pin = kind => PINS.find(p => p.kind === kind);
    const signal = pin('gpio');
    const project = {
      board,
      components: [{id:'sensor', type:'ir_sensor', props:{triggered:true, activeLow:false}}],
      wires: [['gpio','OUT'], ['power3','VCC'], ['gnd','GND']].map(([kind,terminal]) =>
        ({from:`pi:${pin(kind).physical}`, to:`sensor:${terminal}`})),
    };
    const circuit = new Circuit(project);
    circuit.configurePin(signal.num, 'in', 'down');
    assert.equal(circuit.readPin(signal.num), 1, board);
    assert.deepEqual(circuit.evaluate().components.sensor.inputBcMs, [signal.num], board);
    const row = boardConnectionRows(project).find(row => row.to === 'sensor:OUT');
    assert.equal(row.codeNumber, signal.num, board);
    assert.equal(row.bcm, pi ? signal.num : null, board);
    assert.equal(boardGuideMarkdown({project}).includes('## 接线位置与代码 GPIO 编号'), pi, board);
    assert.equal(pinNumberingInfo(11).bcm, 17, board);
  }
});

test('PWM notes expose Pi 4 shared channels and Pi 5 independent RP1 channels without claiming teaching hardware PWM',()=>{
  const pi4=[12,13,18,19].map(bcm=>boardPinInfo('pi4b',pinFor(bcm)));
  const pi5=[12,13,18,19].map(bcm=>boardPinInfo('pi5',pinFor(bcm)));
  assert.deepEqual(pi4.map(pin=>pin.functions.find(name=>name.startsWith('PWM')).match(/通道 (\d)/)[1]),['0','1','0','1']);
  assert.deepEqual(pi5.map(pin=>pin.functions.find(name=>name.startsWith('PWM')).match(/通道 (\d)/)[1]),['0','1','2','3']);
  assert.ok(pi4.concat(pi5).every(pin=>pin.note.includes('教学 PWM 不声明使用硬件 PWM')));
  assert.match(boardPinInfo('pi5',pinFor(14)).functions.join(' '),/通道 2/);
  assert.match(boardPinInfo('pi5',pinFor(15)).functions.join(' '),/通道 3/);
});

test('Pi 5 pin annotations preserve common bus connections but warn about the separate default debug UART',()=>{
  for(const bcm of [2,3,7,8,9,10,11])assert.deepEqual(boardPinInfo('pi5',pinFor(bcm)).functions,pinFor(bcm).functions);
  for(const bcm of [14,15]){
    const pin=boardPinInfo('pi5',pinFor(bcm));
    assert.match(pin.note,/serial0.*独立调试 UART/);
    assert.match(pin.note,/8 \/ 10.*RP1 UART/);
  }
  assert.deepEqual(boardPinInfo('pi5',pinFor(4)).functions,[],'unverified old GPCLK annotation is not copied to RP1');
  assert.match(boardPinInfo('pi5',pinFor(4)).note,/不表示其它复用不可用/);
  assert.deepEqual([18,19,20,21].map(bcm=>boardPinInfo('pi5',pinFor(bcm)).functions.find(name=>name.startsWith('I²S'))),['I²S SCLK','I²S WS','I²S SDI0','I²S SDO0']);
});

test('real-machine commands mark lgpio selection as GPIO Zero-specific rather than a fix for RPi.GPIO',()=>{
  for(const board of BOARD_PROFILES.filter(board=>board.id==='pi4b'||board.id==='pi5')){
    const install=board.runtime.commands.find(item=>item.command.startsWith('sudo apt update'));
    assert.match(install.command,/python3-gpiozero python3-lgpio/);
    const launch=board.runtime.commands.find(item=>item.command.startsWith('GPIOZERO_PIN_FACTORY'));
    assert.equal(launch.command,'GPIOZERO_PIN_FACTORY=lgpio python3 main.py');
    assert.match(launch.note,/只为使用 gpiozero/);
    assert.match(launch.note,/不会.*RPi.GPIO/);
    assert.ok(!board.runtime.commands.some(item=>/chip\s*=\s*\d|gpiochip[04]/.test(item.command)));
  }
});

test('direct-import guidance flags Pi 5 RPi.GPIO and simulator-only pi_lab without rewriting the program',()=>{
  const code='from gpiozero import Servo\nimport RPi.GPIO as GPIO\nfrom smbus2 import SMBus\nfrom pi_lab import arena\n';
  const before=code,notes=hardwareGuidanceForBoard(code,'pi5');
  assert.equal(code,before);
  assert.equal(notes.length,5);
  const gpio=notes.find(note=>note.title==='检测到 RPi.GPIO 导入');
  assert.equal(gpio.level,'warning');assert.match(gpio.text,/不能转换这段代码/);assert.match(gpio.text,/不能.*混装/);
  assert.equal(notes.find(note=>note.title==='检测到模拟器专用 pi_lab').level,'warning');
  assert.match(notes.at(-1).text,/不分析动态导入或证明整段源码可在实机运行/);
  assert.equal(hardwareGuidanceForBoard(code,'pi4b').find(note=>note.title==='检测到 RPi.GPIO 导入').level,'info');
  assert.throws(()=>hardwareGuidanceForBoard(null,'pi5'),/源码/);
  assert.throws(()=>hardwareGuidanceForBoard('import gpiozero','pi5b'),/主板版本/);
});

test('import hints ignore comments, quoted documentation and unrelated module names',()=>{
  const source=`# import RPi.GPIO\ntext = "import gpiozero"\nnotes = '''\nfrom smbus2 import SMBus\nimport pi_lab\n'''\nmore = """\nimport RPi.GPIO\n"""\nimport gpiozero_fake\nfrom unrelated import RPi\n`;
  assert.equal(hardwareGuidanceForBoard(source,'pi5').length,1);
  for(const source of ['from RPi import GPIO','from RPi.GPIO import output','import time, RPi.GPIO as GPIO','from RPi import (GPIO, RPI_INFO)']){
    assert.ok(hardwareGuidanceForBoard(source,'pi5').some(note=>note.title==='检测到 RPi.GPIO 导入'),source);
  }
  assert.ok(hardwareGuidanceForBoard('from gpiozero.pins.lgpio import LGPIOFactory','pi5').some(note=>note.title==='检测到 gpiozero 导入'));
});

function startLesson(lesson,board){
  const project=clone(lesson.project);project.board=normalizeBoardId(board);
  const circuit=new Circuit(project),rover=new RoverWorld(project.rover),mechanism=new MechanismWorld(project.mechanism),logs=[];
  const syncInputs=()=>{for(const part of project.components.filter(part=>part.type==='hc_sr04'))circuit.setDistance(part.id,rover.enabled&&part.id===project.rover.sensorId?rover.distanceCm:part.props.distanceCm??100);};
  const runner=new PythonRunner({
    ...navigationCallbacks(rover,circuit),
    configurePin:(...args)=>circuit.configurePin(...args),setPin:(...args)=>circuit.setPin(...args),readPin:pin=>circuit.readPin(pin),
    getI2CAddresses:()=>circuit.getI2CAddresses(),readI2C:(...args)=>circuit.readI2C(...args),readDistance:(...args)=>circuit.readDistance(...args),
    getArena:()=>rover.getArena(),
    cameraFrame:()=>renderCameraFrame(rover),
    cameraQRText:()=>qrTextInView(rover),
    showPath:path=>rover.setPath(path),arenaStatus:text=>rover.setStatus(text),log:text=>logs.push(String(text)),
    onStop:()=>{if(rover.enabled)circuit.reset();},
  });
  runner.maxMillisPerTick=1000;syncInputs();runner.start(lesson.code);runner.tick(0);
  const advance=()=>{
    const state=circuit.evaluate();
    if(rover.enabled)rover.step(.05,state.components[project.rover.leftMotorId]?.speed||0,state.components[project.rover.rightMotorId]?.speed||0);
    syncInputs();runner.tick(.05);mechanism.step(.05,circuit.evaluate());
    assert.equal(runner.lastError,null,`${board}/${lesson.id}: ${runner.lastError}`);
  };
  return {project,circuit,rover,mechanism,runner,logs,advance};
}

test('all 20 GPIO and rover lesson programs retain identical electrical and scene behaviour on both board profiles without rewiring',()=>{
  assert.equal(LESSONS.length,28);
  const piLessons=LESSONS.filter(lesson=>!lesson.board&&!lesson.project.vision);
  assert.equal(piLessons.length,20);
  for(const lesson of piLessons){
    const before=clone(lesson),pi4=startLesson(lesson,'pi4b'),pi5=startLesson(lesson,'pi5');
    for(let frame=0;frame<40;frame++){pi4.advance();pi5.advance();}
    assert.equal(pi4.runner.lastError,null,lesson.id);assert.equal(pi5.runner.lastError,null,lesson.id);
    assert.deepEqual(pi4.project.wires,pi5.project.wires,lesson.id+' retains exact wire endpoints');
    assert.deepEqual(pi4.circuit.evaluate(),pi5.circuit.evaluate(),lesson.id+' shares the GPIO circuit model');
    assert.deepEqual(pi4.logs,pi5.logs,lesson.id+' executes the same source');
    assert.deepEqual(pi4.mechanism.snapshot(),pi5.mechanism.snapshot(),lesson.id+' has the same driven mechanism state');
    if(pi4.rover.enabled){assert.equal(pi4.rover.x,pi5.rover.x);assert.equal(pi4.rover.y,pi5.rover.y);assert.equal(pi4.rover.heading,pi5.rover.heading);}
    assert.deepEqual(lesson,before,'profile selection never rewrites the lesson template');
  }
});

test('switching project profile leaves a live wired output intact until the UI explicitly stops the runner',()=>{
  const lesson=LESSONS.find(item=>item.id==='blink'),lab=startLesson(lesson,'pi4b');
  const before=lab.circuit.evaluate();assert.equal(before.components.led1.on,true);
  const wireText=JSON.stringify(lab.project.wires);
  lab.project.board=normalizeBoardId('pi5');lab.circuit.setProject(lab.project);
  assert.deepEqual(lab.circuit.evaluate(),before,'board metadata does not invent a different voltage or rewire pins');
  assert.equal(JSON.stringify(lab.project.wires),wireText);
  lab.circuit.reset();assert.equal(lab.circuit.evaluate().components.led1.on,false,'the UI stop/reset remains the actual output release');
});


test('three visual lessons keep identical image settings and GPIO states while cameras use the selected board connector',()=>{
  const visual=LESSONS.filter(lesson=>lesson.project.vision);
  assert.equal(visual.length,3);
  assert.deepEqual(visual.map(lesson=>lesson.project.vision.mode),['color','motion','line']);
  for(const lesson of visual){
    const pi4=startLesson(lesson,'pi4b'),pi5=startLesson(lesson,'pi5');
    pi4.advance();pi5.advance();
    const a=pi4.circuit.evaluate(),b=pi5.circuit.evaluate();
    assert.equal(a.components.camera1.connection.portId,'csi');
    assert.equal(b.components.camera1.connection.portId,'cam0');
    assert.equal(a.components.camera1.cameraDesign,true);
    assert.equal(a.fault,false);assert.equal(b.fault,false);
    assert.deepEqual(a.pins,b.pins);
    assert.deepEqual(pi4.project.vision,pi5.project.vision);
    assert.deepEqual(pi4.logs,pi5.logs);
  }
});
