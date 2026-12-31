/**
 * A small, explicit Python teaching interpreter. This is not CPython or Linux.
 * Source is tokenized and interpreted; no eval / Function / host-object access.
 * Cooperative generators keep even a `while True: pass` program interruptible.
 */

import { CAMERA_VIEW, frameLuminance, frameAverageColor, frameLineCenter, frameBlobCenter } from './camera-bridge.js?v=1.16.0';

export const API_SUPPORTED = Object.freeze({
  title: 'Python 教学子集',
  description: '本地解释受支持的 Python 语法并驱动虚拟 GPIO；不启动 Linux，不执行任意 Python 包。',
  syntax: ['变量与属性赋值', '数字、字符串、列表和布尔值', '列表 append、pop、reverse', '四则运算与比较', 'if / elif / else', 'while / for range', 'break / continue / pass', 'print、sleep'],
  gpiozero: ['DigitalInputDevice：value、is_active、wait_for_active、wait_for_inactive、close；数字输入，无去抖或事件回调', 'LED / PWMLED / Buzzer / DigitalOutputDevice：on、off、toggle、value', 'Button：is_pressed、wait_for_press、wait_for_release', 'Servo：value（-1 到 1）、min、mid、max', 'Motor：forward、backward、reverse、stop、value（-1 到 1）、close；enable 为数字使能，PWM 在方向引脚', 'Robot(left=Motor(...), right=Motor(...))：forward、backward、left、right、stop、value、left_motor、right_motor、close', 'DistanceSensor：distance（米）、value（归一化）、in_range、close；默认 max_distance=1，不模拟声波时序或采样队列'],
  gpio: ['BCM / BOARD 编号', 'setup、output、input、cleanup', 'PUD_UP / PUD_DOWN / PUD_OFF', 'PWM：start、ChangeDutyCycle、ChangeFrequency、stop'],
  i2c: ['SMBus(1)', 'read_byte / write_quick（地址探测）', 'read_byte_data / read_i2c_block_data（由元件模型提供的寄存器）'],
  math: ['pi、tau、e', 'sin、cos、tan、atan2、sqrt、hypot、floor、ceil、radians、degrees'],
  arena: ['pi_lab.arena：只读动态 grid、rows、cols、goal_row、goal_col、x、y、heading、row、col、cell_size', 'arena.show_path / show_path、arena.status / status；仅显示 Python 提供的路径和文字', 'pi_lab 是模拟器教学真值接口，不是实物树莓派定位、传感器或自动路径规划库'],
  camera: ['pi_lab.camera：width、height；luminance、average_color(x1,y1,x2,y2)、line_center、blob_center(r,g,b,tolerance)、qr_text', '画面来自小车场景前方的虚拟相机；line_center / blob_center 返回 0–1 归一化位置，看不到目标时返回 None', '这是教学视觉接口，不是真实图像传感器、OpenCV 或 pi_camera 库'],
  glasses: ['pi_lab.glasses：take_photo()、start_recording()、stop_recording()、photo_count()、recording()、storage_free_mb()、battery_level()', '眼镜相机教学接口：Sense 扩展板与 TF 或 USB 存储就绪，且前向指示灯点亮后可用；拍照返回文件名，录像返回时长（秒）', '这是模拟拍摄状态机，不是真实 ESP32 摄像头驱动、SD 卡文件系统或电池管理'],
  machine: ['Pin(id, mode, pull)：IN / OUT / PULL_UP / PULL_DOWN；value()、on、off、high、low、toggle', 'PWM(pin, freq, duty_u16)：freq、duty_u16、duty（0–1023）、deinit', 'ADC(pin)：read_u16（0–65535）、read（0–4095）', '使用主板原生引脚编号：Pi 用 BCM、ESP32 用 GPIO 编号、Pico 用 GP 编号'],
  navigation: ['pi_lab.navigation：静态已知地图、测量得到的初始位姿及标定参数；没有真值位姿', 'navigation.read() → [仿真时间秒, 左累计计数, 右累计计数, 顺时针陀螺角速度 rad/s]', 'navigation.pose(x,y,heading,left_speed,right_speed)、path、status：仅显示程序计算结果'],
  unsupported: ['def / class', '异常捕获 try / except', '回调 when_pressed', '任意 pip 包、文件、网络或操作系统访问', '列表推导式和 f-string'],
});

export class PythonError extends Error {
  constructor(message, line = 1, category = 'RuntimeError') {
    super(message);
    this.name = category;
    this.line = line;
    this.lineNumber = line;
  }
  toString() { return `第 ${this.line} 行 · ${this.name}: ${this.message}`; }
}

const physicalToBcm = new Map([[3,2],[5,3],[7,4],[8,14],[10,15],[11,17],[12,18],[13,27],[15,22],[16,23],[18,24],[19,10],[21,9],[22,25],[23,11],[24,8],[26,7],[27,0],[28,1],[29,5],[31,6],[32,12],[33,13],[35,19],[36,16],[37,26],[38,20],[40,21]]);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const wallClockNow = () => typeof globalThis.performance?.now === 'function'
  ? globalThis.performance.now()
  : Date.now();
const native = (name, call, members) => { const object = { tag: 'native', name, call }; if (members) { object.members = Object.create(null); Object.assign(object.members, members); } return object; };
const moduleObject = (name, members) => ({ tag: 'module', name, members });
const suspend = (kind, values = {}) => ({ tag: 'suspend', kind, ...values });
const syntax = (message, line) => { throw new PythonError(message, line, 'SyntaxError'); };

function tokenize(text, line) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#') break;
    if (c === '"' || c === "'") {
      const quote = c; let value = ''; i++;
      let closed = false;
      while (i < text.length) {
        const next = text[i++];
        if (next === quote) { closed = true; break; }
        if (next !== '\\') { value += next; continue; }
        if (i >= text.length) syntax('字符串末尾缺少内容。', line);
        const escaped = text[i++];
        const escapes = { n: '\n', r: '\r', t: '\t', '\\': '\\', "'": "'", '"': '"' };
        if (own(escapes, escaped)) value += escapes[escaped];
        else if (escaped === 'x') {
          const hex = text.slice(i, i + 2);
          if (!/^[\da-f]{2}$/i.test(hex)) syntax('无效的十六进制字符串转义。', line);
          value += String.fromCharCode(parseInt(hex, 16)); i += 2;
        } else value += '\\' + escaped;
      }
      if (!closed) syntax('字符串缺少结束引号。', line);
      out.push({ kind: 'literal', value }); continue;
    }
    const number = text.slice(i).match(/^(?:0[xX][\da-fA-F]+|0[bB][01]+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/);
    if (number) { out.push({ kind: 'literal', value: Number(number[0]) }); i += number[0].length; continue; }
    const ident = text.slice(i).match(/^[A-Za-z_][A-Za-z_\d]*/);
    if (ident) {
      if (/^[frbu]$/i.test(ident[0]) && /["']/.test(text[i + ident[0].length] || ' ')) syntax('当前教学子集不支持 f-string、原始字符串或字节字符串；请用普通字符串与 print。', line);
      out.push({ kind: 'name', value: ident[0] }); i += ident[0].length; continue;
    }
    const op = ['**','//','==','!=','<=','>=','+=','-=','*=','/=','%=','<<','>>'].find(x => text.startsWith(x, i));
    if (op) { out.push({ kind: 'op', value: op }); i += op.length; continue; }
    if ('+-*/%<>=(),.:[]&|^~'.includes(c)) { out.push({ kind: 'op', value: c }); i++; continue; }
    syntax(`暂不支持字符“${c}”。`, line);
  }
  return out;
}

const precedence = { or: 1, and: 2, '==': 3, '!=': 3, '<': 3, '<=': 3, '>': 3, '>=': 3, in: 3, 'not in': 3, '|':4, '^':5, '&':6, '<<':7, '>>':7, '+':8, '-':8, '*':9, '/':9, '//':9, '%':9, '**':11 };
const comparisons = new Set(['==','!=','<','<=','>','>=','in','not in']);

class ExpressionParser {
  constructor(tokens, line) { this.tokens = tokens; this.line = line; this.pos = 0; this.depth = 0; }
  peek(value) { return this.tokens[this.pos]?.kind !== 'literal' && this.tokens[this.pos]?.value === value; }
  take() { return this.tokens[this.pos++]; }
  expect(value) { if (!this.peek(value)) syntax(`这里需要“${value}”。`, this.line); this.pos++; }
  parse() {
    if (!this.tokens.length) syntax('缺少表达式。', this.line);
    const result = this.expr(0);
    if (this.pos < this.tokens.length) syntax(`无法解析“${this.tokens[this.pos].value}”；请查看支持的 Python 语法。`, this.line);
    return result;
  }
  expr(min) {
    if (++this.depth > 100) syntax('表达式嵌套过深。', this.line);
    let left = this.atom();
    while (this.pos < this.tokens.length) {
      if (this.tokens[this.pos].kind === 'literal') break;
      let op = this.tokens[this.pos].value;
      if (op === 'not' && this.tokens[this.pos + 1]?.value === 'in') op = 'not in';
      const rank = precedence[op];
      if (rank === undefined || rank < min) break;
      this.pos += op === 'not in' ? 2 : 1;
      const right = this.expr(op === '**' ? rank : rank + 1);
      if (comparisons.has(op)) {
        if (left.type === 'compare') { left.ops.push(op); left.values.push(right); }
        else left = { type: 'compare', ops: [op], values: [left, right] };
      } else left = { type: 'binary', op, left, right };
    }
    this.depth--;
    return left;
  }
  atom() {
    const token = this.take();
    if (!token) syntax('表达式未完成。', this.line);
    let node;
    if (['+', '-', '~', 'not'].includes(token.value) && token.kind !== 'literal') {
      node = { type: 'unary', op: token.value, value: this.expr(token.value === 'not' ? 3 : 10) };
    } else if (token.kind === 'literal') node = { type: 'literal', value: token.value };
    else if (token.value === '(') {
      node = this.expr(0);
      if (this.peek(',')) {
        const items = [node];
        while (this.peek(',')) { this.take(); if (this.peek(')')) break; items.push(this.expr(0)); }
        node = { type: 'list', items };
      }
      this.expect(')');
    } else if (token.value === '[') {
      const items = [];
      while (!this.peek(']')) {
        if (items.length) this.expect(',');
        if (this.peek(']')) break;
        items.push(this.expr(0));
        if (items.length > 1000) syntax('列表最多包含 1000 项。', this.line);
      }
      this.expect(']'); node = { type: 'list', items };
    } else if (token.kind === 'name') {
      if (['True','False','None'].includes(token.value)) node = { type: 'literal', value: token.value === 'None' ? null : token.value === 'True' };
      else {
        if (token.value.startsWith('__')) syntax('教学环境不允许访问内部名称。', this.line);
        node = { type: 'name', name: token.value };
      }
    } else syntax(`不支持的表达式“${token.value}”。`, this.line);

    while (this.pos < this.tokens.length) {
      if (this.peek('.')) {
        this.take(); const name = this.take();
        if (name?.kind !== 'name' || name.value.startsWith('__')) syntax('无效或不支持的属性名。', this.line);
        node = { type: 'attr', object: node, name: name.value };
      } else if (this.peek('(')) {
        this.take(); const args = [], kwargs = []; let keywordSeen = false;
        while (!this.peek(')')) {
          if (args.length + kwargs.length) this.expect(',');
          if (this.peek(')')) break;
          if (!this.tokens[this.pos]) syntax('函数调用缺少右括号。', this.line);
          if (this.tokens[this.pos]?.kind === 'name' && this.tokens[this.pos + 1]?.value === '=') {
            const name = this.take().value; this.take(); keywordSeen = true;
            if (kwargs.some(k => k.name === name)) syntax(`重复的关键字参数 ${name}。`, this.line);
            kwargs.push({ name, value: this.expr(0) });
          } else {
            if (keywordSeen) syntax('位置参数必须放在关键字参数前。', this.line);
            args.push(this.expr(0));
          }
        }
        this.expect(')'); node = { type: 'call', object: node, args, kwargs };
      } else if (this.peek('[')) {
        this.take(); const index = this.expr(0); this.expect(']');
        node = { type: 'index', object: node, index };
      } else break;
    }
    return node;
  }
}

function parse(source) {
  if (typeof source !== 'string' || source.length > 64000) syntax('代码应为不超过 64 KB 的文本。', 1);
  const lines = source.replace(/\r\n?/g, '\n').split('\n').map((text, index) => {
    if (/^\s*\t/.test(text)) syntax('请用空格缩进，推荐每层 4 个空格。', index + 1);
    const indent = text.match(/^ */)[0].length;
    return { line: index + 1, indent, tokens: tokenize(text.slice(indent), index + 1) };
  }).filter(x => x.tokens.length);
  let pos = 0;
  const expression = (tokens, line) => new ExpressionParser(tokens, line).parse();
  function suite(parentIndent, loops, depth) {
    if (pos >= lines.length || lines[pos].indent <= parentIndent) syntax('此处需要缩进的代码块。', lines[pos - 1]?.line || 1);
    return block(lines[pos].indent, loops, depth + 1);
  }
  function condition(tokens, line) {
    if (tokens.at(-1)?.value !== ':') syntax('条件或循环的末尾需要冒号“:”，并在下一行缩进。', line);
    return expression(tokens.slice(1, -1), line);
  }
  function block(indent, loops = 0, depth = 0) {
    if (depth > 50) syntax('代码块嵌套过深。', lines[pos]?.line || 1);
    const result = [];
    while (pos < lines.length) {
      const entry = lines[pos];
      if (entry.indent < indent) break;
      if (entry.indent > indent) syntax('多余的缩进；只有条件和循环后才能增加缩进。', entry.line);
      const { tokens, line } = entry; const first = tokens[0].kind === 'name' ? tokens[0].value : ''; pos++;
      if (['def','class','try','except','finally','with','async','await','return','raise','del','assert','global','nonlocal','yield'].includes(first)) syntax(`当前教学运行器暂不支持 ${first}；请使用帮助中列出的语法。`, line);
      if (first === 'if') {
        const branches = [{ condition: condition(tokens, line), body: suite(indent, loops, depth), line }];
        let otherwise = [];
        while (pos < lines.length && lines[pos].indent === indent && ['elif','else'].includes(lines[pos].tokens[0].value)) {
          const next = lines[pos++];
          if (next.tokens[0].value === 'elif') branches.push({ condition: condition(next.tokens, next.line), body: suite(indent, loops, depth), line: next.line });
          else {
            if (next.tokens.length !== 2 || next.tokens[1].value !== ':') syntax('else 后需要冒号。', next.line);
            otherwise = suite(indent, loops, depth); break;
          }
        }
        result.push({ type: 'if', branches, otherwise, line });
      } else if (first === 'while') result.push({ type: 'while', condition: condition(tokens, line), body: suite(indent, loops + 1, depth), line });
      else if (first === 'for') {
        if (tokens[1]?.kind !== 'name' || tokens[2]?.value !== 'in' || tokens.at(-1)?.value !== ':') syntax('for 的格式为 for n in range(...):。', line);
        const iterable = expression(tokens.slice(3, -1), line);
        result.push({ type: 'for', name: tokens[1].value, iterable, body: suite(indent, loops + 1, depth), line });
      } else if (['else','elif'].includes(first)) syntax(`${first} 必须紧跟同级 if / elif 代码块。`, line);
      else if (['break','continue','pass'].includes(first)) {
        if (tokens.length !== 1) syntax(`${first} 后不能添加表达式。`, line);
        if (first !== 'pass' && !loops) syntax(`${first} 只能在循环内使用。`, line);
        result.push({ type: first, line });
      } else if (first === 'import') {
        // Parse the module path structurally: spaces around "as" are not required in the token stream.
        const asIndex = tokens.findIndex(x => x.value === 'as');
        const pathTokens = tokens.slice(1, asIndex < 0 ? undefined : asIndex);
        const name = pathTokens.map(x => x.value).join('');
        if (!/^[A-Za-z_]\w*(\.[A-Za-z_]\w*)*$/.test(name) || (asIndex >= 0 && (tokens.length !== asIndex + 2 || tokens.at(-1).kind !== 'name'))) syntax('一次 import 一个模块，例如 import RPi.GPIO as GPIO。', line);
        result.push({ type: 'import', module: name, alias: asIndex < 0 ? name.split('.')[0] : tokens.at(-1).value, line });
      } else if (first === 'from') {
        const idx = tokens.findIndex(x => x.value === 'import');
        if (idx < 2) syntax('from 的格式为 from gpiozero import LED。', line);
        const name = tokens.slice(1, idx).map(x => x.value).join(''); const names = [];
        let k = idx + 1;
        while (k < tokens.length) {
          const item = tokens[k++];
          if (item?.kind !== 'name') syntax('请明确列出需要导入的名称。', line);
          let alias = item.value;
          if (tokens[k]?.value === 'as') { k++; if (tokens[k]?.kind !== 'name') syntax('as 后需要变量名。', line); alias = tokens[k++].value; }
          names.push({ name: item.value, alias });
          if (k < tokens.length && tokens[k++].value !== ',') syntax('多个导入名称之间需要逗号。', line);
        }
        if (!names.length) syntax('缺少导入名称。', line);
        result.push({ type: 'from', module: name, names, line });
      } else {
        let level = 0; let assignment = -1;
        tokens.forEach((t, k) => {
          if (t.kind !== 'op') return;
          if (['(', '['].includes(t.value)) level++;
          if ([')', ']'].includes(t.value)) level--;
          if (!level && ['=', '+=', '-=', '*=', '/=', '%='].includes(t.value) && assignment < 0) assignment = k;
        });
        if (assignment >= 0) {
          const target = expression(tokens.slice(0, assignment), line);
          if (!['name','attr','index'].includes(target.type)) syntax('赋值左边需要变量、value 属性或列表索引。', line);
          result.push({ type: 'assign', target, op: tokens[assignment].value, value: expression(tokens.slice(assignment + 1), line), line });
        } else result.push({ type: 'expr', value: expression(tokens, line), line });
      }
    }
    return result;
  }
  if (lines[0]?.indent) syntax('第一行不能缩进。', lines[0].line);
  return block(0);
}

const truth = value => value === null ? false : Array.isArray(value) ? value.length > 0 : value?.tag === 'range' ? value.length > 0 : Boolean(value);
function pyString(value, repr = false) {
  if (value === null) return 'None';
  if (value === true) return 'True';
  if (value === false) return 'False';
  if (typeof value === 'string') return repr ? JSON.stringify(value) : value;
  if (Array.isArray(value)) return '[' + value.map(v => pyString(v, true)).join(', ') + ']';
  if (value?.tag === 'device') return `<${value.kind} GPIO${value.pin}>`;
  if (value?.tag === 'range') return `range(${value.start}, ${value.stop}, ${value.step})`;
  if (value?.tag) return `<${value.name || value.tag}>`;
  return String(value);
}

/** Public runner: call tick(dtSeconds) from requestAnimationFrame. */
export class PythonRunner {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.running = false; this.paused = false; this.time = 0; this.line = 1;
    this.lastError = null; this.error = null; this.env = new Map();
    this.pinConfig = new Map(); this.pinValues = new Map(); this.wait = null;
    this.readonlyLists = new WeakSet();
    this.maxStepsPerTick = 1500; this.maxMillisPerTick = 6; this.stepCount = 0;
  }
  fail(message, category = 'RuntimeError') { throw new PythonError(message, this.line, category); }
  number(value, name = '参数') {
    if ((typeof value !== 'number' && typeof value !== 'boolean') || !Number.isFinite(Number(value))) this.fail(`${name}需要有限数值。`, 'TypeError');
    return Number(value);
  }
  integer(value, name = '参数') { const n = this.number(value, name); if (!Number.isSafeInteger(n)) this.fail(`${name}需要安全范围内的整数。`, 'ValueError'); return n; }
  args(args, kwargs, names, defaults = {}) {
    if (args.length > names.length) this.fail(`最多接受 ${names.length} 个位置参数。`, 'TypeError');
    const result = { ...defaults };
    args.forEach((v, i) => { result[names[i]] = v; });
    for (const [key, value] of Object.entries(kwargs)) {
      if (!names.includes(key)) this.fail(`当前教学子集不支持参数 ${key}。`, 'TypeError');
      if (names.indexOf(key) < args.length) this.fail(`参数 ${key} 被重复传入。`, 'TypeError');
      result[key] = value;
    }
    return result;
  }
  require(value, name) { if (value === undefined) this.fail(`缺少参数 ${name}。`, 'TypeError'); return value; }
  bcmPin(value, boardMode = false) {
    if (typeof value === 'string') {
      const match = value.match(/^(GPIO|BCM|BOARD)?(\d+)$/i);
      if (!match) this.fail('引脚应为 BCM 编号，或 GPIO17 / BOARD11 这样的名称。', 'ValueError');
      boardMode = match[1]?.toUpperCase() === 'BOARD'; value = Number(match[2]);
    }
    const n = this.integer(this.require(value, 'pin'), '引脚');
    if (boardMode) {
      if (!physicalToBcm.has(n)) this.fail(`物理针脚 ${n} 不是可编程 GPIO；请检查电源和地线编号。`, 'ValueError');
      return physicalToBcm.get(n);
    }
    if (n < 0 || n > 27) this.fail(`BCM GPIO${n} 不在树莓派 4B 的 40 针接口上。`, 'ValueError');
    return n;
  }
  configure(pin, mode, pull = 'none') {
    this.pinConfig.set(pin, { mode, pull }); this.callbacks.configurePin?.(pin, mode, pull);
  }
  output(pin, value) { this.pinValues.set(pin, value); this.callbacks.setPin?.(pin, value); }
  input(pin) {
    if (this.callbacks.readPin) return Number(Boolean(this.callbacks.readPin(pin)));
    const config = this.pinConfig.get(pin);
    return config?.mode === 'out' ? Number((this.pinValues.get(pin) || 0) > 0.5) : config?.pull === 'up' ? 1 : 0;
  }
  start(source) {
    this.stop('restarted');
    this.lastError = this.error = null;
    let ast;
    try { ast = parse(source); }
    catch (error) { this.lastError = this.error = error; throw error; }
    this.env = new Map(); this.pinConfig.clear(); this.pinValues.clear();
    this.readonlyLists = new WeakSet();
    this.time = 0; this.line = 1; this.stepCount = 0; this.wait = null;
    this.paused = false; this.gpioMode = null; this.modules = this.makeModules();
    this.makeBuiltins(); this.generator = this.executeBlock(ast);
    this.running = true;
    return this;
  }
  stop(reason = 'stopped') {
    const wasRunning = this.running;
    this.running = false; this.paused = false; this.wait = null; this.generator = null;
    if (wasRunning) this.callbacks.onStop?.(reason);
  }
  tick(dtSeconds = 0) {
    if (!this.running || this.paused) return;
    this.time += Math.max(0, Math.min(60, Number(dtSeconds) || 0));
    try {
      const wallStarted = wallClockNow();
      if (this.wait) {
        if (this.wait.kind === 'sleep' && this.time < this.wait.until) return;
        if (this.wait.kind === 'input' && this.input(this.wait.pin) !== this.wait.level && (this.wait.until === null || this.time < this.wait.until)) return;
        this.wait = null;
      }
      for (let steps = 0; steps < this.maxStepsPerTick; steps++) {
        // One native GPIO read may solve the circuit and a log callback may do
        // UI work. Bound elapsed wall time as well as Python instruction count.
        // Always allow one cooperative step so a very small budget progresses.
        if (steps > 0 && wallClockNow() - wallStarted >= this.maxMillisPerTick) return;
        const next = this.generator.next(); this.stepCount++;
        if (next.done) { this.running = false; this.generator = null; this.callbacks.onStop?.('completed'); return; }
        const event = next.value;
        if (event.kind === 'line') { this.line = event.line; this.callbacks.onLine?.(event.line); }
        else if (event.kind === 'sleep') {
          this.wait = { kind: 'sleep', until: this.time + Math.max(0.000001, event.seconds) }; return;
        } else if (event.kind === 'input') {
          if (this.input(event.pin) === event.level) continue;
          this.wait = { ...event, until: event.timeout === null ? null : this.time + event.timeout }; return;
        }
      }
      // Deliberately yield to the browser at the step budget; Run/Stop stays responsive.
    } catch (error) {
      const err = error instanceof PythonError ? error : new PythonError(error.message || String(error), this.line);
      this.lastError = this.error = err; this.running = false; this.wait = null;
      this.callbacks.log?.(err.toString()); this.callbacks.onStop?.('error');
    }
  }
  *executeBlock(nodes) {
    for (const node of nodes) {
      yield { kind: 'line', line: node.line };
      const signal = yield* this.execute(node);
      if (signal) return signal;
    }
    return null;
  }
  *execute(node) {
    if (node.type === 'expr') { yield* this.evaluate(node.value); }
    else if (node.type === 'assign') {
      let value = yield* this.evaluate(node.value);
      if (node.op !== '=') value = this.binary(node.op[0], yield* this.evaluate(node.target), value);
      if (node.target.type === 'name') this.env.set(node.target.name, value);
      else if (node.target.type === 'attr') this.setAttr(yield* this.evaluate(node.target.object), node.target.name, value);
      else {
        const list = yield* this.evaluate(node.target.object); let index = this.integer(yield* this.evaluate(node.target.index), '索引');
        if (!Array.isArray(list)) this.fail('只有列表支持索引赋值。', 'TypeError');
        this.checkMutableList(list);
        if (index < 0) index += list.length;
        if (index < 0 || index >= list.length) this.fail('列表索引超出范围。', 'IndexError');
        list[index] = value;
      }
    } else if (node.type === 'if') {
      let matched = false;
      for (const branch of node.branches) {
        yield { kind: 'line', line: branch.line };
        if (truth(yield* this.evaluate(branch.condition))) { matched = true; return yield* this.executeBlock(branch.body); }
      }
      if (!matched) return yield* this.executeBlock(node.otherwise);
    } else if (node.type === 'while') {
      while (true) {
        yield { kind: 'line', line: node.line };
        if (!truth(yield* this.evaluate(node.condition))) break;
        const signal = yield* this.executeBlock(node.body);
        if (signal === 'break') break;
      }
    } else if (node.type === 'for') {
      const iterable = yield* this.evaluate(node.iterable);
      for (const value of this.iterate(iterable)) {
        yield { kind: 'line', line: node.line };
        this.env.set(node.name, value);
        const signal = yield* this.executeBlock(node.body);
        if (signal === 'break') break;
      }
    } else if (node.type === 'import' || node.type === 'from') {
      const module = own(this.modules, node.module) ? this.modules[node.module] : null;
      if (!module) this.fail(`当前模拟器不提供 ${node.module} 模块。支持 gpiozero、RPi.GPIO、time、math、pi_lab、smbus2、machine。`, 'ImportError');
      if (node.type === 'from') for (const item of node.names) this.env.set(item.alias, this.getAttr(module, item.name));
      else if (node.module === 'RPi.GPIO' && node.alias === 'RPi') this.env.set('RPi', moduleObject('RPi', { GPIO: module }));
      else this.env.set(node.alias, module);
    } else if (node.type === 'break' || node.type === 'continue') return node.type;
    return null;
  }
  *evaluate(node) {
    if (node.type === 'literal') return node.value;
    if (node.type === 'name') {
      if (!this.env.has(node.name)) this.fail(`名称 ${node.name} 尚未定义。`, 'NameError');
      return this.env.get(node.name);
    }
    if (node.type === 'list') { const list = []; for (const item of node.items) list.push(yield* this.evaluate(item)); return list; }
    if (node.type === 'attr') return this.getAttr(yield* this.evaluate(node.object), node.name);
    if (node.type === 'index') {
      const object = yield* this.evaluate(node.object); let index = this.integer(yield* this.evaluate(node.index), '索引');
      if (!Array.isArray(object) && typeof object !== 'string') this.fail('只有列表和字符串支持索引。', 'TypeError');
      if (index < 0) index += object.length;
      if (index < 0 || index >= object.length) this.fail('索引超出范围。', 'IndexError');
      return object[index];
    }
    if (node.type === 'unary') {
      const value = yield* this.evaluate(node.value);
      if (node.op === 'not') return !truth(value);
      const number = this.number(value);
      if (node.op === '~') return ~this.integer(number);
      return node.op === '-' ? -number : number;
    }
    if (node.type === 'binary') {
      const left = yield* this.evaluate(node.left);
      if (node.op === 'and') return truth(left) ? yield* this.evaluate(node.right) : left;
      if (node.op === 'or') return truth(left) ? left : yield* this.evaluate(node.right);
      return this.binary(node.op, left, yield* this.evaluate(node.right));
    }
    if (node.type === 'compare') {
      let left = yield* this.evaluate(node.values[0]);
      for (let i = 0; i < node.ops.length; i++) {
        const right = yield* this.evaluate(node.values[i + 1]);
        if (!this.compare(node.ops[i], left, right)) return false;
        left = right;
      }
      return true;
    }
    if (node.type === 'call') {
      const callable = yield* this.evaluate(node.object);
      if (callable?.tag !== 'native') this.fail('此对象不能调用。', 'TypeError');
      const args = [], kwargs = Object.create(null);
      for (const item of node.args) args.push(yield* this.evaluate(item));
      for (const item of node.kwargs) kwargs[item.name] = yield* this.evaluate(item.value);
      const result = callable.call(args, kwargs);
      if (result?.tag === 'suspend') { yield result; return null; }
      return result === undefined ? null : result;
    }
    this.fail(`不支持表达式 ${node.type}。`);
  }
  *iterate(value) {
    if (value?.tag === 'range') {
      for (let i = 0; i < value.length; i++) yield value.start + i * value.step;
    } else if (Array.isArray(value) || typeof value === 'string') yield* value;
    else this.fail('for 需要 range、列表或字符串。', 'TypeError');
  }
  compare(op, a, b) {
    const equal = (x, y) => Array.isArray(x) && Array.isArray(y) ? x.length === y.length && x.every((v, i) => equal(v, y[i])) : ((typeof x === 'number' || typeof x === 'boolean') && (typeof y === 'number' || typeof y === 'boolean')) ? Number(x) === Number(y) : x === y;
    if (op === '==') return equal(a, b);
    if (op === '!=') return !equal(a, b);
    if (op === 'in' || op === 'not in') {
      let found;
      if (typeof b === 'string' && typeof a === 'string') found = b.includes(a);
      else if (Array.isArray(b)) found = b.some(item => equal(item, a));
      else if (b?.tag === 'range') found = typeof a === 'number' && Number.isInteger((a - b.start) / b.step) && (a - b.start) / b.step >= 0 && (a - b.start) / b.step < b.length;
      else this.fail('in 的右侧需要列表、字符串或 range。', 'TypeError');
      return op === 'in' ? found : !found;
    }
    if (!(typeof a === 'string' && typeof b === 'string')) { a = this.number(a); b = this.number(b); }
    return op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b;
  }
  binary(op, a, b) {
    if (op === '+' && typeof a === 'string' && typeof b === 'string') {
      if (a.length + b.length > 100000) this.fail('字符串长度超出教学环境上限。');
      return a + b;
    }
    if (op === '+' && Array.isArray(a) && Array.isArray(b)) { if (a.length + b.length > 10000) this.fail('列表长度超出上限。'); return a.concat(b); }
    if (op === '*' && (typeof a === 'string' || typeof b === 'string')) {
      const text = typeof a === 'string' ? a : b; const n = this.integer(typeof a === 'string' ? b : a);
      if (text.length * n > 100000) this.fail('字符串长度超出教学环境上限。');
      return text.repeat(Math.max(0, n));
    }
    a = this.number(a); b = this.number(b);
    if (['/', '//', '%'].includes(op) && b === 0) this.fail('不能除以零。', 'ZeroDivisionError');
    let result;
    if (op === '+') result = a + b; else if (op === '-') result = a - b; else if (op === '*') result = a * b;
    else if (op === '/') result = a / b; else if (op === '//') result = Math.floor(a / b);
    else if (op === '%') result = ((a % b) + b) % b; else if (op === '**') result = a ** b;
    else {
      this.integer(a); this.integer(b);
      if (a < -2147483648 || a > 2147483647 || b < -2147483648 || b > 2147483647) this.fail('教学环境的位运算限于 32 位整数。', 'ValueError');
      if ((op === '<<' || op === '>>') && (b < 0 || b > 31)) this.fail('移位数应在 0 到 31 之间。', 'ValueError');
      if (op === '&') result = a & b; else if (op === '|') result = a | b; else if (op === '^') result = a ^ b; else if (op === '<<') result = a << b; else if (op === '>>') result = a >> b;
      else this.fail(`不支持运算符 ${op}。`);
    }
    if (!Number.isFinite(result)) this.fail('计算结果超出有限数值范围。', 'OverflowError');
    return result;
  }
  getAttr(object, name) {
    if (object?.tag === 'module' || object?.tag === 'bus' || object?.tag === 'pwm' || object?.tag === 'native' || object?.tag === 'pin' || object?.tag === 'adc') {
      if (object.members && own(object.members, name)) return object.members[name];
    } else if (object?.tag === 'device') {
      if (name === 'closed') return !!object.closed;
      if (object.closed && name !== 'close') this.fail(`${object.kind} 已关闭。`);
      if (name === 'value') return ['Button','DigitalInputDevice'].includes(object.kind) ? Number(this.isPressed(object)) : object.value;
      if (name === 'is_pressed' && object.kind === 'Button') return this.isPressed(object);
      if (name === 'is_active') return ['Button','DigitalInputDevice'].includes(object.kind) ? this.isPressed(object) : Boolean(object.value);
      if (own(object.methods, name)) return object.methods[name];
    } else if (object?.tag === 'motor') {
      if (name === 'closed') return object.closed;
      if (name === 'value' || name === 'is_active') { this.checkOpen(object); return name === 'value' ? object.value : object.value !== 0; }
      if (own(object.methods, name)) return object.methods[name];
    } else if (object?.tag === 'robot') {
      if (name === 'closed') return object.closed;
      if (name === 'left_motor') return object.left;
      if (name === 'right_motor') return object.right;
      if (name === 'value' || name === 'is_active') {
        this.checkOpen(object); this.checkOpen(object.left); this.checkOpen(object.right);
        return name === 'value' ? [object.left.value, object.right.value] : object.left.value !== 0 || object.right.value !== 0;
      }
      if (own(object.methods, name)) return object.methods[name];
    } else if (object?.tag === 'distance') {
      if (name === 'closed') return object.closed;
      if (name === 'max_distance') return object.maxDistance;
      if (name === 'threshold_distance') return object.threshold;
      if (['distance', 'value', 'in_range', 'is_active'].includes(name)) {
        const distance = this.distanceReading(object);
        return name === 'distance' ? distance : name === 'value' ? distance / object.maxDistance : name === 'in_range' ? distance <= object.threshold : distance > object.threshold;
      }
      if (own(object.methods, name)) return object.methods[name];
    } else if (object?.tag === 'camera') {
      if (name === 'width') return CAMERA_VIEW.width;
      if (name === 'height') return CAMERA_VIEW.height;
      if (own(object.methods, name)) return object.methods[name];
    } else if (object?.tag === 'glasses') {
      if (own(object.methods, name)) return object.methods[name];
    } else if (object?.tag === 'navigation') {
      if (own(object.methods, name)) return object.methods[name];
      return this.navigationAttribute(name);
    } else if (object?.tag === 'arena') {
      if (own(object.methods, name)) return object.methods[name];
      return this.arenaAttribute(name);
    } else if (Array.isArray(object)) {
      if (name === 'append') return native('append', (args, kwargs) => {
        const { value } = this.args(args, kwargs, ['value']); this.require(value, 'value'); this.checkMutableList(object);
        if (object.length >= 10000) this.fail('列表长度超出上限。'); object.push(value);
      });
      if (name === 'pop') return native('pop', (args, kwargs) => {
        const p = this.args(args, kwargs, ['index'], { index: -1 }); this.checkMutableList(object);
        let index = this.integer(p.index, '索引'); if (index < 0) index += object.length;
        if (index < 0 || index >= object.length) this.fail('pop 的列表索引超出范围。', 'IndexError');
        return object.splice(index, 1)[0];
      });
      if (name === 'reverse') return native('reverse', (args, kwargs) => { this.args(args, kwargs, []); this.checkMutableList(object); object.reverse(); });
    }
    this.fail(`当前教学子集不提供属性 ${name}。`, 'AttributeError');
  }
  setAttr(object, name, value) {
    if (object?.tag === 'device' && name === 'value' && !['Button','DigitalInputDevice'].includes(object.kind)) { this.setDeviceValue(object, value); return; }
    if (object?.tag === 'motor' && name === 'value') { this.setMotorValue(object, value); return; }
    if (object?.tag === 'robot' && name === 'value') { this.setRobotValue(object, value); return; }
    if (name.startsWith('when_')) this.fail('当前版本使用循环读取按钮，暂不支持事件回调。', 'AttributeError');
    this.fail(`属性 ${name} 不可赋值；输出设备支持 value。`, 'AttributeError');
  }
  isPressed(device) { return this.input(device.pin) === device.activeState; }
  checkMutableList(list) { if (this.readonlyLists.has(list)) this.fail('arena.grid 是只读场景数据；请另建列表保存算法状态。', 'TypeError'); }
  checkOpen(device) { if (device.closed) this.fail(`${device.kind || device.tag} 已关闭。`); }
  setDeviceValue(device, value) {
    this.checkOpen(device);
    value = this.number(value, 'value');
    if (device.kind === 'Servo') {
      if (value < -1 || value > 1) this.fail('Servo.value 必须在 -1 到 1 之间。', 'ValueError');
      device.value = value; this.output(device.pin, (value + 1) / 2);
    } else {
      if (value < 0 || value > 1 || (device.kind !== 'PWMLED' && value !== 0 && value !== 1)) this.fail(device.kind === 'PWMLED' ? 'PWMLED.value 必须在 0 到 1 之间。' : '数字输出的 value 必须为 0 或 1。', 'ValueError');
      device.value = value; this.output(device.pin, device.activeHigh ? value : 1 - value);
    }
  }
  motorValue(motor, value) {
    this.checkOpen(motor);
    const n = this.number(value, 'Motor.value');
    if (n < -1 || n > 1 || (!motor.pwm && ![-1, 0, 1].includes(n))) this.fail(motor.pwm ? 'Motor.value 必须在 -1 到 1 之间。' : 'pwm=False 时 Motor.value 只能为 -1、0 或 1。', 'ValueError');
    return n;
  }
  setMotorValue(motor, value) {
    const n = this.motorValue(motor, value);
    // Break the opposing direction before making the new one. The optional
    // enable line remains a digital HIGH during ordinary forward/stop calls.
    if (n > 0) { this.output(motor.backwardPin, 0); this.output(motor.forwardPin, n); }
    else { this.output(motor.forwardPin, 0); this.output(motor.backwardPin, -n || 0); }
    motor.value = n;
  }
  closeMotor(motor) {
    if (motor.closed) return;
    this.setMotorValue(motor, 0);
    if (motor.enablePin !== null) this.output(motor.enablePin, 0);
    for (const pin of motor.pins) { this.configure(pin, 'in', 'none'); this.pinValues.delete(pin); }
    motor.closed = true;
  }
  createMotor(args, kwargs) {
    const p = this.args(args, kwargs, ['forward', 'backward', 'enable', 'pwm'], { enable: null, pwm: true });
    const forwardPin = this.bcmPin(this.require(p.forward, 'forward')), backwardPin = this.bcmPin(this.require(p.backward, 'backward'));
    const enablePin = p.enable === null ? null : this.bcmPin(p.enable);
    if (typeof p.pwm !== 'boolean') this.fail('pwm 应为 True 或 False。', 'TypeError');
    const pins = [forwardPin, backwardPin, ...(enablePin === null ? [] : [enablePin])];
    if (new Set(pins).size !== pins.length) this.fail('Motor 的方向与使能引脚必须互不相同。', 'ValueError');
    const motor = { tag: 'motor', kind: 'Motor', forwardPin, backwardPin, enablePin, pins, pwm: p.pwm, value: 0, closed: false, methods: Object.create(null) };
    for (const pin of pins) { this.configure(pin, 'out', 'none'); this.output(pin, pin === enablePin ? 1 : 0); }
    for (const [name, sign] of [['forward', 1], ['backward', -1]]) motor.methods[name] = native(`Motor.${name}`, (a, k) => {
      const p = this.args(a, k, ['speed'], { speed: 1 }); const speed = this.number(p.speed, 'speed');
      if (speed < 0 || speed > 1) this.fail('speed 必须在 0 到 1 之间。', 'ValueError');
      this.setMotorValue(motor, sign * speed);
    });
    motor.methods.stop = native('Motor.stop', (a, k) => { this.args(a, k, []); this.setMotorValue(motor, 0); });
    motor.methods.reverse = native('Motor.reverse', (a, k) => { this.args(a, k, []); this.setMotorValue(motor, -motor.value); });
    motor.methods.close = native('Motor.close', (a, k) => { this.args(a, k, []); this.closeMotor(motor); });
    return motor;
  }
  setRobotValue(robot, value) {
    this.checkOpen(robot);
    if (!Array.isArray(value) || value.length !== 2) this.fail('Robot.value 需要 [左轮速度, 右轮速度] 两个数值。', 'TypeError');
    // Validate both sides before touching either output.
    const left = this.motorValue(robot.left, value[0]), right = this.motorValue(robot.right, value[1]);
    this.setMotorValue(robot.left, left); this.setMotorValue(robot.right, right);
  }
  createRobot(args, kwargs) {
    const p = this.args(args, kwargs, ['left', 'right']);
    if (p.left?.tag !== 'motor' || p.right?.tag !== 'motor') this.fail('本教学 Robot 需要 left=Motor(...)、right=Motor(...)。', 'TypeError');
    this.checkOpen(p.left); this.checkOpen(p.right);
    if (p.left === p.right || p.left.pins.some(pin => p.right.pins.includes(pin))) this.fail('Robot 左右电机必须使用不同的 GPIO。', 'ValueError');
    const robot = { tag: 'robot', kind: 'Robot', left: p.left, right: p.right, closed: false, methods: Object.create(null) };
    for (const [name, signs] of [['forward', [1, 1]], ['backward', [-1, -1]], ['left', [-1, 1]], ['right', [1, -1]]]) {
      robot.methods[name] = native(`Robot.${name}`, (a, k) => {
        const p = this.args(a, k, ['speed'], { speed: 1 }); const speed = this.number(p.speed, 'speed');
        if (speed < 0 || speed > 1) this.fail('speed 必须在 0 到 1 之间。', 'ValueError');
        this.setRobotValue(robot, signs.map(sign => sign * speed));
      });
    }
    robot.methods.stop = native('Robot.stop', (a, k) => { this.args(a, k, []); this.setRobotValue(robot, [0, 0]); });
    robot.methods.close = native('Robot.close', (a, k) => {
      this.args(a, k, []); if (robot.closed) return;
      this.closeMotor(robot.left); this.closeMotor(robot.right); robot.closed = true;
    });
    return robot;
  }
  distanceReading(sensor) {
    this.checkOpen(sensor);
    if (typeof this.callbacks.readDistance !== 'function') this.fail('当前场景没有测距模型；请检查超声波元件与接线。', 'OSError');
    let distance;
    try { distance = this.callbacks.readDistance(sensor.trigger, sensor.echo); }
    catch (error) { this.fail(error?.message || '测距失败，请检查供电、共地、TRIG 和 ECHO 分压接线。', 'OSError'); }
    if (typeof distance !== 'number' || !Number.isFinite(distance) || distance < 0) this.fail('测距模型没有返回有效的米制距离。', 'OSError');
    return Math.min(distance, sensor.maxDistance);
  }
  createDistanceSensor(args, kwargs) {
    const p = this.args(args, kwargs, ['echo', 'trigger', 'max_distance', 'threshold_distance'], { max_distance: 1, threshold_distance: 0.3 });
    const echo = this.bcmPin(this.require(p.echo, 'echo')), trigger = this.bcmPin(this.require(p.trigger, 'trigger'));
    const maxDistance = this.number(p.max_distance, 'max_distance'), threshold = this.number(p.threshold_distance, 'threshold_distance');
    if (echo === trigger) this.fail('echo 和 trigger 需要不同 GPIO。', 'ValueError');
    if (maxDistance <= 0 || threshold <= 0 || threshold >= maxDistance) this.fail('max_distance 必须为正，threshold_distance 必须在 0 与 max_distance 之间。', 'ValueError');
    const sensor = { tag: 'distance', kind: 'DistanceSensor', echo, trigger, maxDistance, threshold, closed: false, methods: Object.create(null) };
    this.configure(echo, 'in', 'down'); this.configure(trigger, 'out', 'none'); this.output(trigger, 0);
    sensor.methods.close = native('DistanceSensor.close', (a, k) => {
      this.args(a, k, []); if (sensor.closed) return;
      this.output(trigger, 0); this.configure(trigger, 'in', 'none'); this.configure(echo, 'in', 'none'); this.pinValues.delete(trigger); sensor.closed = true;
    });
    return sensor;
  }
  navigationState() {
    if(typeof this.callbacks.getNavigationMission!=='function')this.fail('当前没有编码器导航实验。');
    try { return this.callbacks.getNavigationMission(); }
    catch(error) { this.fail(error.message||'导航任务读取失败。','OSError'); }
  }
  navigationAttribute(name) {
    const fields=['grid','rows','cols','goal_row','goal_col','start_x','start_y','start_heading','cell_size','wheel_base','sensor_offset','cm_per_tick','max_speed','use_imu'];
    if(!fields.includes(name))this.fail(`navigation 不提供 ${name}；定位请使用编码器反馈。`,'AttributeError');
    const state=this.navigationState();
    if(name==='grid') {
      const {rows,cols}=this.arenaDimensions(state);
      if(!Array.isArray(state.grid)||state.grid.length!==rows||state.grid.some(row=>!Array.isArray(row)||row.length!==cols||row.some(v=>v!==0&&v!==1)))this.fail('导航任务地图无效。');
      return state.grid.map(row=>[...row]);
    }
    if(name==='use_imu') {if(typeof state[name]!=='boolean')this.fail('IMU 开关无效。');return state[name];}
    const value=state[name];
    if(typeof value!=='number'||!Number.isFinite(value))this.fail(`导航参数 ${name} 无效。`);
    return value;
  }
  createNavigation() {
    const methods=Object.create(null);
    const call=(key,...args)=>{
      if(typeof this.callbacks[key]!=='function')this.fail('当前场景未提供导航传感器或显示接口。','OSError');
      try{return this.callbacks[key](...args);}catch(error){this.fail(error.message||'导航传感器错误。','OSError');}
    };
    methods.read=native('navigation.read',(a,k)=>{
      this.args(a,k,[]);const mission=this.navigationState();
      if(mission.use_imu)for(const pin of [2,3])if(this.pinConfig.get(pin)?.mode==='out')this.fail(`IMU I²C GPIO${pin} 不能配置为通用输出。`,'OSError');
      for(const pin of [5,6,16,26]) {
        if(this.pinConfig.get(pin)?.mode==='out')this.fail(`编码器 GPIO${pin} 不能配置为输出。`,'OSError');
        if(!this.pinConfig.has(pin))this.configure(pin,'in','none');
      }
      const sample=call('readNavigationSensors');
      if(!Array.isArray(sample)||sample.length!==4||sample.some(v=>typeof v!=='number'||!Number.isFinite(v))||sample[0]<0||!sample.slice(1,3).every(Number.isSafeInteger))this.fail('传感器帧无效，导航停止。','OSError');
      return [...sample];
    });
    methods.pose=native('navigation.pose',(a,k)=>{
      const names=['x','y','heading','left_speed','right_speed'],p=this.args(a,k,names);
      call('navigationPose',...names.map(name=>this.number(this.require(p[name],name),name)));
    });
    methods.path=native('navigation.path',(a,k)=>{
      const p=this.args(a,k,['path']),path=this.require(p.path,'path'),state=this.navigationState();
      const {rows,cols}=this.arenaDimensions(state);
      if(!Array.isArray(path)||path.length>rows*cols||path.some(p=>!Array.isArray(p)||p.length!==2||!Number.isInteger(p[0])||!Number.isInteger(p[1])||p[0]<0||p[0]>=rows||p[1]<0||p[1]>=cols))this.fail('导航路径需要地图内的 [行, 列] 列表。','ValueError');
      call('navigationPath',path.map(p=>[...p]));
    });
    methods.status=native('navigation.status',(a,k)=>{
      const p=this.args(a,k,['text']);
      if(typeof p.text!=='string'||p.text.length>1000)this.fail('导航状态需要不超过 1000 字的文字。','ValueError');
      call('navigationStatus',p.text);
    });
    return {tag:'navigation',methods};
  }
  arenaState() {
    if (typeof this.callbacks.getArena !== 'function') this.fail('pi_lab.arena 需要已加载的小车场景；当前没有场景。');
    let state;
    try { state = this.callbacks.getArena(); }
    catch (error) { this.fail(error?.message || '无法读取当前小车场景。'); }
    if (!state || typeof state !== 'object' || Array.isArray(state)) this.fail('当前没有有效的小车场景。');
    return state;
  }
  arenaDimensions(state) {
    const rows = state.rows, cols = state.cols;
    if (!Number.isSafeInteger(rows) || !Number.isSafeInteger(cols) || rows < 1 || cols < 1 || rows * cols > 10000) this.fail('场景网格尺寸无效或超过 10000 格的教学范围。');
    return { rows, cols };
  }
  arenaAttribute(name) {
    if (!['grid', 'rows', 'cols', 'goal_row', 'goal_col', 'x', 'y', 'heading', 'row', 'col', 'cell_size'].includes(name)) this.fail(`pi_lab.arena 不提供属性 ${name}。`, 'AttributeError');
    const state = this.arenaState();
    if (name === 'grid') {
      const { rows, cols } = this.arenaDimensions(state);
      if (!Array.isArray(state.grid) || state.grid.length !== rows) this.fail('场景没有有效的二维 0/1 网格。');
      const grid = state.grid.map(row => {
        if (!Array.isArray(row) || row.length !== cols || row.some(cell => cell !== 0 && cell !== 1)) this.fail('场景网格必须是等宽的二维 0/1 列表。');
        const copy = row.slice(); this.readonlyLists.add(copy); return Object.freeze(copy);
      });
      this.readonlyLists.add(grid); return Object.freeze(grid);
    }
    const value = own(state, name) ? state[name] : undefined;
    if (typeof value !== 'number' || !Number.isFinite(value)) this.fail(`场景没有有效的 ${name} 数值。`);
    if (['rows', 'cols', 'goal_row', 'goal_col', 'row', 'col'].includes(name)) {
      const { rows, cols } = this.arenaDimensions(state);
      if (name === 'rows' || name === 'cols') return name === 'rows' ? rows : cols;
      if (!Number.isSafeInteger(value) || value < 0 || value >= (name.endsWith('row') || name === 'row' ? rows : cols)) this.fail(`场景 ${name} 超出网格范围。`);
    }
    if (name === 'cell_size' && value <= 0) this.fail('场景 cell_size 必须大于 0 厘米。');
    return value;
  }
  createArena() {
    const methods = Object.create(null);
    methods.show_path = native('arena.show_path', (a, k) => {
      const p = this.args(a, k, ['path']); const path = this.require(p.path, 'path');
      const { rows, cols } = this.arenaDimensions(this.arenaState());
      if (!Array.isArray(path) || path.length > 10000) this.fail('show_path 需要不超过 10000 项的 [row, col] 路径列表。', 'TypeError');
      const copy = path.map(cell => {
        if (!Array.isArray(cell) || cell.length !== 2) this.fail('路径中的每个位置需要 [row, col]。', 'TypeError');
        const row = this.integer(cell[0], 'row'), col = this.integer(cell[1], 'col');
        if (row < 0 || row >= rows || col < 0 || col >= cols) this.fail('路径位置超出场景网格。', 'ValueError');
        return [row, col];
      });
      if (typeof this.callbacks.showPath !== 'function') this.fail('当前场景未提供路径显示。');
      this.callbacks.showPath(copy);
    });
    methods.status = native('arena.status', (a, k) => {
      const p = this.args(a, k, ['text']); this.arenaState();
      if (typeof p.text !== 'string') this.fail('status 需要文字字符串。', 'TypeError');
      if (p.text.length > 1000) this.fail('status 文字最多 1000 个字符。', 'ValueError');
      if (typeof this.callbacks.arenaStatus !== 'function') this.fail('当前场景未提供状态显示。');
      this.callbacks.arenaStatus(p.text);
    });
    return { tag: 'arena', name: 'pi_lab.arena', methods };
  }
  cameraFrame() {
    if (typeof this.callbacks.cameraFrame !== 'function') this.fail('pi_lab.camera 需要已加载的小车场景；当前没有场景。');
    let frame;
    try { frame = this.callbacks.cameraFrame(); }
    catch (error) { this.fail(error?.message || '无法读取车载摄像头画面。'); }
    if (!frame || typeof frame !== 'object' || !Number.isSafeInteger(frame.width) || !Number.isSafeInteger(frame.height) || frame.width < 1 || frame.height < 1 || !frame.data || frame.data.length !== frame.width * frame.height * 4) this.fail('摄像头模型没有返回有效的画面。');
    return frame;
  }
  createCamera() {
    const methods = Object.create(null);
    methods.luminance = native('camera.luminance', (a, k) => {
      this.args(a, k, []);
      return frameLuminance(this.cameraFrame());
    });
    methods.average_color = native('camera.average_color', (a, k) => {
      const p = this.args(a, k, ['x1', 'y1', 'x2', 'y2']);
      for (const key of ['x1', 'y1', 'x2', 'y2']) {
        const value = this.number(this.require(p[key], key), key);
        if (value < 0 || value > 1) this.fail('average_color 的区域坐标应在 0 到 1 之间。', 'ValueError');
      }
      if (p.x1 >= p.x2 || p.y1 >= p.y2) this.fail('average_color 的区域需要 x1 < x2 且 y1 < y2。', 'ValueError');
      return frameAverageColor(this.cameraFrame(), p.x1, p.y1, p.x2, p.y2);
    });
    methods.line_center = native('camera.line_center', (a, k) => {
      this.args(a, k, []);
      return frameLineCenter(this.cameraFrame());
    });
    methods.blob_center = native('camera.blob_center', (a, k) => {
      const p = this.args(a, k, ['r', 'g', 'b', 'tolerance'], { tolerance: 60 });
      for (const key of ['r', 'g', 'b', 'tolerance']) {
        const value = this.number(this.require(p[key], key), key);
        if (value < 0 || value > 255) this.fail('blob_center 的颜色与容差应在 0 到 255 之间。', 'ValueError');
      }
      return frameBlobCenter(this.cameraFrame(), p.r, p.g, p.b, p.tolerance);
    });
    methods.qr_text = native('camera.qr_text', (a, k) => {
      this.args(a, k, []);
      if (typeof this.callbacks.cameraQRText !== 'function') this.fail('当前场景没有二维码模型。');
      let text;
      try { text = this.callbacks.cameraQRText(); }
      catch (error) { this.fail(error?.message || '无法读取车载二维码画面。'); }
      if (text === null) return null;
      if (typeof text !== 'string' || !text.length) this.fail('二维码模型返回了无效内容。');
      return text;
    });
    return { tag: 'camera', name: 'pi_lab.camera', methods };
  }
  glassesCall(name, fallback) {
    if (typeof this.callbacks[name] !== 'function') this.fail('pi_lab.glasses 需要已接线的 Sense 摄像头与存储介质；当前实验没有眼镜相机元件。');
    try { return this.callbacks[name](); }
    catch (error) { this.fail(error?.message || '眼镜相机没有准备好。'); }
    return fallback;
  }
  createGlasses() {
    const methods = Object.create(null);
    methods.take_photo = native('glasses.take_photo', (a, k) => {
      this.args(a, k, []);
      const r = this.glassesCall('glassesPhoto');
      if (!r || typeof r.name !== 'string' || !Number.isSafeInteger(r.photos) || r.photos < 1) this.fail('拍照模型没有返回有效结果。');
      return r.name;
    });
    methods.start_recording = native('glasses.start_recording', (a, k) => {
      this.args(a, k, []);
      const r = this.glassesCall('glassesRecordStart');
      if (!r || typeof r.seconds !== 'number') this.fail('录像模型没有返回有效结果。');
      return r.seconds;
    });
    methods.stop_recording = native('glasses.stop_recording', (a, k) => {
      this.args(a, k, []);
      const r = this.glassesCall('glassesRecordStop');
      if (!r || typeof r.seconds !== 'number' || r.seconds < 0) this.fail('录像模型没有返回有效结果。');
      return Math.round(r.seconds * 10) / 10;
    });
    methods.photo_count = native('glasses.photo_count', (a, k) => {
      this.args(a, k, []);
      const s = this.glassesCall('glassesState');
      if (!s || !Number.isSafeInteger(s.photos)) this.fail('眼镜相机状态不可用。');
      return s.photos;
    });
    methods.recording = native('glasses.recording', (a, k) => {
      this.args(a, k, []);
      const s = this.glassesCall('glassesState');
      if (!s || typeof s.recording !== 'boolean') this.fail('眼镜相机状态不可用。');
      return s.recording;
    });
    methods.storage_free_mb = native('glasses.storage_free_mb', (a, k) => {
      this.args(a, k, []);
      const s = this.glassesCall('glassesState');
      if (!s || !Number.isSafeInteger(s.storageFreeMb)) this.fail('眼镜相机状态不可用。');
      return s.storageFreeMb;
    });
    methods.battery_level = native('glasses.battery_level', (a, k) => {
      this.args(a, k, []);
      const s = this.glassesCall('glassesState');
      if (!s || !Number.isSafeInteger(s.batteryLevel)) this.fail('眼镜相机状态不可用。');
      return s.batteryLevel;
    });
    return { tag: 'glasses', name: 'pi_lab.glasses', methods };
  }
  createDevice(kind, args, kwargs) {
    const button = kind === 'Button', digitalInput = kind === 'DigitalInputDevice', input = button || digitalInput, servo = kind === 'Servo';
    const names = button ? ['pin','pull_up','active_state','bounce_time','hold_time','hold_repeat'] : digitalInput ? ['pin','pull_up','active_state','bounce_time'] : servo ? ['pin','initial_value','min_pulse_width','max_pulse_width','frame_width'] : kind === 'PWMLED' ? ['pin','active_high','initial_value','frequency'] : ['pin','active_high','initial_value'];
    const p = this.args(args, kwargs, names, { pull_up: !digitalInput, active_high: true, initial_value: 0 });
    const pin = this.bcmPin(p.pin);
    const object = { tag: 'device', kind, pin, value: 0, activeHigh: Boolean(p.active_high), methods: Object.create(null) };
    const method = (name, call) => { object.methods[name] = native(`${kind}.${name}`, call); };
    const noArgs = (a, k) => this.args(a, k, []);
    if (input) {
      if (digitalInput) {
        if (p.bounce_time !== undefined && p.bounce_time !== null) this.fail('DigitalInputDevice 暂未实现去抖；请省略 bounce_time。','NotImplementedError');
        if (p.active_state !== undefined && p.active_state !== null && typeof p.active_state !== 'boolean') this.fail('active_state 应为 True、False 或 None。','ValueError');
        if (p.pull_up !== null && p.active_state !== undefined && p.active_state !== null) this.fail('使用内部上拉/下拉时 active_state 由 pull_up 决定。','ValueError');
        if (p.active_state === null) p.active_state = undefined;
      }
      if (p.pull_up !== true && p.pull_up !== false && p.pull_up !== null) this.fail('pull_up 应为 True、False 或 None。', 'ValueError');
      if (p.pull_up === null && p.active_state === undefined) this.fail('pull_up=None 时还需明确 active_state。', 'ValueError');
      object.activeState = p.active_state === undefined ? Number(!p.pull_up) : Number(Boolean(p.active_state));
      this.configure(pin, 'in', p.pull_up === null ? 'none' : p.pull_up ? 'up' : 'down');
      for (const [name, pressed] of (button ? [['wait_for_press',true],['wait_for_release',false]] : [['wait_for_active',true],['wait_for_inactive',false]])) method(name, (a, k) => {
        this.checkOpen(object);
        const p = this.args(a, k, ['timeout'], { timeout: null });
        const timeout = p.timeout === null ? null : this.number(p.timeout, 'timeout');
        if (timeout !== null && timeout < 0) this.fail('timeout 不能小于 0。', 'ValueError');
        return suspend('input', { pin, level: pressed ? object.activeState : 1 - object.activeState, timeout });
      });
    } else {
      this.configure(pin, 'out', 'none'); this.setDeviceValue(object, p.initial_value);
      if (servo) {
        for (const [name, value] of [['min',-1],['mid',0],['max',1]]) method(name, (a, k) => { noArgs(a,k); this.setDeviceValue(object,value); });
      } else {
        method('on', (a,k) => { noArgs(a,k); this.setDeviceValue(object,1); });
        method('off', (a,k) => { noArgs(a,k); this.setDeviceValue(object,0); });
        method('toggle', (a,k) => { noArgs(a,k); this.setDeviceValue(object,object.value ? 0 : 1); });
      }
    }
    if (kind === 'DigitalOutputDevice') method('close', (a, k) => {
      noArgs(a, k); if (object.closed) return;
      this.setDeviceValue(object, 0); this.configure(pin, 'in', 'none'); this.pinValues.delete(pin); object.closed = true;
    });
    if (digitalInput) method('close', (a, k) => {
      noArgs(a, k); if (object.closed) return;
      this.configure(pin, 'in', 'none'); this.pinValues.delete(pin); object.closed = true;
    });
    return object;
  }
  makeBuiltins() {
    const put = (name, call) => this.env.set(name, native(name, call));
    put('print', (args, kwargs) => {
      for (const key of Object.keys(kwargs)) if (!['sep','end'].includes(key)) this.fail(`print 暂不支持 ${key} 参数。`, 'TypeError');
      const sep = kwargs.sep ?? ' '; const end = kwargs.end ?? '\n';
      if (typeof sep !== 'string' || typeof end !== 'string') this.fail('sep 和 end 需要字符串。', 'TypeError');
      const message = args.map(value => pyString(value)).join(sep) + end;
      this.callbacks.log?.(message.endsWith('\n') ? message.slice(0,-1) : message);
    });
    put('range', (args, kwargs) => {
      if (Object.keys(kwargs).length || args.length < 1 || args.length > 3) this.fail('range 接受 1 到 3 个位置参数。', 'TypeError');
      const values = args.map(v => this.integer(v, 'range 参数'));
      const start = values.length === 1 ? 0 : values[0], stop = values.length === 1 ? values[0] : values[1], step = values[2] ?? 1;
      if (!step) this.fail('range 的步长不能为 0。', 'ValueError');
      return { tag: 'range', start, stop, step, length: Math.max(0, Math.ceil((stop - start) / step)) };
    });
    put('str', (a,k) => { const p = this.args(a,k,['object'],{ object: '' }); return pyString(p.object); });
    put('bool', (a,k) => { const p = this.args(a,k,['object'],{ object:false }); return truth(p.object); });
    put('int', (a,k) => { const p=this.args(a,k,['value','base'],{value:0,base:10}); const value = typeof p.value === 'string' ? parseInt(p.value, this.integer(p.base)) : Math.trunc(this.number(p.value)); if (!Number.isSafeInteger(value)) this.fail('int 无法转换该值。','ValueError'); return value; });
    put('float', (a,k) => { const p=this.args(a,k,['value'],{value:0}); const v=Number(p.value); if (!Number.isFinite(v)) this.fail('float 无法转换该值。','ValueError'); return v; });
    put('len', (a,k) => { const p=this.args(a,k,['object']); const v=this.require(p.object,'object'); if (Array.isArray(v)||typeof v==='string'||v?.tag==='range') return v.length; this.fail('len 需要列表、字符串或 range。','TypeError'); });
    put('hex', (a,k) => { const p=this.args(a,k,['number']); const n=this.integer(this.require(p.number,'number')); return (n<0?'-0x':'0x')+Math.abs(n).toString(16); });
    put('abs', (a,k) => { const p=this.args(a,k,['number']); return Math.abs(this.number(this.require(p.number,'number'))); });
    put('round', (a,k) => { const p=this.args(a,k,['number','ndigits'],{ndigits:0}); const n=this.number(this.require(p.number,'number')), digits=this.integer(p.ndigits); if (digits<-12||digits>12) this.fail('round 的 ndigits 支持 -12 到 12。','ValueError'); const scale=10**digits; const scaled=n*scale; const floor=Math.floor(scaled); const rounded=scaled-floor===0.5?(floor%2===0?floor:floor+1):Math.round(scaled); return rounded/scale; });
    for (const name of ['min','max']) put(name,(args,kwargs)=>{ if(Object.keys(kwargs).length||!args.length)this.fail(`${name} 需要数值参数。`,'TypeError'); const values=args.length===1&&Array.isArray(args[0])?args[0]:args;if(!values.length)this.fail('空列表没有最小或最大值。','ValueError');return Math[name](...values.map(v=>this.number(v))); });
  }
  makeModules() {
    const sleep = native('sleep',(a,k)=>{ const p=this.args(a,k,['seconds']); const seconds=this.number(this.require(p.seconds,'seconds'),'sleep 秒数');if(seconds<0)this.fail('sleep 时间不能小于 0。','ValueError');return suspend('sleep',{seconds}); });
    const time = moduleObject('time',{ sleep, time:native('time', (a,k)=>{this.args(a,k,[]); return this.time;}), monotonic:native('monotonic',(a,k)=>{this.args(a,k,[]);return this.time;}) });
    const mathMembers = Object.assign(Object.create(null), { pi: Math.PI, tau: 2 * Math.PI, e: Math.E });
    for (const [name, names, calculate] of [
      ['sin', ['x'], Math.sin], ['cos', ['x'], Math.cos], ['tan', ['x'], Math.tan],
      ['atan2', ['y', 'x'], Math.atan2], ['sqrt', ['x'], Math.sqrt], ['hypot', ['x', 'y'], Math.hypot],
      ['floor', ['x'], Math.floor], ['ceil', ['x'], Math.ceil],
      ['radians', ['x'], x => x * Math.PI / 180], ['degrees', ['x'], x => x * 180 / Math.PI],
    ]) mathMembers[name] = native(`math.${name}`, (a, k) => {
      const p = this.args(a, k, names);
      const value = calculate(...names.map(key => this.number(this.require(p[key], key), key)));
      if (!Number.isFinite(value)) this.fail(`math.${name} 的参数超出定义域或数值范围。`, Number.isNaN(value) ? 'ValueError' : 'OverflowError');
      return value;
    });
    const arena = this.createArena();
    const camera = this.createCamera();
    const glasses = this.createGlasses();
    const zero = Object.create(null);
    for (const kind of ['LED','PWMLED','Button','Buzzer','Servo','DigitalOutputDevice','DigitalInputDevice']) zero[kind]=native(kind,(a,k)=>this.createDevice(kind,a,k));
    zero.Motor = native('Motor', (a, k) => this.createMotor(a, k));
    zero.Robot = native('Robot', (a, k) => this.createRobot(a, k));
    zero.DistanceSensor = native('DistanceSensor', (a, k) => this.createDistanceSensor(a, k));
    const gpio = { BCM:11, BOARD:10, OUT:0, IN:1, HIGH:1, LOW:0, PUD_OFF:20, PUD_DOWN:21, PUD_UP:22, VERSION:'Pi Lab teaching subset' };
    const gpioPin = v => { if(this.gpioMode===null)this.fail('先调用 GPIO.setmode(GPIO.BCM) 或 GPIO.setmode(GPIO.BOARD)。');return this.bcmPin(v,this.gpioMode===gpio.BOARD); };
    gpio.setmode=native('GPIO.setmode',(a,k)=>{const p=this.args(a,k,['mode']);if(![gpio.BCM,gpio.BOARD].includes(p.mode))this.fail('setmode 需要 GPIO.BCM 或 GPIO.BOARD。','ValueError');if(this.gpioMode!==null&&this.gpioMode!==p.mode)this.fail('切换编号模式前请调用 GPIO.cleanup()。');this.gpioMode=p.mode;});
    gpio.getmode=native('GPIO.getmode',(a,k)=>{this.args(a,k,[]);return this.gpioMode;});
    gpio.setwarnings=native('GPIO.setwarnings',(a,k)=>{this.args(a,k,['flag']);});
    gpio.setup=native('GPIO.setup',(a,k)=>{
      const p=this.args(a,k,['channel','direction','pull_up_down','initial'],{pull_up_down:gpio.PUD_OFF});
      if(![gpio.OUT,gpio.IN].includes(p.direction))this.fail('direction 需要 GPIO.OUT 或 GPIO.IN。','ValueError');
      if(![gpio.PUD_OFF,gpio.PUD_DOWN,gpio.PUD_UP].includes(p.pull_up_down))this.fail('无效的上拉/下拉参数。','ValueError');
      for(const channel of Array.isArray(p.channel)?p.channel:[p.channel]){
        const pin=gpioPin(channel);this.configure(pin,p.direction===gpio.OUT?'out':'in',p.pull_up_down===gpio.PUD_UP?'up':p.pull_up_down===gpio.PUD_DOWN?'down':'none');
        if(p.direction===gpio.OUT)this.output(pin,Number(Boolean(p.initial??0)));
      }
    });
    gpio.output=native('GPIO.output',(a,k)=>{const p=this.args(a,k,['channel','state']);this.require(p.state,'state');const channels=Array.isArray(p.channel)?p.channel:[p.channel];if(Array.isArray(p.state)&&p.state.length!==channels.length)this.fail('输出值数量应与引脚数量一致。','ValueError');channels.forEach((c,i)=>{const pin=gpioPin(c);if(this.pinConfig.get(pin)?.mode!=='out')this.fail(`GPIO${pin} 尚未配置为输出。`);this.output(pin,Number(Boolean(Array.isArray(p.state)?p.state[i]:p.state)));});});
    gpio.input=native('GPIO.input',(a,k)=>{const p=this.args(a,k,['channel']);const pin=gpioPin(p.channel);if(!this.pinConfig.has(pin))this.fail(`GPIO${pin} 尚未 setup。`);return this.input(pin);});
    gpio.cleanup=native('GPIO.cleanup',(a,k)=>{const p=this.args(a,k,['channel'],{channel:null});const pins=p.channel===null?[...this.pinConfig.keys()]:(Array.isArray(p.channel)?p.channel:[p.channel]).map(gpioPin);for(const pin of pins){this.configure(pin,'in','none');this.pinConfig.delete(pin);this.pinValues.delete(pin);}if(p.channel===null)this.gpioMode=null;});
    gpio.PWM=native('GPIO.PWM',(a,k)=>{const p=this.args(a,k,['channel','frequency']);const pin=gpioPin(p.channel);if(this.pinConfig.get(pin)?.mode!=='out')this.fail(`GPIO${pin} 尚未配置为输出。`);let frequency=this.number(this.require(p.frequency,'frequency'));if(frequency<=0)this.fail('PWM 频率必须大于 0。','ValueError');let started=false;const duty=(v)=>{const n=this.number(v,'duty_cycle');if(n<0||n>100)this.fail('PWM 占空比应在 0 到 100 之间。','ValueError');this.output(pin,n/100);};return {tag:'pwm',members:{start:native('PWM.start',(a,k)=>{const p=this.args(a,k,['duty_cycle']);duty(this.require(p.duty_cycle,'duty_cycle'));started=true;}),ChangeDutyCycle:native('PWM.ChangeDutyCycle',(a,k)=>{const p=this.args(a,k,['duty_cycle']);if(!started)this.fail('先调用 PWM.start。');duty(this.require(p.duty_cycle,'duty_cycle'));}),ChangeFrequency:native('PWM.ChangeFrequency',(a,k)=>{const p=this.args(a,k,['frequency']);frequency=this.number(this.require(p.frequency,'frequency'));if(frequency<=0)this.fail('PWM 频率必须大于 0。','ValueError');}),stop:native('PWM.stop',(a,k)=>{this.args(a,k,[]);started=false;this.output(pin,0);})}};});
    const SMBus=native('SMBus',(a,k)=>{
      const p=this.args(a,k,['bus'],{bus:1});if(p.bus!==1)this.fail('此实验台提供 I²C 总线 1（GPIO2 SDA / GPIO3 SCL）。','ValueError');let closed=false;
      const check=address=>{if(closed)this.fail('I²C 总线已关闭。','OSError');const n=this.integer(address,'I²C 地址');if(n<0x03||n>0x77)this.fail('I²C 地址应在 0x03 到 0x77。','ValueError');const devices=this.callbacks.getI2CAddresses?.()||[];if(!devices.some(d=>(typeof d==='number'?d:d.address)===n))this.fail(`I²C 地址 0x${n.toString(16)} 没有响应；请检查 3V3、GND、SDA 和 SCL 接线。`,'OSError');return n;};
      const read=(address,register,length)=>{const addr=check(address);const reg=this.integer(register,'寄存器');const len=this.integer(length,'读取长度');if(reg<0||reg>255||len<1||len>32)this.fail('寄存器范围 0–255，读取长度范围 1–32。','ValueError');const result=this.callbacks.readI2C?.(addr,reg,len);if(result===undefined||result===null)this.fail('此元件模型未实现该寄存器读取。','OSError');return Array.isArray(result)||ArrayBuffer.isView(result)?Array.from(result):[result];};
      return {tag:'bus',members:{read_byte:native('SMBus.read_byte',(a,k)=>{const p=this.args(a,k,['i2c_addr']);check(this.require(p.i2c_addr,'i2c_addr'));return 0;}),write_quick:native('SMBus.write_quick',(a,k)=>{const p=this.args(a,k,['i2c_addr']);check(this.require(p.i2c_addr,'i2c_addr'));}),read_byte_data:native('SMBus.read_byte_data',(a,k)=>{const p=this.args(a,k,['i2c_addr','register']);return read(this.require(p.i2c_addr,'i2c_addr'),this.require(p.register,'register'),1)[0];}),read_i2c_block_data:native('SMBus.read_i2c_block_data',(a,k)=>{const p=this.args(a,k,['i2c_addr','register','length']);return read(this.require(p.i2c_addr,'i2c_addr'),this.require(p.register,'register'),this.require(p.length,'length'));}),close:native('SMBus.close',(a,k)=>{this.args(a,k,[]);closed=true;})}};
    });
    const machine = Object.create(null);
    machine.Pin = native('machine.Pin', (a, k) => {
      const p = this.args(a, k, ['id', 'mode', 'pull'], { mode: 1, pull: -1 });
      const pin = this.integer(this.require(p.id, 'id'), '引脚');
      if (pin < 0) this.fail('Pin 需要主板原生引脚编号（BCM / GPIO / GP / D 编号）。', 'ValueError');
      if (![1, 2].includes(p.mode)) this.fail('mode 需要 Pin.IN 或 Pin.OUT。', 'ValueError');
      const pull = p.pull === 3 ? 'up' : p.pull === 4 ? 'down' : 'none';
      this.configure(pin, p.mode === 2 ? 'out' : 'in', pull);
      if (p.mode === 2) this.output(pin, 0);
      return { tag: 'pin', members: {
        value: native('Pin.value', (a, k) => {
          if (a.length || Object.keys(k).length) { const p2 = this.args(a, k, ['v']); this.output(pin, Number(Boolean(p2.v))); }
          return this.input(pin);
        }),
        on: native('Pin.on', (a, k) => { this.args(a, k, []); this.output(pin, 1); }),
        off: native('Pin.off', (a, k) => { this.args(a, k, []); this.output(pin, 0); }),
        high: native('Pin.high', (a, k) => { this.args(a, k, []); this.output(pin, 1); }),
        low: native('Pin.low', (a, k) => { this.args(a, k, []); this.output(pin, 0); }),
        toggle: native('Pin.toggle', (a, k) => { this.args(a, k, []); this.output(pin, this.input(pin) ? 0 : 1); }),
      } };
    }, { IN: 1, OUT: 2, PULL_UP: 3, PULL_DOWN: 4 });
    machine.PWM = native('machine.PWM', (a, k) => {
      const p = this.args(a, k, ['pin', 'freq', 'duty_u16'], { freq: 1000, duty_u16: 0 });
      const pin = this.integer(this.require(p.pin, 'pin'), '引脚');
      this.configure(pin, 'out', 'none');
      let freq = this.number(this.require(p.freq, 'freq')); if (freq <= 0) this.fail('freq 必须大于 0。', 'ValueError');
      let duty16 = this.integer(p.duty_u16, 'duty_u16'); if (duty16 < 0 || duty16 > 65535) this.fail('duty_u16 范围 0–65535。', 'ValueError');
      const setDuty = value => this.output(pin, Math.max(0, Math.min(1, value / 65535)));
      setDuty(duty16);
      return { tag: 'pwm', members: {
        freq: native('PWM.freq', (a, k) => { const p2 = this.args(a, k, ['v'], { v: null }); if (p2.v === null) return freq; freq = this.number(this.require(p2.v, 'v')); if (freq <= 0) this.fail('freq 必须大于 0。', 'ValueError'); return freq; }),
        duty_u16: native('PWM.duty_u16', (a, k) => { const p2 = this.args(a, k, ['v'], { v: null }); if (p2.v === null) return duty16; duty16 = this.integer(this.require(p2.v, 'v'), 'duty_u16'); if (duty16 < 0 || duty16 > 65535) this.fail('duty_u16 范围 0–65535。', 'ValueError'); setDuty(duty16); return duty16; }),
        duty: native('PWM.duty', (a, k) => { const p2 = this.args(a, k, ['v'], { v: null }); if (p2.v === null) return Math.round(duty16 / 64); const d = this.integer(this.require(p2.v, 'v'), 'duty'); if (d < 0 || d > 1023) this.fail('duty 范围 0–1023。', 'ValueError'); duty16 = d * 64; setDuty(duty16); return d; }),
        deinit: native('PWM.deinit', (a, k) => { this.args(a, k, []); this.output(pin, 0); }),
      } };
    });
    machine.ADC = native('machine.ADC', (a, k) => {
      const p = this.args(a, k, ['pin']);
      const pin = this.integer(this.require(p.pin, 'pin'), '引脚');
      const voltage = () => { const v = this.callbacks.readPinVoltage?.(pin); if (v === undefined || v === null) this.fail(`引脚 ${pin} 不是模拟输入（ADC）针脚。`, 'ValueError'); return v; };
      return { tag: 'adc', members: {
        read_u16: native('ADC.read_u16', (a, k) => { this.args(a, k, []); return Math.round(voltage() * 65535); }),
        read: native('ADC.read', (a, k) => { this.args(a, k, []); return Math.round(voltage() * 4095); }),
      } };
    });
    return {time,math:moduleObject('math',mathMembers),pi_lab:moduleObject('pi_lab',{arena,camera,glasses,navigation:this.createNavigation(),show_path:arena.methods.show_path,status:arena.methods.status}),gpiozero:moduleObject('gpiozero',zero),'RPi.GPIO':moduleObject('RPi.GPIO',gpio),smbus2:moduleObject('smbus2',{SMBus}),smbus:moduleObject('smbus',{SMBus}),machine:moduleObject('machine',machine)};
  }
}
