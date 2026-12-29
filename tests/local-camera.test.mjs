import test from 'node:test';
import assert from 'node:assert/strict';
import {mediaName, recordVideo, bindShutter} from '../dist/local-camera.js';

test('file extension matches the actual encoded media',()=>{
  const stamp = new Date('2026-12-29T03:01:02.003Z');
  for(const [type,ext] of [['image/jpeg','jpg'],['video/webm;codecs=vp8','webm'],['video/mp4','mp4']]) {
    assert.equal(mediaName(new Blob(['data'],{type}),stamp),
      (ext==='jpg'?'IMG_':'VID_')+'20261229_030102003Z.'+ext);
  }
  assert.throws(()=>mediaName(new Blob([])),/未知/);
});

test('recorder falls back to WebM, waits for final chunk and stops once',async t=>{
  let instance;
  class FakeRecorder {
    static isTypeSupported(type) {return type.startsWith('video/webm');}
    constructor(stream,options) {instance=this;this.mimeType=options.mimeType;}
    start() {this.state='recording';}
    stop() {this.state='inactive';}
  }
  globalThis.MediaRecorder = FakeRecorder;
  t.after(()=>delete globalThis.MediaRecorder);
  let result,stops=0;
  const callbacks={onStopping:()=>stops++,onComplete:b=>result=b,onError:assert.fail};
  assert.throws(()=>recordVideo({getAudioTracks:()=>[{}]},callbacks),/静音/);
  const recorder=recordVideo({getAudioTracks:()=>[]},callbacks);
  instance.ondataavailable({data:new Blob(['a'])});
  recorder.stop();
  recorder.stop();
  assert.equal(stops,1);
  assert.equal(result,undefined);
  instance.ondataavailable({data:new Blob(['b'])});
  instance.onstop();
  assert.equal(result.type,'video/webm');
  assert.equal(await result.text(),'ab');
});

test('encoder error and empty recording do not report a saved clip',t=>{
  let instance;
  globalThis.MediaRecorder=class {
    constructor(){instance=this;}
    start(){this.state='recording';}
    stop(){this.state='inactive';}
  };
  t.after(()=>delete globalThis.MediaRecorder);
  const problems=[];
  function begin(){return recordVideo({getAudioTracks:()=>[]},{
    onStopping(){},onComplete:assert.fail,onError:e=>problems.push(e.message),
  });}
  begin();
  instance.onerror();
  instance.onstop();
  begin().stop();
  instance.onstop();
  assert.equal(problems.length,2);
});

test('local shutter: cancel, short press, long press, release and press to stop',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  globalThis.window={addEventListener(){}};
  t.after(()=>delete globalThis.window);
  const button={classList:{add(){},remove(){}},setPointerCapture(){}};
  const e={button:0,pointerId:1,isPrimary:true};
  const actions=[];
  bindShutter(button,{photo:()=>actions.push('photo'),start:()=>actions.push('start'),
    recording:()=>actions.at(-1)==='start',stop:()=>actions.push('stop')});
  button.onpointerdown(e);
  button.onpointercancel(e);
  t.mock.timers.tick(2001);
  assert.deepEqual(actions,[]);
  button.onpointerdown(e);
  button.onpointerup(e);
  button.onpointerdown(e);
  t.mock.timers.tick(1999);
  assert.deepEqual(actions,['photo']);
  t.mock.timers.tick(1);
  button.onpointerup(e);
  assert.deepEqual(actions,['photo','start']);
  button.onpointerdown(e);
  t.mock.timers.tick(2100);
  button.onpointerup(e);
  assert.deepEqual(actions,['photo','start','stop']);
});
