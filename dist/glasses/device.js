// Front view: the wearer's right temple appears on the viewer's left.
const optics = `
  <linearGradient id="shell" x2="0" y2="1">
    <stop stop-color="#929fad"/><stop offset=".018" stop-color="#4c5766"/>
    <stop offset=".085" stop-color="#232a34"/><stop offset=".3" stop-color="#0a0e16"/>
    <stop offset=".67" stop-color="#1c2634"/><stop offset=".94" stop-color="#090d13"/>
    <stop offset=".988" stop-color="#415064"/><stop offset="1" stop-color="#75869c"/>
  </linearGradient>
  <linearGradient id="shine">
    <stop stop-color="#97aabd" stop-opacity=".58"/><stop offset=".05" stop-color="#06080e" stop-opacity=".68"/>
    <stop offset=".22" stop-color="#b7c5d3" stop-opacity=".06"/><stop offset=".48" stop-color="#02060b" stop-opacity=".38"/>
    <stop offset=".77" stop-color="#ced6e2" stop-opacity=".15"/><stop offset=".92" stop-color="#0c1015" stop-opacity=".52"/>
    <stop offset="1" stop-color="#9daabc" stop-opacity=".26"/>
  </linearGradient>
  <linearGradient id="waveguide" x1=".28" y1="0" x2=".54" y2="1">
    <stop stop-color="#15272f"/><stop offset=".25" stop-color="#1d3744" stop-opacity=".82"/>
    <stop offset=".6" stop-color="#132332" stop-opacity=".9"/><stop offset="1" stop-color="#3d5166" stop-opacity=".95"/>
  </linearGradient>
  <linearGradient id="glint" x2=".82" y2=".4">
    <stop stop-color="#bdedff" stop-opacity=".39"/><stop offset=".5" stop-color="#bfe3ff" stop-opacity=".025"/>
    <stop offset=".9" stop-color="#c9eeff" stop-opacity=".14"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="chrome" x2=".25" y2="1">
    <stop stop-color="#d9e7fc"/><stop offset=".28" stop-color="#708299"/><stop offset=".5" stop-color="#182433"/>
    <stop offset=".74" stop-color="#586576"/><stop offset="1" stop-color="#cbd6e2"/>
  </linearGradient>
  <linearGradient id="grip" x2=".65" y2="1">
    <stop stop-color="#748090"/><stop offset=".13" stop-color="#414d5c"/><stop offset=".5" stop-color="#10171f"/>
    <stop offset=".87" stop-color="#060a11"/><stop offset="1" stop-color="#465568"/>
  </linearGradient>
  <radialGradient id="optic" cx=".34" cy=".29">
    <stop stop-color="#498dc1"/><stop offset=".2" stop-color="#16375a"/>
    <stop offset=".6" stop-color="#0c1326"/><stop offset="1" stop-color="#02040a"/>
  </radialGradient>
  <radialGradient id="shadow"><stop stop-color="#020509" stop-opacity=".86"/><stop offset="1" stop-color="#020509" stop-opacity="0"/></radialGradient>
  <g id="arm">
    <path d="M81 151L200 63Q231 41 270 52L335 84Q348 92 340 103Q334 109 323 105L260 81Q240 73 218 92L102 195Z" fill="url(#grip)" stroke="#526277"/>
    <path d="M96 140L204 62Q231 44 267 52L329 82" fill="none" stroke="#9fb0c2" opacity=".65" stroke-width="2"/>
    <path d="M142 110L161 138M147 106L167 133" stroke="#090e14" stroke-width="2"/>
    <path d="M101 160L202 82Q230 61 253 68L334 98" fill="none" stroke="#495565" opacity=".45"/>
  </g>
  <path id="lens" d="M144 167 C156 143 200 138 260 138 Q359 138 388 160 Q409 176 395 231 C379 305 357 331 280 334 C192 337 169 320 155 281 Q132 198 144 167Z"/>
  <clipPath id="edge"><use href="#lens"/></clipPath>
  <path id="rim" fill-rule="evenodd" d="M79 148Q146 115 254 114Q345 113 408 137Q421 142 451 142L451 207Q431 204 425 218C402 269 399 329 337 341Q303 350 236 346C171 344 149 322 135 277C120 225 117 211 87 206Q75 204 75 194L75 159Q75 151 79 148Z
    M144 167 C156 143 200 138 260 138 Q359 138 388 160 Q409 176 395 231 C379 305 357 331 280 334 C192 337 169 320 155 281 Q132 198 144 167Z"/>
  <g id="half">
    <use href="#rim" y="5" fill="#050810" stroke="#526379" stroke-width="1.5"/>
    <use href="#rim" fill="url(#shell)"/>
    <use href="#rim" fill="url(#shine)"/>
    <path d="M78 153Q139 117 254 116Q344 115 409 139Q421 143 450 143" fill="none" stroke="#d9e4f3" stroke-width="1.8" opacity=".72"/>
    <path d="M103 141Q102 176 106 207M113 138Q111 181 119 222" fill="none" stroke="#070c13" stroke-width="1.5" opacity=".72"/>
    <use href="#lens" stroke="#060911" stroke-width="7" fill="url(#waveguide)"/>
    <g clip-path="url(#edge)">
      <path d="M126 119H304L202 326 136 323Z" fill="url(#glint)" opacity=".56"/>
      <path d="M126 177L402 224 401 231 127 181Z" fill="#b7d9ff" opacity=".095"/>
      <path d="M329 135H368L281 337H234Z" fill="url(#glint)" opacity=".3"/>
    </g>
    <use href="#lens" fill="none" stroke="url(#chrome)" stroke-width="1.8" opacity=".52"/>
    <path d="M411 247Q437 207 439 228L427 277Q422 296 399 290Z" fill="url(#chrome)" stroke="#96a6b7" opacity=".85"/>
    <path d="M411 249Q432 215 434 229L422 275Q419 286 405 284Z" fill="#687d96" stroke="#cbd7dd" opacity=".75"/>
    <path d="M416 248L430 227" stroke="#f2f6ff" stroke-width="3" stroke-linecap="round" opacity=".6"/>
    <path d="M119 164l8-2M120 173l7-1" stroke="#9caabc" stroke-width="2.8" stroke-linecap="round"/>
  </g>
  <g id="usb">
    <rect x="63" y="157" width="26" height="51" rx="10" fill="url(#grip)" stroke="#7f91a5"/>
    <rect x="68" y="166" width="15" height="30" rx="7" fill="#04070b" stroke="url(#chrome)" stroke-width="2.4"/>
    <rect x="74" y="171" width="3" height="20" rx="1.5" fill="#a6b2c3"/>
  </g>
  <g id="cable">
    <path d="M-15 254C-2 254 0 184 30 184H47" fill="none" stroke="#050812" stroke-width="15"/>
    <path d="M-15 252C-2 252 0 182 30 182H47" fill="none" stroke="#59667a" stroke-width="6"/>
    <rect x="36" y="170" width="20" height="28" rx="6" fill="url(#shell)"/>
    <rect x="45" y="162" width="31" height="42" rx="6" fill="url(#grip)" stroke="#7f91a5"/>
    <path d="M69 170V196" stroke="#6cf1c2" stroke-width="3" stroke-linecap="round"/>
  </g>`;

export function device(markup, { port, brightness, rgb, camera }) {
  const display = x => `<svg x="${x}" y="${rgb ? 175 : 145}" width="${rgb ? 192 : 182}" height="${rgb ? 108 : 185}"
      viewBox="${rgb ? '0 0 640 360' : x < 450 ? '0 0 320 360' : '320 0 320 360'}" overflow="hidden">
    <g opacity="${brightness/100}">${markup}</g></svg>`;
  return `<svg viewBox="0 0 900 420" role="img" aria-label="眼镜正视图，左右按佩戴者方向标注。鼻梁中央是摄像头，两侧镜腿各有一个 Type-C 接口。">
    <defs>${optics}</defs>
    <ellipse cx="450" cy="351" rx="406" ry="38" fill="url(#shadow)"/>
    <use href="#arm"/><use href="#arm" transform="translate(900) scale(-1 1)"/>
    <use href="#half"/><use href="#half" transform="translate(900) scale(-1 1)"/>
    <path d="M416 141Q450 148 484 141L481 209Q450 200 419 209Z" fill="url(#shell)"/>
    <circle cx="450" cy="174" r="22" fill="#080d14" stroke="#3d4859" stroke-width="1.5"/>
    <circle cx="450" cy="174" r="17" fill="#03060a" stroke="url(#chrome)" stroke-width="2"/>
    <circle cx="450" cy="174" r="13.5" fill="url(#optic)" stroke="#304459"/>
    <circle cx="450" cy="174" r="6" fill="#02050b"/>
    <ellipse cx="444" cy="167" rx="4" ry="2.6" fill="#91c2e7" transform="rotate(-32 444 167)"/>
    <circle cx="455" cy="180" r="1.7" fill="#8a72c7"/>
    <circle cx="480" cy="174" r="3.3" fill="${camera ? '#66ffcb' : '#181e29'}" stroke="#5d6c7c"/>
    ${display(rgb ? 173 : 178)}${display(rgb ? 535 : 536)}
    <use href="#usb"/><use href="#usb" transform="translate(900) scale(-1 1)"/>
    ${port ? `<use href="#cable" transform="${port === 'left' ? 'translate(900) scale(-1 1)' : ''}"/>` : ''}
    <g stroke="#91acbc" stroke-width="1.3" opacity=".83" fill="none">
      <path d="M450 145V74"/><path d="M76 211V321L106 363M824 211V321L794 363"/>
    </g>
    <g fill="#89f2d0"><circle cx="450" cy="142" r="3.4"/><circle cx="76" cy="214" r="3.4"/><circle cx="824" cy="214" r="3.4"/></g>
    <g text-anchor="middle" font-size="18" fill="#cedfe8">
      <text x="450" y="59" fill="${camera ? '#65edbd' : '#cedfe8'}">鼻梁摄像头</text>
      <text x="115" y="389" fill="${port === 'right' ? '#65edbd' : '#cedfe8'}">右侧 Type-C</text>
      <text x="785" y="389" fill="${port === 'left' ? '#65edbd' : '#cedfe8'}">左侧 Type-C</text>
    </g>
  </svg>`;
}
