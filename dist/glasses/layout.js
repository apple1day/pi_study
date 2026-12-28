import { geometry } from './parts/geometry.js?v=1.13.2';
import { types } from './bench.js?v=1.13.2';

export const titles = {
  lcdL:'左镜片 · ILI9341', lcdR:'右镜片 · ILI9341', uno:'Arduino UNO R3',
  armL:'左镜腿 · 充放电', armR:'右镜腿 · 充放电', cam:'鼻梁摄像头 · 12×8',
  batL:'左电池初值', batR:'右电池初值', sensor:'摄像头曝光',
  usbL:'左 Type-C', usbR:'右 Type-C', video:'视频信号', extend:'扩展屏',
  source:'主屏图案', shutter:'按住取景', led:'拍摄指示灯', res:'限流电阻'
};
export const colors={red:'#dc3748',blue:'#2372d2',green:'#009269',black:'#324151',orange:'#e5870b',magenta:'#c53899',purple:'#8056d8',cyan:'#069cba'};
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const boardBox=[-29,-36,1034,872];

function dip(chip) {
  const pins={};
  let svg='<rect width="82" height="49" rx="5" fill="#1b2635" stroke="#506176"/>';
  chip.pins.forEach((name,index)=>{
    if (!name) return;
    const left=index<4;
    const x=left?0:82, y=9+(left?index:7-index)*10;
    pins[name]=[x,y];
    svg+=`<text x="${left?5:77}" y="${y+2.6}" fill="#eef4fa" text-anchor="${left?'start':'end'}" font-size="7" font-family="monospace">${esc(name)}</text>`;
  });
  return {width:82,height:49,svg,pins};
}

function trace(point,moves) {
  const points=[point];
  for(const move of moves) {
    const [x,y]=points.at(-1);
    if (!/^[hv]-?[0-9.]+$/.test(move)) continue;
    const delta=Number(move.slice(1));
    if (Number.isFinite(delta)) points.push(move[0]==='h'?[x+delta,y]:[x,y+delta]);
  }
  return points;
}

// Wokwi h/v segments before and after * are relative to opposite endpoints.
export function routePoints(a,b,moves=[]) {
  const split=moves.indexOf('*');
  const start=split<0?moves:moves.slice(0,split);
  const end=split<0?[]:moves.slice(split+1).reverse();
  const left=trace(a,start), right=trace(b,end);
  const [x,y]=left.at(-1),[u,v]=right.at(-1);
  if (Math.abs(x-u)>.1 && Math.abs(y-v)>.1) {
    const firstV=start.at(-1)?.startsWith('v'), lastV=end.at(-1)?.startsWith('v');
    if(firstV!==lastV) left.push(firstV?[u,y]:[x,v]);
    else if(firstV) left.push([(x+u)/2,y],[(x+u)/2,v]);
    else left.push([x,(y+v)/2],[u,(y+v)/2]);
  }
  return [...left,...right.reverse()];
}

export function route(a,b,moves=[]) {
  return routePoints(a,b,moves).map(p=>p.join(',')).join(' ');
}

// Several wires share one long h/v corridor (GND bus, VCC bus): rendering them on top of
// each other hides every wire but the last. Fan shared inner segments apart so each wire
// stays visible; the segments next to a pin keep their position and the bundle fans back in.
export function spreadWires(pointsList, gap=3.6) {
  const key = p => p.map(v=>Math.round(v*100)).join(',');
  const owners = new Map();
  pointsList.forEach((pts,wire)=>{
    for (let i=0;i<pts.length-1;i++) {
      const a=pts[i], b=pts[i+1];
      const horiz=Math.abs(a[1]-b[1])<.5 && Math.abs(a[0]-b[0])>.5;
      const vert=Math.abs(a[0]-b[0])<.5 && Math.abs(a[1]-b[1])>.5;
      if (!horiz && !vert) continue;
      const k=key([a[0],a[1],b[0],b[1]]);
      if (!owners.has(k)) owners.set(k,[]);
      owners.get(k).push({wire,i,horiz});
    }
  });
  const deltas = new Map();
  for (const [,list] of owners) {
    if (list.length<2) continue;
    const usable=list.filter(({wire,i})=>i>0 && i<pointsList[wire].length-2);
    if (usable.length<2) continue;
    usable.forEach(({wire,i,horiz},k)=>{
      deltas.set(wire+':'+i,{horiz,d:(k-(usable.length-1)/2)*gap});
    });
  }
  if (!deltas.size) return pointsList;
  return pointsList.map((pts,wire)=>pts.map((p,i)=>{
    const d=deltas.get(wire+':'+i);
    if (!d) return p;
    const q=[...p];
    if (d.horiz) q[1]+=d.d; else q[0]+=d.d;
    return q;
  }));
}

export function renderBoard(diagram,chips,asset) {
  const pins={};
  let drawing='',contacts='';
  for (const part of diagram.parts) {
    const {id,type,left:x,top:y}=part;
    if(type==='wokwi-text') {
      if (id==='instructions') continue;
      drawing+=String(part.attrs?.text||'').split('\n').map((s,i)=>
        `<text fill="#304256" font-size="15" font-weight="600" x="${Number(x)}" y="${Number(y)+14+19*i}">${esc(s)}</text>`).join('');
      continue;
    }
    const kind=types[id], geo=geometry[kind] || dip(chips[kind]);
    const tip=esc(titles[id]);
    drawing+=`<g transform="translate(${Number(x)} ${Number(y)})" data-part="${id}" class="part"><title>${tip} · 拖动可移动</title>
      ${geo.svg || `<image width="${geo.width}" height="${geo.height}" href="${asset(kind)}" id="part-${id}"/>`}`;
    if (geo.screen) {
      const [sx,sy,w,h]=geo.screen;
      drawing+=`<image id="screen-${id}" x="${sx}" y="${sy}" width="${w}" height="${h}" style="image-rendering:pixelated"/>`;
    }
    if(kind==='pot')drawing+=`<path id="dial-${id}" d="M38 30V10" stroke="#283e56" stroke-linecap="round" stroke-width="4"/>`;
    if(kind==='switch')drawing+=`<circle cx="41" cy="12" r="4" stroke="#a6b7c5" id="lamp-${id}"/>`;
    if(kind==='temple')drawing+=`<text id="soc-${id}" x="41" y="-10" font-size="15" fill="#077157" text-anchor="middle" font-weight="700"></text>`;
    drawing+='</g>';
    for(const [pin,[dx,dy]] of Object.entries(geo.pins)) {
      const name=id+':'+pin;
      const cx=Number(x)+dx,cy=Number(y)+dy;
      pins[name]=[cx,cy];
      contacts+=`<circle class="terminal" data-pin="${name}" cx="${cx}" cy="${cy}" r="3.25" fill="#fff" stroke="#364654" stroke-width="1.4"><title>${name}</title></circle>`;
    }
  }
  const wires=spreadWires(diagram.connections.map(([a,b,,moves])=>routePoints(pins[a],pins[b],moves)))
    .map((points,index)=>{
      const [a,b,c]=diagram.connections[index];
      const color=Object.hasOwn(colors,c)?colors[c]:/^#[a-fA-F0-9]{6}$/.test(c)?c:'#257e64';
      const d=points.map(p=>p.map(v=>+v.toFixed(2)).join(',')).join(' ');
      return `<g data-wire="${index}" fill="none" stroke-linejoin="round" stroke-linecap="round"><title>${a} ↔ ${b}</title>
      <polyline points="${d}" stroke="#f7f9fa" stroke-width="4.6"/>
      <polyline points="${d}" stroke="transparent" stroke-width="9"/>
      <polyline class="wire" points="${d}" stroke="${color}" stroke-width="2.4"/></g>`;
    }).join('');
  return `<g id="wires">${wires}</g>${drawing}<g id="contacts">${contacts}</g>`;
}
