import { glassesProject } from './lessons.js?v=1.16.1';
import { cameraJournal } from './capture.js?v=1.16.1';

export const CAMERA_ID='glasses-photo';
export const cameraMode=project=>project.components.some(c=>c.type==='usb_drive')?'usb':'sd';
export const wiringImage=mode=>mode==='usb'?'./sense-wiring.svg?v=1.16.0':'./sense-tf.svg?v=1.16.0';

export function migrateCameraDrafts(stored) {
  if (stored.cameraRevision===1) return;
  // DevKit and early Sense drafts have different pin assignments. Never
  // silently run them on the new board. Keep each original export available.
  const old='glasses-video';
  if(!stored.legacyGlasses||typeof stored.legacyGlasses!=='object'||Array.isArray(stored.legacyGlasses))
    stored.legacyGlasses={};
  for (const id of [CAMERA_ID,old]) {
    if (!stored.drafts[id]) continue;
    const archive=stored.legacyGlasses;
    let name=id;
    for (let n=2;Object.hasOwn(archive,name);n++) name=id+'-'+n;
    archive[name]=stored.drafts[id];
    delete stored.drafts[id];
  }
  if (stored.current===old) stored.current=CAMERA_ID;
  stored.completed=[...new Set(stored.completed.map(id=>id===old?CAMERA_ID:id))];
  stored.cameraRevision=1;
}

// Replace only the storage branch. Keep edits to the camera, key, LED,
// battery and any unrelated connections. Each medium has its own free space.
export function switchCameraMedia(project,mode) {
  if (!['sd','usb'].includes(mode)) throw Error('未知存储模式');
  const preset=glassesProject(mode);
  const isMedia=c=>['usb_power','usb_drive','sd_card'].includes(c.type);
  const old=new Set(project.components.filter(isMedia).map(c=>c.id));
  const media=preset.components.filter(isMedia);
  const ids=new Set(media.map(c=>c.id));
  const touches=(ids,w)=>[w.from,w.to].some(t=>ids.has(t.split(':')[0]));
  const core=project.components.filter(c=>!isMedia(c));
  if (core.some(c=>ids.has(c.id))) throw Error('介质编号被其他元件占用，请先检查电路。');
  if (mode==='usb'&&!core.some(c=>c.id==='lipo1'&&c.type==='lipo_battery'))
    throw Error('请先恢复电池 lipo1，再连接 U 盘供电支路。');
  const wires=project.wires.filter(w=>!touches(old,w));
  const used=new Set(wires.map(w=>w.id));
  for (const w of preset.wires.filter(w=>touches(ids,w))) {
    while (used.has(w.id)) w.id+='m';
    used.add(w.id);
    wires.push(w);
  }
  const journal=cameraJournal(project.cameraLog);
  const current=project.components.find(c=>['usb_drive','sd_card'].includes(c.type));
  const incoming=media.find(c=>c.type!=='usb_power');
  if (current?.type!==incoming.type) {
    incoming.props.freeMb=journal.spare;
    journal.spare=Number(current?.props.freeMb??32768);
  } else incoming.props.freeMb=current.props.freeMb??32768;
  return {...project,components:[...core,...media],wires,cameraLog:journal};
}

const parts={
  cam1:['鼻梁 · 摄像头','从鼻梁中心向前取景。先用原配摄像头排线验证，延长至镜腿后的信号质量待测。'],
  fpc:['右上框 · 相机排线','SCCB 配置，DVP 传图。经扩展座供电，过铰链处留弯折余量。'],
  lipo1:['左镜腿 · 电池','受保护单节锂电池接背面 BAT+ 和 BAT−。与右侧主板配重，连接线沿镜框走线。'],
  button1:['右镜腿 · 快门','D1 / GPIO2 内部上拉，按下接地。用面板快门或电路中的 button1 操作。'],
  led1:['鼻梁 · 前向红灯','D3 / GPIO4 经 470 Ω 接 A，K 接地。拍照短亮，录像常亮，断路时拒绝保存。'],
  r1:['右镜腿 · 限流电阻','470 Ω 串在 D3 与前向 LED 阳极之间。不要使用与 TF 片选共用的 GPIO21。'],
  pi:['右镜腿 · 主控','XIAO ESP32-S3 Sense 主板与扩展板叠放。镜腿内部净高及散热需要样机确认。'],
  sd1:['右镜腿 · TF 卡','扩展板卡槽使用 SPI，SCK 7、MISO 8、MOSI 9、CS 21。'],
  boost1:['外接台架 · 升压保护','独立支路提供受保护的 5 V，仅供 USB-A VBUS。板端 VBUS 断开。'],
  usb1:['外接台架 · U 盘','USB Host 使用 D− 19、D+ 20，完成 MSC 识别和 FAT 挂载后才可写入。']
};
const medium=mode=>mode==='usb'?'U 盘':'TF 卡';
const duration=s=>{
  const tenths=Math.round(s*10);
  return Math.floor(tenths/600).toString().padStart(2,'0')+':'+(tenths%600/10).toFixed(1).padStart(4,'0');
};
const $=id=>document.getElementById(id);
const put=(id,value)=>{const el=$(id);if(el.textContent!==value)el.textContent=value;};

export function cameraWires(project,mode) {
  return glassesProject(mode).wires.map(({from,to})=>{
    const actual=project.wires.find(w=>(w.from===from&&w.to===to)||(w.from===to&&w.to===from));
    return {from,to,id:actual?.id};
  });
}

// DOM belongs to one persistent panel. In particular, never replace the
// pressed button even as the running circuit is repainted.
export function cameraPanel({redraw,changeMedia,locate,endpointName}) {
  let pane='power',part='cam1',loaded=false,lastList='',lastWires='',lastMode='';
  function selectPart(id) {
    part=id;
    document.querySelectorAll('#camera-frame [data-part]').forEach(g=>{
      g.classList.toggle('is-active',g.dataset.part===id);
      g.setAttribute('aria-pressed',String(g.dataset.part===id));
    });
    put('cameraPart',parts[id][0]);
    put('cameraDetail',parts[id][1]);
    $('cameraLocate').textContent=id==='pi'?'查看主板':'定位元件';
  }
  async function loadFrame(){
    loaded=true;
    try {
      const response=await fetch('./camera-frame.svg?v=1.16.0');
      if(!response.ok)throw Error('frame');
      const host=$('cameraIllustration');
      host.innerHTML=await response.text();
      if(!host.querySelector('#camera-frame'))throw Error('frame');
      for (const g of host.querySelectorAll('[data-part]')) {
        const id=g.dataset.part;
        g.setAttribute('role','button');
        g.setAttribute('tabindex','0');
        g.setAttribute('aria-label',parts[id][0]);
        g.onclick=()=>selectPart(id);
        g.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();selectPart(id);}};
      }
      selectPart(part);
    } catch {
      $('cameraIllustration').textContent='布局加载失败，请使用下方链接查看原图。';
    }
    redraw();
  }
  function showPane(next) {
    pane=next;
    for (const btn of document.querySelectorAll('[data-camera-pane]')) {
      const active=btn.dataset.cameraPane===pane;
      btn.setAttribute('aria-pressed',String(active));
      $(btn.getAttribute('aria-controls')).hidden=!active;
    }
    redraw();
  }
  for (const b of document.querySelectorAll('[data-camera-pane]')) b.onclick=()=>showPane(b.dataset.cameraPane);
  for (const b of document.querySelectorAll('[data-camera-media]')) b.onclick=()=>changeMedia(b.dataset.cameraMedia);
  $('cameraLocate').onclick=()=>locate(part==='fpc'?'cam1':part);
  $('cameraShutter').oncontextmenu=e=>e.preventDefault();
  $('cameraWireRows').onclick=e=>{
    const b=e.target.closest('[data-camera-wire]');
    if(b)locate(b.dataset.cameraWire,'wire');
  };
  function drawWires(project,mode) {
    const rows=cameraWires(project,mode);
    const key=JSON.stringify(rows);
    if(lastWires===key)return;
    lastWires=key;
    put('cameraWireCount',rows.filter(r=>r.id).length+' / '+rows.length+' 条参考连线匹配');
    $('cameraWireRows').replaceChildren(...rows.map(({id,from,to})=>{
      const b=document.createElement('button');
      b.textContent=(id?'✓  ':'缺线  ')+endpointName(from)+'  ↔  '+endpointName(to);
      b.dataset.cameraWire=id||'';
      return b;
    }));
  }
  function drawFiles(files) {
    const key=JSON.stringify(files);
    if(lastList===key)return;
    lastList=key;
    $('cameraFiles').replaceChildren(...files.map(f=>{
      const row=document.createElement('li');
      for(const item of [f.name,medium(f.storage),f.seconds?duration(f.seconds):'照片']){
        const span=document.createElement('span');span.textContent=item;row.append(span);
      }
      return row;
    }));
    $('cameraEmpty').hidden=!!files.length;
  }
  return function render({project,result,capture,runner,error,heldSeconds}) {
    if(!loaded){selectPart(part);loadFrame();}
    const mode=cameraMode(project),drive=result.components[mode==='sd'?'sd1':'usb1'];
    const journal=project.cameraLog,files=journal?.files||[],last=files[0];
    const button=project.components.find(c=>c.id==='button1'&&c.type==='button');
    const pressed=!!button?.props.pressed,rec=capture.recording;
    const fault=error||result.components.cam1?.error||(!result.components.cam1?'请恢复摄像头 cam1':'')||drive?.error||
      (!button?'请恢复快门 button1':!drive?.mounted?'存储未挂载':result.fault?'请检查电路连接':'');
    const status=fault?'请检查':runner.paused?'已暂停':rec?'● REC  '+duration(capture.recordSeconds):
      pressed?'长按  '+(Math.floor(Math.min(heldSeconds,2)*10)/10).toFixed(1)+' / 2.0 s':runner.running?'待机':'点击快门即运行';
    put('cameraStatus',status);
    put('cameraAction',rec?'停止保存':'快门');
    put('cameraMessage',fault||(rec?'已开始静音录像，松手后再单击保存。':
      pressed?'松手拍照，按满 2 秒开始录像。':
      last?'已保存  '+last.name+' · '+medium(last.storage)+(last.seconds?' · '+duration(last.seconds):''):'单击拍照  ·  长按 2 秒录像  ·  再单击停止并保存'));
    put('cameraStats',(journal?.photos||0)+' 张  /  '+(journal?.videos||0)+' 段');
    put('cameraBattery',result.energy?.config.connected!==false&&Number.isFinite(result.components.lipo1?.level)?result.components.lipo1.level.toFixed(2)+'%':'—');
    put('cameraCapacity',drive?.mounted?drive.freeMb.toFixed(2)+' MB':'未挂载');
    $('cameraPanel').dataset.state=fault?'error':rec?'rec':'idle';
    $('cameraShutter').disabled=!button;
    $('cameraShutter').classList.toggle('held',pressed);
    $('cameraShutter').style.setProperty('--held',(rec?1:pressed?Math.min(heldSeconds/2,1):0)*360+'deg');
    $('cameraShutter').setAttribute('aria-pressed',String(pressed));
    for (const b of document.querySelectorAll('[data-camera-media]')) {
      b.disabled=rec||pressed;
      b.setAttribute('aria-pressed',String(mode===b.dataset.cameraMedia));
    }
    const frame=$('camera-frame');
    if(frame){
      if(frame.dataset.storage!==mode)frame.dataset.storage=mode;
      frame.classList.toggle('is-recording',!!result.captureLight);
    }
    if(mode!==lastMode) {
      lastMode=mode;
      if(['usb1','boost1','sd1'].includes(part))selectPart(mode==='sd'?'sd1':'usb1');
      $('cameraWiringImage').src=$('cameraWiringFull').href=wiringImage(mode);
      $('cameraWiringImage').alt=medium(mode)+' 接线参考，点击放大';
      put('cameraWiringTitle',mode==='usb'?'USB Host · 外接台架':'TF 卡 · 镜腿内置');
    }
    if(pane==='wires')drawWires(project,mode);
    if(pane==='files')drawFiles(files);
  };
}
