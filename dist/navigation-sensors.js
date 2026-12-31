import { getBoardProfile } from './board-profiles.js?v=1.16.0';

/** Functional teaching terminals, not a manufacturer's package pin order. */
const terminal = (id, label, x, y) => ({id, label, x, y});
export const NAVIGATION_COMPONENTS = Object.freeze({
  wheel_encoder: {
    label: '双相轮编码器', color: '#76b59a', width: 170, height: 116,
    description: '左右轮各一个 A/B 相编码器，输出须兼容 3.3V。模型提供有符号累计计数；计数来自轮轴转动，不能直接测出打滑后的地面位移。图中端子按功能排列。',
    terminals: [terminal('VCC', '3V3', 35, 0), terminal('GND', 'GND', 125, 0), terminal('A', 'A 相', 0, 55), terminal('B', 'B 相', 0, 92)],
    defaults: {},
  },
  imu_gyro: {
    label: 'I²C 陀螺仪（教学）', color: '#aa91c3', width: 176, height: 116,
    description: '可选的 3.3V I²C Z 轴角速度模型；通过积分辅助相对航向估计，有零偏漂移，不提供真实位置或绝对航向。并非某个 IMU 芯片的完整寄存器仿真。',
    terminals: [terminal('VCC', '3V3', 35, 0), terminal('GND', 'GND', 130, 0), terminal('SDA', 'SDA', 0, 55), terminal('SCL', 'SCL', 0, 92)],
    defaults: {},
  },
});

const GPIO = new Map([[3,2],[5,3],[7,4],[8,14],[10,15],[11,17],[12,18],[13,27],[15,22],[16,23],[18,24],[19,10],[21,9],[22,25],[23,11],[24,8],[26,7],[27,0],[28,1],[29,5],[31,6],[32,12],[33,13],[35,19],[36,16],[37,26],[38,20],[40,21]]);
const RAILS = {power3:[1,17], power5:[2,4], gnd:[6,9,14,20,25,30,34,39]};
const railOf = endpoint => Object.entries(RAILS).find(([,pins]) => pins.some(p => endpoint === `pi:${p}`))?.[0];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const GROUPS = [
  {id:'encoder', label:'左右轮编码器', color:'#287e72', description:'每侧分别检查 3.3V、公共地和 A/B 两相。左右 A/B 相不能互接，也不能接到电机输出。'},
  {id:'imu', label:'可选 IMU', color:'#8e69a9', description:'SDA 接 GPIO2，SCL 接 GPIO3。这里读取 Z 轴角速度，不读取模拟器的真实航向。'},
];

/** Wires form nets. Components are not implicitly shorted through their bodies. */
function graphFor(project) {
  const parts = new Map(), duplicates = new Set(), graph = new Map();
  for (let p = 1; p <= 40; p++) graph.set(`pi:${p}`, []);
  for (const part of project.components || []) {
    if (!part || typeof part.id !== 'string') continue;
    if (parts.has(part.id)) duplicates.add(part.id);
    parts.set(part.id, part);
    for (const t of NAVIGATION_COMPONENTS[part.type]?.terminals || []) graph.set(`${part.id}:${t.id}`, []);
  }
  const validEndpoint = endpoint => {
    if (typeof endpoint !== 'string') return false;
    if (/^pi:([1-9]|[1-3][0-9]|40)$/.test(endpoint)) return true;
    const at = endpoint.lastIndexOf(':'), id = endpoint.slice(0, at), pin = endpoint.slice(at + 1), part = parts.get(id);
    if (at < 1 || !pin || !part || duplicates.has(id)) return false;
    const known = NAVIGATION_COMPONENTS[part.type];
    return !known || known.terminals.some(t => t.id === pin);
  };
  const add = (a, b, wireId = null) => {
    if (!validEndpoint(a) || !validEndpoint(b) || a === b) return;
    if (!graph.has(a)) graph.set(a, []);
    if (!graph.has(b)) graph.set(b, []);
    graph.get(a).push({to:b, wireId}); graph.get(b).push({to:a, wireId});
  };
  for (const w of project.wires || []) if (w) add(w.from, w.to, String(w.id));
  for (const pins of Object.values(RAILS)) for (const p of pins.slice(1)) add(`pi:${pins[0]}`, `pi:${p}`);
  for (const part of parts.values()) {
    if (part.type === 'switch' && part.props?.closed || part.type === 'button' && part.props?.pressed) add(`${part.id}:A`, `${part.id}:B`);
  }
  const net = endpoint => {
    if (!graph.has(endpoint)) return [];
    const queue = [endpoint], seen = new Set(queue);
    for (let i = 0; i < queue.length; i++) for (const edge of graph.get(queue[i])) if (!seen.has(edge.to)) {seen.add(edge.to); queue.push(edge.to);}
    return queue;
  };
  const path = (from, to) => {
    if (!graph.has(from) || !graph.has(to)) return null;
    const queue = [from], previous = new Map([[from, null]]);
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i]; if (at === to) break;
      for (const edge of graph.get(at)) if (!previous.has(edge.to)) {previous.set(edge.to, {from:at, wireId:edge.wireId}); queue.push(edge.to);}
    }
    if (!previous.has(to)) return null;
    const endpoints = [to], wireIds = []; let at = to;
    while (at !== from) {const e = previous.get(at); if (e.wireId !== null) wireIds.push(e.wireId); at = e.from; endpoints.push(at);}
    return {endpoints:endpoints.reverse(), wireIds:[...new Set(wireIds.reverse())]};
  };
  return {graph, parts, duplicates, net, path};
}

/**
 * Strict navigation sensor contract. A connected wire alone is not enough:
 * a signal net must also be free of other GPIOs, rails and motor outputs.
 * This is topology validation, not analog signal/edge-timing simulation.
 */
export function navigationWiringModel(project = {}) {
  const active = project.rover?.scenario === 'navigation' || !!project.rover?.navigation;
  let boardName = 'Raspberry Pi 4B';
  try {boardName = getBoardProfile(project.board).shortName;} catch { /* project validation reports invalid boards */ }
  const ids = {leftEncoder:'encoder_left', rightEncoder:'encoder_right', imu:'imu1'};
  const labels = {[ids.leftEncoder]:'左轮编码器', [ids.rightEncoder]:'右轮编码器', [ids.imu]:'IMU'};
  const empty = {active, boardName, ids, labels, groups:[], rows:[], summary:{total:0,connected:0,changed:0,open:0,missing:0}, validLeft:false, validRight:false, validEncoders:false, validImu:false, errors:[], encoderErrors:[], imuErrors:[]};
  if (!active) return empty;
  const graph = graphFor(project);
  const label = endpoint => {
    const at = endpoint.lastIndexOf(':'), id = endpoint.slice(0, at), pin = endpoint.slice(at + 1);
    if (id === 'pi') {
      const physical = Number(pin), bcm = GPIO.get(physical), rail = railOf(endpoint);
      return `${bcm !== undefined ? `GPIO${bcm}` : rail === 'power3' ? '3.3V' : rail === 'power5' ? '5V' : rail === 'gnd' ? 'GND' : '未知引脚'} · 物理 ${pin}`;
    }
    return `${labels[id] || id} · ${pin}`;
  };
  const dangerousOutput = endpoint => {
    const at = endpoint.lastIndexOf(':'), part = graph.parts.get(endpoint.slice(0,at)), pin = endpoint.slice(at+1);
    return part?.type === 'battery' && pin === 'P' || part?.type === 'tb6612' && ['AO1','AO2','BO1','BO2','VM'].includes(pin) || part?.type === 'dc_motor' && ['M1','M2'].includes(pin);
  };
  const isSensorSignal = endpoint => {
    const at = endpoint.lastIndexOf(':'), part = graph.parts.get(endpoint.slice(0, at)), pin = endpoint.slice(at+1);
    return part?.type === 'wheel_encoder' && ['A','B'].includes(pin) || part?.type === 'imu_gyro' && ['SDA','SCL'].includes(pin);
  };
  const specs = [];
  for (const [side, id, a, b] of [['left',ids.leftEncoder,29,31], ['right',ids.rightEncoder,36,37]]) {
    const name = side === 'left' ? '左' : '右';
    specs.push(
      [`encoder_${side}_power`,'encoder','pi:1',`${id}:VCC`,'power3',`${name}编码器使用兼容 3.3V 的逻辑电源`,'VCC = 3.3V'],
      [`encoder_${side}_ground`,'encoder','pi:6',`${id}:GND`,'gnd',`${name}编码器与 Pi、驱动器共地`,'GND = 公共地'],
      [`encoder_${side}_a`,'encoder',`pi:${a}`,`${id}:A`,'signal',`${name}轮 A 相，与 B 相组合判断转向`,`A = GPIO${GPIO.get(a)}`],
      [`encoder_${side}_b`,'encoder',`pi:${b}`,`${id}:B`,'signal',`${name}轮 B 相；正反转产生有符号计数`,`B = GPIO${GPIO.get(b)}`],
    );
  }
  specs.push(
    ['imu_power','imu','pi:1',`${ids.imu}:VCC`,'power3','IMU 教学模块使用 3.3V 逻辑','VCC = 3.3V'],
    ['imu_ground','imu','pi:6',`${ids.imu}:GND`,'gnd','IMU 接公共地','GND = 公共地'],
    ['imu_sda','imu','pi:3',`${ids.imu}:SDA`,'signal','I²C1 数据线；实机还需启用 I²C','SDA = GPIO2'],
    ['imu_scl','imu','pi:5',`${ids.imu}:SCL`,'signal','I²C1 时钟线；不能与 SDA 互换','SCL = GPIO3'],
  );
  const rows = specs.map(([id,group,from,to,kind,purpose,code]) => {
    const partId = to.slice(0,to.lastIndexOf(':')), part = graph.parts.get(partId), expectedType = group === 'encoder' ? 'wheel_encoder' : 'imu_gyro';
    const present = part?.type === expectedType && !graph.duplicates.has(partId), path = present ? graph.path(from,to) : null, net = graph.net(to);
    const conflicts = net.filter(endpoint => {
      if (endpoint === to) return false;
      if (dangerousOutput(endpoint)) return true;
      if (isSensorSignal(endpoint)) return true;
      const rail = railOf(endpoint);
      if (rail) return kind === 'signal' || rail !== kind;
      if (/^pi:/.test(endpoint)) return kind !== 'signal' || endpoint !== from;
      return false;
    });
    const connected = !!path && conflicts.length === 0;
    const alternatives = [...new Set([...conflicts, ...(!path ? net.filter(e=>e!==to) : [])])].slice(0,5);
    const status = connected ? 'connected' : !present ? 'missing' : alternatives.length ? 'changed' : 'open';
    const note = !present ? graph.duplicates.has(partId) ? '元件 ID 重复，不能确定传感器连接' : `缺少 ${expectedType === 'wheel_encoder' ? '编码器' : 'IMU'} 元件或类型不符` : conflicts.length ? `信号或电源冲突：${[...new Set(conflicts.map(label))].join('；')}` : path ? '已按 3.3V 逻辑与指定引脚接通' : '未按图连接；请检查端子、供电与公共地';
    return {id,group,from,to,fromLabel:label(from),toLabel:label(to),purpose,code,present,connected,status,wireIds:path?.wireIds||[],relatedWireIds:[...new Set([...(graph.graph.get(from)||[]),...(graph.graph.get(to)||[])].map(e=>e.wireId).filter(v=>v!==null))],path:path?.endpoints||[],actual:alternatives.map(endpoint=>({endpoint,label:label(endpoint)})),note};
  });
  const summary = {total:rows.length,connected:rows.filter(r=>r.connected).length,changed:rows.filter(r=>r.status==='changed').length,open:rows.filter(r=>r.status==='open').length,missing:rows.filter(r=>r.status==='missing').length};
  const validLeft = rows.filter(r=>r.id.startsWith('encoder_left_')).every(r=>r.connected), validRight = rows.filter(r=>r.id.startsWith('encoder_right_')).every(r=>r.connected), validImu = rows.filter(r=>r.group==='imu').every(r=>r.connected);
  const errorText = row => `${row.toLabel}：${row.note}`;
  const encoderErrors = rows.filter(r=>r.group==='encoder'&&!r.connected).map(errorText), imuErrors = rows.filter(r=>r.group==='imu'&&!r.connected).map(errorText);
  return {...empty,groups:GROUPS.map(g=>({...g,count:rows.filter(r=>r.group===g.id).length,connected:rows.filter(r=>r.group===g.id&&r.connected).length})),rows,summary,validLeft,validRight,validEncoders:validLeft&&validRight,validImu,encoderErrors,imuErrors,errors:[...encoderErrors,...imuErrors]};
}

/** SVG contents for the existing 1000 × 600 wiring pane. */
export function navigationWiringSVG(model, {group = 'encoder', selectedRow = ''} = {}) {
  if (!model?.active || !Array.isArray(model.rows)) return '';
  const active = group === 'imu' ? 'imu' : 'encoder', color = active === 'imu' ? '#8e69a9' : '#287e72';
  const rows = new Map(model.rows.map(row=>[row.id,row]));
  const text = (x,y,value,size=13,fill='#425953',extra='') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${esc(value)}</text>`;
  const box = (x,y,width,height,title,subtitle) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="14" fill="#eef5f0" stroke="#c6d9cf"/>${text(x+18,y+30,title,18,'#254c40','font-weight="700"')}${text(x+18,y+52,subtitle,12,'#5f746c')}`;
  const endpoint = (value,x,y,title,end=false) => `<g data-wiring-endpoint="${esc(value)}" role="button" tabindex="0" aria-label="${esc(`编辑 ${title} 的接线`)}"><title>${esc(value)}</title><circle cx="${x}" cy="${y}" r="13" fill="transparent"/><circle cx="${x}" cy="${y}" r="5" fill="#fff" stroke="${color}" stroke-width="2"/>${text(x+(end?-14:14),y+4,title,13,'#264d40',`text-anchor="${end?'end':'start'}"`)}</g>`;
  const line = (id,y,leftX=325,rightX=680) => {
    const row = rows.get(id); if (!row) return '';
    const stroke = row.connected ? color : '#b67150', title = row.connected ? '已连接' : '待检查';
    const sensorPin = row.to.slice(row.to.lastIndexOf(':')+1);
    return `<g data-wiring-row="${esc(id)}" role="button" tabindex="0" aria-label="${esc(`${row.fromLabel} 接 ${row.toLabel}，${title}`)}"><title>${esc(`${row.purpose}；${row.note}`)}</title><path d="M${leftX} ${y}H${rightX}" fill="none" stroke="transparent" stroke-width="16"/><path d="M${leftX} ${y}H${rightX}" fill="none" stroke="${stroke}" stroke-width="${selectedRow===id?4:2.5}" ${row.connected?'':'stroke-dasharray="7 6"'}/>${text((leftX+rightX)/2,y-8,title,11,stroke,'text-anchor="middle"')}</g>${endpoint(row.from,leftX,y,row.fromLabel,true)}${endpoint(row.to,rightX,y,sensorPin)}`;
  };
  const parts = [`<rect width="1000" height="600" rx="12" fill="#f7faf7"/>${text(25,31,active==='encoder'?'左右轮编码器 · A/B 相反馈':'可选 IMU · I²C 角速度反馈',18,'#254c40','font-weight="700"')}${text(25,55,'实线：连接与电平约定有效　虚线：断开、错接或网络冲突',12,'#64756e')}`];
  if (active === 'encoder') {
    parts.push(box(35,95,290,455,model.boardName,'GPIO 采集 A/B 相；不连接电机输出'),box(680,95,285,215,'左轮编码器','轮轴转动 → 有符号计数'),box(680,330,285,220,'右轮编码器','两侧分别测量，再计算轮速和里程'));
    for (const [id,y] of [['encoder_left_a',180],['encoder_left_b',215],['encoder_left_power',250],['encoder_left_ground',285],['encoder_right_a',415],['encoder_right_b',450],['encoder_right_power',485],['encoder_right_ground',520]]) parts.push(line(id,y));
    parts.push(text(25,580,'图示为 3.3V 兼容编码器。实机模块若输出 5V，需要额外电平转换；编码器供电与电机供电分开。',12,'#64756e'));
  } else {
    parts.push(box(35,105,300,350,model.boardName,'I²C1 · 物理针号与 BCM 同时标注'),box(690,105,275,350,'IMU 角速度模型','3.3V 逻辑 · Z 轴角速度'));
    for (const [id,y] of [['imu_sda',205],['imu_scl',275],['imu_power',345],['imu_ground',415]]) parts.push(line(id,y,335,690));
    parts.push(`<rect x="35" y="480" width="930" height="68" rx="10" fill="#fff" stroke="#dce5df"/>${text(55,507,'角速度积分得到相对航向；零偏会累积，不能自动消除位置漂移。',14)}${text(55,531,'实机需核对具体 IMU 的驱动、量程、安装方向和 I²C 上拉电压。',13)}`,text(25,580,'端子按功能排列，以实物模块丝印为准。此图不模拟 I²C 时序或某个芯片的寄存器。',12,'#64756e'));
  }
  return parts.join('');
}
