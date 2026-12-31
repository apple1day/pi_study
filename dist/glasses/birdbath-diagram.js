// Functional connections only. The two FPCs are matched assemblies, not pin maps.
const bbInk = '#152c45', bbMuted = '#536b82', bbGood = '#087766', bbWarn = '#a45115';
const bbText = (x, y, value, color = bbInk, size = 15, weight = 600) =>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${weight}" text-anchor="middle">${value}</text>`;

function bbFrame(id, label, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 350" width="100%"
      class="bb-diagram" role="${id === 'wire' ? 'group' : 'img'}" aria-label="${label}" font-family="system-ui, sans-serif">
    <defs>
      <linearGradient id="${id}-metal" x2="0" y2="1">
        <stop stop-color="#647387"/><stop offset=".12" stop-color="#324458"/>
        <stop offset=".82" stop-color="#142033"/><stop offset="1" stop-color="#38495a"/>
      </linearGradient>
      <linearGradient id="${id}-sky" x2=".78" y2="1">
        <stop stop-color="#103f74"/><stop offset=".56" stop-color="#239eb6"/>
        <stop offset="1" stop-color="#b4f5cf"/>
      </linearGradient>
      <linearGradient id="${id}-glass" x2=".4" y2="1">
        <stop stop-color="#acd3e5"/><stop offset=".49" stop-color="#e0f2fa"/>
        <stop offset=".51" stop-color="#c7e0ef"/><stop offset="1" stop-color="#9abed5"/>
      </linearGradient>
      <pattern id="${id}-grid" width="16" height="16" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r=".85" fill="#d5e1ea"/>
      </pattern>
    </defs>
    <rect width="900" height="350" fill="#f6f9fc"/>
    <rect width="900" height="350" fill="url(#${id}-grid)"/>
    ${body}
  </svg>`;
}

function bbPart(name, label, present, x, y, w, h, body) {
  return `<g data-part="${name}" role="button" tabindex="0" aria-label="${label}" aria-pressed="${present}">
    <title>${label} · ${present ? '已连接' : '已断开'}</title>
    <rect class="bb-hit" x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="transparent"/>
    ${body}
  </g>`;
}

function bbSource(source) {
  const mac = source === 'mac';
  const name = {phone:'DP 手机', usb:'普通 USB-C', lightning:'iPhone 14', mac:'Mac'}[source];
  return bbText(65, 29, name) + `
    <g transform="translate(65 172)">
      ${mac ? `<rect x="-52" y="-36" width="104" height="72" rx="6" fill="url(#wire-metal)"/>
        <rect x="-47" y="-31" width="94" height="61" rx="2" fill="url(#wire-sky)"/>
        <path d="M-57 36H57Q56 43 48 43H-48Q-56 43-57 36" fill="#859bad"/>
        <path d="M-42-24h50v29h-50z" fill="#fff" opacity=".75"/>
        <path d="M-14-9h49v29h-49z" fill="#203954" opacity=".9"/>
        <path d="M-7-2H28M-7 4H20M-7 10H25" stroke="#8bd7c8" stroke-width="2"/>` :
        `<rect x="-42" y="-81" width="84" height="162" rx="16" fill="url(#wire-metal)" stroke="#73869a" stroke-width="2"/>
        <rect x="-37" y="-76" width="74" height="152" rx="12" fill="url(#wire-sky)"/>
        <rect x="-14" y="-73" width="28" height="7" rx="4" fill="#0e2034"/>
        <circle cx="15" cy="-26" r="10" fill="#fff6ce"/>
        <path d="M-37 17L-8-12L37 27V58H-37Z" fill="#277f89"/>
        <path d="M-37 33L24 2L37 12V60H-37Z" fill="#145467"/>
        <rect x="-31" y="39" width="62" height="20" rx="6" fill="white" opacity=".27"/>
        ${['#8ef0ce','#ffce88','#a8d9ff','#e4eaff'].map((c,i) =>
          `<rect x="${i*15-28}" y="43" width="12" height="12" rx="3" fill="${c}"/>`).join('')}
        <path d="M-13 68H13" stroke="white" stroke-linecap="round" stroke-width="3"/>`}
    </g>` + bbText(65, 278, source === 'lightning' ? 'Lightning' : 'USB-C', bbMuted, 14);
}

function bbBoard(s) {
  const status = !s.board ? '已移除' : !s.powered ? '供电未就绪' : !s.signal ? '无视频' : 'DP 已连接';
  return bbPart('board', 'DP 驱动板', s.board, 256, 49, 151, 248, `
    <g opacity="${s.board ? 1 : .23}">
      <rect x="265" y="65" width="132" height="214" rx="11" fill="#0e3133"/>
      <rect x="265" y="61" width="132" height="214" rx="11" fill="#165550" stroke="#418681"/>
      <path d="M274 174H334V100H385M274 181H343V241H385M274 166H318V92H385M274 188H322V250H385" fill="none" stroke="#438d7c" stroke-width="2"/>
      ${[76,260].map(y => [279,382].map(x =>
        `<circle cx="${x}" cy="${y}" r="5" fill="#10313b" stroke="#c5bc87" stroke-width="2"/>`).join('')).join('')}
      <rect x="261" y="154" width="23" height="36" rx="3" fill="#b3c1cc" stroke="#728895"/>
      <rect x="261" y="159" width="5" height="26" fill="#132736"/>
      ${[104,240].map((y,i)=>`
        <rect x="379" y="${y-13}" width="21" height="26" fill="#d8d5c2"/>
        <rect x="392" y="${y-11}" width="7" height="22" fill="#1d2a36"/>
        ${bbText(366,y+5,i ? 'R' : 'L','#dcfff5',14)}
        <rect x="297" y="${y-10}" width="38" height="20" rx="2" fill="#182835" stroke="#78a5a2"/>
        <path d="M301 ${y-9}h31M301 ${y+9}h31" stroke-dasharray="2 3" stroke="#decb9e" stroke-width="5"/>
      `).join('')}
      <rect x="307" y="144" width="54" height="54" stroke="#d3bb85" fill="none" stroke-width="6" stroke-dasharray="2 3"/>
      <rect x="309" y="146" width="50" height="50" rx="4" fill="url(#wire-metal)" stroke="#13222e"/>
      <circle cx="316" cy="153" r="2" fill="#95a9ae"/>
      ${bbText(334,177,'DP','#d7edff',17)}
      <path d="M282 104v16m7-16v16m-7 99v16m7-16v16M375 163v16m7-16v16" stroke="#c6b68b" stroke-width="4"/>
      <circle cx="305" cy="76" r="5" fill="${s.powered?'#ffcc66':'#20323a'}"/>
      <circle cx="321" cy="76" r="5" fill="${s.signal?'#61f9c0':'#20323a'}"/>
    </g>
    <rect x="275" y="201" width="112" height="23" rx="6" fill="${s.signal?'#dbf9ee':'#ffeddb'}"/>
    ${bbText(331,218,status,s.signal?bbGood:bbWarn,14)}
  `);
}

function bbChannel(s, side, y) {
  const left = side === 'L', name = left ? '左' : '右';
  const fpc = left ? s.left : s.right, lens = s['optics'+side];
  const lit = s['lit'+side], visible = s['visible'+side];
  const signal = lit ? '#0a9e87' : '#a3b3c2';
  const path = (s.board && fpc) ? 'M400 0H529' : 'M416 0H529';
  return `<g transform="translate(0 ${y})">
    ${bbPart(left?'left':'right',name+'眼 FPC 排线',fpc,402,-55,110,109,`
      <path d="${path}" stroke="#b67c3b" stroke-width="20"/>
      <path d="${path}" stroke="#f9dd93" stroke-width="15"/>
      <path d="${path}" stroke="#a56e32" stroke-width="1" transform="translate(0 -6)"/>
      <path d="${path}" stroke="#a56e32" stroke-width="1" transform="translate(0 6)"/>
      <path d="${path}" stroke="${lit?'#077463':'#bc8544'}" stroke-width="3"/>
      ${!fpc||!s.board?'<path d="M416-10v20m3-20v20m3-20v20" stroke="#744b2d" stroke-width="1.5"/>':''}
      ${bbText(457,35,fpc?'FPC '+side:'已拔出',fpc?bbMuted:bbWarn,14)}
    `)}
    <rect x="519" y="-34" width="104" height="68" rx="7" fill="url(#wire-metal)" stroke="#4f677f"/>
    <rect x="526" y="-25" width="90" height="50" rx="2" fill="#101e2c"/>
    <foreignObject x="526" y="-25" width="90" height="50">
      <canvas xmlns="http://www.w3.org/1999/xhtml" id="panel${side}" width="160" height="90"
        style="display:block;width:90px;height:50px" aria-label="${name}侧面板输出"></canvas>
    </foreignObject>
    ${bbText(571,55,lit?'已点亮':'黑屏',lit?bbGood:bbMuted,14)}
    <path d="M623 0H660" stroke="${signal}" stroke-width="3" stroke-dasharray="${lit?'none':'4 4'}"/>
    ${bbPart('optics'+side,name+'眼 Birdbath 光学模组',lens,653,-54,128,116,`
      <g opacity="${lens?1:.23}" transform="translate(0 ${lens?0:-12})">
        <path d="M664-28 Q712-38 770-28L761 22Q758 35 739 35H701Q683 35 678 23Z" fill="#98abbf" stroke="#48677f" stroke-width="2"/>
        <path d="M659-31Q705-42 765-31L755 20Q752 31 735 31H694Q677 31 674 19Z" fill="url(#wire-glass)" stroke="#324d66" stroke-width="2"/>
        <path d="M679-23L751-22L741 17L688 16Z" fill="${visible?'#40c7b3':'#c8d8e4'}" opacity=".42" stroke="#6e9ab1"/>
        <path d="M658-27Q711-38 767-27" fill="none" stroke="url(#wire-metal)" stroke-width="13" stroke-linecap="round"/>
        <path d="M673-21L707-25L678 2Z" fill="#fff" opacity=".6"/>
      </g>
      ${bbText(716,55,lens?'已安装':'已移除',lens?bbMuted:bbWarn,14)}
    `)}
    <path d="M765 0H805" stroke="${visible?signal:'#b8c7d4'}" stroke-width="3" stroke-dasharray="${visible?'none':'4 4'}"/>
    <path d="M811 0Q843-35 875 0Q843 35 811 0Z" fill="white" stroke="#355572" stroke-width="2"/>
    <circle cx="843" r="14" fill="${visible?'#25b09e':'#a8bbcc'}"/>
    <circle cx="843" r="8" fill="#14293d"/><circle cx="848" cy="-5" r="3" fill="white"/>
    ${bbText(843,39,name+'眼'+(visible?'成像':'无图像'),visible?bbGood:bbMuted,14)}
  </g>`;
}

export function renderWiring(s) {
  const cable = s.cable !== 'off', mac = s.source === 'mac';
  const fits = s.source !== 'lightning';
  const head = cable && fits ? (mac?117:107) : 136;
  const end = s.board ? 261 : 242;
  return bbFrame('wire','单线供电与视频分配示意图',`
    <style>
      .bb-diagram [data-part] {cursor:pointer}
      .bb-diagram [data-part]:hover > .bb-hit,.bb-diagram [data-part]:focus-visible > .bb-hit {stroke:#0b927f;stroke-width:2;fill:#1ead94;fill-opacity:.055}
      .bb-diagram [data-part]:focus-visible {outline:none}
    </style>
    ${bbSource(s.source)}
    ${[[184,'USB-C 线'],[331,'DP 驱动板'],[457,'双路排线'],[571,'Micro-OLED'],[716,'Birdbath'],[843,'人眼']].map(([x,t])=>bbText(x,29,t)).join('')}
    <path d="M16 44H884M16 305H884" stroke="#dbe6ee"/>
    ${bbPart('cable','USB-C 视频线',cable,120,107,132,130,`
      <path d="M${head} 172H${end}" stroke="#233547" stroke-width="17"/>
      <path d="M${head} 168H${end}" stroke="${s.signal?'#5bf2c9':'#6d8195'}" stroke-width="3"/>
      <path d="M${head} 176H${end}" stroke="${s.powered?'#ffc35e':'#6d8195'}" stroke-width="3"/>
      ${[head,end].map((x,i)=>`<g transform="translate(${x} 172) scale(${i?-1:1} 1)">
        <rect x="0" y="-9" width="15" height="18" rx="2" fill="#a0b1c0" stroke="#59718a"/>
        <rect x="10" y="-14" width="25" height="28" rx="5" fill="url(#wire-metal)"/>
        <path d="M30-8V8" stroke="#677d94" stroke-width="2"/></g>`).join('')}
      ${bbText(185,142,!cable?'已拔出':!fits?'接口不符':s.cable==='charge'?'充电线':'视频线',fits && s.cable==='video'?bbGood:bbWarn,14)}
      ${bbText(185,211,s.signal?'DP + 供电':s.powered?'仅供电':s.plugged?'供电不足':'未供电',bbMuted,14)}
    `)}
    ${bbBoard(s)}
    ${bbChannel(s,'L',104)}
    ${bbChannel(s,'R',240)}
    <path d="M26 328H51" stroke="#099d85" stroke-width="4"/>
    ${bbText(91,333,'视频信号',bbMuted,14)}
    <path d="M154 328H179" stroke="#e89e34" stroke-width="4"/>
    ${bbText(211,333,'供电',bbMuted,14)}
    ${bbText(708,333,'功能接线示意 · FPC 为配套排线，未标实际引脚',bbMuted,14)}
  `);
}

// Side section through one eye. Representative rays indicate direction only.
// No coating efficiency, distortion, ray tracing or optical prescription is implied.
export function renderOptics(s) {
  const side = s.eye === 'R' ? 'R' : 'L';
  const lens = s['optics' + side], lit = s['lit' + side], visible = s['visible' + side];
  const status = !lens ? '光学模组已移除' : !lit ? '微显示屏未点亮' : visible ? '画面光进入人眼' : '画面未入眼';
  return bbFrame('opt','Birdbath 单眼光路剖面示意',`
    <defs>
      <marker id="opt-arr" viewBox="0 0 10 10" markerWidth="4" markerHeight="4" refX="5" refY="5" orient="auto">
        <path d="M0 0L10 5L0 10Z" fill="#038d78"/>
      </marker>
      <marker id="opt-env" viewBox="0 0 10 10" markerWidth="4" markerHeight="4" refX="5" refY="5" orient="auto">
        <path d="M0 0L10 5L0 10Z" fill="#5389c6"/>
      </marker>
    </defs>
    ${bbText(103,45,(side==='L'?'左':'右')+'眼 · 侧视剖面')}
    ${bbText(780,45,status,visible?bbGood:bbWarn)}
    <g transform="translate(44 128)">
      <rect width="126" height="104" rx="11" fill="#d2e8f7"/>
      <circle cx="89" cy="29" r="15" fill="#ffd491"/>
      <path d="M0 75L35 23L96 96H0Z" fill="#80a9c5"/>
      <path d="M20 45L35 23L55 47L39 41L31 49Z" fill="white"/>
      <path d="M10 104L90 54L126 81V94Q126 104 116 104" fill="#608998"/>
      <path d="M0 73L68 104H10Q0 104 0 94Z" fill="#466577"/>
    </g>
    ${bbText(107,263,'外界景物')}
    <rect x="433" y="18" width="166" height="35" rx="8" fill="url(#opt-metal)"/>
    ${bbText(516,41,'Micro-OLED','#edfaff',16)}
    <rect x="457" y="53" width="118" height="10" rx="3" fill="${lit?'url(#opt-sky)':'#6d7d8b'}"/>
    <g opacity="${lens?1:.22}">
      <path d="M275 68 Q245 182 275 296" fill="none" stroke="#507899" stroke-width="12"/>
      <path d="M275 68 Q245 182 275 296" fill="none" stroke="url(#opt-glass)" stroke-width="9"/>
      <path d="M409 267L598 78" stroke="#385d7e" stroke-width="12" stroke-linecap="round"/>
      <path d="M409 267L598 78" stroke="url(#opt-glass)" stroke-width="9" stroke-linecap="round"/>
    </g>
    ${bbText(260,45,'半透半反凹面镜')}
    ${bbText(652,75,'分光片')}
    <path d="M123 210H201 318 584 710 752" fill="none" stroke="#5389c6" stroke-width="3" stroke-dasharray="6 4" marker-mid="url(#opt-env)"/>
    ${lit?`<path d="M516 63V111 160${!lens?'V247':''}" fill="none" stroke="#038d78" stroke-width="3.5" marker-mid="url(#opt-arr)"/>`:''}
    ${lit && lens?`<path d="M516 160H430 317 261M261 160L392 171 549 183 695 195 755 200" fill="none" stroke="#038d78" stroke-width="3.5" marker-mid="url(#opt-arr)" stroke-linejoin="round"/>
      <circle cx="516" cy="160" r="5" fill="#038d78"/>
      <circle cx="261" cy="160" r="5" fill="#038d78"/>
      ${bbText(373,138,'分光片反射',bbGood,14)}
      ${bbText(630,164,'回程透射',bbGood,14)}`:''}
    <g transform="translate(796 199)">
      <path d="M33-11L77 8V24L33 10" fill="#e7c0a0" stroke="#b28463"/>
      <circle r="51" fill="#fcfeff" stroke="#879eb1" stroke-width="2"/>
      <path d="M-35-36Q-72 0-35 36Q-48 0-35-36" fill="#c7e9fb" stroke="#6c96b0" stroke-width="2"/>
      <path d="M-35-28V-12M-35 12V28" stroke="#185470" stroke-width="6" stroke-linecap="round"/>
      <ellipse cx="-21" rx="9" ry="27" fill="url(#opt-glass)" stroke="#7ba3bd"/>
      <path d="M8-43Q79 0 8 43" fill="none" stroke="#e2af8a" stroke-width="5" stroke-linecap="round"/>
    </g>
    ${bbText(794,278,'人眼')}
    <path d="M16 305H884" stroke="#dbe6ee"/>
    <path d="M26 328H51" stroke="#038d78" stroke-width="4"/>
    ${bbText(88,333,'画面光',bbMuted,14)}
    <path d="M146 328H171" stroke="#5389c6" stroke-dasharray="6 4" stroke-width="3"/>
    ${bbText(209,333,'环境光',bbMuted,14)}
    ${bbText(628,333,'光路示意，仅表示传播方向。镜片曲率、光程和亮度均未按实物标定。',bbMuted,14)}
  `);
}
