// Functional view of a matched display kit. Callouts are software probes,
// not pin numbers, test pads, routing data or a schematic for a specific board.
export function drawProbe(host, s, selected = 'vin', onPick) {
  const focus = host.ownerDocument?.activeElement;
  const previous = focus && host.contains(focus) ? focus.getAttribute('data-probe') : null;
  const amber = '#ffbd59', violet = '#d4a0ff', cyan = '#72ddff', ground = '#b9c7cf';
  const mint = '#72ebc4', warning = '#ffbb82', idle = '#8198a6', metal = 'url(#bbp-metal)';
  const volts = n => Number.isFinite(n) ? n.toFixed(2) + ' V' : '—';
  const times = (n, fn) => Array.from({ length:n }, (_, i) => fn(i)).join('');
  const label = (x, y, txt, size = 14, color = '#eaf6ff', anchor = 'middle', weight = 550) =>
    `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${txt}</text>`;
  const box = (x, y, w, h, r, fill, stroke = 'none', width = 1) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
  const dot = (x, y, r, fill, stroke = 'none', width = 1) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
  const line = (d, color, w = 1, dash = '') =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${dash ? ' stroke-dasharray="'+dash+'"' : ''}/>`;
  const track = (d, color, connected) =>
    line(d, '#0b3a41', 5) + line(d, connected ? color : idle, 2.4, connected ? '' : '4 5');
  const live = s.sourceV > 0 && s.plugged;
  const receiving = s.dp && s.powered;
  function videoStatus() {
    if (s.dpReady) return '1080p · '+Number(s.hz)+' Hz';
    if (!receiving) return '无视频';
    if (!s.hpd) return 'HPD 未就绪';
    if (!s.aux) return 'AUX 访问失败';
    if (!s.timing) return '时序不支持';
    if (!s.bandwidthOK) return '带宽不足';
    return '训练失败';
  }
  const plugged = s.cable !== 'off' && s.source !== 'lightning';
  const mac = s.source === 'mac';
  const source = {phone:'DP 手机',mac:'Mac',usb:'USB 数据手机',lightning:'iPhone 14'}[s.source] || '信号源';
  const cable = {charge:'仅充电线',video:'视频线',off:'线缆拔出'}[s.cable] || '线缆';
  const defs = `<defs>
    <pattern id="bbp-grid" width="18" height="18" patternUnits="userSpaceOnUse">
      <path d="M0 18V0H18" stroke="#7798af" stroke-opacity=".13" fill="none"/>
      <circle cx="1" cy="1" r=".7" fill="#84b0ce" opacity=".24"/>
    </pattern>
    <linearGradient id="bbp-surface" x2=".5" y2="1"><stop stop-color="#1d3548"/><stop offset="1" stop-color="#0f202f"/></linearGradient>
    <linearGradient id="bbp-metal" x2="0" y2="1"><stop stop-color="#546778"/><stop offset=".13" stop-color="#d8e6ef"/><stop offset=".51" stop-color="#8c9ca9"/><stop offset=".85" stop-color="#526577"/><stop offset="1" stop-color="#aec4d1"/></linearGradient>
    <linearGradient id="bbp-pcb" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#247d6b"/><stop offset=".48" stop-color="#136156"/><stop offset="1" stop-color="#10453f"/></linearGradient>
    <linearGradient id="bbp-gold"><stop stop-color="#be6c19"/><stop offset=".42" stop-color="#ffc65b"/><stop offset=".56" stop-color="#ffd986"/><stop offset="1" stop-color="#b45e13"/></linearGradient>
    <linearGradient id="bbp-display" x1="0" y1="0" x2=".5" y2="1"><stop stop-color="#084383"/><stop offset=".57" stop-color="#4ecdd9"/><stop offset="1" stop-color="#f7cc8d"/></linearGradient>
    <radialGradient id="bbp-lens" fx=".22" fy=".1" r=".86"><stop stop-color="#b1f1ff"/><stop offset=".3" stop-color="#367190"/><stop offset=".59" stop-color="#152c4d"/><stop offset=".78" stop-color="#173348"/><stop offset="1" stop-color="#80bfc4"/></radialGradient>
    <g id="bbp-view">
      <rect width="96" height="54" fill="url(#bbp-display)"/>
      <circle cx="69" cy="16" r="7" fill="#fff8dc"/>
      <path d="M0 33L22 14L45 34L60 23L82 37L96 26V54H0Z" fill="#187594"/>
      <path d="M12 23L22 14L30 21L23 18L21 22L18 20Z" fill="#d2fcff"/>
      <path d="M0 37L17 28L41 40L68 27L96 36V54H0Z" fill="#164969"/>
      <path d="M0 42L96 36V54H0Z" fill="#23889f"/>
      <path d="M0 44L35 42L21 45L48 46L0 48ZM57 41L96 38V40Z" fill="#87e4db"/>
      <path d="M0 49L26 47L42 49L65 48L96 40V54H0Z" fill="#0e3f58"/>
    </g>
  </defs>
  <style>
    .bbp-probe{cursor:pointer;outline:none}
    .bbp-probe:hover .bbp-card,.bbp-probe:focus-visible .bbp-card{stroke:#f8ffff;stroke-width:2.5px}
    .bbp-probe:hover .bbp-pin,.bbp-probe:focus-visible .bbp-pin{stroke:#fff;stroke-width:3px}
  </style>`;
  const view = (x, y, w) =>
    `<use href="#bbp-view" transform="translate(${x} ${y}) scale(${w/96})"/>`;
  function device() {
    const screen = mac
      ? box(27,165,110,82,7,metal) + box(29,167,106,78,5,'#0b1925') +
        view(34,174,96) + box(16,244,132,7,4,metal) + box(69,244,27,3,1,'#2c3945')
      : box(14,173,141,73,13,metal) + box(16,175,137,69,11,'#06101d') +
        view(25,178,112) + box(20,197,5,25,2,'#364653') + dot(22,201,1.6,'#83b1cc') +
        box(142,190,3,39,1.5,'#d1e6eb');
    return screen + label(83,277,source,15) +
      label(83,296,s.source === 'lightning' ? 'Lightning' : 'USB-C',13,'#a6c2d2') +
      label(193,277,cable,14,plugged ? '#daeaf4' : warning) +
      line('M195 256V235','#678397',1.2) + dot(195,235,2,'#93aec2') +
      box(mac ? 136 : 150,192,mac ? 21 : 7,35,3,'#050e18','#667d90') +
      `<g opacity="${plugged ? 1 : .25}">` +
      box(153,196,86,27,7,'#0e1c2a','#728799',2) +
      [155,213].map(x=>box(x,191,20,37,4,metal) + box(x+2,194,16,31,2,'#425465')).join('') +
      box(155,197,82,24,3,'#18283a') +
      [amber,violet,cyan,ground].map((color,i) => {
        const ok = [live, s.ccOK, receiving, s.plugged][i];
        return line('M157 '+(200+6*i)+'H239', ok ? color : idle, 2.4, ok ? '' : '3 4');
      }).join('') + '</g>';
  }
  // Functional blocks are deliberately generic, without invented IC part numbers.
  function chip(x, y, w, h, text, active) {
    const nx = Math.floor((w-8)/6), ny = Math.floor((h-8)/6);
    return `<g transform="translate(${x} ${y})">` +
      times(nx,i=>box(5+i*6,-5,3,h+10,.5,metal)) + times(ny,i=>box(-5,5+i*6,w+10,3,.5,'#b6cbc8')) +
      box(-1,-1,w+2,h+2,5,'#09222a') + box(0,0,w,h,4,'#182934','#6b888a') +
      box(3,3,w-6,h-6,2,'#14212b') + dot(8,8,1.8,'#89a9b3') +
      label(w/2,h/2+5,text,14,active ? '#f2fcff' : '#90aab3') +
      box(w/2-8,h-10,16,2,1,active ? mint : '#53677c')+'</g>';
  }
  function caps(x,y,n) {
    return times(n,i=>box(x+i*8,y,5,12,.8,'#9baead')+box(x+i*8,y+2,5,8,.5,'#c5a76b'));
  }
  function board() {
    const pcb = box(245,88,291,253,13,'#081b24') +
      box(245,83,291,253,13,'url(#bbp-pcb)','#57a88f',1.7) +
      box(250,88,281,243,10,'none','#59a492',.7) +
      times(4,i=>dot(i%2?522:259,i<2?97:322,6,'#102131','#c7b173',2.3)) +
      times(4,i=>line('M268 '+(123+i*6)+'H260V'+(180+i*4)+'M478 '+(185+i*5)+'H514L528 '+(199+i*5),'#398476',1.2)) +
      times(6,i=>dot(321+i*7,100,1,'#083c36','#7db392',.7)+dot(323+i*6,292,1,'#083c36','#7db392',.7)) +
      times(3,i=>line('M269 '+(270+i*6)+'H287L300 '+(283+i*6)+'H307','#58927a',1)) +
      line('M334 199H457M368 175V103M378 201V296','#9cd9ba',.8,'3 4') +
      caps(355,117,1)+caps(355,144,1)+caps(462,137,4)+caps(489,240,3)+caps(388,291,4)+
      box(473,98,24,21,3,'#31474d','#a1b8af')+box(476,100,18,17,2,'#5c7273')+
      dot(486,108,5,'#41575b')+
      box(335,311,114,18,4,'#0a413e')+label(392,324,'DP 双路驱动板',12,'#cdf0df');
    const traces = track('M260 200H270L288 182H398L416 164',amber,live) +
      track('M449 124H518 M469 124V304H518',amber,s.powered) +
      track('M260 206H286L304 188V164 M322 165V221',violet,s.ccOK) +
      track('M260 218H267L275 226V243',ground,s.plugged) +
      line('M266 244H284M269 248H281M272 252H278',ground,1.6) + label(275,265,'GND',10,'#d0e4e6') +
      track('M260 212H278L302 236H305',cyan,receiving) +
      [0,6].map(offset=>
        track('M354 '+(244+offset)+'H385',cyan,receiving) +
        track(`M446 ${231+offset}H${461+offset}L${478+offset} ${214+offset}V${164+offset}L${494+offset} ${148+offset}H520`,cyan,s.signal && s.left) +
        track(`M446 ${253+offset}H${462-offset}L${487-offset} ${278+offset}H520`,cyan,s.signal && s.right)
      ).join('');
    const port = box(232,187,31,46,3,metal,'#d3e5eb') +
      box(231,189,6,42,2,'#41535d','#dbe7e2') +
      box(240,190,4,39,1,'#889ba7') + box(246,195,12,29,2,'#344956') +
      times(4,i=>line('M251 '+(200+i*6)+'H263',
        [live,s.ccOK,receiving,s.plugged][i] ? [amber,violet,cyan,ground][i] : idle,2));
    const blocks = chip(278,112,64,51,'CC / PD',s.ccOK) +
      chip(383,112,66,51,'电源',s.powered) +
      chip(304,222,52,51,'MUX',receiving) + chip(385,218,61,60,'DP RX',s.signal);
    return `<g opacity="${s.board ? 1 : .22}">`+pcb+traces+blocks+port+'</g>' +
      (s.board ? '' : box(282,188,192,34,6,'#223344','#d59764')+label(378,210,'已移除驱动板',15,warning));
  }
  function eye(y,left) {
    const side = left ? 'L' : 'R';
    const attached = left ? s.left : s.right;
    const optical = left ? s.opticsL : s.opticsR;
    const lit = left ? s.litL : s.litR;
    const seen = left ? s.visibleL : s.visibleR;
    const flex = `<g opacity="${attached ? 1 : .19}">`+
      box(531,-20,135,40,3,'url(#bbp-gold)','#f3c77c')+
      times(9,i=>line('M535 '+(i*4-16)+'H657','#a2561d',1)) +
      '<rect x="593" y="-20" width="30" height="40" fill="#fff7be" opacity=".3"/>' +
      box(555,-13,25,26,4,'#754624')+label(568,5,side,15,'#fff6d4')+
      '</g>' + (!attached ? box(542,-20,18,40,2,'#172d3d')+line('M545 -6l12 12m-12 0l12 -12',warning,2.6) : '');
    const socket = `<g opacity="${s.board ? 1 : .22}">`+
      box(515,-29,26,58,3,'#d4d2bc','#d1e3de')+box(518,-25,20,50,2,'#17222e')+
      times(10,i=>box(516,-23+i*5,12,2,.5,'#efbf69'))+
      box(529,-26,6,52,.5,'#425867')+line('M530 -25V25','#79919b')+'</g>';
    const panel = box(649,-38,109,76,7,'#090f1a',metal,2.3) +
      box(652,-35,103,70,5,'#18323d','#46788a')+
      box(655,-31,97,62,4,'#070f16')+
      (lit ? view(658,-26,91) : label(703,5,'无画面',13,idle)) +
      dot(705,34,1.5,lit ? mint : idle);
    const optics = line('M759 0H786',seen ? mint : idle,2,seen ? '' : '3 4') +
      line('M774 -4L779 0L774 4',seen ? mint : idle,2) +
      `<g opacity="${optical ? 1 : .23}">`+
      box(786,-41,85,82,14,'#1a2936','#688092')+
      dot(828,0,38,'#081726',metal,2)+dot(828,0,33,'url(#bbp-lens)',seen ? mint : idle,1.7)+
      '<circle cx="828" r="26" fill="none" stroke="#9dcad7" opacity=".36"/>'+
      '<path d="M799 8L836 -29A30 30 0 0 1 850 -20L808 22Q802 17 799 8Z" fill="#b4edff" opacity=".22"/>'+
      line('M806 21L849 -22','#afeaff',1.8) +
      line('M801 -8Q805 -24 823 -27','#cef7ff',2.6) +
      '</g>' + (!optical ? label(828,5,'镜组移除',14,warning) : '');
    return `<g transform="translate(0 ${y})">` + flex + socket + panel + optics + '</g>';
  }

  const flexNote = (connected, lit) => !connected ? '已断开' : lit ? '屏已点亮' : '已接 · 无画面';
  const opticalNote = (attached, seen) => !attached ? '镜组移除' : seen ? '成像可见' : '无入射画面';
  // Coordinates denote relevant functional regions, not physical probe access.
  const points = [
    ['src','源端 VBUS',volts(s.sourceV)+(s.ccOK && !s.currentOK ? ' · 超限' : ''),s.ccOK && s.currentOK,16,12,161,200,'M90 64V99L161 170V200',[14,163,163,90]],
    ['cc','CC / PD',s.ccOK ? '连接已识别' : '未识别连接',s.ccOK,175,12,310,110,'M249 64V72L310 90V110',[275,105,73,67]],
    ['vin','板端 VBUS',volts(s.vin)+(s.ccOK && !s.voltageOK ? ' · 欠压' : ''),s.powered,339,12,416,110,'M413 64V110',[374,103,89,71]],
    ['dp','DP 接收',videoStatus(),s.signal,
      339,354,415,280,'M413 354V342L460 329V303L415 280',[302,216,153,71]],
    ['left','左侧排线',flexNote(s.left,s.litL),s.litL,528,12,606,132,'M602 64V132',[512,100,245,76]],
    ['right','右侧排线',flexNote(s.right,s.litR),s.litR,528,354,606,292,'M602 354V292',[512,247,245,76]],
    ['opticsL','左眼光路',opticalNote(s.opticsL,s.visibleL),s.visibleL,732,12,829,102,'M806 64V76L829 102',[780,92,97,89]],
    ['opticsR','右眼光路',opticalNote(s.opticsR,s.visibleR),s.visibleR,732,354,829,320,'M806 354V344L829 320',[780,240,97,89]]
  ];
  function probe([id, name, value, ok, x, y, px, py, path, hit], index) {
    const num = String(index+1).padStart(2,'0');
    const pick = id === selected;
    const tint = ok ? mint : warning;
    const edge = pick ? tint : '#577184';
    const leader = line(path,'#0b1b25',3.2) + line(path,pick ? tint : '#9bb3c5',pick ? 2.1 : 1.3);
    return `<g data-probe="${id}" role="button" aria-label="${num} ${name}，${value}" tabindex="0" aria-pressed="${pick}" class="bbp-probe">
      <title>${num} · ${name} · ${value}</title>
      <g pointer-events="all">${box(...hit,6,'none')}</g>
      ${leader}
      <g pointer-events="all">${dot(px,py,15,'none')}</g>
      ${pick ? dot(px,py,12,'#122e38',tint,1.5) : ''}
      <circle class="bbp-pin" cx="${px}" cy="${py}" r="7" fill="#11232c" stroke="${tint}" stroke-width="2"/>
      ${dot(px,py,3,tint)}
      ${pick ? box(x-3,y-3,154,58,12,'none',tint+'45',3) : ''}
      <rect class="bbp-card" x="${x}" y="${y}" width="148" height="52" rx="9" fill="${pick ? '#14454c' : '#152c3d'}" stroke="${edge}" stroke-width="${pick ? 2 : 1}"/>
      ${box(x+9,y+12,30,28,6,pick ? tint : '#2b4352')}
      ${label(x+24,y+31,num,14,pick ? '#0e2930' : '#deebf4','middle',700)}
      ${label(x+48,y+22,name,14,'#f1f8fb','start',650)}
      ${label(x+48,y+41,value,13,tint,'start')}
    </g>`;
  }

  const legend = [[amber,'VBUS 供电'],[violet,'CC 协商'],[cyan,'DP 视频'],[ground,'GND 回路']]
    .map(([c,txt],i)=>{
      const x = i%2 ? 181 : 26, y = i<2 ? 367 : 392;
      return line(`M${x} ${y}h26`,c,3) + label(x+35,y+5,txt,13,'#d8e7f0','start');
    }).join('');
  host.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="双目驱动板功能接线，选择测点查看详情"
    viewBox="0 0 900 450" width="100%" style="min-width:745px;display:block;height:auto" font-family="system-ui, 'PingFang SC', 'Noto Sans CJK SC', sans-serif">
    ${defs}
    ${box(0,0,900,450,12,'url(#bbp-surface)')}
    ${box(0,0,900,450,12,'url(#bbp-grid)')}
    ${device()}${board()}${eye(138,true)}${eye(284,false)}
    ${label(591,216,'配套 FPC',14)}${label(704,216,'Micro-OLED',14)}${label(828,216,'Birdbath',14)}
    ${legend}
    ${line('M17 417H882','#355568')}
    ${label(20,439,'L / R 表示左右功能分路。板端插座数量、转接方式与针序请查同批次图纸，装拆前先断电。',13,'#bdd1de','start',450)}
    ${points.map(probe).join('')}
  </svg>`;
  for (const node of host.querySelectorAll('[data-probe]')) {
    const id = node.getAttribute('data-probe');
    node.onclick = () => onPick(id);
    node.onkeydown = e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (!e.repeat) onPick(id);
    };
    if (id === previous) node.focus({preventScroll:true});
  }
}
