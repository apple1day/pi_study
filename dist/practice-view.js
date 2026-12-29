import { getBoardProfile } from './board-profiles.js?v=1.13.2-sense1';
/** Read-only teaching views. Animation never writes GPIO or mechanical state. */
import { PINS, COMPONENTS } from './simulator.js?v=1.13.2-sense1';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = (value, fallback = 0, min = -Infinity, max = Infinity) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
const round = value => Number(number(value).toFixed(1));
const shortLabel = (value, length = 20) => { const chars = Array.from(String(value ?? ''));return chars.length > length ? chars.slice(0,length-1).join('') + '…' : chars.join(''); };
const byNum = new Map(PINS.filter(p => p.num !== null).map(p => [p.num, p]));
const byPhysical = new Map(PINS.map(p => [p.physical, p]));
const color = (value, fallback) => typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value) ? value : fallback;
const text = (x, y, value, size = 14, fill = '#365b4c', extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${escape(value)}</text>`;
const wrapped = (x, y, value, count = 19, size = 12, fill = '#708278') => {
  const chars = Array.from(String(value ?? '')), lines = [];
  for (let i = 0; i < chars.length; i += count) lines.push(chars.slice(i, i + count).join(''));
  if (lines.length > 1 && /^[。；，、！？!?]{1,2}$/.test(lines.at(-1))) lines[lines.length-2] += lines.pop();
  return lines.slice(0, 4).map((line, i) => text(x, y + i * 18, line, size, fill)).join('');
};
const partsOf = project => Array.isArray(project?.components) ? project.components : [];
const findPart = (project, id, type) => partsOf(project).find(c => c && c.id === id && c.type === type);
const livePart = (project, result, id, type) => findPart(project, id, type) ? result?.components?.[id] || {} : {};
const statusChip = (x, y, label, active) => `<rect x="${x}" y="${y - 17}" width="110" height="27" rx="13.5" fill="${active ? '#e0f1e7' : '#edf0eb'}"/><circle cx="${x + 13}" cy="${y - 3}" r="3.5" fill="${active ? '#2b8c68' : '#8e9a91'}"/>${text(x + 25, y + 1, label, 12, active ? '#26785b' : '#7a887e')}`;
const base = title => `<rect width="840" height="360" rx="12" fill="#f5f8f3"/><rect x="18" y="54" width="510" height="265" rx="14" fill="#edf3ed"/><path d="M32 300H514" stroke="#d3dfd4"/><g fill="#d5e1d7">${Array.from({length:13}, (_, i) => `<circle cx="${52 + i * 37}" cy="70" r="1"/><circle cx="${52 + i * 37}" cy="305" r="1"/>`).join('')}</g>${text(28, 33, title, 17, '#244f3e', 'font-weight="700"')}`;
const panel = (title, rows, note) => `<rect x="550" y="54" width="272" height="265" rx="14" fill="#fff" stroke="#dce7dc"/>${text(570, 84, title, 15, '#244f3e', 'font-weight="700"')}${rows.map((row, i) => `${text(570, 117 + i * 38, row[0], 12, '#7a8a80')}${text(800, 117 + i * 38, row[1], 15, row[2] || '#365b4c', 'text-anchor="end" font-weight="600"')}`).join('')}${wrapped(570, 262, note, 18)}`;
const sceneFooter = value => text(28, 343, value, 12, '#738378');

function gripperScene(snapshot, result) {
  const driven = snapshot.driven === true && !result?.fault, angle = number(snapshot.angle, 90, 0, 180);
  const gap = number(snapshot.gap, 0, 0, 120), width = number(snapshot.objectWidth, 0, 0, 100), present = snapshot.objectPresent === true;
  const contact = driven && present && snapshot.contact === true;
  const cx = 273, left = cx - gap * .95, right = cx + gap * .95;
  const shape = `<g data-practice-object="gripper" data-angle="${angle}" data-gap="${gap}" data-driven="${driven}" data-contact="${contact}">
    <ellipse cx="273" cy="286" rx="151" ry="9" fill="#dfe8dd"/>
    <path d="M249 130L${left - 7} 174M297 130L${right + 7} 174" fill="none" stroke="#729687" stroke-width="14" stroke-linecap="round"/>
    <rect x="222" y="85" width="102" height="62" rx="10" fill="#76a3c5" stroke="#467c9e" stroke-width="2"/>
    <rect x="235" y="74" width="76" height="23" rx="7" fill="#98bad2"/>
    <circle cx="273" cy="111" r="17" fill="#e6ede1" stroke="#6f8d82"/>
    <g transform="rotate(${round(angle - 90)} 273 111)"><rect x="267" y="84" width="12" height="54" rx="6" fill="#fffdf1" stroke="#9cafa1"/><circle cx="273" cy="111" r="5" fill="#8a9d91"/></g>
    ${present ? `<g data-practice-object="workpiece" data-width="${width}"><rect x="${cx - width * .95}" y="206" width="${width * 1.9}" height="48" rx="7" fill="${contact ? '#e5ad6c' : '#efc48d'}" fill-opacity=".78" stroke="#c59252" stroke-width="1.5"/><path d="M${cx - width * .95 + 5} 217H${cx + width * .95 - 5}" stroke="#f8dfb9"/>${text(cx, 236, round(width), 12, '#805d31', 'text-anchor="middle"')}</g>` : text(cx, 236, '物块已移走', 12, '#8c9c8e', 'text-anchor="middle"')}
    <path d="M${left - 7} 173V257H${left - 19}M${right + 7} 173V257H${right + 19}" fill="none" stroke="#426f5d" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M${left} 266V277M${right} 266V277M${left} 272H${right}" stroke="#7b9987" fill="none"/>
    ${text(cx, 295, `开口 ${round(gap)} · 场景单位`, 12, '#587864', 'text-anchor="middle"')}
    ${statusChip(394, 91, driven ? '舵机驱动中' : '未驱动', driven)}
  </g>`;
  return base('舵机机械夹爪') + shape + panel('实时机械状态', [
    ['舵机角度', `${round(angle)}°`], ['实际开口', `${round(gap)} 场景单位`], ['物块参照', present ? `${round(width)} 场景单位` : '已移走'], ['几何接触', contact ? '已接触' : driven ? '未接触' : '未驱动', contact ? '#b47739' : '#365b4c'],
  ], driven ? '开口随舵机角度变化；物块仅作几何参照。' : '保留上次姿态。检查供电、共地、信号线和程序。') + sceneFooter('物块不会阻挡模型运动；接触示意不代表夹紧力、摩擦或抓取成功。');
}

function gateScene(snapshot, result) {
  const driven = snapshot.driven === true && !result?.fault, angle = number(snapshot.angle, 90, 0, 180), opening = number(snapshot.opening, 0, 0, 1);
  const lift = round(opening * 90);
  return base('舵机感应道闸') + `<g data-practice-object="gate" data-angle="${angle}" data-opening="${opening}" data-driven="${driven}">
    <path d="M33 278H511M33 291H511" stroke="#d8e2d8" stroke-width="2"/>
    <path d="M219 250A60 60 0 0 0 159 190" fill="none" stroke="#bed2c1" stroke-dasharray="4 5"/>
    <rect x="121" y="233" width="76" height="60" rx="9" fill="#709dbd" stroke="#477b9a" stroke-width="2"/>
    <rect x="110" y="286" width="99" height="12" rx="4" fill="#7c9889"/>
    <g transform="rotate(${-lift} 159 250)"><rect x="155" y="241" width="211" height="18" rx="7" fill="#fdfbf0" stroke="#9aaea1" stroke-width="1.5"/>${[191,235,279,323].map(x => `<path d="M${x} 242H${x + 16}L${x + 8} 258H${x - 8}Z" fill="#dc946b"/>`).join('')}</g>
    <circle cx="159" cy="250" r="15" fill="#e8eee2" stroke="#6f8d81" stroke-width="2"/><circle cx="159" cy="250" r="5" fill="#527d68"/>
    ${text(351, 278, '通行区域', 12, '#8b9c8e', 'text-anchor="middle"')}${statusChip(394, 91, driven ? '舵机驱动中' : '未驱动', driven)}
  </g>` + panel('道闸位置', [['舵机角度', `${round(angle)}°`], ['校准行程', `${Math.round(opening * 100)}%`], ['抬杆示意', `${lift}°`], ['驱动状态', driven ? '有效' : '未驱动']], driven ? '抬杆程度由开、合两个标定角度映射得到。' : '失去驱动后保留上次姿态；不会凭空抬杆。') + sceneFooter('道闸运动仅来自舵机输出；测距为教学输入，不模拟防夹、限位或真实门禁安全控制。');
}

function gimbalScene(snapshot, result) {
  const driven = snapshot.driven === true && !result?.fault, secondDriven = snapshot.secondDriven === true && !result?.fault;
  const yaw = number(snapshot.angle, 90, 0, 180), pitch = number(snapshot.secondAngle, 90, 0, 180), theta = (yaw - 90) * Math.PI / 180;
  const pointerX = round(99 + Math.sin(theta) * 36), pointerY = round(192 - Math.cos(theta) * 36);
  return base('双轴摄像头云台') + `<g data-practice-object="gimbal" data-angle="${yaw}" data-second-angle="${pitch}" data-driven="${driven}" data-second-driven="${secondDriven}">
    <ellipse cx="319" cy="287" rx="108" ry="13" fill="#dde7dc"/><rect x="254" y="260" width="130" height="24" rx="8" fill="#5f8e78"/>
    <rect x="286" y="238" width="66" height="28" rx="6" fill="#83abc4" stroke="#517e9b"/>
    <path d="M265 171V242Q265 253 280 253H361Q376 253 376 239V171" fill="none" stroke="#749682" stroke-width="10" stroke-linecap="round"/>
    <g transform="translate(320 174) rotate(${round(90 - pitch)})"><rect x="-59" y="-40" width="108" height="76" rx="15" fill="#eef3e9" stroke="#8da697" stroke-width="2"/><rect x="-44" y="-29" width="45" height="10" rx="4" fill="#c6d9cc"/><rect x="40" y="-26" width="29" height="50" rx="9" fill="#608c78"/><ellipse cx="69" cy="-1" rx="13" ry="24" fill="#284c40"/><ellipse cx="72" cy="-1" rx="6" ry="15" fill="#7ca4b5"/><circle cx="-26" cy="8" r="5" fill="${secondDriven ? '#69a589' : '#acbab0'}"/></g>
    <circle cx="99" cy="192" r="45" fill="#f7faf4" stroke="#c4d8c8"/><path d="M99 141V148M99 236V243M48 192H55M143 192H150" stroke="#a9bfac"/>
    <path d="M99 192L${pointerX} ${pointerY}" stroke="${driven ? '#347e60' : '#92a798'}" stroke-width="4" stroke-linecap="round"/><circle cx="99" cy="192" r="6" fill="#76967f"/>
    ${text(99, 260, '水平轴 · 俯视', 12, '#6f8877', 'text-anchor="middle"')}${text(322, 310, '俯仰轴 · 侧视', 12, '#6f8877', 'text-anchor="middle"')}
  </g>` + panel('两个独立的控制轴', [['水平角度', `${round(yaw)}°`], ['水平驱动', driven ? '有效' : '未驱动'], ['俯仰角度', `${round(pitch)}°`], ['俯仰驱动', secondDriven ? '有效' : '未驱动']], '每个轴只读取自己舵机的输出；断线的一轴保留姿态。') + sceneFooter('二维角度示意；不包含摄像头画面、目标识别或视觉跟踪。');
}

function nightScene(scene, project, result) {
  const input = findPart(project, scene.inputId, 'ldr'), light = input ? number(input.props?.light, .5, 0, 1) : null;
  const output = livePart(project, result, scene.outputId, 'led'), brightness = output.on === true && !result?.fault ? number(output.brightness, 0, 0, 1) : 0, on = brightness > 0;
  const sky = light === null ? '#e4ece6' : light < .4 ? '#b9cbd3' : '#d6e9e9';
  return base('光敏感应夜灯') + `<g data-practice-object="night" data-lamp-on="${on}" data-brightness="${brightness}">
    <rect x="58" y="87" width="164" height="132" rx="9" fill="${sky}" stroke="#a9bfb5" stroke-width="5"/><path d="M140 90V216M61 153H219" stroke="#f3f7f1" stroke-width="5"/>
    ${light !== null ? light < .4 ? '<path d="M111 111A22 22 0 1 0 121 140A18 18 0 0 1 111 111Z" fill="#eef4e4"/>' : '<circle cx="184" cy="119" r="16" fill="#f2d69b"/>' : ''}
    ${on ? `<path data-practice-light="lamp" d="M320 147L278 281H453L411 147Z" fill="#f8d784" opacity="${round(brightness * .4)}"/><ellipse cx="365" cy="278" rx="88" ry="13" fill="#f3d37b" opacity="${round(brightness * .5)}"/>` : ''}
    <path d="M364 142V272" stroke="#7a9a83" stroke-width="7"/><path d="M318 148L338 99H390L410 148Z" fill="${on ? '#f2d286' : '#d1ddd0'}" stroke="#90a68d" stroke-width="2"/><ellipse cx="364" cy="149" rx="46" ry="7" fill="${on ? '#fff0b3' : '#b8cab8'}"/><ellipse cx="364" cy="278" rx="34" ry="7" fill="#749783"/>
    ${text(140, 248, light === null ? '光敏输入缺失' : `环境光照 ${Math.round(light * 100)}%`, 12, '#6b8775', 'text-anchor="middle"')}${text(364, 306, on ? 'LED 正在发光' : 'LED 未发光', 12, on ? '#9a782c' : '#7e9384', 'text-anchor="middle"')}
  </g>` + panel('输入与输出分别观察', [['教学光照', light === null ? '未配置' : `${Math.round(light * 100)}%`], ['LED 实际输出', on ? '亮' : '灭'], ['教学亮度', `${Math.round(brightness * 100)}%`]], '环境参数改变输入电阻；灯光仍取决于真实接线与 Python 输出。') + sceneFooter('灯光来自电路中 LED 的实际状态；环境光照为模型参数，不是 Lux 测量。');
}

function alarmScene(scene, project, result) {
  const input = findPart(project, scene.inputId, 'switch'), closed = input ? input.props?.closed === true : null;
  const led = livePart(project, result, scene.outputId, 'led'), buzzer = livePart(project, result, scene.buzzerId, 'buzzer');
  const ledOn = led.on === true && !result?.fault && number(led.brightness, 0, 0, 1) > 0, buzzerOn = buzzer.on === true && !result?.fault;
  return base('门磁与声光提示') + `<g data-practice-object="alarm" data-door-closed="${closed === null ? 'unknown' : closed}" data-led-on="${ledOn}" data-buzzer-on="${buzzerOn}">
    <rect x="70" y="78" width="180" height="218" rx="5" fill="#d7e4d8" stroke="#8ea795" stroke-width="7"/><rect x="83" y="91" width="154" height="205" fill="#edf3ea"/>
    ${closed === false ? '<path d="M84 91L202 124V296L84 296Z" fill="#adcab4" stroke="#6c937a" stroke-width="2"/><ellipse cx="187" cy="206" rx="3" ry="5" fill="#597a63"/>' : '<rect x="84" y="92" width="152" height="203" fill="#b9d2bd" stroke="#71987f" stroke-width="2"/><circle cx="217" cy="202" r="5" fill="#729480"/>'}
    <rect x="227" y="104" width="11" height="27" rx="3" fill="${closed === null ? '#a5b1a5' : closed ? '#548d6c' : '#c99e68'}"/>
    ${ledOn ? '<circle data-practice-light="alarm" cx="407" cy="123" r="41" fill="#edb19d" opacity=".3"/>' : ''}<circle cx="407" cy="123" r="23" fill="${ledOn ? '#de785e' : '#b8c5b9'}" stroke="#94ab99" stroke-width="2"/><circle cx="400" cy="116" r="6" fill="#fff9e9" opacity=".5"/>
    <rect x="384" y="199" width="46" height="48" rx="13" fill="#607969"/><ellipse cx="407" cy="200" rx="23" ry="10" fill="#82988a"/><ellipse cx="407" cy="200" rx="7" ry="4" fill="#3c5746"/>
    ${buzzerOn ? '<g data-practice-sound="buzzer" fill="none" stroke="#c49c60" stroke-width="3" stroke-linecap="round"><path d="M443 204Q454 220 443 236M453 196Q471 220 453 244M371 204Q360 220 371 236M361 196Q343 220 361 244"/></g>' : ''}
    ${text(407, 165, 'LED 指示灯', 12, '#728a79', 'text-anchor="middle"')}${text(407, 280, '蜂鸣器 · 图形提示', 12, '#728a79', 'text-anchor="middle"')}
  </g>` + panel('门状态与输出状态', [['门磁接点', closed === null ? '输入缺失' : closed ? '闭合 · 门关' : '断开 · 门开'], ['指示灯输出', ledOn ? '亮' : '灭'], ['蜂鸣器输出', buzzerOn ? '开启' : '关闭']], '门图形读取保持开关；灯与蜂鸣器分别读取电路输出。') + sceneFooter('门关闭时若输入线断开，程序仍可能报警；图形提示不播放声音。');
}

function rgbScene(scene, project, result) {
  const output = livePart(project, result, scene.outputId, 'rgb_led'), enabled = output.on === true && !result?.fault;
  const channels = ['R','G','B'].map(key => { const c = output.channels?.[key] || {};return {key,brightness:enabled && c.on === true ? number(c.brightness, 0, 0, 1) : 0,current:enabled && c.on === true ? number(c.currentMa, 0, 0, 1000) : 0}; });
  const on = channels.some(c => c.brightness > 0), shade = on ? color(output.color, '#d2ddd2') : '#d2ddd2', brightness = on ? number(output.brightness, 0, 0, 1) : 0;
  return base('三路 PWM 情景灯') + `<g data-practice-object="rgb" data-rgb-on="${on}" data-color="${shade}" data-brightness="${brightness}">
    ${on ? `<circle data-practice-light="rgb" cx="274" cy="161" r="91" fill="${shade}" opacity="${round(brightness * .2)}"/><circle cx="274" cy="161" r="75" fill="${shade}" opacity="${round(brightness * .22)}"/>` : ''}
    <path d="M246 214V239Q246 251 260 251H288Q302 251 302 239V214" fill="#8da794" stroke="#698a73" stroke-width="2"/>
    <circle cx="274" cy="157" r="62" fill="${shade}" stroke="#a8bda9" stroke-width="2"/><ellipse cx="254" cy="135" rx="19" ry="26" fill="#fff" opacity=".32"/><path d="M251 226H297M251 236H297" stroke="#dbe5d8" stroke-width="3"/>
    ${channels.map((c, i) => { const x = 68 + i * 145, tint = ['#c86a68','#559776','#6a91b6'][i];return `<g data-practice-channel="${c.key}" data-level="${c.brightness}">${text(x, 278, `${c.key} ${Math.round(c.brightness * 100)}%`, 12, tint)}<rect x="${x}" y="288" width="120" height="7" rx="3.5" fill="#dce7dc"/><rect x="${x}" y="288" width="${round(c.brightness * 120)}" height="7" rx="3.5" fill="${tint}"/></g>`; }).join('')}
  </g>` + panel('每一路来自真实电路', channels.map(c => [`${c.key} 通道电流`, `${round(c.current)} mA`]).concat([['混色输出', on ? shade.toUpperCase() : '未发光']]), '各色分别限流。断开一条输入线只影响对应通道。') + sceneFooter('显示为教学混色与平均亮度；不代表实物的发光效率、光谱或感知亮度。');
}

/** SVG contents for an outer <svg viewBox="0 0 840 360">. */
export function practiceSceneSVG(scene, project = {}, result = {}, snapshot = {}) {
  const kind = scene?.kind;
  let content = '';
  if (kind === 'mechanism') {
    if (!project?.mechanism || snapshot?.enabled !== true) content = base('机械学习场景') + text(273, 185, '未配置机械场景', 17, '#7a8e7c', 'text-anchor="middle"');
    else if (snapshot.kind === 'gripper') content = gripperScene(snapshot, result);
    else if (snapshot.kind === 'gate') content = gateScene(snapshot, result);
    else if (snapshot.kind === 'gimbal') content = gimbalScene(snapshot, result);
  } else if (kind === 'night') content = nightScene(scene, project, result);
  else if (kind === 'alarm') content = alarmScene(scene, project, result);
  else if (kind === 'rgb') content = rgbScene(scene, project, result);
  return content ? `<g font-family="inherit">${content}</g>` : '';
}

function connectionGraph(project) {
  const graph = new Map(PINS.map(p => [`pi:${p.physical}`, []])), parts = new Map();
  for (const part of partsOf(project).slice(0, 100)) {
    if (!part || typeof part.id !== 'string' || !Object.hasOwn(COMPONENTS, part.type)) continue;
    parts.set(part.id, part);
    for (const t of COMPONENTS[part.type].terminals) graph.set(`${part.id}:${t.id}`, []);
  }
  const add = (from, to, id = null) => {
    if (!graph.has(from) || !graph.has(to)) return;
    graph.get(from).push({to,id});graph.get(to).push({to:from,id});
  };
  for (const w of (Array.isArray(project?.wires) ? project.wires : []).slice(0, 400)) if (w && w.from !== w.to) add(w.from, w.to, typeof w.id === 'string' || typeof w.id === 'number' ? String(w.id) : null);
  for (const kind of ['gnd','power3','power5']) {
    const pins = PINS.filter(p => p.kind === kind);
    for (const p of pins.slice(1)) add(`pi:${pins[0].physical}`, `pi:${p.physical}`);
  }
  for (const p of parts.values()) {
    if ((p.type === 'switch' && p.props?.closed) || (p.type === 'button' && p.props?.pressed)) add(`${p.id}:A`, `${p.id}:B`);
    if (p.type === 'potentiometer' && p.props?.position === 0) add(`${p.id}:W`, `${p.id}:B`);
    if (p.type === 'potentiometer' && p.props?.position === 1) add(`${p.id}:W`, `${p.id}:A`);
  }
  const path = (from, to) => {
    if (!graph.has(from) || !graph.has(to)) return null;
    const queue = [from], seen = new Map([[from, null]]);
    for (let i = 0; i < queue.length && !seen.has(to); i++) for (const edge of graph.get(queue[i])) if (!seen.has(edge.to)) { seen.set(edge.to, {from:queue[i],id:edge.id});queue.push(edge.to); }
    if (!seen.has(to)) return null;
    const ids = [];
    for (let at = to; at !== from;) { const edge = seen.get(at);if (edge.id !== null) ids.push(edge.id);at = edge.from; }
    return [...new Set(ids.reverse())];
  };
  return {graph,parts,path};
}

/** Four expected connections per servo, compared with current wire networks. */
export function mechanismConnections(project = {}) {
  const m = project?.mechanism;
  if (!m || !['gripper','gate','gimbal'].includes(m.kind)) return [];
  const graph = connectionGraph(project), supplies = [...graph.parts.values()].filter(c => c.type === 'supply_5v'), rows = [];
  const axes = [{id:m.servoId,pin:m.controls?.pin ?? 18,name:m.kind === 'gimbal' ? '水平舵机' : '主舵机',variable:'servo'}];
  if (m.kind === 'gimbal') axes.push({id:m.secondServoId,pin:m.controls?.secondPin ?? 19,name:'俯仰舵机',variable:'second'});
  const append = (from, to, label, code, valid = true) => { const found = valid ? graph.path(from, to) : null;rows.push({from,to,label,code,connected:found !== null,wireIds:found || []}); };
  for (const axis of axes) {
    const id = typeof axis.id === 'string' ? axis.id : '', p = Number.isInteger(axis.pin) ? byNum.get(axis.pin) : null;
    const vcc = id ? `${id}:VCC` : '', signal = id ? `${id}:SIG` : '', ground = id ? `${id}:GND` : '', present = graph.parts.get(id)?.type === 'servo';
    const score = supply => (graph.path(`${supply.id}:P`, vcc) ? 8 : 0) + (graph.path(`${supply.id}:N`, 'pi:6') ? 4 : 0) + (graph.path(`${supply.id}:N`, ground) ? 2 : 0);
    const supply = supplies.slice().sort((a,b) => score(b) - score(a))[0], source = supply ? `${supply.id}:P` : '', negative = supply ? `${supply.id}:N` : '';
    append(p ? `pi:${p.physical}` : '', signal, `${axis.name} SIG · BCM${axis.pin} / 物理 ${p?.physical ?? '—'}`, p ? `${axis.variable} = Servo(${p.num})` : '请设置有效 GPIO', present);
    append(source, vcc, `${axis.name} VCC · 独立 +5V`, supply ? '+5V → VCC' : '缺少独立 5V 电源', present);
    append(negative, 'pi:6', `${axis.name}供电负极与 Pi 共地`, '电源 N → GND · 物理 6');
    append(ground, 'pi:6', `${axis.name} GND · 信号公共参考`, '舵机 GND → Pi GND', present);
  }
  return rows;
}

/** SVG contents for an outer <svg viewBox="0 0 840 330">. */
export function mechanismWiringSVG(project = {}, rows = mechanismConnections(project)) {
  if (!project?.mechanism || !Array.isArray(rows) || !rows.length) return '';
  const graph = connectionGraph(project), dual = project.mechanism.kind === 'gimbal', axes = [rows.slice(0,4), ...(dual ? [rows.slice(4,8)] : [])];
  const supplyIds = [...new Set(axes.map(a => a[1]?.from || '').filter(Boolean).map(e => e.slice(0,e.lastIndexOf(':'))))];
  if (!supplyIds.length) supplyIds.push('');
  const supplies = new Map(supplyIds.slice(0,2).map((id,i) => { const x = supplyIds.length > 1 ? 313 + i * 139 : 345, width = supplyIds.length > 1 ? 125 : 177;return [id,{x,width,P:{x:x+width,y:249},N:{x,y:279}}]; }));
  const pieces = [`<rect width="840" height="330" rx="12" fill="#f7faf5"/>${text(22, 27, '真实接线 · 点击端子编辑', 17, '#284f3e', 'font-weight="700"')}${text(817, 27, `${rows.filter(r=>r.connected).length} / ${rows.length} 项连通`, 12, '#6c8373', 'text-anchor="end"')}`];
  const endpoint = (value, x, y, label, side = 'left') => {
    const present = graph.graph.has(value), attrs = present ? `data-practice-endpoint="${escape(value)}" role="button" tabindex="0" aria-label="${escape(`编辑 ${label} 的接线`)}"` : 'aria-disabled="true"';
    return `<g ${attrs}><title>${escape(present ? `${value} · 点击进入电路台接线` : `${label}：缺少器件或端子`)}</title><circle cx="${x}" cy="${y}" r="12" fill="#fff" fill-opacity="0"/><circle cx="${x}" cy="${y}" r="5" fill="${present ? '#fff' : '#f4e9db'}" stroke="${present ? '#668b76' : '#bc9875'}" stroke-width="2"/>${text(x + (side === 'left' ? 12 : -12), y + 4, label, 12, '#476d56', `text-anchor="${side === 'left' ? 'start' : 'end'}"`)}</g>`;
  };
  const edge = (row, path, tint) => row ? `<g data-practice-connection="${escape(`${row.from}|${row.to}`)}" data-connected="${row.connected === true}"><title>${escape(`${row.label}；${row.connected ? '按当前导线连通' : '未按图接通'}；${row.code}`)}</title><path d="${path}" fill="none" stroke="${row.connected ? tint : '#b78b5e'}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" ${row.connected ? '' : 'stroke-dasharray="6 5"'}/></g>` : '';
  pieces.push(`<rect x="22" y="49" width="229" height="239" rx="13" fill="#e5efe4" stroke="#bbd0bd"/>${text(39, 74, getBoardProfile(project.board).shortName, 17, '#2d5c42', 'font-weight="700"')}${text(39, 95, '40 针 GPIO · 3.3V 逻辑', 11, '#7b907e')}<rect x="48" y="169" width="58" height="55" rx="7" fill="#789b7f"/><rect x="59" y="180" width="36" height="33" rx="3" fill="#a7c0a6"/><rect x="48" y="239" width="65" height="25" rx="3" fill="#c6d6c2"/><path d="M122 185H148V230H180" fill="none" stroke="#bdd0bc" stroke-width="2"/>`);
  axes.forEach((axis, i) => {
    const [sig,power,common,ground] = axis;
    if (!sig || !power || !common || !ground) return;
    const top = dual ? 49 + i * 132 : 88, sigY = top + 35, powerY = top + 63, groundY = top + 103, piY = 121 + i * 37;
    const id = sig.to.slice(0,sig.to.lastIndexOf(':')), supplyId = power.from.slice(0,power.from.lastIndexOf(':')), supply = supplies.get(supplyId) || [...supplies.values()][0];
    const p = byPhysical.get(Number(sig.from.split(':')[1])), pinLabel = p ? `BCM${p.num} · 物理 ${p.physical}` : 'GPIO 未配置';
    pieces.push(edge(sig, `M251 ${piY}H${330-i*20}V${sigY}H603`, '#3a8b6b'), edge(power, `M${supply.P.x} ${supply.P.y}H${554+i*20}V${powerY}H603`, '#cb7468'), edge(common, `M${supply.N.x} ${supply.N.y}H${279+i*10}V252H251`, '#718d91'), edge(ground, `M760 ${groundY}V${groundY+10}H${825-i*12}V306H279V252H251`, '#718d91'));
    pieces.push(`<rect x="603" y="${top}" width="211" height="103" rx="11" fill="#edf3f7" stroke="#bfd2dd"/>${text(617, top + 20, `${i === 1 ? '俯仰' : dual ? '水平' : '主'}舵机 · ${shortLabel(id,18) || '缺少元件'}`, 12, '#49768e', 'font-weight="600"')}<rect x="697" y="${top+38}" width="72" height="43" rx="6" fill="#7aa5c6" stroke="#527f9f"/><circle cx="732" cy="${top+49}" r="14" fill="#dde7e0"/><rect x="710" y="${top+45}" width="44" height="8" rx="4" fill="#f9fbef" stroke="#a6b8ab"/>`);
    pieces.push(endpoint(sig.from,251,piY,pinLabel,'right'),endpoint(sig.to,603,sigY,'SIG'),endpoint(power.to,603,powerY,'VCC +5V'),endpoint(ground.from,760,groundY,'GND','right'));
  });
  for (const [id,s] of supplies) {
    const present = graph.parts.get(id)?.type === 'supply_5v';
    pieces.push(`<rect x="${s.x}" y="224" width="${s.width}" height="74" rx="10" fill="${present ? '#edf1e4' : '#f6eee3'}" stroke="#c9d4ba"/>${text(s.x+12,242,present ? '独立 5V 电源' : '缺少 5V 电源',12,'#63754e','font-weight="700"')}${text(s.x+12,263,present ? shortLabel(id,s.width>150?22:14) : '从元件库添加',10,'#81916f')}`,endpoint(present ? `${id}:P` : '',s.P.x,s.P.y,'＋ P','right'),endpoint(present ? `${id}:N` : '',s.N.x,s.N.y,'− N'));
  }
  pieces.push(endpoint('pi:6',251,252,'GND · 物理 6','right'),text(22,324,'实线：按图连通；虚线：断开或缺件。连通不代表电气正确，请同时查看接线检查。',11,'#7b8c7d'));
  return `<g font-family="inherit">${pieces.join('')}</g>`;
}
