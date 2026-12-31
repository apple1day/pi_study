/**
 * Pi Lab: GPIO behaviour and small DC teaching model.
 * This is NOT a BCM2711/ARM, Linux, SPICE, power or RF emulator.
 * Wires and closed buttons form nets. Resistors, piecewise-linear LEDs and
 * a restricted grounded-emitter NPN switch participate in a bounded DC solve.
 * PWM uses a high-state solve multiplied
 * by duty cycle, so the displayed voltage/current is a teaching average.
 */

import { senseModel } from './sense.js?v=1.16.1';
import { WIRING_COMPONENTS } from './extra-components.js?v=1.16.0';
import { ROVER_COMPONENTS } from './rover-components.js?v=1.16.0';
import { MECHANISM_COMPONENTS } from './mechanism-components.js?v=1.16.0';
import { PINS as ACTIVE_PINS, activateBoardPins, pinByNumber } from './board-pins.js?v=1.16.0';
import { NAVIGATION_COMPONENTS, navigationWiringModel } from './navigation-sensors.js?v=1.16.0';
import { DESIGN_COMPONENTS, DIGITAL_SENSOR_TYPES } from './design-components.js?v=1.16.0';
import { CAMERA_COMPONENTS, cameraConnections } from './camera-design.js?v=1.16.0';

// Live binding: activateBoardPins() replaces the pin table when the board changes.
export { PINS } from './board-pins.js?v=1.16.0';
export { activateBoardPins };
export const pinMap = () => ACTIVE_PINS;

const terminal = (id, label, x, y) => ({ id, label, x, y });
export const COMPONENTS = Object.freeze({
  led: { label: 'LED 发光二极管', description: 'A 为正极，K 为负极；与限流电阻串联。', color: '#ff5968', width: 100, height: 72,
    terminals: [terminal('A', '＋ 阳极 A', 0, 48), terminal('K', '− 阴极 K', 100, 48)], defaults: { color: '#ff5968', vf: 1.9 } },
  resistor: { label: '电阻', description: '无正负极。改变阻值，观察 LED 电流和亮度。', color: '#c5a977', width: 100, height: 72,
    terminals: [terminal('A', 'A', 0, 36), terminal('B', 'B', 100, 36)], defaults: { ohms: 330 } },
  npn: { label: 'NPN 三极管', description: '通用低侧数字开关教学模型：E 接 GND，B 经限流电阻接控制脚，C 接负载。E/B/C 的位置是模拟端子约定，不是实物通用脚序。', color: '#9faaba', width: 128, height: 130,
    terminals: [terminal('E', 'E 发射极', 16, 112), terminal('B', 'B 基极', 64, 112), terminal('C', 'C 集电极', 112, 112)], defaults: {} },
  rgb_led: { label: 'RGB LED（共阴）', description: 'R/G/B 为三个阳极，各自串联独立限流电阻；K 为共阴极。颜色与亮度为教学混色。', color: '#f29acc', width: 150, height: 110,
    terminals: [terminal('R', 'R 红 +', 15, 94), terminal('G', 'G 绿 +', 55, 94), terminal('B', 'B 蓝 +', 95, 94), terminal('K', 'K 共阴 −', 135, 94)], defaults: { vfR: 1.9, vfG: 2.1, vfB: 2.8 } },
  switch: { label: '保持开关', description: 'A/B 无正负；切换后保持闭合或断开，直接改变导线连接。', color: '#93a6ae', width: 100, height: 76,
    terminals: [terminal('A', 'A', 0, 50), terminal('B', 'B', 100, 50)], defaults: { closed: false } },
  potentiometer: { label: '电位器', description: 'A/B 为电阻两端，W 为滑动端。位置 0 靠 B，位置 1 靠 A；不是 Pi 的模拟输入接口。', color: '#68acbc', width: 120, height: 100,
    terminals: [terminal('A', 'A', 0, 65), terminal('W', 'W 滑动端', 60, 100), terminal('B', 'B', 120, 65)], defaults: { ohms: 10000, position: 0.5 } },
  ldr: { label: '光敏电阻', description: '两端无正负。光照滑杆从暗到亮，教学电阻值从 100kΩ 降到 1kΩ。', color: '#d4ae75', width: 100, height: 80,
    terminals: [terminal('A', 'A', 0, 55), terminal('B', 'B', 100, 55)], defaults: { light: 0.5 } },
  diode: { label: '二极管', description: 'A 阳极、K 阴极；固定 0.7V 正向压降的简化模型，不预测反向击穿或真实额定电流。', color: '#a7abb8', width: 100, height: 72,
    terminals: [terminal('A', '＋ 阳极 A', 0, 40), terminal('K', '− 阴极 K', 100, 40)], defaults: {} },
  button: { label: '按钮', description: '按住时 A、B 接通；松开时断开。', color: '#a9b5c8', width: 100, height: 72,
    terminals: [terminal('A', 'A', 0, 48), terminal('B', 'B', 100, 48)], defaults: { pressed: false } },
  buzzer: { label: '有源蜂鸣器模块', description: '逻辑教学模型：P 高、N 接地时响。实物应按模块电流选驱动。', color: '#c3a8ff', width: 100, height: 72,
    terminals: [terminal('P', '+', 0, 48), terminal('N', '−', 100, 48)], defaults: {} },
  servo: { label: '舵机', description: 'VCC 接 5V，GND 共地，SIG 接程序控制的 GPIO。', color: '#6fa8ff', width: 112, height: 88,
    terminals: [terminal('VCC', '5V', 0, 66), terminal('GND', 'GND', 56, 88), terminal('SIG', 'SIG', 112, 66)], defaults: {} },
  bme280: { label: 'BME280 环境传感器', description: 'I²C 地址默认 0x76。温湿度来自模拟参数，非当地实测。', color: '#58d2bd', width: 150, height: 100,
    terminals: [terminal('VCC', '3V3', 0, 20), terminal('GND', 'GND', 0, 70), terminal('SDA', 'SDA', 150, 20), terminal('SCL', 'SCL', 150, 70)],
    defaults: { temperature: 24, humidity: 48, pressure: 1013, address: 0x76 } },
  oled: { label: 'SSD1306 OLED', description: 'I²C 地址默认 0x3C。此版本支持接线识别与地址扫描。', color: '#77c9ef', width: 150, height: 100,
    terminals: [terminal('VCC', '3V3', 0, 20), terminal('GND', 'GND', 0, 70), terminal('SDA', 'SDA', 150, 20), terminal('SCL', 'SCL', 150, 70)],
    defaults: { address: 0x3c, text: 'I2C OLED\n等待扫描' } },
  cam_module: { label: 'Sense 摄像头扩展板', description: '扣合 B2B 并接配套 FPC。PWR 表示扩展座电源组，经板上稳压给传感器供电。SCCB 负责寄存器，完整 DVP 含数据、时钟与同步。', color: '#5a7d9a', width: 170, height: 110,
    terminals: [terminal('VCC','PWR',0,14),terminal('SCCB','SCCB',0,39),terminal('DVP','DVP',0,64),terminal('GND','GND',0,93)],
    defaults: {} },
  sd_card: { label: 'Sense TF 卡槽', description: 'Sense 扩展板的 SPI 卡槽。接线图展开板内网络，实物直接插入 FAT32 卡。', color: '#8a9a6b', width: 170, height: 100,
    terminals: [terminal('VCC','3V3',0,9),terminal('CMD','MOSI',0,35),terminal('D0','MISO',0,61),terminal('CLK','SCK',0,87),terminal('CS','CS',170,77),terminal('GND','GND',170,20)],
    defaults: { freeMb: 32768, fat: true } },
  usb_drive: { label: 'USB-A U 盘', description: '从母座引出 1 VBUS、2 D−、3 D+、4 GND。检查 Host、枚举、MSC 和可写 FAT 分区。', color: '#7a6a9b', width: 170, height: 100,
    terminals: [terminal('VCC','1 VBUS',0,12),terminal('DN','2 D−',0,40),terminal('DP','3 D+',0,65),terminal('GND','4 GND',0,92)],
    defaults: { freeMb: 32768, present: true, host: false, enumerated: false, msc: false, fat: false, writable: true } },
  usb_power: { label: 'USB 升压与保护', description: '1S 升压至 5V，经限流、防反灌开关只送往下游 USB-A。板端 VBUS 必须隔离。', color: '#277e79', width: 156, height: 84,
    terminals: [terminal('IN','BAT+',0,21),terminal('GND','GND',0,63),terminal('OUT','5V',156,21)],
    defaults: { enabled: true, protected: true, isolated: true, overcurrent: false } },
  lipo_battery: { label: '受保护 1S 锂电池', description: '成品保护电池接 BAT±，额定 3.7V。保护电路承担过充、过放、过流与短路保护，充电管理不能代替电芯保护。', color: '#d9b13b', width: 110, height: 76,
    terminals: [terminal('P', '＋', 110, 22), terminal('N', '−', 110, 54)], defaults: { level: 100, protected: true } },
  ...WIRING_COMPONENTS,
  ...ROVER_COMPONENTS,
  ...NAVIGATION_COMPONENTS,
  ...MECHANISM_COMPONENTS,
  ...DESIGN_COMPONENTS,
  ...CAMERA_COMPONENTS,
});

const validNumber = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const EPS = 1e-8;

class DisjointSet {
  constructor(items) { this.parent = new Map(items.map(x => [x, x])); }
  find(x) {
    if (!this.parent.has(x)) return null;
    const p = this.parent.get(x);
    if (p !== x) this.parent.set(x, this.find(p));
    return this.parent.get(x);
  }
  union(a, b) { a = this.find(a); b = this.find(b); if (a !== null && b !== null && a !== b) this.parent.set(b, a); }
}

function linearSolve(matrix, rhs) {
  const n = rhs.length;
  const rows = matrix.map((row, i) => [...row, rhs[i]]);
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[pivot][c])) pivot = r;
    if (Math.abs(rows[pivot][c]) < 1e-14) return null;
    [rows[c], rows[pivot]] = [rows[pivot], rows[c]];
    const v = rows[c][c];
    for (let k = c; k <= n; k++) rows[c][k] /= v;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = rows[r][c];
      if (Math.abs(f) < 1e-18) continue;
      for (let k = c; k <= n; k++) rows[r][k] -= f * rows[c][k];
    }
  }
  return rows.map(row => row[n]);
}

function connectedGroups(nodes, edges) {
  const adjacency = new Map([...nodes].map(n => [n, new Set()]));
  for (const edge of edges) {
    if (edge.a === edge.b) continue;
    adjacency.get(edge.a)?.add(edge.b);
    adjacency.get(edge.b)?.add(edge.a);
  }
  const seen = new Set(), groups = [];
  for (const node of nodes) {
    if (seen.has(node)) continue;
    const group = [], queue = [node]; seen.add(node);
    while (queue.length) {
      const n = queue.pop(); group.push(n);
      for (const other of adjacency.get(n) || []) if (!seen.has(other)) { seen.add(other); queue.push(other); }
    }
    groups.push(group);
  }
  return groups;
}

// A resistor edge uses drop=0. A conducting LED uses its forward drop and
// a small 1-ohm slope; the slope makes the active-set solve well conditioned.
function solveNetwork(nodes, edges, sources, weak) {
  const values = new Map();
  for (const group of connectedGroups(nodes, edges)) {
    const set = new Set(group);
    const anchored = group.some(n => sources.has(n) || weak.has(n));
    if (!anchored) { for (const n of group) values.set(n, null); continue; }
    const unknown = group.filter(n => !sources.has(n)), idx = new Map(unknown.map((n, i) => [n, i]));
    const matrix = unknown.map(() => new Array(unknown.length).fill(0));
    const rhs = new Array(unknown.length).fill(0);
    for (const n of group) if (sources.has(n)) values.set(n, sources.get(n));
    const add = (a, b, g, source) => {
      if (!idx.has(a)) return;
      const i = idx.get(a); matrix[i][i] += g; rhs[i] += source;
      if (idx.has(b)) matrix[i][idx.get(b)] -= g;
      else if (sources.has(b)) rhs[i] += g * sources.get(b);
    };
    for (const e of edges) if (set.has(e.a) && e.a !== e.b) {
      const g = 1 / e.resistance;
      add(e.a, e.b, g, g * (e.drop || 0));
      add(e.b, e.a, g, -g * (e.drop || 0));
    }
    for (const n of unknown) if (weak.has(n)) {
      const i = idx.get(n);
      for (const pull of weak.get(n)) { matrix[i][i] += 1 / 50000; rhs[i] += pull / 50000; }
    }
    if (!unknown.length) continue;
    const solution = linearSolve(matrix, rhs);
    for (let i = 0; i < unknown.length; i++) values.set(unknown[i], solution ? solution[i] : null);
  }
  return values;
}

// Fixed-drop, piecewise-linear junctions. This deliberately does not model
// transistor gain, charge storage, avalanche, temperature or switching time.
function solveJunctions(nodes, passive, junctions, sources, weak) {
  let active = new Set(junctions.map(e => e.id));
  if (!junctions.length) return { values: solveNetwork(nodes, passive, sources, weak), active };
  let values;
  for (let iter = 0; iter < 20; iter++) {
    values = solveNetwork(nodes, [...passive, ...junctions.filter(e => active.has(e.id))], sources, weak);
    const next = new Set(active);
    for (const e of junctions) {
      const a = values.get(e.a), b = values.get(e.b);
      if (a === null || b === null) { next.delete(e.id); continue; }
      const over = a - b - e.drop;
      if (active.has(e.id) && over < -EPS) next.delete(e.id);
      if (!active.has(e.id) && over > EPS) next.add(e.id);
    }
    if (next.size === active.size && [...next].every(x => active.has(x))) return { values, active };
    active = next;
  }
  values = solveNetwork(nodes, [...passive, ...junctions.filter(e => active.has(e.id))], sources, weak);
  return { values, active };
}

function branchCurrentMa(edge, values) {
  const a = values.get(edge.a), b = values.get(edge.b);
  return a === null || a === undefined || b === null || b === undefined ? 0 : (a - b - edge.drop) / edge.resistance * 1000;
}

export class Circuit {
  constructor(project = { components: [], wires: [] }) {
    this.project = project;
    this.configs = new Map();
    this.outputs = new Map();
    this.distances = new Map();
    this.lastResult = null;
  }
  setProject(project) {
    if (!project || !Array.isArray(project.components) || !Array.isArray(project.wires)) throw new Error('项目须包含 components 和 wires 数组。');
    this.project = project; this.lastResult = null;
    for (const id of this.distances.keys()) if (!project.components.some(c => c.id === id && c.type === 'hc_sr04')) this.distances.delete(id);
    return this;
  }
  configurePin(num, mode = 'out', pull = 'none') {
    if (num === null || num === undefined) throw new Error('引脚编号无效；专用针脚（复位 / 使能 / 基准）不参与接线。');
    num = Number(num);
    if (!Number.isFinite(num)) throw new Error('引脚编号无效；专用针脚（复位 / 使能 / 基准）不参与接线。');
    const pinMeta = pinByNumber(num);
    if (!pinMeta || pinMeta.kind === 'special') throw new Error(`引脚 ${num} 不在当前主板的可编程引脚上。`);
    mode = String(mode).toLowerCase(); pull = String(pull).toLowerCase();
    if (!['out', 'in'].includes(mode)) throw new Error('GPIO 模式应为 in 或 out。');
    if (!['none', 'up', 'down'].includes(pull)) throw new Error('上拉设置应为 up、down 或 none。');
    if (mode === 'out' && (pinMeta.inputOnly || pinMeta.kind === 'adc')) throw new Error(`引脚 ${num}（${pinMeta.label}）只能作为输入，不能配置为输出。`);
    this.configs.set(num, { mode, pull });
    if (mode === 'in') this.outputs.delete(num);
    else if (!this.outputs.has(num)) this.outputs.set(num, 0);
  }
  setPin(num, value) {
    if (num === null || num === undefined) throw new Error('引脚编号无效；专用针脚（复位 / 使能 / 基准）不参与接线。');
    num = Number(num); value = Number(value);
    const pinMeta = pinByNumber(num);
    if (!pinMeta || pinMeta.kind === 'special') throw new Error(`引脚 ${num} 不在当前主板的可编程引脚上。`);
    if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error('GPIO/PWM 输出值必须在 0 到 1 之间。');
    if (this.configs.get(num)?.mode === 'in') throw new Error(`引脚 ${num}（GPIO${num}）当前设为输入，不能直接输出。`);
    if (!this.configs.has(num)) this.configurePin(num, 'out');
    this.outputs.set(num, value);
  }
  readPin(num) {
    if (num === null || num === undefined) throw new Error('引脚编号无效；专用针脚（复位 / 使能 / 基准）不参与接线。');
    num = Number(num);
    const physical = pinByNumber(num)?.physical;
    if (!physical) throw new Error(`引脚 ${num} 不在当前主板的排针上。`);
    return this.evaluate().pins[physical].level;
  }
  readPinVoltage(num) {
    if (num === null || num === undefined) throw new Error('引脚编号无效；专用针脚（复位 / 使能 / 基准）不参与接线。');
    num = Number(num);
    const physical = pinByNumber(num)?.physical;
    if (!physical) throw new Error(`引脚 ${num} 不在当前主板的排针上。`);
    const value = this.evaluate().pins[physical].voltage;
    return value === null || value === undefined ? 0 : value;
  }
  reset() { this.configs.clear(); this.outputs.clear(); this.lastResult = null; }

  setDistance(componentId, cm) {
    if (!this.project.components.some(c => c.id === componentId && c.type === 'hc_sr04')) throw new Error(`测距元件 ${componentId} 不存在。`);
    cm = Number(cm);
    if (!Number.isFinite(cm) || cm < 0) throw new Error('模拟距离必须是非负厘米数。');
    this.distances.set(componentId, Math.min(200, cm));
    this.lastResult = null;
  }

  readDistance(triggerBcm, echoBcm) {
    triggerBcm = Number(triggerBcm); echoBcm = Number(echoBcm);
    if (!pinByNumber(triggerBcm) || !pinByNumber(echoBcm) || triggerBcm === echoBcm) throw new Error('测距需要两个不同且有效的 TRIG/ECHO 引脚。');
    if (this.configs.get(triggerBcm)?.mode !== 'out' || this.configs.get(echoBcm)?.mode !== 'in') throw new Error('HC-SR04 的 TRIG 必须配置为输出，ECHO 必须配置为输入。');
    const result = this.evaluate();
    const candidates = this.project.components.filter(c => c.type === 'hc_sr04').map(c => result.components[c.id]).filter(s => s.triggerBcMs?.includes(triggerBcm));
    const matches = candidates.filter(s => s.echoBcMs?.includes(echoBcm));
    if (matches.length > 1) throw new Error('TRIG/ECHO 接到了多个超声波模块，无法确定测距来源。');
    const sensor = matches[0];
    if (!sensor) throw new Error(candidates[0]?.error || `GPIO${triggerBcm}/GPIO${echoBcm} 未接通有效 HC-SR04：检查 TRIG 及 ECHO 电阻分压接线。`);
    if (result.fault || !sensor.connected) throw new Error(sensor.error || 'HC-SR04 接线故障，无法测距。');
    return sensor.distanceCm / 100;
  }

  evaluate() {
    const diagnostics = [], emitted = new Set();
    const diagnostic = (severity, code, message, componentId = null) => {
      const key = `${code}:${componentId || message}`;
      if (emitted.has(key)) return;
      emitted.add(key); diagnostics.push({ severity, code, message, ...(componentId ? { componentId } : {}) });
    };
    const components = Array.isArray(this.project.components) ? this.project.components.slice(0, 100) : [];
    const wires = Array.isArray(this.project.wires) ? this.project.wires.slice(0, 400) : [];
    const endpoints = ACTIVE_PINS.map(p => `pi:${p.physical}`);
    const knownComponents = components.filter(c => COMPONENTS[c.type]);
    const propsOf = c => ({ ...COMPONENTS[c.type].defaults, ...(c.props || {}) });
    for (const c of knownComponents) for (const t of COMPONENTS[c.type].terminals) endpoints.push(`${c.id}:${t.id}`);
    const nets = new DisjointSet(endpoints);
    const gndRef = `pi:${(ACTIVE_PINS.find(p => p.kind === 'gnd') || ACTIVE_PINS[0]).physical}`;
    const p3Ref = `pi:${(ACTIVE_PINS.find(p => p.kind === 'power3') || ACTIVE_PINS[0]).physical}`;
    const p5Ref = `pi:${(ACTIVE_PINS.find(p => p.kind === 'power5') || gndRef).physical}`;
    for (const p of ACTIVE_PINS) {
      if (p.kind === 'gnd') nets.union(gndRef, `pi:${p.physical}`);
      if (p.kind === 'power3') nets.union(p3Ref, `pi:${p.physical}`);
      if (p.kind === 'power5') nets.union(p5Ref, `pi:${p.physical}`);
    }
    for (const w of wires) {
      if (nets.find(w.from) === null || nets.find(w.to) === null) {
        diagnostic('warning', 'UNKNOWN_TERMINAL', `导线 ${w.id || ''} 的端点不存在，已忽略。`); continue;
      }
      nets.union(w.from, w.to);
    }
    for (const c of knownComponents) {
      const p = propsOf(c);
      if ((c.type === 'button' && p.pressed) || (c.type === 'switch' && p.closed)) nets.union(`${c.id}:A`, `${c.id}:B`);
      if (c.type === 'potentiometer') {
        const position = clamp(validNumber(p.position, 0.5));
        if (position === 0) nets.union(`${c.id}:W`, `${c.id}:B`);
        if (position === 1) nets.union(`${c.id}:W`, `${c.id}:A`);
      }
    }
    const net = endpoint => nets.find(endpoint);
    const same = (a, b) => net(a) !== null && net(a) === net(b);
    const wired = endpoint => wires.some(w => w.from === endpoint || w.to === endpoint);
    const nodeSet = new Set(endpoints.map(net));
    const sourceList = new Map(), strong = new Map(), weak = new Map(), duties = new Map();
    const addSource = (endpoint, voltage, duty, kind, id) => {
      const root = net(endpoint);
      if (!sourceList.has(root)) sourceList.set(root, []);
      sourceList.get(root).push({ pin: { kind, label: endpoint }, voltage, duty, componentId: id });
    };
    for (const p of ACTIVE_PINS) {
      const root = net(`pi:${p.physical}`), config = this.configs.get(p.num);
      let voltage = null, duty = 1;
      if (p.kind === 'gnd') voltage = 0;
      if (p.kind === 'power3') voltage = 3.3;
      if (p.kind === 'power5') voltage = 5;
      if ((p.kind === 'gpio' || p.kind === 'adc') && config?.mode === 'out') {
        duty = this.outputs.get(p.num) ?? 0;
        voltage = duty > 0 ? 3.3 : 0;
      }
      if (voltage !== null) {
        if (!sourceList.has(root)) sourceList.set(root, []);
        sourceList.get(root).push({ pin: p, voltage, duty });
      }
      if ((p.kind === 'gpio' || p.kind === 'adc') && config?.mode === 'in' && config.pull !== 'none') {
        if (!weak.has(root)) weak.set(root, []);
        weak.get(root).push(config.pull === 'up' ? 3.3 : 0);
      }
    }
    let boardFault = false;
    const batteries = new Map(), supplies5v = new Map(), ultrasonic = new Map(), lipoBatteries = new Map();
    for (const c of knownComponents.filter(c => c.type === 'battery')) {
      const voltage = Number(propsOf(c).voltage);
      const b = { id: c.id, voltage, grounded: same(`${c.id}:N`, gndRef), connected: wired(`${c.id}:P`) && wired(`${c.id}:N`), error: null };
      batteries.set(c.id, b);
      const issue = (code, message, fatal = false, severity = 'error') => {
        b.error = message; diagnostic(severity, code, `${c.id}：${message}`, c.id);
        if (fatal) boardFault = true;
      };
      if (!Number.isFinite(voltage) || Math.abs(voltage - 6) > .001) issue('BATTERY_VOLTAGE', '本小车模型支持独立 6V 电池；其他电压未实现，驱动已关闭。');
      if (same(`${c.id}:P`, `${c.id}:N`)) issue('BATTERY_SHORT', '电池正负极被直接短接，已暂停输出。', true);
      if (same(`${c.id}:P`, gndRef)) issue('BATTERY_POLARITY', '电池正极接到了 GND；请核对 P/N，已暂停输出。', true);
      if (['P', 'N'].some(t => same(`${c.id}:${t}`, p3Ref) || same(`${c.id}:${t}`, p5Ref))) issue('BATTERY_PI_RAIL', '独立电池不可并接 Pi 的 3.3V/5V 电源针，已暂停输出。', true);
      if (!b.grounded && !b.error) issue('BATTERY_GROUND', '电池 N 必须与 Pi 和驱动器 GND 共地；未共地时不提供驱动。', false, 'info');
      b.valid = !b.error && b.grounded;
      // An unreferenced battery is deliberately left floating. Assigning its
      // P an absolute 6V without a return would create fictitious current.
      if (b.valid) addSource(`${c.id}:P`, 6, 1, 'battery', c.id);
    }
    for (const c of knownComponents.filter(c => c.type === 'supply_5v')) {
      const voltage = Number(propsOf(c).voltage);
      const s = {id:c.id,voltage,grounded:same(`${c.id}:N`,gndRef),connected:wired(`${c.id}:P`)&&wired(`${c.id}:N`),error:null};
      supplies5v.set(c.id,s);
      const issue=(code,message,fatal=false,severity='error')=>{s.error=message;diagnostic(severity,code,`${c.id}：${message}`,c.id);if(fatal)boardFault=true;};
      if(!Number.isFinite(voltage)||Math.abs(voltage-5)>.001)issue('SUPPLY_5V_VOLTAGE','本电源模型固定为 5V；不能修改为其他输出电压。',true);
      if(same(`${c.id}:P`,`${c.id}:N`))issue('SUPPLY_5V_SHORT','独立 5V 电源正负极短接，已暂停输出。',true);
      if(same(`${c.id}:P`,gndRef))issue('SUPPLY_5V_POLARITY','独立 5V 电源正极接到了公共地，请核对 P/N。',true);
      if(['P','N'].some(t=>same(`${c.id}:${t}`,p3Ref)||same(`${c.id}:${t}`,p5Ref)))issue('SUPPLY_5V_PI_RAIL','独立 5V 电源不可并接 Pi 的 3.3V/5V 电源针；只将负极与 GND 共地。',true);
      const external=knownComponents.filter(p=>['supply_5v','battery'].includes(p.type)&&p.id!==c.id);
      if(external.some(p=>same(`${c.id}:P`,`${p.id}:P`)||same(`${c.id}:P`,`${p.id}:N`)||same(`${c.id}:N`,`${p.id}:P`)))issue('SUPPLY_5V_MULTIPLE','独立电源之间不能直接串联或并联正极；本模型只允许共享公共地。',true);
      if(!s.grounded&&!s.error)issue('SUPPLY_5V_GROUND','独立电源 N 必须与 Pi 及舵机 GND 共地；未共地时不提供驱动。',false,'info');
      s.valid=!s.error&&s.grounded;
      if(s.valid)addSource(`${c.id}:P`,5,1,'supply_5v',c.id);
    }
    for (const c of knownComponents.filter(c => c.type === 'lipo_battery')) {
      const s = { id: c.id, level: clamp(validNumber(propsOf(c).level, 100), 0, 100), grounded: same(`${c.id}:N`, gndRef), connected: wired(`${c.id}:P`) && wired(`${c.id}:N`), error: null };
      lipoBatteries.set(c.id, s);
      const issue = (code, message, fatal = false) => { s.error = message; diagnostic(fatal ? 'error' : 'info', code, `${c.id}：${message}`, c.id); if (fatal) boardFault = true; };
      if (same(`${c.id}:P`, `${c.id}:N`)) issue('LIPO_SHORT', '锂电池正负极短接，已暂停输出。', true);
      if (same(`${c.id}:P`, gndRef)) issue('LIPO_POLARITY', '锂电池正极接到了公共地，请核对 P/N。', true);
      if (same(`${c.id}:P`, p3Ref) || same(`${c.id}:P`, p5Ref) || same(`${c.id}:N`, p3Ref)) issue('LIPO_PI_RAIL', '锂电池不可并接开发板的 3.3V/5V 电源针；受保护的 1S 电池只接 BAT±，可分支至升压模块输入。', true);
      const external = knownComponents.filter(p => ['supply_5v', 'battery'].includes(p.type) && p.id !== c.id);
      if (external.some(p => same(`${c.id}:P`, `${p.id}:P`) || same(`${c.id}:P`, `${p.id}:N`))) issue('LIPO_MULTIPLE', '独立电源之间不能直接并联正极；本模型只允许共享公共地。', true);
      if (!s.grounded && !s.error) issue('LIPO_GROUND', '锂电池负极必须与开发板及负载 GND 共地；未共地时不提供驱动。');
      if (propsOf(c).protected !== true) issue('LIPO_UNPROTECTED','需带保护板的单节锂电池。',true);
      if (ACTIVE_PINS.some(pin => !['BAT','NEG'].includes(pin.senseNet) && same(c.id+':P','pi:'+pin.physical)))
        issue('LIPO_UNSAFE','电池正极不可接 GPIO、USB 或扩展座。',true);
      s.wiredOK = !s.error && s.grounded && s.connected;
      if (s.level <= 0 && !s.error) issue('LIPO_EMPTY','电池电量耗尽。');
      s.valid = s.wiredOK && s.level > 0;
      if (s.valid && this.project.board !== 'xiao_s3') addSource(c.id+':P', 3.7, 1, 'lipo_battery', c.id);
    }
    const sense = senseModel({pins: ACTIVE_PINS, board: this.project.board, parts: knownComponents,
      endpoints, same, wired, propsOf, gndRef, p3Ref, batteries: lipoBatteries, powerOptions: this.project.cameraPower, cameraLoad: this.cameraLoad, addSource, diagnostic, configs: this.configs});
    if (sense.unsafe) boardFault = true;
    for (const c of knownComponents.filter(c => c.type === 'hc_sr04')) {
      const s = { id: c.id, powered: same(`${c.id}:VCC`, p5Ref) && same(`${c.id}:GND`, gndRef), error: null };
      ultrasonic.set(c.id, s);
      if (!s.powered) {
        s.error = 'HC-SR04 需 VCC 直接接 5V，GND 与 Pi 共地。';
        diagnostic(wired(`${c.id}:VCC`) && wired(`${c.id}:GND`) ? 'error' : 'info', 'HC_SR04_SUPPLY', `${c.id}：${s.error}`, c.id);
      }
      // ECHO is a 5V high-level wiring probe, not a timed ultrasonic pulse.
      // Its resistor-loaded voltage validates the divider before a reading.
      if (s.powered) addSource(`${c.id}:ECHO`, 5, 1, 'echo', c.id);
    }
    const refreshSources = () => {
      strong.clear(); duties.clear();
      for (const [root, list] of sourceList) {
        const voltages = [...new Set(list.map(s => s.voltage))];
        if (voltages.length > 1) {
          boardFault = true;
          const rail = list.some(s => ['power3', 'power5', 'battery', 'supply_5v'].includes(s.pin.kind));
          const grounded = list.some(s => s.pin.kind === 'gnd');
          diagnostic('error', rail && grounded ? 'POWER_SHORT' : 'SOURCE_CONFLICT',
            rail && grounded ? '电源与 GND 直接短路：已暂停元件输出，请删除错误导线。' : '不同电压源或高低输出被直接连接：已暂停元件输出，请检查接线。');
        }
        strong.set(root, voltages.length === 1 ? voltages[0] : 0);
        duties.set(root, Math.min(...list.map(s => s.duty)));
      }
    };
    refreshSources();
    const resistors = [];
    for (const c of knownComponents) {
      const p = propsOf(c);
      if (c.type === 'resistor' || c.type === 'ldr') {
        const r = c.type === 'ldr' ? 1000 + 99000 * (1 - clamp(validNumber(p.light, 0.5))) : validNumber(p.ohms, 330);
        if (r <= 0) diagnostic('error', 'INVALID_RESISTANCE', '电阻值必须大于 0 Ω。', c.id);
        resistors.push({ a: net(`${c.id}:A`), b: net(`${c.id}:B`), resistance: Math.max(0.01, r), drop: 0, id: c.id, kind: c.type });
      }
      if (c.type === 'potentiometer') {
        const r = validNumber(p.ohms, 10000), position = clamp(validNumber(p.position, 0.5));
        if (r <= 0) diagnostic('error', 'INVALID_RESISTANCE', '电位器总阻值必须大于 0 Ω。', c.id);
        resistors.push({ a: net(`${c.id}:A`), b: net(`${c.id}:W`), resistance: Math.max(0.01, r * (1 - position)), drop: 0, id: `${c.id}:aw`, kind: c.type });
        resistors.push({ a: net(`${c.id}:W`), b: net(`${c.id}:B`), resistance: Math.max(0.01, r * position), drop: 0, id: `${c.id}:wb`, kind: c.type });
      }
    }
    // A digital sensor drives its physical OUT net. A prop is never returned
    // directly by readPin: supply, common ground, wires, resistors and GPIO
    // configuration still determine what an input can read.
    const digitalSensors = new Map();
    const digitalComponents = knownComponents.filter(c => DIGITAL_SENSOR_TYPES.includes(c.type));
    const railNodes = new Set(ACTIVE_PINS.filter(pin => ['power3','power5','gnd'].includes(pin.kind)).map(pin => net(`pi:${pin.physical}`)));
    const signalNodes = endpoint => {
      const start = net(endpoint), seen = new Set([start]), queue = [start];
      while (queue.length) {
        const root = queue.pop();
        if (railNodes.has(root)) continue;
        for (const r of resistors) {
          const other = r.a === root ? r.b : r.b === root ? r.a : null;
          if (other !== null && !railNodes.has(other) && !seen.has(other)) { seen.add(other); queue.push(other); }
        }
      }
      return seen;
    };
    const drivenEndpoints = knownComponents.flatMap(c => {
      const terminals = DIGITAL_SENSOR_TYPES.includes(c.type) ? ['OUT']
        : c.type === 'tb6612' ? ['AO1', 'AO2', 'BO1', 'BO2']
        : c.type === 'hc_sr04' ? ['ECHO']
        : ['battery', 'supply_5v'].includes(c.type) ? ['P'] : [];
      return terminals.map(name => ({ id: c.id, endpoint: `${c.id}:${name}` }));
    });
    for (const c of digitalComponents) {
      const p = propsOf(c), meta = COMPONENTS[c.type], output = `${c.id}:OUT`;
      const roots = signalNodes(output), supplySources = sourceList.get(net(`${c.id}:VCC`)) || [];
      const supplyVoltage = strong.get(net(`${c.id}:VCC`)) ?? null;
      const supplyValid = supplySources.some(s => ['power3', 'power5', 'supply_5v'].includes(s.pin.kind) && Math.abs(s.voltage - meta.power.voltage) < EPS);
      const s = {
        id: c.id, triggered: p.triggered === true, activeLow: p.activeLow === true,
        supplyVoltage, powered: supplyValid && supplyVoltage === meta.power.voltage && same(`${c.id}:GND`, gndRef),
        inputBcMs: ACTIVE_PINS.filter(pin => (pin.kind === 'gpio' || pin.kind === 'adc') && roots.has(net(`pi:${pin.physical}`))).map(pin => pin.num),
        outputLevel: null, connected: false, error: null,
      };
      digitalSensors.set(c.id, s);
      const issue = (code, message, fatal = false, severity = 'error') => {
        s.error = s.error || message;
        diagnostic(severity, code, `${c.id}：${message}`, c.id);
        if (fatal) boardFault = true;
      };
      if (components.filter(other => other.id === c.id).length !== 1) issue('DIGITAL_SENSOR_ID', '元件 ID 重复，不能确定数字输出来源。', true);
      if (typeof p.triggered !== 'boolean' || typeof p.activeLow !== 'boolean') issue('DIGITAL_SENSOR_CONFIG', 'triggered 与 activeLow 必须为布尔值；无效参数不会产生传感器信号。');
      if (!s.powered) issue('DIGITAL_SENSOR_SUPPLY', `VCC 需要有效的 ${meta.power.voltage}V 电源，GND 必须与 Pi 共地；断电后 OUT 为高阻。`, false, wired(`${c.id}:VCC`) && wired(`${c.id}:GND`) ? 'error' : 'info');
      if (railNodes.has(net(output))) issue('DIGITAL_SENSOR_OUTPUT_SHORT', 'OUT 不能直接短接电源或 GND；请连接输入 GPIO。', true);
      if (drivenEndpoints.some(other => other.id !== c.id && roots.has(net(other.endpoint)))) issue('DIGITAL_SENSOR_OUTPUT_CONFLICT', 'OUT 不能并接其他传感器、电源或电机驱动的输出。', true);
      const drivenPins = s.inputBcMs.filter(bcm => this.configs.get(bcm)?.mode === 'out');
      if (drivenPins.length) issue('DIGITAL_SENSOR_GPIO_MODE', `OUT 所接 ${drivenPins.map(bcm => `GPIO${bcm}`).join('、')} 已配置为输出；即使电平相同也不能连接两个推挽输出。`, true);
      const inputsReady = s.inputBcMs.some(bcm => this.configs.get(bcm)?.mode === 'in');
      if (!inputsReady && !drivenPins.length) diagnostic('info', 'DIGITAL_SENSOR_INPUT', `${c.id}：OUT 需接配置为输入的 GPIO，才能通过 DigitalInputDevice 读取。`, c.id);
      s.driveReady = s.powered && !s.error;
      s.connected = s.driveReady && inputsReady;
      if (s.driveReady) {
        s.outputLevel = Number(s.triggered !== s.activeLow);
        addSource(output, s.outputLevel * meta.outputVoltage, 1, 'digital-sensor', c.id);
      }
    }
    if (digitalComponents.length) refreshSources();
    const drivers = new Map();
    const bridgeOutputs = new Map();
    for (const c of knownComponents.filter(c => c.type === 'tb6612')) for (const name of ['AO1', 'AO2', 'BO1', 'BO2']) {
      const root = net(`${c.id}:${name}`);
      if (!bridgeOutputs.has(root)) bridgeOutputs.set(root, []);
      bridgeOutputs.get(root).push(`${c.id}:${name}`);
    }
    for (const c of knownComponents.filter(c => c.type === 'tb6612')) {
      const d = { id: c.id, channels: {}, error: null, supplyVoltage: null, logicVoltage: null, standby: false };
      drivers.set(c.id, d);
      const issue = (target, code, message, severity = 'error') => {
        target.error = target.error || message;
        diagnostic(severity, code, `${c.id}：${message}`, c.id);
      };
      d.logicVoltage = strong.get(net(`${c.id}:VCC`)) ?? null;
      const battery = [...batteries.values()].find(b => b.valid && same(`${b.id}:P`, `${c.id}:VM`) && same(`${b.id}:N`, `${c.id}:GND`));
      d.supplyVoltage = battery?.voltage ?? null;
      if (!same(`${c.id}:GND`, gndRef)) issue(d, 'DRIVER_GROUND', '驱动器 GND 必须与 Pi 和电池负极共地。', wired(`${c.id}:GND`) ? 'error' : 'info');
      if (!same(`${c.id}:VCC`, p3Ref)) issue(d, 'DRIVER_LOGIC_SUPPLY', '本模型 VCC 必须直接接 Pi 3.3V；5V 逻辑供电下不能把 3.3V GPIO 当作保证的高电平。', wired(`${c.id}:VCC`) ? 'error' : 'info');
      if (!battery) issue(d, 'DRIVER_VM', 'VM 需要有效的独立 6V 电池正极，且电池负极与本驱动器/Pi 共地。', wired(`${c.id}:VM`) ? 'error' : 'info');
      // Restricted digital controls: direct GPIO outputs or 3.3V/GND rails.
      // PWM retains its high level and duty separately; an average below VIH
      // is not mistaken for a continuously low input.
      const logic = (name, target) => {
        const endpoint = `${c.id}:${name}`, root = net(endpoint), sources = sourceList.get(root) || [];
        const v = strong.get(root);
        if (sources.some(s => s.voltage > 3.6) || v > 3.6) {
          issue(target, 'DRIVER_CONTROL_LEVEL', `${name} 的控制电平不符合 3.3V 逻辑。`); return 0;
        }
        if (!wired(endpoint) || !sources.some(s => ['gpio', 'power3', 'gnd'].includes(s.pin.kind))) {
          issue(target, 'DRIVER_CONTROL_WIRING', `${name} 需直接接已配置的输出 GPIO，或 3.3V/GND；悬空输入不产生动作。`, 'info'); return 0;
        }
        if (sources.some(s => s.voltage > 3.6) || v === undefined || v > 3.6) {
          issue(target, 'DRIVER_CONTROL_LEVEL', `${name} 的控制电平不符合 3.3V 逻辑。`); return 0;
        }
        if (v <= .3 * 3.3) return 0;
        if (v >= .7 * 3.3) return Math.min(...sources.filter(s => s.voltage > 0).map(s => s.duty));
        issue(target, 'DRIVER_CONTROL_LEVEL', `${name} 位于不确定逻辑区间（高电平需 ≥0.7×VCC）。`); return 0;
      };
      const standby = logic('STBY', d);
      if (standby > 0 && standby < 1) issue(d, 'DRIVER_STANDBY_PWM', 'STBY 只支持稳定的 0/1，不能用中间 PWM 占空比作为待机控制。');
      d.standby = standby === 1;
      for (const channel of ['A', 'B']) {
        const state = { channel, in1: 0, in2: 0, enable: 0, speed: 0, connected: false, error: null, state: 'unwired' };
        d.channels[channel] = state;
        state.in1 = logic(`${channel}IN1`, state); state.in2 = logic(`${channel}IN2`, state); state.enable = logic(`PWM${channel}`, state);
        const one = `${c.id}:${channel}O1`, two = `${c.id}:${channel}O2`;
        if (same(one, two)) issue(state, 'DRIVER_OUTPUT_SHORT', `${channel} 通道的两个输出被直接短接。`);
        for (const endpoint of [one, two]) {
          if (bridgeOutputs.get(net(endpoint)).length > 1) {
            issue(state, 'DRIVER_OUTPUT_SHORT', '多个驱动输出被直接相连，已暂停输出；不能合并不同通道的电机端子。'); boardFault = true;
          }
          if (ACTIVE_PINS.some(p => (p.kind === 'gpio' || p.kind === 'adc') && same(`pi:${p.physical}`, endpoint))) {
            issue(state, 'DRIVER_OUTPUT_GPIO', '电机驱动输出不能接 Pi GPIO；电机侧可达到 6V。'); boardFault = true;
          }
          if ((sourceList.get(net(endpoint)) || []).length) issue(state, 'DRIVER_OUTPUT_SOURCE', '电机输出应只接负载，不能直接并接电源、GND 或其他输出源。');
        }
        state.connected = !d.error && !state.error;
        state.state = !state.connected ? 'error' : !d.standby ? 'standby' : state.enable === 0 ? 'brake' : state.in1 === 0 && state.in2 === 0 ? 'coast' : state.in1 === state.in2 ? 'brake' : 'drive';
        state.speed = state.state === 'drive' ? (state.in1 - state.in2) * state.enable : 0;
        if (boardFault || !state.connected || ['coast', 'standby'].includes(state.state)) continue;
        // Ideal averaged H bridge. No coil current, inertia or switching edges.
        const magnitude = Math.abs(state.speed);
        addSource(one, state.speed > 0 ? 6 : 0, state.speed > 0 ? magnitude : 1, 'motor-output', c.id);
        addSource(two, state.speed < 0 ? 6 : 0, state.speed < 0 ? magnitude : 1, 'motor-output', c.id);
      }
    }
    refreshSources();
    const ledEdges = knownComponents.filter(c => c.type === 'led').map(c => ({
      a: net(`${c.id}:A`), b: net(`${c.id}:K`), resistance: 1, drop: clamp(validNumber(propsOf(c).vf, 1.9), 1, 3.5), id: c.id,
    }));
    const rgbErrors = new Map();
    for (const c of knownComponents.filter(c => c.type === 'rgb_led')) {
      const p = propsOf(c), errors = {};
      const channels = ['R', 'G', 'B'];
      const limiters = Object.fromEntries(channels.map(ch => [ch, resistors.filter(e => e.kind === 'resistor' && e.a !== e.b && (e.a === net(`${c.id}:${ch}`) || e.b === net(`${c.id}:${ch}`)))]));
      for (const ch of channels) {
        if (wired(`${c.id}:${ch}`)) {
          const directlyDriven = ACTIVE_PINS.some(p => p.kind !== 'gnd' && p.kind !== 'special' && net(`pi:${p.physical}`) === net(`${c.id}:${ch}`));
          const sharedLimiter = channels.some(other => other !== ch && wired(`${c.id}:${other}`) && (net(`${c.id}:${other}`) === net(`${c.id}:${ch}`) || limiters[ch].some(r => limiters[other].some(s => r.id === s.id))));
          if (!limiters[ch].length || directlyDriven || sharedLimiter) errors[ch] = `${ch} 阳极需要自己的串联限流电阻，不能共用阴极电阻或旁路电阻。`;
        }
        if (!errors[ch]) ledEdges.push({ a: net(`${c.id}:${ch}`), b: net(`${c.id}:K`), resistance: 1, drop: clamp(validNumber(p[`vf${ch}`], ch === 'R' ? 1.9 : ch === 'G' ? 2.1 : 2.8), 1, 3.5), id: `${c.id}:${ch}`, componentId: c.id, channel: ch });
      }
      if (Object.keys(errors).length) diagnostic('error', 'RGB_CHANNEL_LIMIT', Object.values(errors).join(' '), c.id);
      rgbErrors.set(c.id, errors);
    }
    const diodeEdges = knownComponents.filter(c => c.type === 'diode').map(c => ({ a: net(`${c.id}:A`), b: net(`${c.id}:K`), resistance: 1, drop: 0.7, id: c.id }));
    const resistorGroups = connectedGroups(nodeSet, resistors);
    const resistorGroupByNode = new Map();
    for (const group of resistorGroups) for (const n of group) resistorGroupByNode.set(n, group);
    const loadGroupByNode = new Map();
    for (const group of connectedGroups(nodeSet, [...resistors, ...ledEdges, ...diodeEdges])) for (const n of group) loadGroupByNode.set(n, group);
    const transistors = new Map();
    const npnIssue = (t, severity, code, message) => {
      diagnostic(severity, code, `${t.id}：${message}`, t.id);
      if (severity === 'error') { t.error = message; t.switchOn = false; }
    };
    for (const c of knownComponents.filter(c => c.type === 'npn')) {
      const b = net(`${c.id}:B`), e = net(`${c.id}:E`), collector = net(`${c.id}:C`);
      const refs = (resistorGroupByNode.get(b) || []).flatMap(n => sourceList.get(n) || []);
      const t = {
        id: c.id, b, e, collector, error: null, switchOn: false, baseCurrentMa: 0, collectorCurrentMa: 0,
        baseWired: wired(`${c.id}:B`), emitterGrounded: e === net(gndRef),
        collectorWired: wired(`${c.id}:C`) && (loadGroupByNode.get(collector) || []).some(n => sourceList.get(n)?.some(s => s.voltage > 0)),
        hasBaseReference: refs.length > 0,
        be: { a: b, b: e, resistance: 1, drop: 0.7, id: `${c.id}:be` },
        ce: { a: collector, b: e, resistance: 1, drop: 0.2, id: `${c.id}:ce` },
      };
      transistors.set(c.id, t);
      if (!t.emitterGrounded) npnIssue(t, wired(`${c.id}:E`) ? 'error' : 'info', 'NPN_EMITTER_GROUND', '本模型只支持 E 直接接 GND 的低侧开关；请核对 E/B/C，而不是按实物外观猜脚序。');
      if (!t.baseWired || !t.hasBaseReference) npnIssue(t, 'info', 'NPN_BASE_OPEN', '基极控制回路未接通，或控制 GPIO 尚未配置。');
      if (!t.collectorWired) npnIssue(t, 'info', 'NPN_COLLECTOR_OPEN', '集电极应通过带限流的负载连接电源。');
      if (b === e || b === collector || e === collector) npnIssue(t, 'error', 'NPN_TERMINAL_SHORT', 'E、B、C 有端子被直接短接；三端应分别连接地、基极电阻和负载。');
      // A resistor elsewhere in the circuit does not count: a voltage source
      // directly on the B net bypasses the required base limiting resistor.
      if (ACTIVE_PINS.some(p => p.kind !== 'gnd' && p.kind !== 'special' && net(`pi:${p.physical}`) === b)) npnIssue(t, 'error', 'NPN_BASE_LIMIT', '基极直接连接了 GPIO 或电源；请在控制脚与 B 之间串联基极电阻（课程使用 1kΩ）。');
      if (refs.some(s => s.pin.kind === 'gpio' && s.duty > 0 && s.duty < 1)) npnIssue(t, 'error', 'NPN_PWM_UNSUPPORTED', '此 NPN 模型只支持 0/1 数字开关，基极 PWM 的中间占空比尚未建模。');
      if ((sourceList.get(collector) || []).some(s => s.voltage > 0)) npnIssue(t, 'error', 'NPN_COLLECTOR_SHORT', '集电极直接连接电源或高电平输出，会在导通时短路；请通过负载与合适的限流连接。');
      t.baseEligible = !t.error && t.emitterGrounded && t.baseWired && t.hasBaseReference;
    }
    const baseJunctions = () => [...transistors.values()].filter(t => t.baseEligible && !t.error).map(t => t.be);
    const baseDrive = transistors.size ? solveJunctions(nodeSet, resistors, [...baseJunctions(), ...diodeEdges], strong, weak) : null;
    for (const t of transistors.values()) {
      if (!t.baseEligible) continue;
      t.baseCurrentMa = baseDrive.active.has(t.be.id) ? Math.max(0, branchCurrentMa(t.be, baseDrive.values)) : 0;
      if (t.baseCurrentMa > 5.01) {
        npnIssue(t, 'error', 'NPN_BASE_OVERCURRENT', '基极电流超过 5mA 教学检查值，模型已截断；请增大基极电阻。这不是实物器件的额定值。');
        t.baseCurrentMa = 0;
      } else t.switchOn = t.collectorWired && t.baseCurrentMa > 0.000001;
    }
    const switchBranches = () => [...transistors.values()].filter(t => t.switchOn && !t.error).map(t => t.ce);
    let solved;
    // A conservative saturated-switch check prevents an arbitrarily weak base
    // current from lighting a large load as though a full amplifier were modeled.
    // Ic <= 10*Ib is only this teaching model's check, NOT a transistor beta.
    for (let pass = 0; pass <= transistors.size; pass++) {
      solved = solveJunctions(nodeSet, [...resistors, ...switchBranches()], [...ledEdges, ...diodeEdges, ...baseJunctions()], strong, weak);
      let invalidated = false;
      for (const t of transistors.values()) {
        if (!t.switchOn || t.error) continue;
        t.baseCurrentMa = solved.active.has(t.be.id) ? Math.max(0, branchCurrentMa(t.be, solved.values)) : 0;
        const collectorCurrentMa = branchCurrentMa(t.ce, solved.values);
        if (collectorCurrentMa < -0.001) {
          npnIssue(t, 'error', 'NPN_COLLECTOR_POLARITY', '集电极回路极性不符合本模型的低侧开关条件。'); invalidated = true;
        } else if (collectorCurrentMa > 10 * t.baseCurrentMa + 0.001) {
          npnIssue(t, 'error', 'NPN_BASE_DRIVE', '基极驱动不足以通过本模型的饱和开关检查（Ic ≤ 10×Ib）；输出已截断，请检查基极电阻和负载。'); invalidated = true;
        } else t.collectorCurrentMa = Math.max(0, collectorCurrentMa);
      }
      if (!invalidated) break;
    }
    const { values, active } = solved;
    // Keep the LED's open-circuit/polarity checks meaningful when its return
    // path includes an enabled transistor instead of a direct ground wire.
    const baseValues = solveJunctions(nodeSet, [...resistors, ...switchBranches()], [...baseJunctions(), ...diodeEdges], strong, weak).values;
    // Sources reachable through resistors establish the duty of a load.
    const dutyByNode = new Map();
    for (const group of resistorGroups) {
      const candidates = group.filter(n => duties.has(n) && (strong.get(n) || 0) > 0).map(n => duties.get(n));
      const d = candidates.length ? Math.min(...candidates) : 1;
      for (const n of group) dutyByNode.set(n, d);
    }
    for (const p of ACTIVE_PINS.filter(p => p.kind === 'gpio' || p.kind === 'adc')) {
      const v = values.get(net(`pi:${p.physical}`));
      // Check both the solved net and its explicit power source: the latter
      // catches a direct 5V/output conflict that was clamped for solving.
      const directFive = sourceList.get(net(`pi:${p.physical}`))?.some(s => s.voltage > 3.6);
      if (directFive || (v !== null && v > 3.6)) {
        boardFault = true;
        diagnostic('error', 'FIVE_VOLT_GPIO', `物理针 ${p.physical}（GPIO${p.num}）接到了超过 3.3V 的信号。GPIO 不耐受 5V，已暂停元件输出。`);
      }
    }
    const voltage = endpoint => values.get(net(endpoint)) ?? null;
    const resistorPath = (start, goal, blocked = null) => {
      if (start === blocked || goal === blocked) return false;
      const seen = new Set([start]), queue = [start];
      while (queue.length) {
        const n = queue.pop();
        if (n === goal) return true;
        for (const r of resistors.filter(r => r.kind === 'resistor')) {
          const other = r.a === n ? r.b : r.b === n ? r.a : null;
          if (other !== null && other !== blocked && !seen.has(other)) { seen.add(other); queue.push(other); }
        }
      }
      return false;
    };
    for (const c of knownComponents.filter(c => c.type === 'hc_sr04')) {
      const s = ultrasonic.get(c.id), echo = net(`${c.id}:ECHO`), ground = net(gndRef);
      const issue = (code, message, severity = 'error') => {
        s.error = s.error || message; diagnostic(severity, code, `${c.id}：${message}`, c.id);
      };
      s.triggerBcMs = ACTIVE_PINS.filter(p => (p.kind === 'gpio' || p.kind === 'adc') && same(`pi:${p.physical}`, `${c.id}:TRIG`)).map(p => p.num);
      s.echoBcMs = ACTIVE_PINS.filter(p => (p.kind === 'gpio' || p.kind === 'adc') && resistorPath(echo, net(`pi:${p.physical}`), ground)).map(p => p.num);
      s.echoVoltages = {};
      const triggerReady = s.triggerBcMs.some(bcm => this.configs.get(bcm)?.mode === 'out');
      if (!triggerReady) issue('HC_SR04_TRIGGER', 'TRIG 需直接接已配置为输出的 GPIO。', 'info');
      let echoReady = false;
      if (!s.echoBcMs.length) issue('HC_SR04_ECHO_WIRING', 'ECHO 需通过外部电阻分压接输入 GPIO；课程使用 ECHO→330Ω→GPIO→470Ω→GND。', 'info');
      for (const bcm of s.echoBcMs) {
        const gpio = net(`pi:${pinByNumber(bcm).physical}`), v = values.get(gpio) ?? null;
        s.echoVoltages[bcm] = v;
        const divider = gpio !== echo && resistorPath(echo, gpio, ground) && resistorPath(gpio, ground, echo);
        if (!divider) issue('HC_SR04_ECHO_DIVIDER', 'ECHO 的 5V 信号必须经外部上下臂电阻分压，串联单个电阻或内部下拉不能替代。');
        if (gpio === echo || (v !== null && v > 3.3 + EPS)) {
          issue('HC_SR04_ECHO_OVERVOLTAGE', `ECHO 到 GPIO${bcm} 的高电平超过 3.3V，已暂停输出；请检查 330Ω/470Ω 分压。`);
          if (s.powered) boardFault = true;
        } else if (s.powered && (v === null || v < .7 * 3.3)) issue('HC_SR04_ECHO_LEVEL', `ECHO 到 GPIO${bcm} 的高电平不足 2.31V，不能作为可靠高电平。`);
        if (this.configs.get(bcm)?.mode !== 'in') issue('HC_SR04_ECHO_MODE', `ECHO 所接 GPIO${bcm} 应配置为输入。`, 'info');
        else if (divider && v !== null && v >= .7 * 3.3 && v <= 3.3 + EPS) echoReady = true;
      }
      s.connected = s.powered && triggerReady && echoReady && !s.error;
      s.distanceCm = clamp(validNumber(this.distances.get(c.id) ?? propsOf(c).distanceCm, 100), 0, 200);
    }
    // A servo signal is a pulse train, not only an average high voltage. Two
    // GPIO outputs tied together cannot be combined by selecting the first
    // pin, even if their high-state voltage or requested duty is identical.
    // Check before generating any component output so the fault is global.
    const servoSignals = new Map();
    for (const c of knownComponents.filter(c => c.type === 'servo')) {
      const pins = ACTIVE_PINS.filter(pin => (pin.kind === 'gpio' || pin.kind === 'adc') && same(`pi:${pin.physical}`, `${c.id}:SIG`) && this.configs.get(pin.num)?.mode === 'out');
      const error = pins.length > 1 ? `SIG 接到了多个输出 GPIO（${pins.map(pin => `GPIO${pin.num}`).join('、')}）。舵机信号只能由一个输出源驱动；请分开这些输出引脚。` : null;
      servoSignals.set(c.id, {pins,error});
      if (error) { boardFault = true;diagnostic('error', 'SERVO_SIGNAL_CONFLICT', `${c.id}：${error}`, c.id); }
    }
    const navigationWiring = navigationWiringModel(this.project);
    const cameraModel = knownComponents.some(c => Object.hasOwn(CAMERA_COMPONENTS, c.type))
      ? cameraConnections(this.project) : {connections:[], diagnostics:[]};
    for (const d of cameraModel.diagnostics) diagnostic(d.severity || 'info', d.code || 'CAMERA_DESIGN', d.message, d.componentId);
    const outputs = {}, i2c = [];
    for (const c of knownComponents) {
      const p = propsOf(c);
      const out = { on: false, brightness: 0, currentMa: 0, voltage: null, connected: false, error: null };
      if (digitalSensors.has(c.id) && DIGITAL_SENSOR_TYPES.includes(c.type)) {
        const s = digitalSensors.get(c.id);
        out.triggered = s.triggered; out.activeLow = s.activeLow;
        out.powered = s.powered && !boardFault;
        out.connected = s.connected && !boardFault;
        out.outputLevel = s.driveReady && !boardFault ? s.outputLevel : null;
        out.outputVoltage = out.outputLevel === null ? null : out.outputLevel * COMPONENTS[c.type].outputVoltage;
        out.voltage = out.powered ? s.supplyVoltage : null;
        out.inputBcMs = [...s.inputBcMs]; out.currentMa = null; out.currentModeled = false;
        out.on = s.triggered && s.driveReady && !boardFault;
        out.state = s.error || boardFault ? 'error' : !out.connected ? 'unwired' : out.on ? 'triggered' : 'idle';
        out.error = s.error;
        out.info = `数字教学模型：${COMPONENTS[c.type].power.voltage}V 供电、3.3V OUT；${s.activeLow ? '低电平' : '高电平'}有效。未模拟感应范围、预热、去抖或输出电流。`;
      }
      if (Object.hasOwn(CAMERA_COMPONENTS, c.type)) {
        const connection = cameraModel.connections.find(item => item.componentId === c.id);
        out.cameraDesign = true; out.wiringOnly = true;
        out.connected = !!connection?.compatible && connection.status === 'assigned';
        out.state = connection?.status || 'unassigned';
        out.connection = connection || null;
        out.currentMa = null; out.currentModeled = false;
        out.info = `${connection?.note || '请选择与主板匹配的摄像头接口。'} 仅接口与排线设计，未模拟 USB/CSI 数据、视频或摄像头驱动。`;
        if (connection && !out.connected && connection.status !== 'unassigned') out.error = connection.note || '摄像头接口分配不兼容或存在冲突。';
      }
      if (c.type === 'battery') {
        const b = batteries.get(c.id);
        out.voltage = b.valid ? b.voltage : null;
        out.connected = b.valid && b.connected; out.on = out.connected && !boardFault;
        out.error = b.error; out.state = b.error || boardFault ? 'error' : out.connected ? 'ready' : 'unwired';
        out.currentMa = null; out.currentModeled = false;
      }
      if(c.type==='supply_5v'){
        const s=supplies5v.get(c.id);
        out.voltage=s.valid?s.voltage:null;out.connected=s.valid&&s.connected;out.on=out.connected&&!boardFault;
        out.powered=out.on;out.error=s.error;out.state=s.error||boardFault?'error':out.connected?'ready':'unwired';
        out.currentMa=null;out.currentModeled=false;
      }
      if(c.type==='wheel_encoder'||c.type==='imu_gyro') {
        const sensorRows=navigationWiring.rows.filter(row=>row.to.startsWith(c.id+':'));
        out.connected=sensorRows.length===4&&sensorRows.every(row=>row.connected)&&!boardFault;
        out.on=out.connected;out.powered=same(`${c.id}:VCC`,'pi:1')&&same(`${c.id}:GND`,'pi:6')&&!boardFault;
        out.state=out.connected?'ready':'unwired';out.currentMa=null;out.currentModeled=false;
        out.error=sensorRows.filter(row=>!row.connected).map(row=>row.note).join('；')||null;
        if(out.error)diagnostic('info','NAVIGATION_SENSOR_WIRING',`${c.id}：${out.error}`,c.id);
      }
      if (c.type === 'tb6612') {
        const d = drivers.get(c.id);
        out.channels = Object.fromEntries(Object.entries(d.channels).map(([name, state]) => [name, { ...state, speed: boardFault ? 0 : state.speed, state: boardFault ? 'error' : state.state }]));
        out.connected = !d.error && Object.values(d.channels).some(s => s.connected);
        out.powered = d.supplyVoltage === 6 && d.logicVoltage === 3.3 && !d.error && !boardFault;
        out.enabled = out.powered && d.standby;
        out.on = !boardFault && Object.values(out.channels).some(s => s.speed !== 0);
        out.state = d.error || boardFault ? 'error' : !out.connected ? 'unwired' : !out.enabled ? 'standby' : out.on ? 'drive' : 'stop';
        out.error = d.error || Object.values(d.channels).map(s => s.error).filter(Boolean).join(' ') || null;
        out.voltage = d.supplyVoltage; out.logicVoltage = d.logicVoltage;
        out.currentMa = null; out.currentModeled = false;
      }
      if (c.type === 'dc_motor') {
        const matches = [];
        for (const d of drivers.values()) for (const [name, state] of Object.entries(d.channels)) {
          const one = `${d.id}:${name}O1`, two = `${d.id}:${name}O2`;
          if (same(`${c.id}:M1`, one) && same(`${c.id}:M2`, two)) matches.push({ d, state, sign: 1 });
          else if (same(`${c.id}:M1`, two) && same(`${c.id}:M2`, one)) matches.push({ d, state, sign: -1 });
        }
        const match = matches.length === 1 && wired(`${c.id}:M1`) && wired(`${c.id}:M2`) && !same(`${c.id}:M1`, `${c.id}:M2`) ? matches[0] : null;
        out.connected = !!match && match.state.connected;
        out.speed = out.connected && !boardFault ? match.state.speed * match.sign : 0;
        if (Math.abs(out.speed) < EPS) out.speed = 0;
        out.on = Math.abs(out.speed) > EPS; out.brightness = Math.abs(out.speed);
        out.driverId = match?.d.id ?? null; out.channel = match?.state.channel ?? null;
        out.state = boardFault ? 'error' : !match ? 'unwired' : !out.connected ? 'error' : match.state.state;
        out.voltage = out.connected && !boardFault ? out.speed * 6 : null;
        out.currentMa = null; out.currentModeled = false;
        if (!match) {
          out.error = '电机 M1/M2 必须接同一驱动通道的 O1/O2；断线、跨通道或直接接 Pi 不产生虚拟运动。';
          diagnostic('info', 'MOTOR_DRIVER_WIRING', `${c.id}：${out.error}`, c.id);
        } else out.error = match.d.error || match.state.error;
      }
      if (c.type === 'hc_sr04') {
        const s = ultrasonic.get(c.id);
        Object.assign(out, s, { on: s.connected && !boardFault, powered: s.powered && !boardFault, voltage: s.powered ? 5 : null, state: s.error || boardFault ? 'error' : 'ready' });
        out.echoBcm = s.echoBcMs.length === 1 ? s.echoBcMs[0] : null;
        out.triggerBcm = s.triggerBcMs.length === 1 ? s.triggerBcMs[0] : null;
        out.echoVoltage = out.echoBcm !== null ? s.echoVoltages[out.echoBcm] : null;
      }
      if (c.type === 'npn') {
        const t = transistors.get(c.id);
        const vb = voltage(`${c.id}:B`), ve = voltage(`${c.id}:E`), vc = voltage(`${c.id}:C`);
        out.connected = t.emitterGrounded && t.baseWired && t.hasBaseReference && t.collectorWired && !t.error;
        out.state = t.error || boardFault ? 'error' : !out.connected ? 'unwired' : t.switchOn ? 'on' : 'off';
        out.on = out.state === 'on';
        out.error = t.error;
        out.baseCurrentMa = !t.error && !boardFault ? t.baseCurrentMa : 0;
        out.collectorCurrentMa = out.on ? t.collectorCurrentMa : 0;
        out.currentMa = out.collectorCurrentMa;
        out.currentValid = !t.error && !boardFault;
        out.vbe = vb !== null && ve !== null ? vb - ve : null;
        out.vce = vc !== null && ve !== null ? vc - ve : null;
        out.voltage = out.vce;
        out.brightness = out.on ? 1 : 0;
      }
      if (c.type === 'led') {
        const edge = ledEdges.find(e => e.id === c.id);
        const va = voltage(`${c.id}:A`), vk = voltage(`${c.id}:K`);
        const baseA = baseValues.get(edge.a), baseK = baseValues.get(edge.b);
        out.connected = baseA !== null && baseK !== null;
        out.voltage = va !== null && vk !== null ? va - vk : null;
        const peak = active.has(c.id) && va !== null && vk !== null ? Math.max(0, (va - vk - edge.drop) / edge.resistance * 1000) : 0;
        const duty = dutyByNode.get(edge.a) ?? 1;
        out.peakCurrentMa = peak;
        out.currentMa = boardFault ? 0 : peak * duty;
        out.brightness = boardFault ? 0 : clamp(peak / 8) * duty;
        out.on = !boardFault && out.currentMa > 0.005;
        if (peak > 20.1) {
          out.error = 'LED 超过 20mA 教学限值，模型已截断输出；请串联适当限流电阻。';
          // The small diode slope is only a numerical device. Reporting its
          // short-circuit current would falsely imply a real GPIO can source it.
          out.on = false; out.brightness = 0; out.currentMa = 0;
          out.currentValid = false;
          diagnostic('error', 'LED_OVERCURRENT', `${c.id}：${out.error} 此状态不预测实机短路电流。`, c.id);
        } else if (baseA !== null && baseK !== null && baseA < baseK - 0.1) {
          out.error = 'LED 极性接反：A 接高电位，K 接低电位。';
          diagnostic('warning', 'LED_REVERSED', `${c.id}：${out.error}`, c.id);
        } else if (!out.connected) diagnostic('info', 'OPEN_CIRCUIT', `${c.id} 的回路尚未闭合。`, c.id);
      }
      if (c.type === 'rgb_led') {
        out.channels = {};
        const issues = { ...rgbErrors.get(c.id) };
        for (const ch of ['R', 'G', 'B']) {
          const edge = ledEdges.find(e => e.id === `${c.id}:${ch}`);
          const a = net(`${c.id}:${ch}`), k = net(`${c.id}:K`);
          const va = values.get(a), vk = values.get(k);
          const channel = { on: false, brightness: 0, currentMa: 0, connected: baseValues.get(a) !== null && baseValues.get(k) !== null, error: issues[ch] || null };
          const peak = edge && active.has(edge.id) ? Math.max(0, branchCurrentMa(edge, values)) : 0;
          if (peak > 20.1) {
            channel.error = issues[ch] = `${ch} 通道超过 20mA 教学限值，模型已截断，请增大该通道电阻。`;
            diagnostic('error', `RGB_${ch}_OVERCURRENT`, channel.error, c.id);
          }
          if (!channel.error && !boardFault) {
            const duty = dutyByNode.get(a) ?? 1;
            channel.currentMa = peak * duty; channel.brightness = clamp(peak / 8) * duty;
            channel.on = channel.currentMa > 0.005;
          }
          channel.currentValid = !channel.error && !boardFault;
          channel.voltage = va !== null && vk !== null ? va - vk : null;
          out.channels[ch] = channel;
        }
        out.currentMa = Object.values(out.channels).reduce((sum, ch) => sum + ch.currentMa, 0);
        out.brightness = Math.max(...Object.values(out.channels).map(ch => ch.brightness));
        out.on = Object.values(out.channels).some(ch => ch.on);
        out.connected = Object.values(out.channels).some(ch => ch.connected);
        out.error = Object.values(issues).join(' ') || null;
        out.currentValid = !out.error && !boardFault;
        out.color = out.brightness > 0 ? '#' + ['R', 'G', 'B'].map(ch => Math.round(out.channels[ch].brightness / out.brightness * 255).toString(16).padStart(2, '0')).join('') : '#303640';
      }
      if (c.type === 'diode') {
        const edge = diodeEdges.find(e => e.id === c.id);
        const va = voltage(`${c.id}:A`), vk = voltage(`${c.id}:K`);
        const peak = active.has(c.id) ? Math.max(0, branchCurrentMa(edge, values)) : 0;
        out.voltage = va !== null && vk !== null ? va - vk : null;
        out.connected = wired(`${c.id}:A`) && wired(`${c.id}:K`) && out.voltage !== null;
        out.reverseBiased = out.voltage !== null && out.voltage < -0.1;
        out.currentMa = boardFault ? 0 : peak * (dutyByNode.get(edge.a) ?? 1);
        out.on = out.currentMa > .005;
        out.brightness = out.on ? 1 : 0;
        if (peak > 20.1) {
          out.error = '二极管超过 20mA 教学检查值，已截断显示；请检查限流。这不是实物额定电流或损坏预测。';
          out.on = false; out.brightness = 0; out.currentMa = 0; out.currentValid = false;
          diagnostic('error', 'DIODE_OVERCURRENT', `${c.id}：${out.error}`, c.id);
        } else if (out.reverseBiased) diagnostic('info', 'DIODE_REVERSE_BIASED', `${c.id} 处于反向偏置，本模型截止；不模拟反向击穿。`, c.id);
      }
      if (c.type === 'resistor' || c.type === 'ldr') {
        const va = voltage(`${c.id}:A`), vb = voltage(`${c.id}:B`);
        const resistance = resistors.find(r => r.id === c.id).resistance;
        out.connected = va !== null && vb !== null;
        out.voltage = out.connected ? Math.abs(va - vb) : null;
        out.currentMa = out.connected && !boardFault ? out.voltage / resistance * 1000 * Math.min(dutyByNode.get(net(`${c.id}:A`)) ?? 1, dutyByNode.get(net(`${c.id}:B`)) ?? 1) : 0;
        out.ohms = resistance;
        if (c.type === 'ldr') { out.light = clamp(validNumber(p.light, 0.5)); out.resistance = resistance; }
      }
      if (c.type === 'potentiometer') {
        const position = clamp(validNumber(p.position, 0.5)), resistance = Math.max(.01, validNumber(p.ohms, 10000));
        const va = voltage(`${c.id}:A`), vw = voltage(`${c.id}:W`), vb = voltage(`${c.id}:B`);
        out.position = position; out.ohms = resistance;
        out.resistanceAW = resistance * (1 - position); out.resistanceWB = resistance * position;
        out.wiperVoltage = boardFault ? null : vw;
        out.voltage = va !== null && vb !== null ? Math.abs(va - vb) : null;
        out.connected = wired(`${c.id}:A`) && wired(`${c.id}:B`) && out.voltage !== null;
        const aw = resistors.find(r => r.id === `${c.id}:aw`), wb = resistors.find(r => r.id === `${c.id}:wb`);
        out.currentMa = boardFault ? 0 : Math.max(Math.abs(branchCurrentMa(aw, values)), Math.abs(branchCurrentMa(wb, values)));
      }
      if (c.type === 'button' || c.type === 'switch') {
        if (c.type === 'button') out.pressed = !!p.pressed;
        else out.closed = !!p.closed;
        out.on = c.type === 'button' ? out.pressed : out.closed;
        out.connected = wires.some(w => w.from?.startsWith(`${c.id}:`) || w.to?.startsWith(`${c.id}:`));
        out.voltage = voltage(`${c.id}:A`);
      }
      if (c.type === 'buzzer') {
        const vp = voltage(`${c.id}:P`), vn = voltage(`${c.id}:N`);
        out.voltage = vp !== null && vn !== null ? vp - vn : null;
        out.connected = out.voltage !== null;
        out.on = !boardFault && out.voltage > 2;
        out.brightness = out.on ? dutyByNode.get(net(`${c.id}:P`)) ?? 1 : 0;
      }
      if (c.type === 'servo') {
        const supply = voltage(`${c.id}:VCC`), ground = voltage(`${c.id}:GND`);
        const signals = servoSignals.get(c.id), signal = signals.pins[0];
        const configured = signals.pins.length === 1;
        out.connected = supply !== null && ground !== null && supply - ground >= 4.5 && supply - ground <= 5.5 && same(`${c.id}:GND`, gndRef) && !!configured;
        out.voltage = supply !== null && ground !== null ? supply - ground : null;
        out.on = !boardFault && out.connected;
        out.angle = out.on ? clamp(this.outputs.get(signal.num) ?? 0.5) * 180 : 90;
        out.error = signals.error;
        if(out.voltage!==null&&(out.voltage<4.5||out.voltage>5.5)){out.error='本舵机教学模型需要 4.5–5.5V 供电，请使用独立 5V 电源。';diagnostic('error','SERVO_VOLTAGE',`${c.id}：${out.error}`,c.id);}
        if (!out.connected) diagnostic('info', 'SERVO_WIRING', `${c.id}：舵机需 5V、共地及已配置为输出的信号引脚。`, c.id);
      }
      if (c.type === 'bme280' || c.type === 'oled') {
        const supply = voltage(`${c.id}:VCC`), ground = voltage(`${c.id}:GND`);
        const supplyOk = supply !== null && ground !== null && supply - ground > 3 && supply - ground < 3.6;
        const busOk = same(`${c.id}:SDA`, 'pi:3') && same(`${c.id}:SCL`, 'pi:5') && !same('pi:3', 'pi:5');
        const busFree = ![2, 3].some(bcm => this.configs.get(bcm)?.mode === 'out');
        out.connected = supplyOk && same(`${c.id}:GND`, gndRef) && busOk && busFree;
        out.on = !boardFault && out.connected;
        out.voltage = supply !== null && ground !== null ? supply - ground : null;
        out.address = Math.round(validNumber(p.address, c.type === 'bme280' ? 0x76 : 0x3c));
        if (out.on) i2c.push({ id: c.id, type: c.type, address: out.address });
        if (c.type === 'bme280') {
          out.temperature = validNumber(p.temperature, 24); out.humidity = clamp(validNumber(p.humidity, 48), 0, 100); out.pressure = validNumber(p.pressure, 1013);
        } else out.text = out.on ? String(p.text || 'I2C OLED\n0x3C 已连接') : '';
        if (!out.connected) diagnostic('info', 'I2C_WIRING', `${c.id}：需 3.3V、GND、SDA 接物理3、SCL 接物理5；GPIO2/3 不应配置为数字输出。`, c.id);
      }
      if (['cam_module','usb_drive','sd_card','usb_power'].includes(c.type))
        sense.evaluate(c,out,voltage,boardFault);
      if (c.type === 'lipo_battery') {
        const state = lipoBatteries.get(c.id);
        out.level = state ? state.level : clamp(validNumber(p.level, 100), 0, 100);
        out.connected = !!state && (sense.energy ? sense.energy.reading.packOK && !boardFault : state.valid);
        out.supplyVoltage = out.connected ? sense.energy?.reading.volts ?? 3.7 : null;
        out.on = out.connected;
        out.error = state && state.error ? state.error : null;
        out.state = out.connected ? 'discharging' : 'idle';
      }
      if (COMPONENTS[c.type].capability === 'wiring' && !Object.hasOwn(CAMERA_COMPONENTS, c.type)) {
        const power = COMPONENTS[c.type].power;
        const positive = power ? voltage(`${c.id}:${power.positive}`) : null;
        const ground = power ? voltage(`${c.id}:${power.ground}`) : null;
        out.wiringOnly = true;
        out.supplyVoltage = positive !== null && ground !== null ? positive - ground : null;
        out.powered = !boardFault && !!power && same(`${c.id}:${power.ground}`, gndRef) && out.supplyVoltage !== null && Math.abs(out.supplyVoltage - power.voltage) <= .25;
        // "connected" here is supply connectivity only. Never set on or add
        // this module to I2C: no device commands or display behaviour exist.
        out.connected = out.powered; out.on = false;
        out.state = 'wiring-only';
        out.info = COMPONENTS[c.type].wiringNote || '仅供接线与供电练习；驱动、总线响应和显示/灯光功能未实现。';
        diagnostic('info', 'WIRING_ONLY', `${c.id}：${out.info}`, c.id);
        if (out.supplyVoltage !== null && Math.abs(out.supplyVoltage - power.voltage) > .25) {
          out.error = `供电应为 ${power.voltage}V，当前模型读数为 ${out.supplyVoltage.toFixed(2)}V。`;
          diagnostic('warning', 'WIRING_SUPPLY', `${c.id}：${out.error}`, c.id);
        }
      }
      if (boardFault && c.type !== 'button') out.error = out.error || '接线故障：修正红色诊断后恢复。';
      outputs[c.id] = out;
    }
    const addressCounts = new Map();
    for (const d of i2c) addressCounts.set(d.address, (addressCounts.get(d.address) || 0) + 1);
    for (const [address, count] of addressCounts) if (count > 1) diagnostic('warning', 'I2C_ADDRESS_CONFLICT', `I²C 地址 0x${address.toString(16).toUpperCase()} 被 ${count} 个模块同时使用。`);
    const pins = {};
    for (const p of ACTIVE_PINS) {
      const config = this.configs.get(p.num), n = net(`pi:${p.physical}`);
      const raw = values.get(n) ?? null;
      const duty = dutyByNode.get(n) ?? 1;
      pins[p.physical] = { voltage: boardFault ? null : raw === null ? null : Math.max(0, raw * duty), mode: p.kind === 'gpio' ? config?.mode || 'unconfigured' : 'power', level: !boardFault && raw !== null && raw >= 1.65 ? 1 : 0, duty: p.kind === 'gpio' && config?.mode === 'out' ? this.outputs.get(p.num) ?? 0 : null, num: p.num };
    }
    this.lastResult = { components: outputs, pins, diagnostics, i2c, fault: boardFault, energy: sense.energy, captureLight: sense.indicator(outputs), model: 'GPIO behaviour + simplified DC; PWM averaged' };
    return this.lastResult;
  }

  getI2CAddresses() { return [...new Set(this.evaluate().i2c.map(d => d.address))].sort((a, b) => a - b); }
  readI2C(address, register = 0, length = 1) {
    address = Number(address); register = Number(register); length = Math.max(1, Math.min(256, Number(length) || 1));
    const result = this.evaluate();
    const devices = result.i2c.filter(d => d.address === address);
    if (!devices.length) throw new Error(`I²C 0x${address.toString(16)} 无应答，请检查电源、SDA 和 SCL 接线。`);
    if (devices.length > 1) throw new Error(`I²C 0x${address.toString(16)} 地址冲突。`);
    const device = devices[0];
    if (device.type === 'bme280' && register === 0xd0 && length === 1) return [0x60];
    if (device.type === 'bme280' && register === 0xf3 && length === 1) return [0];
    if (register === null || register === undefined) return new Array(length).fill(0);
    throw new Error('此教学模型仅实现 I²C 地址扫描及 BME280 芯片 ID（0xD0）/状态（0xF3）读取；完整测量寄存器与显示驱动尚未实现。');
  }
}
