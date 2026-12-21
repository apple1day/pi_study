import { Circuit, PINS, COMPONENTS } from './simulator.js';
import { PythonRunner, API_SUPPORTED } from './python.js';
import { LESSONS, SOURCES } from './lessons.js';

const $ = id => document.getElementById(id);
const escapeHTML = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = value => JSON.parse(JSON.stringify(value));
const STORAGE = 'pi-lab-learning-v1';
const COLORS = {gpio:'#57b785',power3:'#e6ad56',power5:'#df6b6f',gnd:'#83939d'};
const metaByBcm = new Map(PINS.filter(p=>p.bcm!==null).map(p=>[p.bcm,p]));
const examples = new Map(LESSONS.map(l=>[l.id,l]));
const blank = {id:'blank',title:'我的自由实验',subtitle:'从元件盒添加器件，再连接你的第一条导线',concept:'自由搭建 · GPIO 学习',level:'探索',minutes:0,goals:['添加元件，检查接口与电源。','使用 BCM 编号编写 Python 程序。','连接端子，运行并观察结果。'],steps:['点击左侧元件盒，添加需要的元器件。','点击接线工具，再依次点击两个端子完成一根导线。','代码中的 GPIO 编号使用 BCM 编号，点击主板针脚可以查对应关系。'],explanation:'这个实验属于你。接线、代码和元件参数会保存在当前浏览器，也可以导出项目 JSON。',realWorld:'模型为教学用途，实物接线前请核对模块引脚、电压、电流和驱动支持。',code:'from gpiozero import LED\nfrom time import sleep\n\n# 从元件盒添加 LED 与串联电阻\nled = LED(17)\n\nwhile True:\n    led.on()\n    sleep(0.5)\n    led.off()\n    sleep(0.5)\n',project:{components:[],wires:[]}};
examples.set('blank',blank);
let stored = {current:'blink',drafts:{},completed:[]};
let persistenceAvailable = true;
try { const saved=JSON.parse(localStorage.getItem(STORAGE)||'null'); if(saved&&typeof saved==='object'&&saved.drafts&&Array.isArray(saved.completed))stored=saved; } catch { /* A corrupt local draft does not prevent opening the lab. */ }
let lesson = examples.get(stored.current)||LESSONS[0];
let project = clone(lesson.project), source = lesson.code;
if(stored.drafts[lesson.id]) { try { const d=validateDocument(stored.drafts[lesson.id]);project=d.project;source=d.code; } catch { /* Fall back to the verified example. */ } }
let selection=null, tool='select', pendingEndpoint=null, wireColor='#e8953c', activeLine=0, result=null, faultPaused=false, speed=1;
let undoStack=[],redoStack=[],logs=[],saveTimer=null,renderTime=0,dirty=true,drag=null,pressedComponent=null,lastDiagnosticKey='',currentConsole='log';
let programState='idle',startedSource='',logsDirty=false;
const circuit = new Circuit(project);
const runner = new PythonRunner({
  configurePin:(pin,mode,pull)=>{circuit.configurePin(pin,mode,pull);dirty=true;},
  setPin:(pin,value)=>{circuit.setPin(pin,value);dirty=true;},
  readPin:pin=>circuit.readPin(pin),
  getI2CAddresses:()=>circuit.getI2CAddresses(),
  readI2C:(addr,reg,length)=>circuit.readI2C(addr,reg,length),
  log:message=>addLog(String(message),runner.lastError?'error':'normal'),
  onLine:line=>{activeLine=line;},
  onStop:reason=>{dirty=true;programState=reason==='error'?'error':reason==='completed'?'completed':'idle';if(reason==='error')activeLine=runner.lastError?.line||activeLine;}
});

function validateDocument(doc) {
  if(!doc||typeof doc!=='object'||!doc.project||typeof doc.code!=='string')throw new Error('请选择 Pi Lab 导出的项目 JSON。');
  if(doc.code.length>100000)throw new Error('代码超过 100 KB，本实验台适合小型教学程序。');
  const p=doc.project;
  if(!Array.isArray(p.components)||!Array.isArray(p.wires)||p.components.length>60||p.wires.length>180)throw new Error('项目格式错误或超过 60 个元件 / 180 根导线。');
  const ids=new Set(),endpoints=new Set(PINS.map(p=>`pi:${p.physical}`));
  const components=p.components.map(c=>{
    if(!c||typeof c.id!=='string'||!/^[-a-zA-Z0-9_]{1,60}$/.test(c.id)||c.id==='pi'||ids.has(c.id)||!Object.hasOwn(COMPONENTS,c.type))throw new Error('项目包含无效或重复的元件。');
    ids.add(c.id);const meta=COMPONENTS[c.type];meta.terminals.forEach(t=>endpoints.add(`${c.id}:${t.id}`));
    const props={...meta.defaults};
    for(const [k,v] of Object.entries(c.props||{}))if(Object.hasOwn(props,k)&&['string','number','boolean'].includes(typeof v))props[k]=typeof v==='string'?v.slice(0,300):v;
    if(props.color&&!/^#[a-fA-F0-9]{6}$/.test(props.color))props.color=meta.color;
    if(props.ohms!==undefined)props.ohms=Math.max(1,Math.min(1000000,Number(props.ohms)||330));
    if(props.vf!==undefined)props.vf=Math.max(1,Math.min(3.2,Number(props.vf)||1.9));
    if(props.pressed!==undefined)props.pressed=false;
    return {id:c.id,type:c.type,x:Math.max(15,Math.min(1050-meta.width,Number(c.x)||650)),y:Math.max(60,Math.min(590-meta.height,Number(c.y)||240)),props};
  });
  const wires=p.wires.map((w,i)=>{
    if(!w||!endpoints.has(w.from)||!endpoints.has(w.to)||w.from===w.to)throw new Error('项目导线连接了不存在的端子。');
    return {id:`wire_${i}`,from:w.from,to:w.to,color:/^#[a-fA-F0-9]{6}$/.test(w.color)?w.color:'#4b8bb7'};
  });
  return {version:1,lessonId:examples.has(doc.lessonId)?doc.lessonId:'blank',title:String(doc.title||'我的实验').slice(0,80),code:doc.code,project:{components,wires}};
}
function snapshot(){return {version:1,lessonId:lesson.id,title:lesson.title,code:source,project:clone(project)};}
function saveNow(){clearTimeout(saveTimer);stored.current=lesson.id;stored.drafts[lesson.id]=snapshot();try{localStorage.setItem(STORAGE,JSON.stringify(stored));$('saveStatus').textContent='已保存到此浏览器';}catch{persistenceAvailable=false;$('saveStatus').textContent='本地存储不可用，请导出';}}
function scheduleSave(){clearTimeout(saveTimer);$('saveStatus').textContent='正在保存…';saveTimer=setTimeout(saveNow,400);}
function history(){undoStack.push(clone(project));if(undoStack.length>40)undoStack.shift();redoStack=[];}
function setProject(p){project=p;circuit.setProject(project);dirty=true;scheduleSave();}
function mutate(fn){history();fn();circuit.setProject(project);dirty=true;renderCircuit();renderInspector();scheduleSave();updateHistoryButtons();}
function restoreHistory(direction){const from=direction==='undo'?undoStack:redoStack,to=direction==='undo'?redoStack:undoStack;if(!from.length)return;to.push(clone(project));setProject(from.pop());selection=null;pendingEndpoint=null;renderAll();}
function updateHistoryButtons(){$('undoBtn').disabled=!undoStack.length;$('redoBtn').disabled=!redoStack.length;}
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').hidden=true,3500);}
function addLog(message,type='normal'){logs.push({time:Number(runner?.time||0),message:String(message).slice(0,3000),type});if(logs.length>220)logs.shift();logsDirty=true;dirty=true;}
function resetRuntime(announce=false){runner.stop();runner.paused=false;runner.time=0;runner.lastError=null;runner.error=null;circuit.reset();activeLine=0;faultPaused=false;programState='idle';startedSource='';dirty=true;project.components.forEach(c=>{if(c.type==='button')c.props.pressed=false;});if(announce)addLog('已停止，GPIO 已复位。','system');}
function run(){
  if(runner.running&&$('codeEditor').value===startedSource){if(runner.paused&&result?.fault){toast('请先修正接线检查中的电气冲突。');return;}runner.paused=!runner.paused;addLog(runner.paused?'仿真已暂停。':'继续运行。','system');dirty=true;updateRunControls();return;}
  resetRuntime();source=$('codeEditor').value;saveNow();logs=[];renderLogs();
  try{runner.start(source);startedSource=source;programState='running';runner.paused=false;faultPaused=false;addLog('运行 main.py · Python 教学子集','system');runner.tick(0);dirty=true;renderCircuit();updateRunControls();}
  catch(error){handleRuntimeError(error);}
}
function handleRuntimeError(error){runner.stop();programState='error';faultPaused=true;activeLine=error.line||error.lineNumber||activeLine;addLog(`${error.line||error.lineNumber?`第 ${error.line||error.lineNumber} 行：`:''}${error.message||error}`,'error');$('runStatus').textContent='程序错误';$('runStatus').className='run-status error';dirty=true;updateRunControls();renderCode();}
function loadLesson(id,{reset=false}={}){
  saveNow();resetRuntime();lesson=examples.get(id)||blank;let d=stored.drafts[id];
  if(d&&!reset){try{d=validateDocument(d);project=clone(d.project);source=d.code;}catch{project=clone(lesson.project);source=lesson.code;}}
  else{project=clone(lesson.project);source=lesson.code;}
  circuit.setProject(project);selection=null;pendingEndpoint=null;undoStack=[];redoStack=[];logs=[];activeLine=0;faultPaused=false;tool="select";$("selectTool").classList.add("active");$("wireTool").classList.remove("active");$("wireHint").textContent="点击针脚，查看编号与用途";setEditor(source);saveNow();renderAll();
}

function renderSidebar(){
  $('lessonList').innerHTML=LESSONS.map((l,i)=>`<button class="lesson-item ${l.id===lesson.id?'active':''}" data-lesson="${l.id}" aria-current="${l.id===lesson.id?'page':'false'}"><span class="lesson-number">${String(i+1).padStart(2,'0')}</span><span><span class="lesson-name">${escapeHTML(l.title)}</span><span class="lesson-detail">${l.level} · 约 ${l.minutes} 分钟</span></span>${stored.completed.includes(l.id)?'<span class="lesson-tick">✓</span>':''}</button>`).join('');
  const glyphs={led:'◉',resistor:'▰',button:'▣',buzzer:'◖',servo:'⚙',bme280:'▦',oled:'▤'};
  $('partsList').innerHTML=Object.entries(COMPONENTS).map(([type,m])=>`<button class="part-add" data-add="${type}" title="${escapeHTML(m.description)}"><span class="part-mini" style="color:${m.color}">${glyphs[type]}</span><strong>${escapeHTML(m.label.replace(' 发光二极管','').replace(' 环境传感器','').replace('有源',''))}</strong><small>点击添加</small></button>`).join('');
  const done=LESSONS.filter(l=>stored.completed.includes(l.id)).length;$('progressText').textContent=`${done} / ${LESSONS.length}`;$('progressBar').style.width=`${done/LESSONS.length*100}%`;
  const completed=stored.completed.includes(lesson.id);$('completeBtn').textContent=completed?'✓ 已学会':'标记学会';$('completeBtn').classList.toggle('is-complete',completed);
}
function renderHeader(){$('lessonTitle').textContent=lesson.title;$('lessonSubtitle').textContent=lesson.subtitle;$('lessonMeta').textContent=`${lesson.level}实验 · ${lesson.concept}`;}
function setEditor(value){$('codeEditor').value=value;source=value;renderCode();}
function highlight(code){
  const tokens=/(#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:from|import|as|while|for|in|if|elif|else|True|False|None|and|or|not|break|pass|def|return)\b|\b(?:0x[a-fA-F0-9]+|\d+(?:\.\d+)?)\b|\b(?:print|sleep|range|LED|PWMLED|Button|Servo|Buzzer|SMBus)\b)/g;
  let output='',last=0;for(const m of code.matchAll(tokens)){output+=escapeHTML(code.slice(last,m.index));let cls=m[0].startsWith('#')?'comment':/^['"]/.test(m[0])?'str':/^\d/.test(m[0])?'num':/^(print|sleep|range|LED|PWMLED|Button|Servo|Buzzer|SMBus)$/.test(m[0])?'fn':'kw';output+=`<span class="code-${cls}">${escapeHTML(m[0])}</span>`;last=m.index+m[0].length;}return output+escapeHTML(code.slice(last));
}
function renderCode(){const c=$('codeEditor').value;$('codePaint').innerHTML=highlight(c)+'\n';$('lineNumbers').innerHTML=c.split('\n').map((_,i)=>`<span class="${i+1===activeLine&&(!startedSource||startedSource===c)?'executing':''}">${i+1}</span>`).join('\n');syncCodeScroll();}
function syncCodeScroll(){$('codePaint').scrollTop=$('codeEditor').scrollTop;$('codePaint').scrollLeft=$('codeEditor').scrollLeft;$('lineNumbers').scrollTop=$('codeEditor').scrollTop;}
function pinPoint(physical){return {x:108+Math.floor((physical-1)/2)*19,y:physical%2?272:248};}
function endpointPoint(id){const [owner,t]=id.split(':');if(owner==='pi')return pinPoint(Number(t));const c=project.components.find(c=>c.id===owner);if(!c)return null;const term=COMPONENTS[c.type].terminals.find(v=>v.id===t);return term?{x:c.x+term.x,y:c.y+term.y}:null;}
function endpointName(id){if(id.startsWith('pi:')){const p=PINS[Number(id.split(':')[1])-1];return p?`${p.label} · 物理 ${p.physical}`:id;}const [owner,term]=id.split(':');return `${owner} · ${term}`;}

function boardSVG(){
  let traces='';for(let i=0;i<14;i++)traces+=`<path d="M ${130+i*19} 296 v ${22+i%3*10} l ${i%2?24:-24} 24 v 45" fill="none" stroke="#478451" stroke-width="1.5" opacity=".6"/>`;
  return `<text x="70" y="202" class="board-caption">主板俯视图 · USB / 网口朝右</text><g filter="url(#boardShadow)"><rect x="65" y="224" width="470" height="294" rx="15" fill="#367746" stroke="#2a633d" stroke-width="2"/></g>${traces}
  <rect x="93" y="233" width="393" height="51" rx="3" fill="#172b20" stroke="#102118"/><path d="M88 269l-7-5v10z" fill="#f2df91"/><text x="73" y="291" class="board-part-label">PIN 1</text>
  ${[[79,240],[516,240],[79,498],[516,498]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="7" fill="#c8d6b6"/><circle cx="${x}" cy="${y}" r="4" fill="#eaf0e7"/>`).join('')}
  <g class="board-port" data-board-part="cpu"><rect x="237" y="330" width="106" height="97" rx="4" fill="#91a39a" stroke="#26382e" stroke-width="3"/><rect x="244" y="337" width="92" height="83" rx="2" fill="#afbeb4"/><text x="290" y="367" text-anchor="middle" fill="#4d6255" font-size="13" font-family="monospace">BROADCOM</text><text x="290" y="386" text-anchor="middle" fill="#5f7163" font-size="11" font-family="monospace">BCM2711</text><text x="290" y="404" text-anchor="middle" fill="#6f7e73" font-size="9">ARM Cortex-A72</text></g>
  <g class="board-port" data-board-part="ram"><rect x="365" y="351" width="71" height="66" rx="2" fill="#263d31"/><text x="400" y="377" text-anchor="middle" fill="#9caf9e" font-size="10" font-family="monospace">LPDDR4</text><text x="400" y="394" text-anchor="middle" fill="#bfd2c2" font-size="13" font-family="monospace">4 GB</text></g>
  <rect x="108" y="327" width="62" height="65" rx="4" fill="#aab9a9" stroke="#4b6751"/><text x="139" y="365" text-anchor="middle" fill="#69816b" font-size="11">Wi-Fi</text>
  <g class="board-port" data-board-part="usb"><rect x="482" y="300" width="67" height="62" rx="3" fill="#afbbb4" stroke="#78897e"/><rect x="528" y="308" width="22" height="21" fill="#246f9d"/><rect x="528" y="334" width="22" height="21" fill="#246f9d"/><rect x="482" y="369" width="67" height="62" rx="3" fill="#aebbb3" stroke="#78897e"/><rect x="528" y="377" width="22" height="21" fill="#333d37"/><rect x="528" y="403" width="22" height="21" fill="#333d37"/></g>
  <g class="board-port" data-board-part="ethernet"><rect x="475" y="440" width="75" height="66" rx="3" fill="#b4c1b9" stroke="#72867a"/><rect x="530" y="450" width="21" height="45" rx="2" fill="#4c5d51"/><rect x="532" y="450" width="5" height="5" fill="#e0cb68"/><rect x="544" y="450" width="5" height="5" fill="#9bc783"/></g>
  <g class="board-port" data-board-part="power"><rect x="94" y="488" width="44" height="37" rx="6" fill="#b7c5bc" stroke="#748979"/><rect x="101" y="514" width="30" height="9" rx="4" fill="#65796b"/></g>
  <g class="board-port" data-board-part="hdmi"><rect x="185" y="492" width="40" height="30" rx="3" fill="#acbbb0" stroke="#698273"/><rect x="246" y="492" width="40" height="30" rx="3" fill="#acbbb0" stroke="#698273"/></g>
  <rect x="341" y="486" width="35" height="37" rx="3" fill="#253e2e"/><rect x="190" y="350" width="15" height="80" fill="#d8ddc7"/><rect x="190" y="350" width="5" height="80" fill="#4b6149"/>
  <rect x="327" y="444" width="85" height="14" fill="#d8ddc7"/><rect x="327" y="444" width="85" height="4" fill="#4b6149"/>
  <circle cx="78" cy="450" r="3" fill="#e87c7e"/><text x="87" y="453" class="board-part-label">PWR</text><circle cx="78" cy="464" r="3" fill="#6c9b65"/><text x="87" y="468" class="board-part-label">ACT</text>
  <text x="119" y="451" class="board-wordmark">Raspberry Pi 4B</text><text x="120" y="470" class="board-part-label">40-PIN GPIO · 3.3V LOGIC · LEARNING MODEL</text>
  <text x="70" y="552" class="svg-sub">代码使用 BCM 编号，导线连接物理针脚</text><text x="70" y="572" class="svg-sub">点击针脚查看电平与复用功能</text>`;
}

function componentSVG(c){
  const m=COMPONENTS[c.type],s=result?.components?.[c.id]||{},w=m.width,h=m.height,selected=selection?.type==='component'&&selection.id===c.id;
  let body='',status='';
  if(c.type==='resistor'){body=`<path d="M0 36H28M72 36H100" stroke="#879389" stroke-width="3"/><rect x="25" y="25" width="50" height="23" rx="7" fill="#ddcba4" stroke="#b7a078"/><rect x="34" y="25" width="5" height="23" fill="#d38439"/><rect x="44" y="25" width="5" height="23" fill="#d38439"/><rect x="54" y="25" width="5" height="23" fill="#866142"/><rect x="65" y="26" width="3" height="21" fill="#b3a054"/>`;status=`${Number(c.props.ohms||330).toLocaleString()} Ω`;}
  if(c.type==='led'){const color=c.props.color||m.color,light=Math.max(0,Math.min(1,s.brightness||0));body=`${light>0?`<circle cx="50" cy="29" r="31" fill="${color}" opacity="${.25+light*.3}" filter="url(#glow)"/>`:''}<path d="M0 48H39V39M61 39V48H100" stroke="#879389" stroke-width="3"/><path d="M33 39V24a17 17 0 0 1 34 0v15z" fill="${color}" fill-opacity="${.25+light*.75}" stroke="${color}" stroke-width="2"/><path d="M39 23q0-10 9-11" stroke="#fff" opacity=".5" stroke-width="3" fill="none"/><rect x="30" y="38" width="40" height="5" rx="2" fill="${color}" opacity=".65"/>`;status=s.error?'接线异常':`${s.on?'亮':'灭'} · ${(Number(s.currentMa)||0).toFixed(2)} mA`;}
  if(c.type==='button'){body=`<path d="M0 48H25M75 48H100" stroke="#8d9e90" stroke-width="3"/><rect x="20" y="16" width="60" height="47" rx="6" fill="#b4beb7" stroke="#85998a"/><circle cx="50" cy="37" r="18" fill="${c.props.pressed?'#309c68':'#4c6154'}" stroke="#84998a" stroke-width="3"/><circle cx="50" cy="37" r="11" fill="${c.props.pressed?'#7fd4a3':'#667d6c'}"/><rect data-press="${c.id}" x="20" y="14" width="60" height="50" fill="transparent" role="button" tabindex="0" aria-label="按住 ${c.id} 按钮" style="cursor:pointer"/>`;status=c.props.pressed?'按下 · A/B 接通':'按住按钮';}
  if(c.type==='buzzer'){body=`<path d="M0 48H28M72 48H100" stroke="#8d9e90" stroke-width="3"/><ellipse cx="50" cy="37" rx="27" ry="23" fill="#35463b"/><ellipse cx="50" cy="30" rx="27" ry="22" fill="#4f6254"/><circle cx="50" cy="30" r="6" fill="#24362a"/><text x="31" y="33" fill="#b1c8b6" font-size="12">+</text>${s.on?'<path d="M82 13q15 16 0 32M90 6q24 23 0 46" stroke="#72b58b" stroke-width="2" fill="none"/>':''}`;status=s.on?'正在发声（状态示意）':'静音';}
  if(c.type==='servo'){const angle=Number.isFinite(s.angle)?s.angle:90;body=`<path d="M0 66H18M94 66H112M56 75V88" stroke="#7c8e85" stroke-width="3"/><rect x="15" y="29" width="83" height="47" rx="6" fill="#6897be" stroke="#3a6d95" stroke-width="2"/><rect x="25" y="19" width="62" height="25" rx="6" fill="#80aacb"/><circle cx="56" cy="31" r="12" fill="#d0d6ce"/><g transform="rotate(${angle-90} 56 31)"><rect x="50" y="-1" width="12" height="60" rx="6" fill="#f3f0dc" stroke="#a3ab9e"/><circle cx="56" cy="31" r="5" fill="#8a9c92"/><circle cx="56" cy="6" r="2" fill="#c5cabb"/><circle cx="56" cy="52" r="2" fill="#c5cabb"/></g>`;status=s.connected?`${Math.round(angle)}° · 示意角度`:'等待供电与信号';}
  if(c.type==='bme280'){body=`<rect width="150" height="100" rx="7" fill="#426fa3" stroke="#36577c"/><circle cx="15" cy="12" r="4" fill="#c7d3b2"/><circle cx="134" cy="88" r="4" fill="#c7d3b2"/><rect x="55" y="28" width="40" height="40" rx="4" fill="#a5b0b4"/><circle cx="75" cy="48" r="6" fill="#636f76"/><text x="75" y="87" text-anchor="middle" fill="#c8d9e9" font-size="10">BME280 · 0x76</text>`;status=s.connected?'I²C 已连接':'I²C 未连接';}
  if(c.type==='oled'){body=`<rect width="150" height="100" rx="7" fill="#406998"/><rect x="13" y="15" width="124" height="68" rx="3" fill="#142936"/><text x="75" y="42" text-anchor="middle" fill="#91c8d7" font-size="12">SSD1306</text><text x="75" y="62" text-anchor="middle" fill="#689eac" font-size="10">${s.connected?'I²C 地址 0x3C':'等待接线'}</text>`;status='本版支持接线与地址识别';}
  return `<g class="component ${selected?'selected':''}" data-component="${c.id}" transform="translate(${c.x},${c.y})" role="group" aria-label="${escapeHTML(m.label)} ${c.id}"><rect class="component-outline" x="-12" y="-26" width="${w+24}" height="${h+62}" rx="9" fill="transparent" stroke="transparent"/><text x="${w/2}" y="-12" text-anchor="middle" class="svg-label">${escapeHTML(c.id)}</text>${body}<text x="${w/2}" y="${h+23}" text-anchor="middle" class="svg-value">${escapeHTML(status)}</text></g>`;
}

function wirePath(w,i){const a=endpointPoint(w.from),b=endpointPoint(w.to);if(!a||!b)return '';if(w.from.startsWith('pi:')||w.to.startsWith('pi:')){const p=w.from.startsWith('pi:')?a:b,o=w.from.startsWith('pi:')?b:a;const yy=170-(i%6)*15;return `M${p.x} ${p.y}V${yy+8}Q${p.x} ${yy} ${p.x+8} ${yy}H${Math.max(p.x+20,o.x-22)}Q${o.x} ${yy} ${o.x} ${yy+20}V${o.y}`;}return `M${a.x} ${a.y}C${a.x+40} ${a.y},${b.x-40} ${b.y},${b.x} ${b.y}`;}
function renderCircuit(){
  result=circuit.evaluate();$('boardLayer').innerHTML=boardSVG();
  $('wireLayer').innerHTML=project.wires.map((w,i)=>`<g data-wire="${w.id}"><path class="wire-visible ${selection?.type==='wire'&&selection.id===w.id?'wire-selected':''}" d="${wirePath(w,i)}" stroke="${w.color}"/><path class="wire-hit" d="${wirePath(w,i)}"><title>${escapeHTML(endpointName(w.from)+' — '+endpointName(w.to))}</title></path></g>`).join('');
  $('componentLayer').innerHTML=project.components.map(componentSVG).join('');
  const piTerminals=PINS.map(p=>{const pos=pinPoint(p.physical),v=result.pins?.[p.physical],selected=selection?.type==='pin'&&selection.id===p.physical;const label=p.physical;return `<g class="terminal" data-endpoint="pi:${p.physical}" transform="translate(${pos.x} ${pos.y})" tabindex="0" role="button" aria-label="物理 ${p.physical}，${p.label}${p.functions.length?'，'+p.functions.join('，'):''}"><rect x="-9" y="${p.physical%2?-10:-25}" width="18" height="${p.physical%2?43:36}" fill="transparent"/><circle r="8" fill="transparent" stroke="${selected?'#fff':'transparent'}" stroke-width="2"/><rect x="-4" y="-4" width="8" height="8" rx="${p.physical===1?0:1}" fill="${COLORS[p.kind]}" stroke="${v?.level?'#dbffe9':'#bdcba9'}" stroke-width="${v?.level?2:1}"/><text y="${p.physical%2?26:-13}" text-anchor="middle" font-size="9" fill="${p.physical%2?'#c1d9c5':'#789380'}" font-family="monospace">${label}</text><title>${escapeHTML(endpointName('pi:'+p.physical))}</title></g>`;}).join('');
  const terminals=project.components.flatMap(c=>COMPONENTS[c.type].terminals.map(t=>`<g class="terminal" data-endpoint="${c.id}:${t.id}" transform="translate(${c.x+t.x} ${c.y+t.y})" tabindex="0" role="button" aria-label="${c.id} ${t.label} 接线端子"><rect x="-30" y="-25" width="60" height="50" fill="transparent"/><circle r="10" fill="transparent"/><circle r="4.5" fill="#f9fbf6" stroke="${pendingEndpoint===c.id+':'+t.id?'#159364':'#819888'}" stroke-width="2"/><text x="${t.x===0?-9:t.x===COMPONENTS[c.type].width?9:0}" y="${t.y===COMPONENTS[c.type].height?17:-9}" text-anchor="${t.x===0?'end':t.x===COMPONENTS[c.type].width?'start':'middle'}" class="svg-terminal-label">${t.label}</text></g>`)).join('');
  $('terminalLayer').innerHTML=piTerminals+terminals;
  const pending=pendingEndpoint?endpointPoint(pendingEndpoint):null;$('pendingLayer').innerHTML=pending?`<circle cx="${pending.x}" cy="${pending.y}" r="10" fill="none" stroke="#1d9d70" stroke-width="2" stroke-dasharray="3 3"/>`:'';
  $('projectCounts').textContent=`${project.components.length} 个元件 · ${project.wires.length} 根导线`;
  renderDiagnostics();renderConnections();updateRunControls();
}

function updateRunControls(){
  const error=programState==='error';
  $('runBtn').innerHTML=runner.running&&source!==startedSource?'<span>▶</span> 重新运行':runner.running&&!runner.paused?'<span>Ⅱ</span> 暂停':runner.running?'<span>▶</span> 继续':'<span>▶</span> 运行';
  $('runStatus').textContent=error?'程序错误':result?.fault?'接线异常':runner.running?runner.paused?'已暂停':'正在运行':programState==='completed'?'已完成':'就绪';
  $('runStatus').className=`run-status ${error||result?.fault?'error':runner.running&&!runner.paused?'running':''}`;
  $('elapsed').textContent=`仿真时间 ${Number(runner.time||0).toFixed(2)} s`;
  $('stopBtn').disabled=programState==='idle';
}
function renderLogs(){
  logsDirty=false;
  $('logCount').textContent=logs.length;
  $('consoleOutput').innerHTML=logs.length?logs.map(l=>`<div class="log-line log-${l.type}"><span class="log-time">${l.time.toFixed(2).padStart(6,'0')} s</span><span>${escapeHTML(l.message)}</span></div>`).join(''):'<div class="console-empty">程序的 print() 输出会出现在这里。<br>点击「运行」，开始你的实验。</div>';
  $('consoleOutput').scrollTop=$('consoleOutput').scrollHeight;
}
function renderDiagnostics(){
  const diagnostics=result?.diagnostics||[];$('diagnosticCount').textContent=diagnostics.length;
  const key=JSON.stringify(diagnostics);if(key===lastDiagnosticKey)return;lastDiagnosticKey=key;
  $('diagnosticsOutput').innerHTML=diagnostics.length?diagnostics.map(d=>`<div class="diagnostic ${d.severity}"><span class="diagnostic-icon">${d.severity==='error'?'!':d.severity==='warning'?'△':'i'}</span><span>${escapeHTML(d.message)}</span></div>`).join(''):'<div class="diagnostic info"><span class="diagnostic-icon">✓</span><span>当前模型未发现接线问题。真实硬件的供电能力与模块参数仍需单独核对。</span></div>';
}
function renderConnections(){
  $('connectionsOutput').innerHTML=project.wires.length?project.wires.map(w=>`<div class="connection-row"><span class="connection-color" style="background:${w.color}"></span><span>${escapeHTML(endpointName(w.from))} <small>连接</small> ${escapeHTML(endpointName(w.to))}</span><button class="connection-delete" data-delete-wire="${w.id}" aria-label="删除 ${escapeHTML(endpointName(w.from)+' 到 '+endpointName(w.to))} 的导线">×</button></div>`).join(''):'<div class="console-empty">还没有导线。选择接线工具，依次点击两个端子。</div>';
}
function showConsole(tab){currentConsole=tab;['log','diagnostics','connections'].forEach(t=>{$(t==='log'?'consoleOutput':`${t}Output`).hidden=t!==tab;$(`${t}Tab`).classList.toggle('active',t===tab);});$('clearLogBtn').hidden=tab!=='log';}
function renderPinout(){
  $('pinoutPanel').innerHTML=`<div class="pinout-header"><strong>标准 40 针排针</strong><span>展开图：左奇数 / 右偶数</span></div><div class="pinout-table">${PINS.map(p=>`<button class="pinout-cell ${selection?.type==='pin'&&selection.id===p.physical?'selected':''}" data-pin="${p.physical}" style="--pin-color:${COLORS[p.kind]}"><span class="physical">${p.physical}</span><span class="pin-kind"></span><strong>${p.label}</strong><span class="pin-func">${escapeHTML(p.functions.join(' / '))}</span></button>`).join('')}</div><p class="observation-copy" style="margin-top:15px">BCM 是芯片 GPIO 编号，物理编号是排针位置。复用功能用于认识接口；本版实现 GPIO、PWM 行为与部分 I²C 识别，SPI / UART 仅标注。</p>`;
}
function property(label,value,id=''){return `<div class="property"><span>${label}</span><strong ${id?`id="${id}"`:''}>${escapeHTML(value)}</strong></div>`;}
function renderInspector(){
  if(!selection){$('inspectorTitle').textContent='实验观察';$('selectionKind').textContent='GUIDE';$('inspectorBody').innerHTML=`<p class="observation-lead">${escapeHTML(lesson.goals[0])}</p><p class="observation-copy">${escapeHTML(lesson.explanation)}</p><div class="mini-tags">${lesson.concept.split(' · ').map(c=>`<span class="mini-tag">${escapeHTML(c)}</span>`).join('')}</div>`;return;}
  if(selection.type==='pin'){
    const p=PINS[selection.id-1];$('inspectorTitle').textContent=`${p.label} · 物理针脚 ${p.physical}`;$('selectionKind').textContent='PIN INSPECTOR';
    const desc=p.kind==='gnd'?'GND 为电路公共参考地。':p.kind==='power5'?'5V 电源针脚。GPIO 输入不耐 5V，请勿直接连接。':p.kind==='power3'?'3.3V 电源针脚，用于适配的低功耗外设。':`代码使用 BCM ${p.bcm}，例如 LED(${p.bcm})。${p.physical===27||p.physical===28?'此引脚通常用于 HAT 标识 EEPROM，普通实验优先选择其他 GPIO。':''}`;
    $('inspectorBody').innerHTML=`<div class="inspector-grid">${property('实时电压','—','liveVoltage')}${property('引脚模式','—','liveMode')}</div><p class="observation-copy" style="margin-top:9px">${desc}</p>${p.functions.length?`<div class="mini-tags">${p.functions.map(f=>`<span class="mini-tag">${escapeHTML(f)}</span>`).join('')}</div>`:''}`;updateInspectorLive();return;
  }
  if(selection.type==='wire'){
    const w=project.wires.find(w=>w.id===selection.id);if(!w){selection=null;renderInspector();return;}$('inspectorTitle').textContent='导线连接';$('selectionKind').textContent='WIRE';$('inspectorBody').innerHTML=`<p class="observation-lead">${escapeHTML(endpointName(w.from))}</p><p class="observation-copy">连接到 ${escapeHTML(endpointName(w.to))}</p><div class="mini-tags"><span class="mini-tag">理想导线 · 双向导通</span></div><button class="delete-component" data-delete-wire="${w.id}">删除这根导线</button>`;return;
  }
  const c=project.components.find(c=>c.id===selection.id);if(!c){selection=null;renderInspector();return;}const m=COMPONENTS[c.type];$('inspectorTitle').textContent=`${m.label} · ${c.id}`;$('selectionKind').textContent='COMPONENT';
  let content=`<p class="observation-copy">${escapeHTML(m.description)}</p>`;
  if(c.type==='led')content+=`<div class="inspector-grid" style="margin-top:10px">${property('平均电流','—','liveCurrent')}${property('亮度 / 状态','—','liveComponentState')}</div><div class="property-input"><label for="ledColorInput">发光颜色</label><input id="ledColorInput" type="color" value="${c.props.color||m.color}" data-prop="color"></div>`;
  if(c.type==='resistor')content+=`<div class="property-input"><label for="resistanceInput">电阻值（Ω）</label><input id="resistanceInput" type="number" min="1" max="1000000" step="10" value="${c.props.ohms||330}" data-prop="ohms"></div><p class="observation-copy">无正负极。可试试 330Ω、1kΩ，比较 LED 电流。</p>`;
  if(c.type==='button')content+=`<button class="press-component ${c.props.pressed?'pressed':''}" id="inspectorPress" data-press="${c.id}">按住按钮</button><p class="observation-copy">按住时 A / B 接通，松开即断开。</p>`;
  if(c.type==='servo')content+=`<div class="inspector-grid" style="margin-top:10px">${property('示意角度','—','liveAngle')}${property('连接状态','—','liveComponentState')}</div><p class="observation-copy" style="margin-top:8px">实物舵机需核对独立供电、共地和脉宽校准。</p>`;
  if(c.type==='buzzer')content+=`<div class="inspector-grid" style="margin-top:10px">${property('状态','—','liveComponentState')}</div><p class="observation-copy">声音用图形状态表示，浏览器不播放音频。</p>`;
  if(c.type==='bme280')content+=`<div class="inspector-grid" style="margin-top:10px">${property('I²C 地址','0x76')}${property('连接状态','—','liveComponentState')}</div><p class="observation-copy" style="margin-top:8px">本版读取芯片 ID（0xD0 → 0x60），未实现温湿度测量与补偿驱动。</p>`;
  if(c.type==='oled')content+=`<div class="inspector-grid" style="margin-top:10px">${property('I²C 地址','0x3C')}${property('连接状态','—','liveComponentState')}</div><p class="observation-copy" style="margin-top:8px">支持接线识别和地址探测。本版未实现屏幕绘图指令。</p>`;
  content+=`<button class="delete-component" data-delete-component="${c.id}">移除元件及其连线</button>`;$('inspectorBody').innerHTML=content;updateInspectorLive();
}
function updateInspectorLive(){
  if(selection?.type==='pin'){const v=result?.pins?.[selection.id];if($('liveVoltage'))$('liveVoltage').textContent=Number.isFinite(v?.voltage)?`${v.voltage.toFixed(2)} V`:'悬空 / 未定义';if($('liveMode'))$('liveMode').textContent={in:'输入',out:'输出',power:'电源',gnd:'接地',unconfigured:'未配置'}[v?.mode]||v?.mode||'未配置';}
  if(selection?.type==='component'){const c=project.components.find(c=>c.id===selection.id),s=result?.components?.[selection.id];if(!c||!s)return;if($('liveCurrent'))$('liveCurrent').textContent=s.currentValid===false?'过流，已截断':`${(Number(s.currentMa)||0).toFixed(2)} mA`;if($('liveAngle'))$('liveAngle').textContent=s.connected?`${Math.round(s.angle??90)}°`:'—';if($('liveComponentState'))$('liveComponentState').textContent=c.type==='led'?`${Math.round((s.brightness||0)*100)}% · ${s.on?'亮':'灭'}`:c.type==='buzzer'?s.on?'响':'静音':s.connected?'已连接':'未连接';if($('inspectorPress'))$('inspectorPress').classList.toggle('pressed',!!c.props.pressed);}
}
function renderAll(){renderSidebar();renderHeader();renderCircuit();renderPinout();renderInspector();renderLogs();renderCode();updateHistoryButtons();}

function chooseEndpoint(endpoint){
  if(endpoint.startsWith('pi:'))selection={type:'pin',id:Number(endpoint.split(':')[1])};else selection={type:'component',id:endpoint.split(':')[0]};
  if(tool==='wire'||pendingEndpoint){
    if(!pendingEndpoint){pendingEndpoint=endpoint;$('wireHint').textContent=`起点：${endpointName(endpoint)} · 再点击一个端子`;}else if(pendingEndpoint===endpoint){pendingEndpoint=null;$('wireHint').textContent='已取消接线';}else{
      const from=pendingEndpoint;pendingEndpoint=null;if(project.wires.some(w=>w.from===from&&w.to===endpoint||w.to===from&&w.from===endpoint)){toast('这两个端子已经连接。');}else mutate(()=>project.wires.push({id:`w_${Date.now()}_${Math.random().toString(36).slice(2,6)}`,from,to:endpoint,color:wireColor}));$('wireHint').textContent='已连接 · 继续点击端子，或按 Esc 结束';
    }
  }else $('wireHint').textContent=`${endpointName(endpoint)} · 点击「接线」可创建导线`;
  renderCircuit();renderPinout();renderInspector();
}
function addComponent(type){const meta=COMPONENTS[type];if(!meta)return;if(project.components.length>=60){toast('本教学实验台最多支持 60 个元件。');return;}const i=project.components.length;let id=`${type}${i+1}`;while(project.components.some(c=>c.id===id))id+='a';mutate(()=>project.components.push({id,type,x:630+(i%2)*190,y:110+(i%3)*145,props:clone(meta.defaults)}));selection={type:'component',id};renderCircuit();renderInspector();toast(`已添加${meta.label}，拖动可以调整位置。`);}
function removeWire(id){mutate(()=>project.wires=project.wires.filter(w=>w.id!==id));if(selection?.type==='wire'&&selection.id===id){selection=null;renderInspector();}}
function removeComponent(id){mutate(()=>{project.components=project.components.filter(c=>c.id!==id);project.wires=project.wires.filter(w=>!w.from.startsWith(id+':')&&!w.to.startsWith(id+':'));});selection=null;renderInspector();}
function setTool(value){tool=value;pendingEndpoint=null;$('selectTool').classList.toggle('active',tool==='select');$('wireTool').classList.toggle('active',tool==='wire');$('wireHint').textContent=tool==='wire'?'依次点击两个端子创建导线 · Esc 取消':'拖动元件移动 · 点击针脚查看编号';renderCircuit();}
function svgPoint(event){const pt=$('circuitSvg').createSVGPoint();pt.x=event.clientX;pt.y=event.clientY;return pt.matrixTransform($('circuitSvg').getScreenCTM().inverse());}
function press(id,value){const c=project.components.find(c=>c.id===id&&c.type==='button');if(c){c.props.pressed=value;circuit.setProject(project);dirty=true;renderCircuit();updateInspectorLive();}}

function openDialog(title,body,eyebrow='PI LAB'){$('dialogTitle').textContent=title;$('dialogEyebrow').textContent=eyebrow;$('dialogBody').innerHTML=body;$('infoDialog').showModal();}
function showGuide(){openDialog(lesson.title,`<p>${escapeHTML(lesson.subtitle)}</p><h3>这一课学什么</h3><ul>${lesson.goals.map(g=>`<li>${escapeHTML(g)}</li>`).join('')}</ul><h3>动手做一遍</h3><ol class="guide-steps">${lesson.steps.map(s=>`<li>${escapeHTML(s)}</li>`).join('')}</ol><h3>它为什么这样工作</h3><p>${escapeHTML(lesson.explanation)}</p><h3>迁移到真实树莓派</h3><div class="note">${escapeHTML(lesson.realWorld)}</div>`,lesson.concept);}
function showHelp(){openDialog('这台实验室能模拟什么',`<p>Pi Lab 是你的 <strong>树莓派 4B 4GB · GPIO 学习实验台</strong>。你可以修改接线和 Python 代码，观察引脚电平、元件状态与错误诊断。</p><table><thead><tr><th>已实现</th><th>范围</th></tr></thead><tbody><tr><td>40 针排针</td><td>物理针脚 / BCM 编号、电源、地与复用功能查询</td></tr><tr><td>Python 教学运行器</td><td>直接解释当前代码，支持所列的 gpiozero、RPi.GPIO 和 smbus2 子集</td></tr><tr><td>电路模型</td><td>数字 GPIO、上拉、LED / 电阻简化直流、PWM 平均效果、按钮、蜂鸣器状态与舵机位置</td></tr><tr><td>I²C 入门</td><td>BME280 芯片 ID、设备接线与地址探测；OLED 接线与地址识别</td></tr></tbody></table><h3>如何理解“4B / 4GB”</h3><p>4B 表示目标主板；4GB 是真实主板的 RAM 规格。不同 RAM 容量使用同一套标准 40 针接口。本应用把学习重点放在外设调用，不分配或仿真 4GB 内存。</p><h3>模型边界</h3><p>本版不启动 ARM CPU、Raspberry Pi OS 或 Linux；没有终端 Shell、pip、USB、摄像头、HDMI 输出或完整 SPI / UART 仿真。Python 是明确列出能力的教学子集，不是完整 CPython。电路采用简化模型，不能验证实物的启动电流、功率、温升或精确时序。</p><p>蜂鸣器以图形显示状态。BME280 仅用于识别芯片，OLED 仅用于接线 / 地址实验，不会假装完成未实现的测量或绘图指令。</p><h3>你的项目保存在什么地方</h3><p>代码、接线、参数和手动学习进度自动保存在<strong>当前浏览器</strong>。每门课程保留自己的草稿。导出项目会下载 JSON，导入可在另一台电脑继续；下载 .py 只包含当前代码。应用的源代码已独立保存，实验数据不会自动同步到其他浏览器。</p><h3>实物接线需要核对</h3><p>树莓派 GPIO 使用 3.3V 逻辑，不耐 5V。给电机和较大负载选择独立驱动与合适电源，并共地；GPIO 本身没有通用模拟电压输入，模拟传感器需要外接 ADC。</p><h3>下载与自行运行</h3><p><a href="https://github.com/apple1day/pi_study" target="_blank" rel="noopener noreferrer">GitHub 源码仓库</a>包含完整网页源码、7 个课程、测试和中文文档。可以<a href="https://github.com/apple1day/pi_study/archive/refs/heads/main.zip" target="_blank" rel="noopener noreferrer">下载 main 分支源码 ZIP</a>，解压后按 README 启动本地 HTTP 服务。</p><h3>官方参考</h3><ul>${SOURCES.map(s=>`<li><a href="${escapeHTML(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(s.title||s.label||s.name)}</a></li>`).join('')}</ul>`,'范围与原理');}
function showAPI(){
  const sections=[['syntax','语法'],['gpiozero','gpiozero'],['gpio','RPi.GPIO'],['i2c','smbus2 / I²C'],['unsupported','暂不支持']];
  openDialog('Python 教学子集',`<p>${escapeHTML(API_SUPPORTED.description||'本运行器支持下列教学语法。未支持的语法和库会给出带行号的错误。')}</p>${sections.map(([key,title])=>`<h3>${title}</h3><ul>${(Array.isArray(API_SUPPORTED[key])?API_SUPPORTED[key]:[]).map(s=>`<li>${escapeHTML(s)}</li>`).join('')}</ul>`).join('')}<h3>编号示例</h3><pre>from gpiozero import LED\nled = LED(17)   # BCM 17，也就是物理针脚 11\nled.on()</pre><p>运行时编辑代码，按钮会变成「重新运行」。点击后，新代码从头执行。暂停和继续会保留原程序进度。</p>`,'运行器说明');
}
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}

// DOM controls. No inline script handlers are used in imported project data.
$('lessonList').addEventListener('click',e=>{const b=e.target.closest('[data-lesson]');if(b)loadLesson(b.dataset.lesson);});
$('partsList').addEventListener('click',e=>{const b=e.target.closest('[data-add]');if(b)addComponent(b.dataset.add);});
$('lessonsTab').onclick=()=>{ $('lessonList').hidden=false;$('partsList').hidden=true;$('lessonsTab').classList.add('active');$('partsTab').classList.remove('active');$('lessonsTab').setAttribute('aria-selected','true');$('partsTab').setAttribute('aria-selected','false');};
$('partsTab').onclick=()=>{ $('lessonList').hidden=true;$('partsList').hidden=false;$('partsTab').classList.add('active');$('lessonsTab').classList.remove('active');$('partsTab').setAttribute('aria-selected','true');$('lessonsTab').setAttribute('aria-selected','false');};
$('completeBtn').onclick=()=>{const index=stored.completed.indexOf(lesson.id);if(index<0)stored.completed.push(lesson.id);else stored.completed.splice(index,1);saveNow();renderSidebar();};
$('newProjectBtn').onclick=()=>loadLesson('blank');
$('runBtn').onclick=run;
$('stopBtn').onclick=()=>{resetRuntime(true);renderCircuit();renderCode();updateInspectorLive();};
$('stepBtn').onclick=()=>{if(!runner.running){run();if(!runner.running)return;}runner.paused=false;try{runner.tick(.1);}catch(e){handleRuntimeError(e);}runner.paused=true;dirty=true;renderCircuit();renderCode();updateInspectorLive();};
$('speedSelect').onchange=e=>speed=Number(e.target.value);
$('undoBtn').onclick=()=>restoreHistory('undo');$('redoBtn').onclick=()=>restoreHistory('redo');
$('selectTool').onclick=()=>setTool('select');$('wireTool').onclick=()=>setTool('wire');
$('resetBtn').onclick=()=>{if(confirm('恢复这门课程的初始接线与代码？当前草稿将被替换。'))loadLesson(lesson.id,{reset:true});};
$('circuitTab').onclick=()=>{$('canvasWrap').hidden=false;$('pinoutPanel').hidden=true;$('circuitTab').classList.add('active');$('pinoutTab').classList.remove('active');};
$('pinoutTab').onclick=()=>{$('canvasWrap').hidden=true;$('pinoutPanel').hidden=false;$('pinoutTab').classList.add('active');$('circuitTab').classList.remove('active');renderPinout();};
$('pinoutPanel').addEventListener('click',e=>{const b=e.target.closest('[data-pin]');if(b){selection={type:'pin',id:Number(b.dataset.pin)};renderInspector();renderPinout();}});
for(const tab of ['log','diagnostics','connections'])$(`${tab}Tab`).onclick=()=>showConsole(tab);
$('clearLogBtn').onclick=()=>{logs=[];renderLogs();};
$('lessonGuideBtn').onclick=showGuide;$('helpBtn').onclick=showHelp;$('aboutBtn').onclick=showHelp;$('apiHelpBtn').onclick=showAPI;
$('closeDialog').onclick=()=>$('infoDialog').close();$('infoDialog').addEventListener('click',e=>{if(e.target===$('infoDialog')){const r=$('infoDialog').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('infoDialog').close();}});
$('exportBtn').onclick=()=>{saveNow();download(`pi-lab-${lesson.id}.json`,JSON.stringify(snapshot(),null,2),'application/json');toast('项目已导出，包含代码、元件与连线。');};
$('downloadCodeBtn').onclick=()=>download('main.py',$('codeEditor').value,'text/x-python');
$('importBtn').onclick=()=>$('importFile').click();
$('importFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>500000)throw new Error('请选择小于 500 KB 的教学项目 JSON。');const d=validateDocument(JSON.parse(await file.text()));saveNow();resetRuntime();lesson=examples.get(d.lessonId)||blank;if(lesson.id==='blank')lesson={...blank,title:d.title};project=d.project;source=d.code;circuit.setProject(project);selection=null;pendingEndpoint=null;undoStack=[];redoStack=[];logs=[];setEditor(source);saveNow();renderAll();toast('已导入项目，可继续编辑和运行。');}catch(error){toast(error.message||'无法导入此项目。');}finally{e.target.value='';}};
$('codeEditor').addEventListener('input',()=>{source=$('codeEditor').value;renderCode();updateRunControls();scheduleSave();});
$('codeEditor').addEventListener('scroll',syncCodeScroll);
$('codeEditor').addEventListener('keydown',e=>{if(e.key==='Tab'){e.preventDefault();const t=e.target,start=t.selectionStart,end=t.selectionEnd;t.setRangeText('    ',start,end,'end');source=t.value;renderCode();scheduleSave();}});
document.querySelector('.wire-colors').addEventListener('click',e=>{const b=e.target.closest('[data-color]');if(!b)return;wireColor=b.dataset.color;document.querySelectorAll('[data-color]').forEach(x=>x.classList.toggle('selected',x===b));});
document.addEventListener('click',e=>{const delWire=e.target.closest('[data-delete-wire]');if(delWire)removeWire(delWire.dataset.deleteWire);const delComponent=e.target.closest('[data-delete-component]');if(delComponent)removeComponent(delComponent.dataset.deleteComponent);});
$('inspectorBody').addEventListener('change',e=>{const input=e.target.closest('[data-prop]');if(!input||selection?.type!=='component')return;const c=project.components.find(c=>c.id===selection.id);if(!c)return;const v=input.type==='number'?Math.max(1,Math.min(1000000,Number(input.value)||330)):input.value;mutate(()=>c.props[input.dataset.prop]=v);});
$('circuitSvg').addEventListener('pointerdown',e=>{
  if(drag?.moved||e.target.closest('[data-press]'))return;
  const terminal=e.target.closest('[data-endpoint]');if(terminal){chooseEndpoint(terminal.dataset.endpoint);return;}
  const wire=e.target.closest('[data-wire]');if(wire){selection={type:'wire',id:wire.dataset.wire};renderCircuit();renderInspector();return;}
  const component=e.target.closest('[data-component]');if(component){selection={type:'component',id:component.dataset.component};renderCircuit();renderInspector();return;}
  const part=e.target.closest('[data-board-part]');if(part){const names={cpu:'BCM2711 主处理器',ram:'4GB LPDDR4 内存',usb:'USB 接口',ethernet:'千兆以太网接口',power:'USB-C 电源接口',hdmi:'双 micro-HDMI 接口'};openDialog(names[part.dataset.boardPart]||'主板器件','<p>这个位置用于认识树莓派 4B 主板结构。本实验台的运行范围是 40 针排针和所列外设，不启动 Linux、模拟 CPU / RAM，也不模拟这些物理端口。</p><p>要学习 LED、按钮和传感器，请连接主板上方的 GPIO 排针。</p>','认识主板');return;}
  selection=null;renderInspector();
});
document.addEventListener('pointerdown',e=>{
  const pressTarget=e.target.closest('[data-press]');if(pressTarget){e.preventDefault();pressedComponent=pressTarget.dataset.press;selection={type:'component',id:pressedComponent};press(pressedComponent,true);renderInspector();return;}
  const component=e.target.closest('[data-component]');if(!component||e.target.closest('[data-endpoint]')||tool==='wire')return;
  const c=project.components.find(c=>c.id===component.dataset.component);if(!c)return;e.preventDefault();const p=svgPoint(e);drag={id:c.id,startX:p.x,startY:p.y,x:c.x,y:c.y,moved:false,snapshot:clone(project)};selection={type:'component',id:c.id};renderInspector();
});
window.addEventListener('pointermove',e=>{
  if(!drag)return;const p=svgPoint(e),c=project.components.find(c=>c.id===drag.id);if(!c)return;
  if(Math.abs(p.x-drag.startX)+Math.abs(p.y-drag.startY)>4)drag.moved=true;if(!drag.moved)return;
  const m=COMPONENTS[c.type];c.x=Math.max(15,Math.min(1050-m.width,Math.round(drag.x+p.x-drag.startX)));c.y=Math.max(60,Math.min(590-m.height,Math.round(drag.y+p.y-drag.startY)));dirty=true;renderCircuit();
});
function releasePointer(){if(pressedComponent){press(pressedComponent,false);pressedComponent=null;}if(drag){if(drag.moved){undoStack.push(drag.snapshot);redoStack=[];scheduleSave();updateHistoryButtons();}setTimeout(()=>drag=null,0);}}
window.addEventListener('pointerup',releasePointer);window.addEventListener('pointercancel',releasePointer);window.addEventListener('blur',releasePointer);
document.addEventListener('keydown',e=>{
  if($('infoDialog').open)return;
  const typing=e.target.matches('textarea,input,select');
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();run();return;}
  if(e.key==='Escape'){pendingEndpoint=null;setTool('select');return;}
  if(typing)return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();restoreHistory(e.shiftKey?'redo':'undo');return;}
  if((e.key==='Backspace'||e.key==='Delete')&&selection){if(selection.type==='wire'){e.preventDefault();removeWire(selection.id);}if(selection.type==='component'){e.preventDefault();removeComponent(selection.id);}return;}
  const terminal=e.target.closest('[data-endpoint]');if(terminal&&(e.key==='Enter'||e.key===' ')){e.preventDefault();chooseEndpoint(terminal.dataset.endpoint);}
  const button=e.target.closest('[data-press]');if(button&&e.key===' '&&!e.repeat){e.preventDefault();pressedComponent=button.dataset.press;press(pressedComponent,true);}
});
document.addEventListener('keyup',e=>{if(e.key===' '&&pressedComponent)releasePointer();});
window.addEventListener('pagehide',saveNow);

let lastFrame=performance.now();
function frame(now){
  const dt=Math.min((now-lastFrame)/1000,.08);lastFrame=now;
  if(runner.running&&!runner.paused){try{runner.tick(dt*speed);}catch(error){handleRuntimeError(error);}dirty=true;}
  if((dirty||(runner.running&&!runner.paused))&&now-renderTime>90){
    renderTime=now;renderCircuit();updateInspectorLive();renderCode();if(logsDirty)renderLogs();dirty=false;
    if(result?.fault&&runner.running&&!runner.paused){runner.paused=true;addLog('接线检查发现电气冲突，仿真已暂停。请查看接线检查。','error');showConsole('diagnostics');updateRunControls();}
  }
  requestAnimationFrame(frame);
}
setEditor(source);renderAll();saveNow();requestAnimationFrame(frame);
