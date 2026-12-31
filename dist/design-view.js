import { DESIGN_COMPONENTS, DIGITAL_SENSOR_TYPES, PROTOCOL_SENSOR_TYPES } from './design-components.js?v=1.16.0';
import { CAMERA_COMPONENTS, cameraConnections } from './camera-design.js?v=1.16.0';

// These are SVG fragments, never a second component/terminal registry. App.js
// supplies the outer translate, selection frame and real GPIO terminal layer.
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const dimension = (value, fallback) => Number.isFinite(value) && value >= 110 && value <= 1000 ? value : fallback;
const color = (value, fallback) => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
const number = value => String(Number(value.toFixed(3)));
const text = (x, y, value, fill = '#314c48', size = 12, weight = 400) => `<text x="${number(x)}" y="${number(y)}" text-anchor="middle" fill="${fill}" font-size="${size}" font-weight="${weight}">${escape(value)}</text>`;
const names = Object.freeze({ pir_sensor: 'PIR', ir_sensor: 'IR', hall_sensor: 'HALL', dht22: 'DHT22', ds18b20: 'DS18B20', bh1750: 'BH1750', vl53l0x: 'VL53L0X' });

function sensorSymbol(type, cx) {
  if (type === 'pir_sensor') return `<circle cx="${cx}" cy="53" r="22" fill="#f1f5f2" stroke="#a2b4b0"/><ellipse cx="${cx}" cy="53" rx="11" ry="21" fill="none" stroke="#c2cfca"/><path d="M${cx - 20} 46H${cx + 20}M${cx - 20} 60H${cx + 20}" stroke="#c2cfca" fill="none"/>`;
  if (type === 'ir_sensor') return `<rect x="${cx - 28}" y="34" width="19" height="34" rx="9" fill="#e1ebe7" stroke="#8da7ae"/><rect x="${cx + 9}" y="34" width="19" height="34" rx="9" fill="#3e5869" stroke="#8da7ae"/><path d="M${cx - 8} 42l8-5 8 5M${cx - 8} 57l8 5 8-5" stroke="#6b8e99" fill="none" stroke-width="2"/>`;
  return `<path d="M${cx - 16} 35v19a16 16 0 0 0 32 0V35" fill="none" stroke="#e5eee9" stroke-width="12"/><path d="M${cx - 16} 33v12" stroke="#c87878" stroke-width="12"/><path d="M${cx + 16} 33v12" stroke="#83abc7" stroke-width="12"/>`;
}

function protocolSymbol(type, cx) {
  if (type === 'dht22') return `<rect x="${cx - 22}" y="15" width="44" height="48" rx="5" fill="#edf2e7" stroke="#98aba6"/>${[25, 34, 43, 52].map(y => `<path d="M${cx - 14} ${y}H${cx + 14}" stroke="#acbcb5" stroke-width="3"/>`).join('')}`;
  if (type === 'ds18b20') return `<path d="M${cx - 14} 47v18M${cx} 47v18M${cx + 14} 47v18" stroke="#99a9a5" stroke-width="3"/><path d="M${cx - 25} 49V29Q${cx - 25} 12 ${cx} 12Q${cx + 25} 12 ${cx + 25} 29V49z" fill="#40555b"/>${text(cx, 39, 'DS18', '#e1ebe8', 11)}`;
  if (type === 'bh1750') return `<rect x="${cx - 23}" y="25" width="46" height="33" rx="4" fill="#e6dfb9" stroke="#aab58e"/><circle cx="${cx}" cy="41" r="10" fill="#cfb669"/><path d="M${cx} 11v9M${cx - 21} 16l7 7M${cx + 21} 16l-7 7" stroke="#d3b56b" stroke-width="3" fill="none"/>`;
  return `<rect x="${cx - 32}" y="23" width="64" height="36" rx="5" fill="#dfdce7" stroke="#a098af"/><circle cx="${cx - 14}" cy="41" r="12" fill="#4e4b60"/><circle cx="${cx + 17}" cy="41" r="9" fill="#77738c"/><circle cx="${cx - 17}" cy="38" r="4" fill="#92a1b6"/>`;
}

/**
 * Return {body,status} for a new design component, or null for existing parts.
 * body contains escaped relative SVG. status is plain text: the caller must
 * escape it once when inserting it into its ordinary status text element.
 */
export function designComponentSVG(component, state = {}, metadata) {
  if (!component || typeof component !== 'object') return null;
  const type = component.type;
  if (typeof type !== 'string') return null;
  const declared = Object.hasOwn(DESIGN_COMPONENTS, type) ? DESIGN_COMPONENTS[type]
    : Object.hasOwn(CAMERA_COMPONENTS, type) ? CAMERA_COMPONENTS[type] : null;
  if (!declared) return null;
  const meta = metadata && typeof metadata === 'object' ? metadata : declared;
  const s = state && typeof state === 'object' ? state : {};
  const w = dimension(meta.width, declared.width), h = dimension(meta.height, declared.height), cx = w / 2;
  const fill = color(meta.color, declared.color);
  const id = String(component.id ?? '');
  if (DIGITAL_SENSOR_TYPES.includes(type)) {
    const triggered = typeof s.triggered === 'boolean' ? s.triggered : component.props?.triggered === true;
    const powered = s.powered === true;
    const level = powered && !s.error && (s.outputLevel === 0 || s.outputLevel === 1) ? s.outputLevel : null;
    const output = level === null ? powered ? 'OUT 未就绪' : 'OUT 悬空' : `OUT ${level} · ${level ? '3.3' : '0'}V`;
    const power = powered ? `${declared.power.voltage}V 供电` : '未供电';
    const label = `${id} ${meta.triggerLabel || declared.triggerLabel}，当前${triggered ? '触发' : '未触发'}。按 Enter 或空格切换。`;
    const body = `<g class="design-sensor-toggle" data-design-kind="digital-sensor" data-sensor-toggle="${escape(id)}" role="button" tabindex="0" aria-pressed="${triggered}" aria-label="${escape(label)}" style="cursor:pointer">
      <title>${escape(label)}</title>
      <path d="M0 30H12M0 100H12M${w - 12} 65H${w}" fill="none" stroke="#899c96" stroke-width="3"/>
      <rect x="12" y="8" width="${w - 24}" height="${h - 16}" rx="9" fill="${fill}" stroke="#6e8b80" stroke-width="1.5"/>
      ${text(cx, 24, names[type], '#294a48', 12, 700)}${sensorSymbol(type, cx)}
      ${text(cx, h - 43, triggered ? '触发' : '未触发', triggered ? '#5d421f' : '#34534c', 13, 700)}
      <circle cx="${cx - 39}" cy="${h - 29}" r="3.5" fill="${powered ? '#287c59' : '#6e7e78'}"/>
      ${text(cx + 4, h - 25, power, '#2e5047', 11)}
      ${text(cx, h - 10, output, '#274a46', 11)}
    </g>`;
    return { body, status: s.error ? '检查供电或 OUT 接线' : `${power} · ${output}${s.connected ? '' : ' · 待连接输入'}` };
  }
  if (PROTOCOL_SENSOR_TYPES.includes(type)) {
    const bus = declared.protocol === 'i2c';
    const rightLeads = bus ? `M${w - 12} 30H${w}M${w - 12} 100H${w}` : `M${w - 12} 65H${w}`;
    const body = `<g data-design-kind="protocol-sensor">
      <path d="M0 30H12M0 100H12${rightLeads}" fill="none" stroke="#899c96" stroke-width="3"/>
      <rect x="12" y="8" width="${w - 24}" height="${h - 16}" rx="8" fill="${fill}" stroke="#789186" stroke-width="1.5"/>
      ${protocolSymbol(type, cx)}${text(cx, h - 51, names[type], '#314c48', 12, 700)}
      ${text(cx, h - 30, '仅接线', '#4d5e58', 12, 700)}${text(cx, h - 12, '未实现读数', '#4d5e58', 11)}
    </g>`;
    return { body, status: `${s.powered === true ? '供电已连接' : '未正确供电'} · 协议驱动未实现` };
  }
  const kind = type === 'csi_camera' ? 'CSI' : 'USB';
  const connection = s.connection && typeof s.connection === 'object' ? s.connection : {};
  const status = connection.status || s.state;
  const body = `<g data-design-kind="camera">
    <rect x="8" y="10" width="${w - 16}" height="${h - 20}" rx="10" fill="${fill}" stroke="#526a86" stroke-width="1.5"/>
    <rect x="${w - 30}" y="44" width="16" height="32" rx="3" fill="#d4d7df" stroke="#93a2b5"/>
    ${text(cx, 28, `${kind} · 接口设计`, '#263e5c', 13, 700)}
    <circle cx="${cx}" cy="63" r="28" fill="#c9d5df"/><circle cx="${cx}" cy="63" r="23" fill="#273b52"/>
    <circle cx="${cx}" cy="63" r="15" fill="#537b98"/><circle cx="${cx - 6}" cy="57" r="6" fill="#bdd6e8" opacity=".65"/>
    ${text(cx, h - 16, '无视频采集', '#2c425c', 11)}
  </g>`;
  const detail = status === 'conflict' ? '接口占用冲突' : status === 'incompatible' ? '接口不兼容'
    : status === 'assigned' && s.connected === true ? `${connection.portLabel || kind} · 设计连接` : '未分配接口';
  return { body, status: `${detail} · 仅接口设计` };
}

const finitePoint = point => point && ['x', 'y'].every(key => Number.isFinite(point[key]) && Math.abs(point[key]) <= 1000000);

/** Dedicated camera paths only; no GPIO endpoint or project.wires mutations. */
export function cameraConnectionSVG(project) {
  const model = cameraConnections(project);
  return model.connections.filter(connection => ['assigned', 'conflict'].includes(connection.status)
    && finitePoint(connection.boardPoint) && finitePoint(connection.componentPoint)).map(connection => {
    const from = connection.boardPoint, to = connection.componentPoint;
    const midX = (from.x + to.x) / 2, midY = (from.y + to.y) / 2;
    const d = `M${number(from.x)} ${number(from.y)} C${number(midX)} ${number(from.y)} ${number(midX)} ${number(to.y)} ${number(to.x)} ${number(to.y)}`;
    const conflict = connection.status === 'conflict', stroke = conflict ? '#c94e58' : '#8963b3';
    const label = `${connection.kind.toUpperCase()} 设计连接${conflict ? ' · 冲突' : ''}`;
    const title = `${connection.componentId} · ${connection.portLabel}。${connection.cable} ${connection.note}`;
    const action = `${connection.componentId}，${connection.portLabel}，${conflict ? '接口冲突' : '设计连接'}。按 Enter 或空格检查接口。`;
    return `<g class="camera-design-connection" data-camera-status="${escape(connection.status)}" data-camera-port="${escape(connection.portId)}">
      <title>${escape(title)}</title>
      <path d="${d}" fill="none" stroke="#fff" stroke-width="7" pointer-events="none"/>
      <path d="${d}" fill="none" stroke="${stroke}" stroke-width="3" stroke-dasharray="${conflict ? '8 5' : 'none'}" pointer-events="none"/>
      <circle cx="${number(from.x)}" cy="${number(from.y)}" r="5" fill="#fff" stroke="${stroke}" stroke-width="2" pointer-events="none"/>
      <circle cx="${number(to.x)}" cy="${number(to.y)}" r="4" fill="${stroke}" pointer-events="none"/>
      <text x="${number(midX)}" y="${number(midY - 12)}" text-anchor="middle" fill="${stroke}" stroke="#fff" stroke-width="4" paint-order="stroke" font-size="11" pointer-events="none">${escape(label)}</text>
      <path class="camera-connection-hit" data-camera-open="${escape(connection.componentId)}" d="${d}" fill="none" stroke="transparent" stroke-width="18" pointer-events="stroke" role="button" tabindex="0" aria-label="${escape(action)}" style="cursor:pointer"/>
    </g>`;
  }).join('');
}
