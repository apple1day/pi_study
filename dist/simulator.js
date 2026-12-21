/**
 * Pi Lab: GPIO behaviour and small DC teaching model.
 * This is NOT a BCM2711/ARM, Linux, SPICE, power or RF emulator.
 * Wires and closed buttons form nets. Resistors and piecewise-linear LEDs
 * participate in a bounded DC solve. PWM uses a high-state solve multiplied
 * by duty cycle, so the displayed voltage/current is a teaching average.
 */

const pin = (physical, bcm, label, kind, functions = []) => ({ physical, bcm, label, kind, functions });
export const PINS = Object.freeze([
  pin(1, null, '3.3V', 'power3'), pin(2, null, '5V', 'power5'),
  pin(3, 2, 'GPIO2', 'gpio', ['I²C1 SDA']), pin(4, null, '5V', 'power5'),
  pin(5, 3, 'GPIO3', 'gpio', ['I²C1 SCL']), pin(6, null, 'GND', 'gnd'),
  pin(7, 4, 'GPIO4', 'gpio', ['GPCLK0']), pin(8, 14, 'GPIO14', 'gpio', ['UART TXD']),
  pin(9, null, 'GND', 'gnd'), pin(10, 15, 'GPIO15', 'gpio', ['UART RXD']),
  pin(11, 17, 'GPIO17', 'gpio'), pin(12, 18, 'GPIO18', 'gpio', ['PWM0', 'PCM CLK']),
  pin(13, 27, 'GPIO27', 'gpio'), pin(14, null, 'GND', 'gnd'),
  pin(15, 22, 'GPIO22', 'gpio'), pin(16, 23, 'GPIO23', 'gpio'),
  pin(17, null, '3.3V', 'power3'), pin(18, 24, 'GPIO24', 'gpio'),
  pin(19, 10, 'GPIO10', 'gpio', ['SPI0 MOSI']), pin(20, null, 'GND', 'gnd'),
  pin(21, 9, 'GPIO9', 'gpio', ['SPI0 MISO']), pin(22, 25, 'GPIO25', 'gpio'),
  pin(23, 11, 'GPIO11', 'gpio', ['SPI0 SCLK']), pin(24, 8, 'GPIO8', 'gpio', ['SPI0 CE0']),
  pin(25, null, 'GND', 'gnd'), pin(26, 7, 'GPIO7', 'gpio', ['SPI0 CE1']),
  pin(27, 0, 'GPIO0', 'gpio', ['ID_SD · HAT EEPROM']), pin(28, 1, 'GPIO1', 'gpio', ['ID_SC · HAT EEPROM']),
  pin(29, 5, 'GPIO5', 'gpio'), pin(30, null, 'GND', 'gnd'),
  pin(31, 6, 'GPIO6', 'gpio'), pin(32, 12, 'GPIO12', 'gpio', ['PWM0']),
  pin(33, 13, 'GPIO13', 'gpio', ['PWM1']), pin(34, null, 'GND', 'gnd'),
  pin(35, 19, 'GPIO19', 'gpio', ['PWM1', 'PCM FS']), pin(36, 16, 'GPIO16', 'gpio'),
  pin(37, 26, 'GPIO26', 'gpio'), pin(38, 20, 'GPIO20', 'gpio', ['PCM DIN']),
  pin(39, null, 'GND', 'gnd'), pin(40, 21, 'GPIO21', 'gpio', ['PCM DOUT']),
]);

const terminal = (id, label, x, y) => ({ id, label, x, y });
export const COMPONENTS = Object.freeze({
  led: { label: 'LED 发光二极管', description: 'A 为正极，K 为负极；与限流电阻串联。', color: '#ff5968', width: 100, height: 72,
    terminals: [terminal('A', 'A +', 0, 48), terminal('K', 'K −', 100, 48)], defaults: { color: '#ff5968', vf: 1.9 } },
  resistor: { label: '电阻', description: '无正负极。改变阻值，观察 LED 电流和亮度。', color: '#c5a977', width: 100, height: 72,
    terminals: [terminal('A', 'A', 0, 36), terminal('B', 'B', 100, 36)], defaults: { ohms: 330 } },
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
});

const pinByBcm = new Map(PINS.filter(p => p.bcm !== null).map(p => [p.bcm, p]));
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

export class Circuit {
  constructor(project = { components: [], wires: [] }) {
    this.project = project;
    this.configs = new Map();
    this.outputs = new Map();
    this.lastResult = null;
  }
  setProject(project) {
    if (!project || !Array.isArray(project.components) || !Array.isArray(project.wires)) throw new Error('项目须包含 components 和 wires 数组。');
    this.project = project; this.lastResult = null;
    return this;
  }
  configurePin(bcm, mode = 'out', pull = 'none') {
    bcm = Number(bcm);
    if (!pinByBcm.has(bcm)) throw new Error(`GPIO${bcm} 不在树莓派 4B 的 40 针排针上。`);
    mode = String(mode).toLowerCase(); pull = String(pull).toLowerCase();
    if (!['out', 'in'].includes(mode)) throw new Error('GPIO 模式应为 in 或 out。');
    if (!['none', 'up', 'down'].includes(pull)) throw new Error('上拉设置应为 up、down 或 none。');
    this.configs.set(bcm, { mode, pull });
    if (mode === 'in') this.outputs.delete(bcm);
    else if (!this.outputs.has(bcm)) this.outputs.set(bcm, 0);
  }
  setPin(bcm, value) {
    bcm = Number(bcm); value = Number(value);
    if (!pinByBcm.has(bcm)) throw new Error(`GPIO${bcm} 不在排针上。`);
    if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error('GPIO/PWM 输出值必须在 0 到 1 之间。');
    if (this.configs.get(bcm)?.mode === 'in') throw new Error(`GPIO${bcm} 当前设为输入，不能直接输出。`);
    if (!this.configs.has(bcm)) this.configurePin(bcm, 'out');
    this.outputs.set(bcm, value);
  }
  readPin(bcm) {
    const physical = pinByBcm.get(Number(bcm))?.physical;
    if (!physical) throw new Error(`GPIO${bcm} 不在排针上。`);
    return this.evaluate().pins[physical].level;
  }
  reset() { this.configs.clear(); this.outputs.clear(); this.lastResult = null; }

  evaluate() {
    const diagnostics = [], emitted = new Set();
    const diagnostic = (severity, code, message, componentId = null) => {
      const key = `${code}:${componentId || message}`;
      if (emitted.has(key)) return;
      emitted.add(key); diagnostics.push({ severity, code, message, ...(componentId ? { componentId } : {}) });
    };
    const components = Array.isArray(this.project.components) ? this.project.components.slice(0, 100) : [];
    const wires = Array.isArray(this.project.wires) ? this.project.wires.slice(0, 400) : [];
    const endpoints = PINS.map(p => `pi:${p.physical}`);
    const knownComponents = components.filter(c => COMPONENTS[c.type]);
    const propsOf = c => ({ ...COMPONENTS[c.type].defaults, ...(c.props || {}) });
    for (const c of knownComponents) for (const t of COMPONENTS[c.type].terminals) endpoints.push(`${c.id}:${t.id}`);
    const nets = new DisjointSet(endpoints);
    for (const p of PINS) {
      if (p.kind === 'gnd') nets.union('pi:6', `pi:${p.physical}`);
      if (p.kind === 'power3') nets.union('pi:1', `pi:${p.physical}`);
      if (p.kind === 'power5') nets.union('pi:2', `pi:${p.physical}`);
    }
    for (const w of wires) {
      if (nets.find(w.from) === null || nets.find(w.to) === null) {
        diagnostic('warning', 'UNKNOWN_TERMINAL', `导线 ${w.id || ''} 的端点不存在，已忽略。`); continue;
      }
      nets.union(w.from, w.to);
    }
    for (const c of knownComponents) if (c.type === 'button' && propsOf(c).pressed) nets.union(`${c.id}:A`, `${c.id}:B`);
    const net = endpoint => nets.find(endpoint);
    const nodeSet = new Set(endpoints.map(net));
    const sourceList = new Map(), strong = new Map(), weak = new Map(), duties = new Map();
    for (const p of PINS) {
      const root = net(`pi:${p.physical}`), config = this.configs.get(p.bcm);
      let voltage = null, duty = 1;
      if (p.kind === 'gnd') voltage = 0;
      if (p.kind === 'power3') voltage = 3.3;
      if (p.kind === 'power5') voltage = 5;
      if (p.kind === 'gpio' && config?.mode === 'out') {
        duty = this.outputs.get(p.bcm) ?? 0;
        voltage = duty > 0 ? 3.3 : 0;
      }
      if (voltage !== null) {
        if (!sourceList.has(root)) sourceList.set(root, []);
        sourceList.get(root).push({ pin: p, voltage, duty });
      }
      if (p.kind === 'gpio' && config?.mode === 'in' && config.pull !== 'none') {
        if (!weak.has(root)) weak.set(root, []);
        weak.get(root).push(config.pull === 'up' ? 3.3 : 0);
      }
    }
    let boardFault = false;
    for (const [root, list] of sourceList) {
      const voltages = [...new Set(list.map(s => s.voltage))];
      if (voltages.length > 1) {
        boardFault = true;
        const rail = list.some(s => ['power3', 'power5'].includes(s.pin.kind));
        const grounded = list.some(s => s.pin.kind === 'gnd');
        diagnostic('error', rail && grounded ? 'POWER_SHORT' : 'SOURCE_CONFLICT',
          rail && grounded ? '电源与 GND 直接短路：已暂停元件输出，请删除错误导线。' : '不同电压源或高低输出被直接连接：已暂停元件输出，请检查接线。');
      }
      strong.set(root, voltages.length === 1 ? voltages[0] : 0);
      duties.set(root, Math.min(...list.map(s => s.duty)));
    }
    const resistors = [];
    for (const c of knownComponents) if (c.type === 'resistor') {
      const r = validNumber(propsOf(c).ohms, 330);
      if (r <= 0) diagnostic('error', 'INVALID_RESISTANCE', '电阻值必须大于 0 Ω。', c.id);
      resistors.push({ a: net(`${c.id}:A`), b: net(`${c.id}:B`), resistance: Math.max(0.01, r), drop: 0, id: c.id });
    }
    const baseValues = solveNetwork(nodeSet, resistors, strong, weak);
    const ledEdges = knownComponents.filter(c => c.type === 'led').map(c => ({
      a: net(`${c.id}:A`), b: net(`${c.id}:K`), resistance: 1, drop: clamp(validNumber(propsOf(c).vf, 1.9), 1, 3.5), id: c.id,
    }));
    let active = new Set(ledEdges.map(e => e.id)), values = baseValues;
    for (let iter = 0; iter < 20; iter++) {
      values = solveNetwork(nodeSet, [...resistors, ...ledEdges.filter(e => active.has(e.id))], strong, weak);
      const next = new Set(active);
      for (const e of ledEdges) {
        const a = values.get(e.a), b = values.get(e.b);
        if (a === null || b === null) { next.delete(e.id); continue; }
        const over = a - b - e.drop;
        if (active.has(e.id) && over < -EPS) next.delete(e.id);
        if (!active.has(e.id) && over > EPS) next.add(e.id);
      }
      if (next.size === active.size && [...next].every(x => active.has(x))) break;
      active = next;
    }
    // Sources reachable through resistors establish the duty of a load.
    const dutyByNode = new Map();
    for (const group of connectedGroups(nodeSet, resistors)) {
      const candidates = group.filter(n => duties.has(n) && (strong.get(n) || 0) > 0).map(n => duties.get(n));
      const d = candidates.length ? Math.min(...candidates) : 1;
      for (const n of group) dutyByNode.set(n, d);
    }
    for (const p of PINS.filter(p => p.kind === 'gpio')) {
      const v = values.get(net(`pi:${p.physical}`));
      // Check both the solved net and its explicit power source: the latter
      // catches a direct 5V/output conflict that was clamped for solving.
      const directFive = sourceList.get(net(`pi:${p.physical}`))?.some(s => s.pin.kind === 'power5');
      if (directFive || (v !== null && v > 3.6)) {
        boardFault = true;
        diagnostic('error', 'FIVE_VOLT_GPIO', `物理针 ${p.physical}（GPIO${p.bcm}）接到了超过 3.3V 的信号。GPIO 不耐受 5V，已暂停元件输出。`);
      }
    }
    const voltage = endpoint => values.get(net(endpoint)) ?? null;
    const same = (a, b) => net(a) !== null && net(a) === net(b);
    const outputs = {}, i2c = [];
    for (const c of knownComponents) {
      const p = propsOf(c);
      const out = { on: false, brightness: 0, currentMa: 0, voltage: null, connected: false, error: null };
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
      if (c.type === 'resistor') {
        const va = voltage(`${c.id}:A`), vb = voltage(`${c.id}:B`);
        out.connected = va !== null && vb !== null;
        out.voltage = out.connected ? Math.abs(va - vb) : null;
        out.currentMa = out.connected && !boardFault ? out.voltage / Math.max(0.01, validNumber(p.ohms, 330)) * 1000 * Math.min(dutyByNode.get(net(`${c.id}:A`)) ?? 1, dutyByNode.get(net(`${c.id}:B`)) ?? 1) : 0;
        out.ohms = validNumber(p.ohms, 330);
      }
      if (c.type === 'button') {
        out.pressed = !!p.pressed;
        out.on = out.pressed;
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
        const signal = PINS.find(pin => pin.kind === 'gpio' && same(`pi:${pin.physical}`, `${c.id}:SIG`));
        const configured = signal && this.configs.get(signal.bcm)?.mode === 'out';
        out.connected = supply !== null && ground !== null && supply - ground >= 4.5 && same(`${c.id}:GND`, 'pi:6') && !!configured;
        out.voltage = supply !== null && ground !== null ? supply - ground : null;
        out.on = !boardFault && out.connected;
        out.angle = out.on ? clamp(this.outputs.get(signal.bcm) ?? 0.5) * 180 : 90;
        if (!out.connected) diagnostic('info', 'SERVO_WIRING', `${c.id}：舵机需 5V、共地及已配置为输出的信号引脚。`, c.id);
      }
      if (c.type === 'bme280' || c.type === 'oled') {
        const supply = voltage(`${c.id}:VCC`), ground = voltage(`${c.id}:GND`);
        const supplyOk = supply !== null && ground !== null && supply - ground > 3 && supply - ground < 3.6;
        const busOk = same(`${c.id}:SDA`, 'pi:3') && same(`${c.id}:SCL`, 'pi:5') && !same('pi:3', 'pi:5');
        const busFree = ![2, 3].some(bcm => this.configs.get(bcm)?.mode === 'out');
        out.connected = supplyOk && same(`${c.id}:GND`, 'pi:6') && busOk && busFree;
        out.on = !boardFault && out.connected;
        out.voltage = supply !== null && ground !== null ? supply - ground : null;
        out.address = Math.round(validNumber(p.address, c.type === 'bme280' ? 0x76 : 0x3c));
        if (out.on) i2c.push({ id: c.id, type: c.type, address: out.address });
        if (c.type === 'bme280') {
          out.temperature = validNumber(p.temperature, 24); out.humidity = clamp(validNumber(p.humidity, 48), 0, 100); out.pressure = validNumber(p.pressure, 1013);
        } else out.text = out.on ? String(p.text || 'I2C OLED\n0x3C 已连接') : '';
        if (!out.connected) diagnostic('info', 'I2C_WIRING', `${c.id}：需 3.3V、GND、SDA 接物理3、SCL 接物理5；GPIO2/3 不应配置为数字输出。`, c.id);
      }
      if (boardFault && c.type !== 'button') out.error = out.error || '接线故障：修正红色诊断后恢复。';
      outputs[c.id] = out;
    }
    const addressCounts = new Map();
    for (const d of i2c) addressCounts.set(d.address, (addressCounts.get(d.address) || 0) + 1);
    for (const [address, count] of addressCounts) if (count > 1) diagnostic('warning', 'I2C_ADDRESS_CONFLICT', `I²C 地址 0x${address.toString(16).toUpperCase()} 被 ${count} 个模块同时使用。`);
    const pins = {};
    for (const p of PINS) {
      const config = this.configs.get(p.bcm), n = net(`pi:${p.physical}`);
      const raw = values.get(n) ?? null;
      const duty = dutyByNode.get(n) ?? 1;
      pins[p.physical] = { voltage: boardFault ? null : raw === null ? null : Math.max(0, raw * duty), mode: p.kind === 'gpio' ? config?.mode || 'unconfigured' : 'power', level: !boardFault && raw !== null && raw >= 1.65 ? 1 : 0, duty: p.kind === 'gpio' && config?.mode === 'out' ? this.outputs.get(p.bcm) ?? 0 : null, bcm: p.bcm };
    }
    this.lastResult = { components: outputs, pins, diagnostics, i2c, fault: boardFault, model: 'GPIO behaviour + simplified DC; PWM averaged' };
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
