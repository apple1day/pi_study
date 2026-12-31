// All views use the same virtual framebuffer (640 × 360). No desktop or camera permission.
export const desktops = { landscape: '山湖桌面', dashboard: '数据看板', test: 'RGB 测试图' };
export const widgets = { overview: '日常概览', navigation: '步行导航', message: '消息提醒' };

const clock = date => date.toTimeString().slice(0, 5);
const day = date => (date.getMonth() + 1) + ' 月 ' + date.getDate() + ' 日  周' + '日一二三四五六'[date.getDay()];
const route = `
  <g fill="none" stroke="currentColor" stroke-linecap="round">
    <path opacity=".27" stroke-width="2" d="M370 145H595M363 188H609M371 235H584M404 116V264M462 113V257M545 114V260M377 262L594 132"/>
    <path stroke-width="8" d="M462 213V165Q462 145 482 145H572"/>
    <path stroke-width="6" d="M559 131L574 145 559 159"/>
  </g>
  <path d="M462 201L484 248 462 238 440 248Z" fill="currentColor"/>`;

function hud(content, state, date) {
  const message = content === 'message';
  const nav = content === 'navigation';
  const charge = Math.ceil((state.left + state.right) / 2);
  return `<g fill="currentColor" style="color:#7dffc2" font-weight="550">
    <text x="47" y="112" font-size="${nav ? 44 : 55}">${nav ? '200 m' : clock(date)}</text>
    <text x="48" y="150" font-size="22">${nav ? '前方路口右转' : day(date)}</text>
    <path d="M48 174H260" stroke="currentColor" opacity=".5"/>
    <g font-size="23">
      <text x="48" y="215">${nav ? '科技园站' : message ? '日程提醒' : '晴  26°C'}</text>
      <text x="48" y="253">${nav ? '剩余 1.2 km' : message ? '10 分钟后开会' : '3 条新消息'}</text>
    </g>
    ${message ? `<path d="M376 71H434V111H376Z M376 71L405 95 434 71" fill="none" stroke="currentColor" stroke-width="4"/>
      <text x="370" y="167" font-size="26">硬件小组</text>
      <text x="370" y="213" font-size="22">样机已经到了，</text>
      <text x="370" y="248" font-size="22">来试试新镜片吧。</text>` :
      `<text x="373" y="88" font-size="24">${nav ? '右转进入南路' : '200 m 后右转'}</text>${route}`}
    <g transform="translate(413 284)" font-size="18">
      <rect x="0" y="-14" width="34" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/>
      <rect x="3" y="-11" width="${28 * charge / 100}" height="10" rx="1"/>
      <path d="M37 -10h3v8h-3z"/><text x="48">${charge}%</text>
      ${state.camera ? '<circle cx="120" cy="-6" r="5"/><text x="132">CAM</text>' : ''}
    </g>
  </g>`;
}

function desktop(content, date) {
  if (content === 'test') {
    return ['#fa3546','#22e37c','#2654ff','#fff','#0fe2ec','#ff50cb','#ffdd35','#171b26']
      .map((color,i) => `<rect x="${i*80}" width="80" height="360" fill="${color}"/>`).join('') +
      '<rect y="264" width="640" height="96" fill="#101820"/><text x="320" y="324" fill="#fff" text-anchor="middle" font-size="29" letter-spacing="5">R  G  B  /  01</text>';
  }
  if (content === 'dashboard') {
    const bars = [34, 50, 32, 40, 80, 73, 99, 61, 96, 128, 82, 148];
    return `<rect width="640" height="360" fill="#101931"/>
      <text x="34" y="53" font-size="24" fill="white" font-weight="700">传感器监测</text>
      <text x="605" y="52" text-anchor="end" font-size="19" fill="#94abd3">PI LAB  /  ${clock(date)}</text>
      <rect x="32" y="80" width="358" height="245" rx="14" fill="#1b2945"/>
      <text x="55" y="121" font-size="19" fill="#c4d7f4">采样频率 · Hz</text>
      ${bars.map((v,i)=>`<rect x="${55+i*26}" y="${296-v}" width="16" height="${v}" rx="5" fill="${i<9?'#6d9dff':'#4ce2bd'}"/>`).join('')}
      <rect x="410" y="80" width="198" height="116" rx="14" fill="#26385d"/>
      <rect x="410" y="208" width="198" height="117" rx="14" fill="#303055"/>
      <g font-size="18" fill="#e7efff"><text x="432" y="118">温度</text><text x="432" y="245">湿度</text></g>
      <g font-size="36" font-weight="600"><text x="432" y="165" fill="#ffbe80">26.4°C</text><text x="432" y="292" fill="#a495ff">61.5%</text></g>`;
  }
  return `<image width="640" height="360" href="./wallpaper.svg"/>
    <g fill="white" text-anchor="middle"><text x="320" y="107" font-size="68" font-weight="600">${clock(date)}</text>
      <text x="320" y="137" font-size="18" font-weight="600">${day(date)}</text></g>
    <rect x="206" y="298" width="228" height="50" rx="17" fill="#e1efff" opacity=".28"/>
    ${['#49a2ff','#fb855e','#53d6a1','#6954e6','#ffcb5a'].map((color,i)=>`
      <g transform="translate(${218+i*42} 305)"><rect width="36" height="36" rx="9" fill="${color}"/>
      <path d="${['M8 11h8l3 3h9v12H8z','M10 26l8-18 8 18-8-4z','M9 12h18v12H16l-4 3v-3H9z','M10 9l17 9-17 9z','M10 11h16v15H10zM14 8v6m8-6v6'][i]}" stroke="white" stroke-linejoin="round" fill="none" stroke-width="2.4"/></g>`).join('')}`;
}

export function frame(content, state, date) {
  if (!content) return '';
  if (content === 'photo' && state.transferred) {
    const shot = state.transferred;
    return `<image width="640" height="360" href="./scenery.svg"/>
      <rect x="18" y="301" width="280" height="40" rx="20" fill="#070d18" opacity=".78"/>
      <text x="37" y="328" font-size="18" fill="#fff">CAM　${day(shot)}　${clock(shot)}</text>`;
  }
  return Object.hasOwn(widgets, content) ? hud(content, state, date) : desktop(content, date);
}

export function screenSVG(markup, brightness = 100) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" aria-hidden="true"><g opacity="${brightness/100}">${markup}</g></svg>`;
}

export function wearer(frameMarkup, brightness, rgb) {
  return `<svg viewBox="0 0 900 420" role="img" aria-label="透过镜片观察虚拟街道与叠加画面">
    <image href="./scenery.svg" width="900" height="420" preserveAspectRatio="xMidYMid slice"/>
    <rect width="900" height="420" fill="#071119" opacity=".36"/>
    <svg x="110" y="19" width="680" height="382" viewBox="0 0 640 360" opacity="${brightness / 100}">
      ${rgb ? '<rect width="640" height="360" fill="#050710"/>' : ''}
      ${frameMarkup}
    </svg></svg>`;
}
