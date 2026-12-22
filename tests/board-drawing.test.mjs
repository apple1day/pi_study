import test from 'node:test';
import assert from 'node:assert/strict';
import { boardDrawingSVG, boardPartInfo } from '../dist/board-drawing.js';
import { BOARD_PROFILES } from '../dist/board-profiles.js';

// Inspect the public SVG interaction contract without maintaining a full artwork snapshot.
const partsOf=svg=>[...svg.matchAll(/<g\b([^>]*\bdata-board-part="([^"]+)"[^>]*)>([\s\S]*?)<\/g>/g)]
  .map(([,attributes,id,content])=>({attributes,id,content}));
const partOf=(svg,id)=>{const part=partsOf(svg).find(part=>part.id===id);assert.ok(part,`missing board part ${id}`);return part;};
const rectOf=part=>{
  const rect=part.content.match(/<rect\b([^>]*)>/);assert.ok(rect,`missing visible connector ${part.id}`);
  return Object.fromEntries(['x','y','width','height'].map(name=>{const value=rect[1].match(new RegExp(`\\b${name}="([^"]+)"`));assert.ok(value);return [name,Number(value[1])];}));
};
const textOf=(board,part)=>boardPartInfo(board,part).text.join('\n');

test('drawing selection defaults to Pi 4B and rejects unsupported board IDs without falling back silently',()=>{
  assert.equal(boardDrawingSVG(),boardDrawingSVG('pi4b'));
  assert.match(boardDrawingSVG('pi4b'),/data-board-id="pi4b"/);
  assert.match(boardDrawingSVG('pi5'),/data-board-id="pi5"/);
  for(const id of [null,'pi5b','unknown',false,{},['pi5'],'pi5" onload="alert(1)']){
    assert.throws(()=>boardDrawingSVG(id),/主板版本/);
    assert.throws(()=>boardPartInfo(id,'header'),/主板版本/);
  }
});

test('artwork identifies the selected processor and only exposes interfaces present on that generation',()=>{
  const pi4=boardDrawingSVG('pi4b'),pi5=boardDrawingSVG('pi5');
  assert.match(pi4,/>Raspberry Pi 4B</);assert.match(pi4,/>BCM2711</);assert.match(pi4,/>LPDDR4</);
  assert.match(pi5,/>Raspberry Pi 5</);assert.match(pi5,/>BCM2712</);assert.match(pi5,/>LPDDR4X</);assert.match(pi5,/>RP1</);
  assert.doesNotMatch(pi4,/>RP1</);assert.doesNotMatch(pi5,/Raspberry Pi 5B/);
  const ids4=new Set(partsOf(pi4).map(part=>part.id)),ids5=new Set(partsOf(pi5).map(part=>part.id));
  for(const id of ['header','wireless','power','hdmi','cpu','ram','usb2','usb3','ethernet']){
    assert.ok(ids4.has(id),`Pi 4B ${id}`);assert.ok(ids5.has(id),`Pi 5 ${id}`);
  }
  for(const id of ['dsi','csi','audio']){assert.ok(ids4.has(id));assert.ok(!ids5.has(id));}
  for(const id of ['rp1','pcie','mipi0','mipi1','fan','rtc','uart','power-button']){assert.ok(ids5.has(id));assert.ok(!ids4.has(id));}
});

test('the electrical header stays registered across boards and decorative ports do not create duplicate GPIO terminals',()=>{
  const pi4=boardDrawingSVG('pi4b'),pi5=boardDrawingSVG('pi5');
  assert.deepEqual(rectOf(partOf(pi4,'header')),rectOf(partOf(pi5,'header')),'board switching must not move the background under existing GPIO wires');
  for(const svg of [pi4,pi5]){
    assert.doesNotMatch(svg,/\bdata-endpoint\s*=/,'app.js owns the 40 electrical endpoints');
    assert.doesNotMatch(svg,/\bclass="[^"]*\bterminal\b/,'decorative contacts must not become extra wiring targets');
    assert.match(svg,/PIN 1/,'physical pin 1 remains identifiable');
    const ids=partsOf(svg).map(part=>part.id);
    assert.equal(new Set(ids).size,ids.length,'each descriptive interface has one click target');
  }
});

test('USB 2 and Ethernet swap their visible top/bottom positions while USB 3 remains between them',()=>{
  const verticalOrder=board=>{
    const svg=boardDrawingSVG(board);
    return ['usb2','usb3','ethernet'].sort((a,b)=>rectOf(partOf(svg,a)).y-rectOf(partOf(svg,b)).y);
  };
  assert.deepEqual(verticalOrder('pi4b'),['ethernet','usb3','usb2']);
  assert.deepEqual(verticalOrder('pi5'),['usb2','usb3','ethernet']);
});

test('every displayed interface is keyboard reachable and resolves to a readable, generation-specific explanation',()=>{
  for(const board of ['pi4b','pi5'])for(const part of partsOf(boardDrawingSVG(board))){
    assert.match(part.attributes,/\brole="button"/);
    assert.match(part.attributes,/\btabindex="0"/);
    assert.match(part.attributes,/\baria-label="[^"]+"/);
    assert.match(part.content,/<title>[^<]+<\/title>/);
    const info=boardPartInfo(board,part.id);
    assert.ok(typeof info.title==='string'&&info.title.length>0);
    assert.ok(Array.isArray(info.text)&&info.text.length>0);
    assert.ok(info.text.every(text=>typeof text==='string'&&text.trim().length>0));
    assert.doesNotMatch(info.title,/主板结构$/,'displayed ports should not use the generic unknown-port explanation');
  }
});

test('interface explanations distinguish unchanged GPIO wiring from Pi 5 UART, I/O and connector changes',()=>{
  for(const board of ['pi4b','pi5']){
    assert.match(textOf(board,'header'),/GPIO17.*物理 11 针/);
    assert.match(textOf(board,'header'),/3\.3V.*不耐 5V/);
    assert.match(textOf(board,'ram'),/不分配或仿真整块板载内存/);
  }
  assert.match(textOf('pi5','cpu'),/RP1/);
  assert.match(textOf('pi5','uart'),/\/dev\/serial0.*UART10/);
  assert.match(textOf('pi5','uart'),/不是 40 针排针上的物理 8 \/ 10/);
  assert.match(textOf('pi5','uart'),/GPIO14 \/ 15.*RP1 UART0/);
  assert.match(textOf('pi5','mipi0'),/22 针/);
  assert.match(textOf('pi4b','csi'),/15 针/);
  assert.match(textOf('pi5','power-button'),/不会运行或停止教学程序/);
  assert.match(textOf('pi4b','audio'),/Pi 5 取消了这一插孔/);
  assert.match(textOf('pi5','rp1'),/GPIO Zero \+ lgpio/);
  assert.match(textOf('pi5','rp1'),/不要固定 gpiochip4 或 gpiochip0/);
});

test('unknown or wrong-generation interfaces get a safe fallback and returned descriptions do not share mutable state',()=>{
  const before=JSON.stringify(BOARD_PROFILES);
  for(const [board,part] of [['pi4b','rp1'],['pi5','audio'],['pi5','__proto__'],['pi5','constructor'],['pi5',undefined]]){
    const info=boardPartInfo(board,part);
    assert.match(info.title,/主板结构$/);
    assert.match(info.text.join('\n'),/教学布局示意图/);
  }
  const info=boardPartInfo('pi5','uart');info.text.push('caller-only note');info.title='changed';
  const fresh=boardPartInfo('pi5','uart');
  assert.notEqual(fresh.title,'changed');assert.ok(!fresh.text.includes('caller-only note'));
  assert.equal(JSON.stringify(BOARD_PROFILES),before);
  assert.equal(boardDrawingSVG('pi5'),boardDrawingSVG('pi5'));
});
