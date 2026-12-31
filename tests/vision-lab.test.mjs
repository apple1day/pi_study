import test from 'node:test';
import assert from 'node:assert/strict';
import {VisionLab} from '../dist/vision-lab.js';
import {normalizeVisionConfig, analyzeVisionFrame} from '../dist/vision-model.js';

// The controller can be exercised with browser boundaries replaced by narrow
// fakes. Pixel analysis remains real; no camera or browser permission is needed.
function controller(overrides = {}) {
  return Object.assign(Object.create(VisionLab.prototype), {
    config: normalizeVisionConfig(), active:true, disposed:false, source:'camera',
    pending:false, running:false, generation:0, frameRequest:null,
    stream:null, image:null, imageName:'', objectUrl:null,
    previous:null, lastResult:null, lastVideoTime:-1,
    records:[], lastRecordTime:-Infinity,
    video:{srcObject:null,pause(){},async play(){}},
    host:{removeEventListener(){},replaceChildren(){}},
    cancelFrame(){}, updateControls(){}, syncConfigControls(){},
    parameterError(message){this.parameterMessage=message;},
    setStatus(message,state){this.statusMessage=message;this.statusState=state;},
    onConfigChange(config){this.savedConfig=config;},
    ...overrides,
  });
}

function installGlobals(t, globals) {
  const previous = new Map();
  for (const [key,value] of Object.entries(globals)) {
    previous.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
  }
  t.after(() => {
    for (const [key,descriptor] of previous) {
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  });
}

function pixelFrame() {
  const width=20,height=20,data=new Uint8ClampedArray(width*height*4).fill(255);
  for(let y=4;y<10;y++)for(let x=2;x<8;x++)data.set([228,91,69,255],(y*width+x)*4);
  return {width,height,data};
}

test('changing mode on a paused camera frame recomputes pixels and resets the motion baseline', t => {
  installGlobals(t,{ImageData:class {constructor(data,width,height){Object.assign(this,{data,width,height});}}});
  const frame=pixelFrame();
  const nodes=Object.fromEntries(['frameInfo','coverage','center','error','direction','snapshot','recordCount','export'].map(key=>[key,{}]));
  let latestMask;
  const lab=controller({
    raw:{width:frame.width,height:frame.height},
    rawContext:{getImageData:()=>frame},
    previewContext:{drawImage(){}},maskContext:{putImageData(image){latestMask=image.data;}},
    nodes,drawOverlay(){},previous:frame,
    lastResult:analyzeVisionFrame(frame,{mode:'color'}),
  });
  assert.equal(lab.lastResult.status,'detected');
  lab.applyConfig({...lab.config,mode:'motion'});
  assert.equal(lab.config.mode,'motion');
  assert.equal(lab.lastResult.mode,'motion');
  assert.equal(lab.lastResult.status,'waiting');
  assert.equal(lab.previous,null);
  assert.equal(lab.lastResult.centroid,null);
  assert.equal(lab.lastResult.steering,'stop');
  assert.equal(nodes.center.textContent,'—');
  assert.equal(latestMask[(4*20+2)*4],0,'old red target mask is cleared');
  assert.equal(lab.running,false,'changing a paused frame does not reopen capture');
  lab.applyConfig({...lab.config,mode:'line'});
  assert.equal(lab.lastResult.mode,'line');
  assert.equal(lab.lastResult.status,'lost');
  assert.equal(lab.lastResult.centroid,null);
  assert.equal(lab.savedConfig.mode,'line');
  assert.equal(lab.parameterMessage,'');
});

test('a pending camera authorization is single-flight and a late stream is stopped after leaving', async t => {
  let resolvePermission,requests=0,stopped=0;
  installGlobals(t,{
    window:{isSecureContext:true},document:{hidden:false},
    navigator:{mediaDevices:{getUserMedia(options){requests++;assert.equal(options.audio,false);return new Promise(resolve=>{resolvePermission=resolve;});}}},
  });
  const lab=controller();
  const first=lab.startCamera();
  assert.equal(lab.pending,true);
  await lab.startCamera();
  assert.equal(requests,1);
  lab.setActive(false);
  assert.equal(lab.pending,false);
  resolvePermission({getTracks:()=>[{stop(){stopped++;}}]});
  await first;
  assert.equal(stopped,1);
  assert.equal(lab.stream,null);
  assert.equal(lab.video.srcObject,null);
  assert.equal(lab.running,false);
  assert.equal(lab.active,false);
});

test('pausing camera analysis releases every track and clears its previous frame', () => {
  let stopped=0;
  const lab=controller({running:true,previous:pixelFrame(),stream:{getTracks:()=>[{stop(){stopped++;}},{stop(){stopped++;}}]}});
  lab.pause();
  assert.equal(stopped,2);
  assert.equal(lab.stream,null);
  assert.equal(lab.previous,null);
  assert.equal(lab.running,false);
  assert.match(lab.statusMessage,/摄像头已释放/);
});

test('snapshot naming belongs to the frame requested, even when the source changes before encoding finishes', t => {
  let timestamp=1234,finishEncoding,downloaded;
  t.mock.method(Date,'now',()=>timestamp);
  const lab=controller({source:'demo',lastResult:{mode:'color'},nodes:{preview:{toBlob(callback,type){assert.equal(type,'image/png');finishEncoding=callback;}}},download(blob,filename){downloaded={blob,filename};}});
  lab.saveSnapshot();
  lab.source='camera';lab.config=normalizeVisionConfig({mode:'line'});timestamp=9876;
  const blob={encoded:true};finishEncoding(blob);
  assert.deepEqual(downloaded,{blob,filename:'pi-lab-color-demo-1234.png'});
});

test('destroy cancels late snapshot delivery and prevents stale input callbacks from saving changes', t => {
  installGlobals(t,{document:{removeEventListener(){}},window:{removeEventListener(){}}});
  let finishEncoding,downloads=0,saves=0;
  const lab=controller({lastResult:{mode:'color'},nodes:{preview:{toBlob(callback){finishEncoding=callback;}}},download(){downloads++;},onConfigChange(){saves++;}});
  lab.saveSnapshot();
  lab.destroy();
  finishEncoding({encoded:true});
  lab.applyConfig({mode:'line'});
  lab.handleChange({target:{dataset:{visionConfig:'hueTolerance'},value:'50'}});
  lab.handleClick({target:{closest(){throw new Error('disposed event must not inspect the DOM');}}});
  assert.equal(downloads,0);
  assert.equal(saves,0);
  assert.equal(lab.active,false);
  assert.equal(lab.disposed,true);
});

test('disabled inputs and disabled mode buttons do not change the project', () => {
  let saves=0;
  const lab=controller({onConfigChange(){saves++;}});
  lab.handleChange({target:{disabled:true,dataset:{visionConfig:'hueTolerance'},value:'50'}});
  const disabledMode={disabled:true,dataset:{visionMode:'line'}};
  lab.handleClick({target:{closest(selector){return selector==='[data-vision-mode]'?disabledMode:null;}}});
  assert.equal(saves,0);
  assert.equal(lab.config.mode,'color');
});

test('vision hardware instructions follow the active board, including non-Pi projects', () => {
  const nodes = {boardLabel:{},boardCable:{},connections:{}};
  const lab = controller({nodes, active:false});
  lab.setContext({board:'uno'});
  assert.match(nodes.boardLabel.textContent, /Arduino UNO/);
  assert.doesNotMatch(nodes.boardCable.textContent, /15–15/);
  lab.setContext({board:'pi5'});
  assert.match(nodes.boardCable.textContent, /15–22/);
  lab.setContext({board:'pi4b'});
  assert.match(nodes.boardCable.textContent, /15–15/);
});
