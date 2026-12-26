// Shared optical stack and temple hardware. Only the illuminated elements change with the simulation.
const mint = '#5cebc2';
const model = `
  <linearGradient id="ca-glass" x2="1" y2="1">
    <stop stop-color="#e5fcff" stop-opacity=".56"/><stop offset=".45" stop-color="#77adc9" stop-opacity=".18"/>
    <stop offset=".93" stop-color="#5687a1" stop-opacity=".36"/><stop offset="1" stop-color="#acdbf8" stop-opacity=".58"/>
  </linearGradient>
  <linearGradient id="ca-metal" x2="0" y2="1">
    <stop stop-color="#abbaca"/><stop offset=".07" stop-color="#566677"/><stop offset=".26" stop-color="#24303f"/>
    <stop offset=".7" stop-color="#0f151e"/><stop offset=".96" stop-color="#354352"/><stop offset="1" stop-color="#11161c"/>
  </linearGradient>
  <linearGradient id="ca-gold" x2="0" y2="1">
    <stop stop-color="#825932"/><stop offset=".16" stop-color="#ffe8b1"/><stop offset=".4" stop-color="#e2be83"/>
    <stop offset=".82" stop-color="#b38954"/><stop offset="1" stop-color="#674829"/>
  </linearGradient>
  <radialGradient id="ca-camera" cx=".35" cy=".3">
    <stop stop-color="#6aaedc"/><stop offset=".36" stop-color="#21486f"/><stop offset=".78" stop-color="#171d38"/><stop offset="1" stop-color="#070d16"/>
  </radialGradient>
  <pattern id="ca-grid" width="8" height="8" patternUnits="userSpaceOnUse">
    <path d="M0 8V0H8" fill="none" stroke="#8de3ef" stroke-opacity=".4"/>
  </pattern>
  <path id="ca-lens" d="M0 29Q1 9 23 6Q80 -3 133 8Q164 14 157 48L145 89Q137 113 117 117Q77 125 32 113Q12 106 7 81Z"/>
  <g id="ca-rim">
    <use href="#ca-lens" x="4" y="2" stroke="#4b647e" fill="#345371" fill-opacity=".24" stroke-width="2"/>
    <use href="#ca-lens" fill="url(#ca-glass)" stroke="#b2cde1" stroke-width="1.6"/>
    <path d="M5 52L5 28Q6 13 25 11L87 7Z" fill="#efffff" opacity=".19"/>
    <path d="M22 8Q75 -1 132 10" fill="none" stroke="#fff" stroke-opacity=".6"/>
  </g>
  <pattern id="ca-pins" width="5" height="5" patternUnits="userSpaceOnUse">
    <rect width="3" height="3" fill="#dbbf86"/>
  </pattern>
  <g id="ca-board">
    <rect width="217" height="38" rx="6" fill="#103e37" stroke="#35776a"/>
    <path d="M2 9H31L41 19H119L130 7H198M0 14H29L38 23H123L136 11H217M2 32H26L40 18H120L130 27H216M2 26H20L35 11H100L127 33H180" stroke="#57ac96" fill="none"/>
    <rect x="48" y="1" width="38" height="36" fill="url(#ca-pins)"/>
    <rect x="52" y="4" width="30" height="29" rx="2" fill="#141a1f" stroke="#8d9a9b"/>
    <circle cx="58" cy="10" r="1.9" fill="#95a8ae"/>
    <path d="M60 22h14m-14-5h14" stroke="#50616a" stroke-width="2"/>
    <rect x="134" y="5" width="21" height="26" fill="url(#ca-pins)"/>
    <rect x="131" y="9" width="26" height="17" rx="2" fill="#12191d" stroke="#6a817f"/>
    <path d="M10 5v9m6-9v9m6-9v9M95 24v8m6-8v8m6-8v8m6-8v8m-17-26v8m6-8v8m6-8v8m6-8v8M168 6v8m6-8v8m6-8v8" stroke="#dab678" stroke-width="4"/>
    <path d="M29 26h13m130-2h22" stroke="#08151a" stroke-width="8"/>
    <circle cx="207" cy="19" r="5" fill="#101f20" stroke="#dab678" stroke-width="2"/>
  </g>
  <g id="ca-temple">
    <path d="M1 24Q24 -19 85 -27H642Q664 -27 664 -10V23L87 25Q45 24 13 38Q-4 40 1 24Z" fill="url(#ca-metal)" stroke="#687a91"/>
    <path d="M10 22Q39 -14 82 -18H640" fill="none" stroke="#94a3b7" opacity=".45"/>
    <rect x="51" y="-22" width="575" height="44" rx="17" stroke="#495967" fill="#080f17"/>
    <path d="M271 0H316M521 0H584" stroke="#ad793f" stroke-width="19"/>
    <path d="M270 -4H320M270 2H320M270 6H320M520 -4H586M520 2H586M520 6H586" stroke="#ffd99c"/>
    <rect x="68" y="-17" width="216" height="34" rx="7" fill="url(#ca-gold)"/>
    <path d="M77 -17V17M275 -17V17" stroke="#765636" stroke-width="4"/>
    <path d="M89 0H99M246 0H256M251 -5V5" stroke="#55371b" stroke-width="2"/>
    <use href="#ca-board" x="309" y="-19"/>
    <rect x="560" y="-13" width="57" height="26" rx="11" fill="#0a1018" stroke="#bccbd9" stroke-width="3"/>
    <rect x="570" y="-2.5" width="37" height="5" rx="2" fill="#a5b1bd"/>
    <rect x="575" y="-1.5" width="27" height="3" fill="url(#ca-pins)"/>
    <path d="M644 -25V23" stroke="#000" stroke-opacity=".6" stroke-width="3"/>
    <circle cx="653" r="5" fill="url(#ca-metal)" stroke="#8798a8"/>
  </g>`;

function stack(rgb, camera, power) {
  const colors = rgb ? ['#ff786c', '#6ef8ae', '#63aaff'] : [mint, mint, mint];
  const layers = ['保护镜片', 'RGB 微显示层', '波导光学层', '透光基片'];
  return `<defs>
    <pattern id="ca-pixels" width="11" height="8" patternUnits="userSpaceOnUse">
      ${colors.map((color, i) => `<rect x="${i * 3.3}" width="2.5" height="5" rx="1" fill="${color}"/>`).join('')}
    </pattern>
  </defs>
  <g stroke="#718ea8" stroke-dasharray="4 6" fill="none">
    <path d="M60 133H678M76 172H662M63 81H674"/>
  </g>
  ${layers.map((label, i) => `<g transform="translate(${124 + i * 151},0)">
    <text y="28">${label}</text>
    <path d="M0 38V64" stroke="#92aec9"/><circle cy="64" r="3" fill="#bcd6ea"/>
  </g>`).join('')}
  <g transform="translate(43,94) matrix(1 -.305 -.08 .96 0 0)">
    <use href="#ca-rim" transform="translate(465 148)"/>
    <g transform="translate(310 98)">
      <use href="#ca-rim"/>
      <rect x="23" y="26" width="107" height="65" rx="8" fill="url(#ca-grid)" stroke="#8ecad7"/>
      <path d="M6 60L32 34 60 81 88 34 115 81 150 49" stroke="${power ? mint : '#547382'}" fill="none" stroke-width="2.4"/>
      <circle cx="6" cy="60" r="4" fill="${power ? mint : '#547382'}"/>
    </g>
    <g transform="translate(155 49)">
      <use href="#ca-rim"/>
      <rect x="18" y="22" width="118" height="77" rx="8" fill="#0a192d" stroke="#b3d8f0"/>
      <rect x="21" y="25" width="112" height="71" rx="6" fill="url(#ca-pixels)" opacity="${power ? 1 : .08}"/>
    </g>
    <use href="#ca-rim"/>
  </g>
  <path d="M686 22V199" stroke="#46627b" stroke-opacity=".6"/>
  <g transform="translate(784 121)">
    <text y="-93">鼻梁摄像头</text>
    <path d="M-85 -44C-35 -22 35 -22 85 -44L85 45C42 2 -42 2 -85 45Z" fill="url(#ca-metal)" stroke="#72869d"/>
    <circle r="48" fill="url(#ca-metal)" stroke="#96aec3"/>
    <circle r="41" fill="#080e14" stroke="#465d71" stroke-width="2"/>
    <circle r="34" fill="url(#ca-camera)" stroke="#526d84"/>
    <circle r="21" fill="#04090f" stroke="#304564"/>
    <ellipse cx="-13" cy="-16" rx="8" ry="5" fill="#b4dcff" opacity=".85" transform="rotate(-32 -13 -16)"/>
    <circle cx="8" cy="8" r="3" fill="#604c8e"/>
    <circle cx="66" r="4" fill="${camera ? mint : '#7c8b98'}"/>
    <text y="76" font-size="16" fill="${camera ? mint : '#adbdcd'}">${camera ? '采集中' : '已关闭'}</text>
  </g>`;
}

function temple(y, name, level, plugged) {
  const charge = Number.isFinite(level) ? Math.ceil(Math.max(0, Math.min(100, level))) : 0;
  const color = plugged ? mint : '#a8b9cc';
  return `<g transform="translate(0 ${y})">
    <text x="54" y="6">${name}</text>
    <use href="#ca-temple" x="98"/>
    <rect x="209" y="-5" width="69" height="10" rx="3" fill="#59402c"/>
    <rect x="209" y="-5" width="${69 * charge / 100}" height="10" rx="3" fill="#fff6db"/>
    <text x="311" y="6" fill="#34210e" font-weight="700">${charge}%</text>
    ${plugged ? `<path d="M684 0H789" stroke="#08131c" stroke-width="13"/><path d="M684 0H789" stroke="#6f8b9f" stroke-width="7"/>
      <rect x="662" y="-12" width="65" height="24" rx="6" fill="url(#ca-metal)" stroke="${mint}"/>
      <path d="M714 -10V10" stroke="${mint}" stroke-width="3"/>` : ''}
    <circle cx="639" r="4" fill="${color}"/>
    <text x="834" y="6" fill="${color}">${plugged ? '已接入' : '未连接'}</text>
  </g>`;
}

export function cutaway({ left, right, port, rgb, camera }) {
  const power = Boolean(port || left + right > 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 420" role="img" font-family="system-ui, sans-serif" font-size="18" font-weight="500" text-anchor="middle" fill="#e5effb">
    <title>智能眼镜的四层镜片、鼻梁摄像头及左右镜腿内部结构</title>
    <defs>${model}</defs>
    ${stack(rgb, camera && power, power)}
    <path d="M24 220H876" stroke="#46627b" stroke-opacity=".6"/>
    <g fill="#b0c7dd"><text x="273" y="252">电池模组</text><text x="514" y="252">显示驱动</text>
      <text x="687" y="252">Type-C</text><text x="834" y="252">连接状态</text>
    </g>
    ${temple(293, '左镜腿', left, port === 'left')}
    ${temple(367, '右镜腿', right, port === 'right')}
  </svg>`;
}
