import { Bench, types, validate, pattern } from './bench.js?v=1.15.0';
import { renderBoard, boardBox, titles, colors } from './layout.js?v=1.15.0';
import { geometry } from './parts/geometry.js?v=1.15.0';
import { projectZip } from './archive.js?v=1.15.0';

const $ = id => document.getElementById(id);
const all = selector => document.querySelectorAll(selector);
const text = (id,v) => { if ($(id).textContent !== String(v)) $(id).textContent=v; };
const pressed = (el,value) => el.setAttribute('aria-pressed',String(!!value));
const files = ['sketch.ino','diagram.json','Display.h','Host.h','libraries.txt',
  'bridgecam.chip.c','bridgecam.chip.json','temple.chip.c','temple.chip.json','README.md','LICENSE'];
const offline = null;
const asset = name => offline ? offline.assets[name] : './parts/'+name+'.svg';
const canvas = document.createElement('canvas');
canvas.width=240; canvas.height=320;
const ctx=canvas.getContext('2d'), surface=ctx.createImageData(240,320);
const palette=['#091421','#2555ff','#19de64','#17ddfa','#ff4540','#e948df','#ffda35','#ffffff'];
const key='pi-lab-glasses-circuit-v1';
let kit, chips, factory, bench, code, compiled, selected=-1, pending='', scale=1.3;
let drag=null, shot=null, warned=false;
const revisions={}, historyStack=[];
const picture={M:[],E:[]};
let ink=4, alternate=false;

async function load() {
  if (offline) return offline.files;
  const result={};
  await Promise.all(files.map(async name=>{
    const r=await fetch('./kit/'+name,{cache:'no-cache'});
    if (!r.ok) throw Error('无法加载 '+name);
    result[name]=await r.text();
  }));
  return result;
}

function save() {
  try { localStorage.setItem(key, JSON.stringify({code,diagram:bench.snapshot()})); }
  catch { text('hint','本地存储不可用，建议导出工程'); }
}

function openFile() {
  const name=$('filename').value;
  $('source').readOnly=name!=='sketch.ino';
  $('source').value=name==='sketch.ino'?code:name==='diagram.json'?JSON.stringify(bench.snapshot(),null,2):kit[name];
  $('source').scrollTop=0;
  $('source').scrollLeft=0;
  lineNumbers();
}

function lineNumbers(){
  const count=$('source').value.split('\n').length;
  text('lines',Array.from({length:count},(_,i)=>i+1).join('\n'));
  $('lines').scrollTop=$('source').scrollTop;
}

function choose(tab) {
  for(const button of all('[data-tab]')){
    pressed(button,tab===button.dataset.tab);
    $(button.dataset.tab).hidden=tab!==button.dataset.tab;
  }
}

function drawCircuit() {
  $('circuit').setAttribute('viewBox',boardBox.join(' '));
  $('circuit').innerHTML=renderBoard(bench.diagram,chips,asset);
  revisions.L=revisions.R=-1;
  $('netlist').replaceChildren();
  bench.diagram.connections.forEach(([a,b,c],i)=>{
    const btn=document.createElement('button'),dot=document.createElement('i');
    dot.style.backgroundColor=Object.hasOwn(colors,c)?colors[c]:c;
    btn.append(dot,a+'  ↔  '+b);
    btn.onclick=()=>selectWire(i);
    $('netlist').append(btn);
  });
  if ($('filename').value==='diagram.json') openFile();
  selected=-1; pending='';
  selection();
  syncControls();
  paint();
}

function selection() {
  for(const el of all('[data-wire]')) el.classList.toggle('active',+el.dataset.wire===selected);
  for(const el of all('[data-pin]')) el.classList.toggle('active',el.dataset.pin===pending);
  for(const [i,button] of [...$('netlist').children].entries()) pressed(button,i===selected);
  $('disconnect').disabled=selected<0;
  $('undo').disabled=!historyStack.length;
  const link=bench.diagram.connections[selected];
  $('wirecolor').hidden=selected<0;
  for(const swatch of all('#swatches button')) pressed(swatch,selected>=0 && swatch.value===link?.[2]);
  const picker=$('pickcolor');
  if (selected>=0 && /^#[a-fA-F0-9]{6}$/.test(link?.[2])) picker.value=link[2];
  for(const pin of all('[data-pin]')) pin.classList.toggle('lit',selected>=0 && (pin.dataset.pin===link?.[0] || pin.dataset.pin===link?.[1]));
  text('hint',pending?'从 '+pending+' 接到… · Esc 取消':link?link[0]+'  ↔  '+link[1]:
    '17 个元件 · '+bench.diagram.connections.length+' 根线 · 点针脚接线，点线可断开');
}

function recolorWire(color) {
  if (selected<0) return;
  const i=selected;
  edit(()=>{ bench.diagram.connections[i][2]=color; });
  selected=i; pending='';
  selection();
}

function selectWire(i) {
  selected=i===selected ? -1 : i;
  pending='';
  if (selected>=0) {
    const [a,b]=bench.diagram.connections[selected];
    $('from').value=a; $('to').value=b;
  }
  selection();
}

function edit(change) {
  historyStack.push(structuredClone(bench.diagram));
  if (historyStack.length>40) historyStack.shift();
  change();
  bench.refresh();
  drawCircuit();
  if (bench.runner?.running) run(compiled);
  save();
}

function connect(a,b) {
  if(a===b || !bench.pins.has(a) || !bench.pins.has(b)) return;
  const links=bench.diagram.connections;
  if(links.some(([x,y])=>(a===x&&b===y)||(a===y&&b===x))) {
    text('hint','这两个端子已经连接'); return;
  }
  if(links.length>=180) {text('hint','本实验最多 180 根线');return;}
  edit(()=>links.push([a,b,'green',[]]));
}

function terminal(name) {
  selected=-1;
  if(!pending || pending===name) {
    pending=pending?'':name;
    $('from').value=name; selection(); return;
  }
  const from=pending;
  pending=''; $('to').value=name;
  selection();
  connect(from,name);
}

function fit() {
  const area=$('workarea');
  const aspect=boardBox[2]/boardBox[3];
  const width=Math.max(490,Math.min(area.clientWidth,area.clientHeight*aspect))*scale;
  $('paper').style.width=width+'px';
  $('paper').style.height=width/aspect+'px';
  text('zoom',Math.round(scale*100)+'%');
}

function syncControls() {
  for(const el of all('[data-sw]')) {
    const id=el.dataset.sw, value=bench.controls[id];
    pressed(el,value);
    $('part-'+id).setAttribute('href',asset(value?'switch-on':'switch'));
    $('lamp-'+id).setAttribute('fill',value?'#00c490':'#c2ccd2');
  }
  pressed($('fire'),shot);
  $('part-shutter').setAttribute('href',asset(shot?'button-on':'button'));
  for(const el of all('[data-dial]')) {
    const id=el.dataset.dial, value=bench.controls[id];
    el.value=value;
    text(id==='batL'?'setL':id==='batR'?'setR':'setExp',Math.round(value*100/1023)+'%');
    $('dial-'+id).setAttribute('transform','rotate('+(value*270/1023-135)+' 38 30)');
  }
}

function changeInput(id,v) {
  bench.set(id,v);
  if(id!=='shutter'){
    save();
    if($('filename').value==='diagram.json')openFile();
  }
  syncControls();
  paint();
}

function shutter(active) {
  if (!!active===!!shot) return;
  shot=active;
  changeInput('shutter',active);
}

// These are the controller RAM pixels. The UI never picks a picture based on switch state.
function screen(side) {
  const tft=bench.screens[side];
  const display=$('screen-lcd'+side);
  if(!tft.visible || bench.fault || !bench.powered('lcd'+side)) {
    display.removeAttribute('href');revisions[side]=-1;return;
  }
  if(tft.revision===revisions[side])return;
  for(let i=0,j=0;i<tft.pixels.length;i++,j+=4){
    const v=tft.pixels[i];
    surface.data[j]=(v>>11)*255/31;
    surface.data[j+1]=((v>>5)&63)*255/63;
    surface.data[j+2]=(v&31)*255/31;
    surface.data[j+3]=255;
  }
  ctx.putImageData(surface,0,0);
  display.setAttribute('href',canvas.toDataURL());
  revisions[side]=tft.revision;
}

function paint() {
  const run=bench.runner;
  const active=!!run?.running;
  const status=bench.fault?'接线故障':run?.error?'代码错误':!active?'已停止':run.paused?'已暂停':'运行中';
  $('pause').disabled=!active; $('stop').disabled=!active;
  $('step').disabled=!active || bench.fault;
  text('pause',run?.paused?'继续':'暂停'); text('state',status);
  text('run',active?'▶ 重新运行':'▶ 运行');
  text('editorStatus',$('source').readOnly?'只读':code!==compiled?'待运行':'第 '+(run?.line||1)+' 行');
  text('time',(run?.time || 0).toFixed(2)+' s');
  const mode=run?.env.get('mode');
  const modes=['电池耗尽','单色信息','充电 · 单色','电脑镜像','扩展显示','相机采样'];
  text('mode',bench.fault || !active?status:modes[mode]||'执行程序');
  for(const side of ['L','R']) {
    screen(side);
    const cell=bench.cells[side];
    const percent=Math.ceil(cell.charge*100/1023)+'%';
    const label=!cell.power?'断电':cell.plug?'USB':'BAT';
    text('soc-arm'+side,cell.power?percent:'—');
    text('soc'+side,side+' · '+label+' '+(cell.power?percent:'—'));
    text('spi'+side,'LCD '+side+' · '+bench.accepted[side].toLocaleString()+' B');
  }
  const light=bench.ledCurrent>0;
  const lamp=$('part-led'),lampUrl=asset(light?'led-on':'led');
  if(lamp.getAttribute('href')!==lampUrl) lamp.setAttribute('href',lampUrl);
  text('problems',[run?.error?.toString(), ...bench.problems].filter(Boolean).join('\n'));
  const log=bench.logs.slice(-12).join('\n');
  if($('serial').textContent!==log){text('serial',log);$('serial').scrollTop=$('serial').scrollHeight;}
  text('probes','D2–D6   '+[2,3,4,5,6].map(pin=>bench.input(pin)).join('   ')+'    低电平有效\n'+
    'A0  '+bench.read('uno:A0')+'   A1  '+bench.read('uno:A1')+'   A2  '+bench.read('uno:A2')+
    '\nD7  '+bench.input(7)+'    LED '+bench.ledCurrent.toFixed(2)+' mA   CAM '+bench.pixelCount+'/96');
  if(!$('spi').hidden) {
    text('stats','TX '+bench.sent.toLocaleString()+' B · SPI 字节记录 · RGB565');
    text('trace',bench.traces.slice(-18).reverse().map(t=>
      'D'+String(t.cs).padEnd(2)+' → '+(t.targets||'×').padEnd(2)+' '+(t.data?'数据':'命令')+' '+String(t.bytes).padStart(6)+' B   '+
      Array.from(t.head,b=>b.toString(16).padStart(2,'0')).join(' ')).join('\n'));
  }
  if (!warned && (run?.error || bench.fault)) choose('console');
  warned=Boolean(run?.error || bench.fault);
}

function run(program=code) {
  compiled=program;
  warned=false;
  try { bench.start(program); }
  catch(error){ bench.log(String(error));choose('console'); }
  text('receipt','');
  paint();
}

function mount(diagram,program) {
  const next=new Bench(diagram,chips);
  bench=next; code=program; shot=false; historyStack.length=0;
  $('filename').value='sketch.ino'; openFile();
  for(const id of ['from','to']) {
    $(id).replaceChildren(...Array.from(bench.pins,name=>new Option(name,name)));
  }
  $('to').selectedIndex=1;
  drawCircuit(); choose('console'); run();
}

function renderFrame() {
  const data=picture[$('channel').value], g=$('frame').getContext('2d');
  g.fillStyle='#384655';g.fillRect(0,0,240,160);
  data.forEach((p,i)=>{g.fillStyle=palette[p];g.fillRect(i%12*20,Math.floor(i/12)*20,19,19);});
  for(const b of $('palette').children) pressed(b,Number(b.value)===ink);
}

function initWireColors() {
  const palette=['red','orange','yellow','green','cyan','blue','purple','magenta','brown','black'];
  const hex={red:'#dc3748',orange:'#e5870b',yellow:'#e8b60c',green:'#009269',cyan:'#069cba',blue:'#2372d2',purple:'#8056d8',magenta:'#c53899',brown:'#8a5a2b',black:'#324151'};
  const wrap=$('swatches');
  for(const name of palette) {
    const b=document.createElement('button');
    b.value=name; b.style.backgroundColor=hex[name]; b.title=name;
    b.onclick=()=>recolorWire(name);
    wrap.append(b);
  }
  $('pickcolor').onchange=e=>recolorWire(e.target.value);
}

function initHost() {
  for(const channel of ['M','E']) picture[channel]=Array.from({length:96},(_,i)=>pattern(channel==='E',i,false));
  palette.forEach((c,i)=>{
    const b=document.createElement('button');b.value=i;b.style.backgroundColor=c;
    b.title='RGB '+i.toString(2).padStart(3,'0');
    b.onclick=()=>{ink=i;renderFrame();};$('palette').append(b);
  });
  const paintPixel=e=>{
    const rect=$('frame').getBoundingClientRect();
    const x=Math.floor((e.clientX-rect.left)*12/rect.width),y=Math.floor((e.clientY-rect.top)*8/rect.height);
    if(x>=0 && x<12 && y>=0 && y<8){picture[$('channel').value][y*12+x]=ink; renderFrame();}
  };
  $('frame').onpointerdown=e=>{e.target.setPointerCapture(e.pointerId);paintPixel(e);};
  $('frame').onpointermove=e=>{if(e.buttons)paintPixel(e);};
  $('channel').onchange=renderFrame;
  $('pattern').onclick=()=>{
    alternate=!alternate;
    const channel=$('channel').value;
    picture[channel]=Array.from({length:96},(_,i)=>pattern(channel==='E'&&!alternate,i,alternate));
    renderFrame();
  };
  $('transmit').onclick=()=>{
    if(!bench.runner?.running||bench.fault||bench.runner.paused||!bench.port) { text('receipt','请先运行并初始化串口'); return; }
    if((bench.input(2)&&bench.input(3))||bench.input(4)){text('receipt','未检测到供电或视频信号，检查 D2、D3、D4');return;}
    const channel=$('channel').value;
    bench.transmit(channel+picture[channel].join(''));
    text('receipt','已写入模拟串口 · '+channel+' · 97 B，D5 决定镜片读取哪一路');
  };
  renderFrame();
}

function bind() {
  $('guide').onclick=()=>$('manual').showModal();
  $('run').onclick=()=>run();
  $('pause').onclick=()=>{bench.runner.paused=!bench.runner.paused;paint();};
  $('stop').onclick=()=>{bench.reset();paint();};
  $('step').onclick=()=>{bench.runner.paused=false;bench.tick(.05);bench.runner.paused=true;paint();};
  $('undo').onclick=()=>{if(historyStack.length)editUndo();};
  $('disconnect').onclick=()=>{if(selected>=0)edit(()=>bench.diagram.connections.splice(selected,1));};
  $('restore').onclick=()=>edit(()=>{bench.diagram=structuredClone(factory);});
  $('reset').onclick=()=>{
    if(confirm('清除本实验的代码和接线修改，恢复初始工程？')){mount(factory,kit['sketch.ino']);save();}
  };
  $('join').onclick=()=>connect($('from').value,$('to').value);
  for(const b of all('[data-sw]')) b.onclick=()=>changeInput(b.dataset.sw,!bench.controls[b.dataset.sw]);
  for(const d of all('[data-dial]')) d.oninput=()=>changeInput(d.dataset.dial,d.value);
  for(const b of all('[data-tab]')) b.onclick=()=>{choose(b.dataset.tab);paint();};
  $('fire').onpointerdown=e=>{e.preventDefault();shutter(true);};
  $('fire').onkeydown=e=>{if(e.key===' '||e.key==='Enter')shutter(true);};
  $('fire').onkeyup=()=>shutter(false);
  window.addEventListener('blur',()=>{if(drag)drawCircuit();drag=null;shutter(false);});
  document.addEventListener('keydown',e=>{
    if(/TEXTAREA|INPUT|SELECT/.test(e.target.tagName)||$('manual').open)return;
    if(e.key==='Escape'){selected=-1;pending='';selection();}
    if(e.key==='Delete' || e.key==='Backspace'){if(selected>=0){e.preventDefault();$('disconnect').click();}}
    if(e.key.toLowerCase()==='s' && !e.metaKey && !e.ctrlKey && !e.altKey)shutter(true);
  });
  document.addEventListener('keyup',e=>{if(e.key.toLowerCase()==='s')shutter(false);});
  $('zoomIn').onclick=()=>{scale=Math.min(3,scale+.25);fit();};
  $('zoomOut').onclick=()=>{scale=Math.max(.5,scale-.25);fit();};
  $('zoom').onclick=()=>{scale=1;fit();};
  $('filename').onchange=openFile;
  $('source').oninput=()=>{code=$('source').value;lineNumbers();save();paint();};
  $('source').onscroll=()=>{$('lines').scrollTop=$('source').scrollTop;};
  $('export').onclick=()=>{
    const archive=projectZip({...kit,'sketch.ino':code,'diagram.json':JSON.stringify(bench.snapshot(),null,2)});
    const link=document.createElement('a'); link.href=URL.createObjectURL(archive);
    link.download='Pi-Lab-Glasses-Wokwi.zip';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
  };
  $('import').onclick=()=>$('files').click();
  $('files').onchange=async e=>{
    try {
      let diagram=bench.diagram,program=code;
      for(const file of e.target.files) {
        if(file.size>200000) throw Error('单文件上限 200 KB');
        if(file.name==='diagram.json')diagram=JSON.parse(await file.text());
        else if(file.name.endsWith('.ino'))program=await file.text();
        else throw Error('仅支持 diagram.json 和 .ino 文件');
      }
      validate(diagram,bench.pins);
      if(confirm('使用导入的文件替换当前实验草稿？')){mount(diagram,program);save();}
    } catch(err){ text('hint',err.message); }
    e.target.value='';
  };
}

function editUndo() {
  bench.diagram=historyStack.pop();bench.refresh();drawCircuit();
  if(bench.runner?.running)run(compiled);
  save();
}

function bindBoard() {
  const board=$('circuit');
  const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(board.getScreenCTM().inverse());
  board.onpointerdown=e=>{
    const pin=e.target.closest('[data-pin]'),wire=e.target.closest('[data-wire]'),part=e.target.closest('[data-part]');
    if(pin){terminal(pin.dataset.pin);return;}
    if(wire){selectWire(+wire.dataset.wire);return;}
    if(!part){pending='';selected=-1;selection();return;}
    const id=part.dataset.part;
    if(id==='shutter')shutter(true);
    const p=bench.diagram.parts.find(el=>el.id===id);
    if(types[id]==='pot' && !e.shiftKey) {
      drag={part,p,initial:point(e),dial:true};
    } else drag={part,p,initial:point(e),moved:false};
    board.setPointerCapture(e.pointerId);
  };
  board.onpointermove=e=>{
    if(!drag)return;
    const {initial,part,p}=drag, pos=point(e);
    if(drag.dial) {
      const angle=Math.atan2(pos.x-p.left-38,p.top+30-pos.y)*180/Math.PI;
      changeInput(p.id,(angle+135)/270*1023);
      return;
    }
    const dx=pos.x-initial.x, dy=pos.y-initial.y;
    if(!drag.moved && Math.hypot(dx,dy)<5)return;
    if(p.id==='shutter')shutter(false);
    drag.moved=true;
    const size=geometry[types[p.id]] || {width:82,height:49};
    drag.x=Math.round(Math.max(-20,Math.min(998-size.width,p.left+dx)));
    drag.y=Math.round(Math.max(0,Math.min(829-size.height,p.top+dy)));
    part.setAttribute('transform','translate('+drag.x+' '+drag.y+')');
  };
  board.onpointerover=e=>{
    const pin=e.target.closest('[data-pin]'), wire=e.target.closest('[data-wire]');
    if (pin && !pending) text('hint',pin.dataset.pin);
    if (wire && wire.nextElementSibling) {
      $('wires').appendChild(wire);
      const [a,b]=bench.diagram.connections[+wire.dataset.wire];
      for(const pin of all('[data-pin]')) if(pin.dataset.pin===a||pin.dataset.pin===b) pin.classList.add('lit');
    }
  };
  board.onpointerout=e=>{
    if(e.target.closest('[data-pin]')) selection();
    else if(e.target.closest('[data-wire]')) selection();
  };
  window.addEventListener('pointercancel',()=>{shutter(false);drag=null;drawCircuit();});
  window.addEventListener('pointerup',e=>{
    shutter(false);
    if(!drag)return;
    const {p,moved,x,y}=drag;drag=null;
    if(moved){
      historyStack.push(structuredClone(bench.diagram));
      if(historyStack.length>40)historyStack.shift();
      p.left=x;p.top=y;drawCircuit();save();return;
    }
    const id=p.id;
    if(types[id]==='switch')changeInput(id,!bench.controls[id]);
    if(types[id]==='pot'&&!e.shiftKey){
      const pos=point(e);
      const angle=Math.atan2(pos.x-p.left-38,p.top+30-pos.y)*180/Math.PI;
      changeInput(id,(angle+135)/270*1023);
    }
    text('hint',titles[id]+' · '+id);
  });
}

async function boot() {
  kit=await load();
  factory=JSON.parse(kit['diagram.json']);
  chips={temple:JSON.parse(kit['temple.chip.json']),camera:JSON.parse(kit['bridgecam.chip.json'])};
  for (const name of files) $('filename').add(new Option(name,name));
  initHost();initWireColors();bind();bindBoard();fit();
  new ResizeObserver(fit).observe($('workarea'));
  let draft;
  try {draft=JSON.parse(localStorage.getItem(key));} catch {}
  try {
    if (!draft || typeof draft.code!=='string') throw Error('default');
    mount(draft.diagram,draft.code);
  } catch { mount(factory,kit['sketch.ino']); }
  setInterval(()=>{
    if(!bench.runner?.running || bench.runner.paused || bench.fault)return;
    bench.tick(.05);
    paint();
  },50);
}
boot().catch(err=>{text('state','加载失败'); text('problems',err.message+'。请用 HTTP 服务或独立离线版打开。');});
