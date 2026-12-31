const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
import { CAMERA_VIEW } from './camera-bridge.js?v=1.16.0';

/** Original SVG view. The renderer never plans a route or changes the vehicle pose. */
export function roverSceneSVG(world, editMode='observe') {
  if(!world.enabled)return '';
  const c=world.config,size=c.cellSize,goalX=(c.goal.col+.5)*size,goalY=(c.goal.row+.5)*size;
  const grid=(world.groundMap||c.map).flatMap((line,row)=>[...line].map((value,col)=>`<g data-rover-cell="${row},${col}" role="button" tabindex="${editMode==='observe'?-1:0}" aria-label="第 ${row+1} 行，第 ${col+1} 列，${value==='1'?'障碍':'空地'}"><rect x="${col*size}" y="${row*size}" width="${size}" height="${size}" fill="${value==='1'?'#7d968a':'#f5f8f2'}" stroke="#dbe4d8" stroke-width=".45"/>${value==='1'?`<rect x="${col*size+2}" y="${row*size+2}" width="${size-4}" height="${size-4}" rx="2" fill="#647f72"/><path d="M${col*size+5} ${row*size+size-5}l${size-10} ${-size+10}" stroke="#97aca0" stroke-width=".7"/>`:''}<title>${row+1} 行 ${col+1} 列 · ${value==='1'?'障碍':'空地'}</title></g>`)).join('');
  const planned=world.path.map(([row,col])=>`${(col+.5)*size},${(row+.5)*size}`).join(' ');
  const trace=world.trace.map(([x,y])=>`${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const range=Math.min(world.distanceCm,70),nose=c.radius,spread=Math.tan(.2)*range;
  const arrival=world.arrived&&c.scenario==='path';
  const estimate=world.estimate;
  const estimated=world.estimatedTrace?.map(([x,y])=>`${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const estimateLayer=c.scenario==='navigation'&&estimate?`<polyline data-navigation-estimate="true" points="${estimated}" stroke="#158472" stroke-width="2" stroke-dasharray="3 2" fill="none"/><g transform="translate(${estimate.x} ${estimate.y}) rotate(${estimate.heading*180/Math.PI})" opacity=".85"><circle r="10" fill="#e0f8ec" fill-opacity=".45" stroke="#158472" stroke-width="1.6" stroke-dasharray="2 1"/><path d="M-5-4L9 0L-5 4Z" fill="#158472"/><title>机器人估算位姿，由程序上报</title></g>`:'';
  return `<rect x="-2" y="-2" width="${world.width+4}" height="${world.height+4}" rx="3" fill="#d5e0d7"/>${grid}
    <g pointer-events="none"><circle cx="${(c.start.col+.5)*size}" cy="${(c.start.row+.5)*size}" r="${size*.23}" fill="#fff" stroke="#81958c" stroke-width="1"/><text x="${(c.start.col+.5)*size}" y="${(c.start.row+.5)*size+2.8}" font-size="8" fill="#607b6e" text-anchor="middle">起</text>
    ${c.track?`<polyline points="${c.track.map(([x,y])=>`${x},${y}`).join(' ')}" stroke="#33443c" stroke-width="${CAMERA_VIEW.lineHalfWidthCm*2}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`:''}
    ${planned?`<polyline points="${planned}" stroke="#4f95bf" stroke-width="2" stroke-dasharray="4 2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`:''}
    <polyline points="${trace}" stroke="#dc9d4c" stroke-width="1.5" opacity=".9" fill="none" stroke-linecap="round"/>
    ${(c.qr||[]).map(tag=>`<g transform="translate(${tag.x} ${tag.y})"><rect x="-3.2" y="-3.2" width="6.4" height="6.4" fill="#fff" stroke="#111" stroke-width=".8"/><rect x="-1.3" y="-1.3" width="2.6" height="2.6" fill="#111"/><text y="8.5" font-size="7" text-anchor="middle" fill="#3c4a43">${esc(tag.text)}</text></g>`).join('')}
    ${['path','navigation'].includes(c.scenario)?`<circle cx="${goalX}" cy="${goalY}" r="${size*.31}" fill="${arrival?'#198760':'#e9f5ea'}" stroke="#3d9367" stroke-width="1.1"/><text x="${goalX}" y="${goalY+3}" text-anchor="middle" fill="${arrival?'#fff':'#32774f'}" font-size="9">${arrival?'✓':'终'}</text>`:''}
    ${estimateLayer}
    <g transform="translate(${world.x} ${world.y}) rotate(${world.heading*180/Math.PI})">
      ${c.scenario==='line'?`<rect x="${CAMERA_VIEW.nearCm}" y="${-CAMERA_VIEW.viewWidthCm/2}" width="${CAMERA_VIEW.farCm-CAMERA_VIEW.nearCm}" height="${CAMERA_VIEW.viewWidthCm}" fill="#9cc4e8" opacity=".10" stroke="#5e9bab" stroke-width=".7" stroke-dasharray="3 2"/>`:''}
      <path d="M${nose} 0L${nose+range} ${-spread}A${range} ${range} 0 0 1 ${nose+range} ${spread}Z" fill="#6cb5c7" opacity=".16"/>
      <line x1="${nose}" x2="${nose+range}" y1="0" y2="0" stroke="#5e9bab" stroke-width=".65" stroke-dasharray="2 1.5"/>
      <rect x="-7" y="-10" width="12" height="4" rx="1.2" fill="#2b4137"/><rect x="-7" y="6" width="12" height="4" rx="1.2" fill="#2b4137"/>
      <rect x="-9" y="-6.5" width="18" height="13" rx="3" fill="${world.contact?'#cf6b54':c.scenario==='navigation'?'#be7c35':'#2d8060'}" stroke="#1c5740" stroke-width=".8"/>
      <rect x="-5" y="-4" width="8" height="8" rx="1.1" fill="#c5e0bc"/><text x="-1" y="2.2" font-size="7" font-weight="bold" text-anchor="middle" fill="#397451">π</text>
      <path d="M6-3L10 0L6 3" fill="none" stroke="#effae6" stroke-width="1.3"/>
      <circle cx="8.5" cy="-3.5" r="1.6" fill="#ccdae0"/><circle cx="8.5" cy="3.5" r="1.6" fill="#ccdae0"/>
    </g></g>`;
}

export function roverModeLabel(mode) {
  return esc({drive:'差速驾驶场',avoid:'超声波避障场',path:'已知地图 · A* 寻路',line:'视觉巡线场 · 车载摄像头',navigation:'编码器反馈 · 自主导航'}[mode]||'小车场景');
}
