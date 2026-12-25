// C / C++ teaching-subset interpreter for the Pi Lab simulator.
// Mirrors PythonRunner's generator + tick model (see python.js) so both
// languages share one circuit, one callback interface and one run loop.
//
// Supported subset (wiringPi-style, BCM pin numbers):
//   types        int / long / short / unsigned / float / double / char / bool
//   statements   { }  if/else  while  for(;;)  return  break  continue
//                declarations, expressions, printf(...), cout << ... << endl;
//   expressions  + - * / %  == != < <= > >=  && ||  ! -  ++ --  ( )
//                assignment = += -= *= /=, calls to the built-in GPIO API
//   builtins     wiringPiSetup / wiringPiSetupGpio, pinMode, digitalWrite,
//                digitalRead, pullUpDnControl, softPwmCreate, softPwmWrite,
//                pwmWrite, delay, delayMicroseconds, millis, micros,
//                wiringPiI2CSetup, wiringPiI2CReadReg8, printf
//   constants    HIGH LOW INPUT OUTPUT PWM_OUTPUT PUD_OFF PUD_DOWN PUD_UP
//                true false
// Not supported: pointers, arrays, macros, functions other than main().

export const C_SUBSET_HELP = [
  '支持 main() 一个函数，也可用 Arduino 风格 setup() + loop()；可用 #include <wiringPi.h>、<wiringPiI2C.h> 或 <iostream>。',
  '引脚使用 BCM 编号（先调用 wiringPiSetupGpio()，代码中的 17 即 GPIO17 = 物理针脚 11）；其他开发板使用对应的主板原生编号。',
  'digitalWrite(pin, HIGH/LOW)、pinMode(pin, OUTPUT/INPUT)、pullUpDnControl(pin, PUD_UP/DOWN/OFF)。',
  'softPwmCreate(pin, 0, 100) 与 softPwmWrite(pin, 0–100) 输出 0–1 的占空比（呼吸灯、舵机）。',
  'delay(毫秒) / delayMicroseconds(微秒) 让程序等待；millis() 返回程序运行时间（毫秒）。',
  'I²C：int fd = wiringPiI2CSetup(0x76); wiringPiI2CReadReg8(fd, 0xD0);',
  'printf 支持 %d %i %f %g %c %s 与 %%；C++ 可用 cout << "文字" << 变量 << endl;',
  '不支持指针、数组与宏定义；编译期与运行期错误都会标注行号。',
];

export const ARDUINO_HELP = [
  'Arduino 风格：void setup() 运行一次，void loop() 反复运行；不带 main()。',
  '常量：HIGH / LOW、INPUT / OUTPUT、INPUT_PULLUP、LED_BUILTIN（随主板变化）、D0–D13、A0–A5。',
  'digitalWrite(pin, HIGH/LOW)、digitalRead(pin)、pinMode(pin, OUTPUT/INPUT/INPUT_PULLUP)。',
  'analogWrite(pin, 0–255) 输出 0–1 的占空比；analogRead(pin) 返回 0–1023 的模拟读数。',
  'delay(毫秒) 让程序等待；millis() 返回程序运行时间（毫秒）。',
  'STM32 Blue Pill 课程还可以使用 PA0–PA15、PB0–PB15、PC13–PC15 编号（Arduino 核心映射）。',
  '不支持指针、数组与宏定义；编译期与运行期错误都会标注行号。',
];

export class CError extends Error {
  constructor(message, line = 1, category = '编译错误') {
    super(message);
    this.line = line;
    this.category = category;
  }
  toString() { return `${this.category}（第 ${this.line} 行）：${this.message}`; }
}

// ---------------------------------------------------------------- lexer ----

const PUNCT2 = ['==', '!=', '<=', '>=', '&&', '||', '<<', '>>', '+=', '-=', '*=', '/=', '++', '--'];

function lex(source, cpp) {
  const tokens = [];
  let i = 0, line = 1, lineStart = true;
  const fail = (message) => { throw new CError(message, line, '语法错误'); };
  while (i < source.length) {
    const c = source[i];
    if (c === '\n') { line++; lineStart = true; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (lineStart && c === '#') {
      const startLine = line, start = i;
      while (i < source.length && source[i] !== '\n') i++;
      if (!/^#\s*include\b/.test(source.slice(start, i))) {
        fail('教学子集不支持预处理指令（仅允许 #include）。', startLine);
      }
      lineStart = false;
      continue;
    }
    if (c === '/' && source[i + 1] === '/') { while (i < source.length && source[i] !== '\n') i++; continue; }
    if (c === '/' && source[i + 1] === '*') {
      const startLine = line; i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') line++;
        i++;
      }
      if (i >= source.length) throw new CError('注释未闭合。', startLine, '语法错误');
      i += 2; continue;
    }
    if (c === '"') {
      const startLine = line; let text = ''; i++;
      while (i < source.length && source[i] !== '"') {
        if (source[i] === '\n') throw new CError('字符串未闭合。', startLine, '语法错误');
        if (source[i] === '\\') {
          i++;
          const escapes = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\', '\'': '\'', '0': '\0' };
          if (!Object.hasOwn(escapes, source[i])) fail(`不支持的转义 \\${source[i]}。`);
          text += escapes[source[i++]]; continue;
        }
        text += source[i++];
      }
      if (i >= source.length) throw new CError('字符串未闭合。', startLine, '语法错误');
      i++;
      tokens.push({ kind: 'string', value: text, line: startLine }); lineStart = false;
      continue;
    }
    if (c === '\'') {
      const startLine = line; i++;
      if (source[i] === '\\') {
        i++;
        const escapes = { n: '\n', t: '\t', r: '\r', '\'': '\'', '\\': '\\', '0': '\0' };
        if (!Object.hasOwn(escapes, source[i])) fail(`不支持的转义 \\${source[i]}。`);
        tokens.push({ kind: 'number', value: escapes[source[i]].charCodeAt(0), line: startLine });
        i++;
      } else {
        tokens.push({ kind: 'number', value: source.charCodeAt(i), line: startLine });
        i++;
      }
      if (source[i] !== '\'') throw new CError('字符常量未闭合。', startLine, '语法错误');
      i++; lineStart = false;
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(source[i + 1]))) {
      const start = i, startLine = line;
      if (c === '0' && (source[i + 1] === 'x' || source[i + 1] === 'X')) {
        i += 2;
        while (/[0-9a-fA-F]/.test(source[i] || '')) i++;
        if (i === start + 2) fail('十六进制数字缺少有效位。');
        tokens.push({ kind: 'number', value: parseInt(source.slice(start + 2, i), 16), line: startLine, isInt: true });
      } else {
        while (/[0-9]/.test(source[i] || '')) i++;
        let isInt = true;
        if (source[i] === '.') { isInt = false; i++; while (/[0-9]/.test(source[i] || '')) i++; }
        if (source[i] === 'e' || source[i] === 'E') {
          isInt = false; i++;
          if (source[i] === '+' || source[i] === '-') i++;
          while (/[0-9]/.test(source[i] || '')) i++;
        }
        tokens.push({ kind: 'number', value: Number(source.slice(start, i)), line: startLine, isInt });
      }
      lineStart = false;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const start = i;
      while (/[A-Za-z0-9_]/.test(source[i] || '')) i++;
      tokens.push({ kind: 'name', value: source.slice(start, i), line });
      lineStart = false;
      continue;
    }
    const two = source.slice(i, i + 2);
    if (PUNCT2.includes(two)) { tokens.push({ kind: 'punct', value: two, line }); i += 2; lineStart = false; continue; }
    if ('{}();,+-*/%<>=!&|[]'.includes(c)) { tokens.push({ kind: 'punct', value: c, line }); i++; lineStart = false; continue; }
    fail(`无法识别的字符 “${c}”。`);
  }
  tokens.push({ kind: 'eof', value: null, line });
  return tokens;
}

// ---------------------------------------------------------------- parser ---

class Parser {
  constructor(source, cpp) {
    this.source = source;
    this.cpp = cpp;
    this.tokens = lex(source, cpp);
    this.pos = 0;
  }
  peek(offset = 0) { return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)]; }
  next() { return this.tokens[this.pos++]; }
  at(kind, value) { const t = this.peek(); return t.kind === kind && (value === undefined || t.value === value); }
  expectPunct(value) {
    const t = this.next();
    if (t.kind !== 'punct' || t.value !== value) this.fail(`这里需要 “${value}”。`, t.line);
    return t;
  }
  expectName() {
    const t = this.next();
    if (t.kind !== 'name') this.fail('这里需要名称。', t.line);
    return t;
  }
  fail(message, line = this.peek().line) { throw new CError(message, line, '编译错误'); }

  parseProgram() {
    const functions = [];
    while (!this.at('eof')) {
      if (this.at('name', 'using')) {
        this.skipUsing();
        continue;
      }
      if (this.at('punct', ';')) { this.next(); continue; }
      functions.push(this.parseFunction());
    }
    const count = name => functions.filter(f => f.name === name).length;
    if (count('setup') > 1) this.fail('只能定义一个 setup() 函数。');
    if (count('loop') > 1) this.fail('只能定义一个 loop() 函数。');
    const mains = functions.filter(f => f.name === 'main');
    const setup = functions.find(f => f.name === 'setup'), loop = functions.find(f => f.name === 'loop');
    if (mains.length > 1) this.fail('只能定义一个 main() 函数。', mains[1].line);
    if (mains.length) return { main: mains[0], setup, loop };
    if (!setup && !loop) this.fail('缺少 main() 函数；Arduino 风格也可以写 setup() + loop()。');
    const line = setup?.line || loop.line;
    const body = [];
    if (setup) body.push({ type: 'expr', value: { type: 'call', name: { type: 'name', name: 'setup' }, args: [] }, line: setup.line });
    body.push({ type: 'while', condition: { type: 'literal', value: 1 }, body: { type: 'block', nodes: [{ type: 'expr', value: { type: 'call', name: { type: 'name', name: 'loop' }, args: [] }, line: loop ? loop.line : line }], line }, line });
    return { main: { name: 'main', ret: 'void', body, line }, setup, loop };
  }
  skipUsing() {
    const start = this.next();
    if (this.at('name', 'namespace')) this.next();
    else if (this.peek().kind === 'name' && this.peek().value === 'std') { /* using std::... */ }
    const name = this.next();
    if (this.at('punct', ':')) { this.expectPunct(':'); this.expectPunct(':'); this.expectName(); } else if (name.kind !== 'name') this.fail('using 指令格式错误。', start.line);
    this.expectPunct(';');
  }
  parseFunction() {
    const ret = this.parseType(true);
    const name = this.expectName();
    const line = name.line;
    if (!['main', 'setup', 'loop'].includes(name.value)) this.fail('教学子集只支持 main()、setup() 和 loop() 函数。', line);
    if (!this.at('punct', '(')) this.fail('缺少函数参数括号；全局声明请写在函数内部。', line);
    this.expectPunct('(');
    this.parseParams();
    this.expectPunct(')');
    if (this.at('punct', ';')) { this.next(); this.fail('教学子集不支持函数声明。', line); }
    const body = this.parseBlock();
    return { name: name.value, ret, body, line };
  }
  parseParams() {
    if (this.at('punct', ')')) return;
    if (this.at('name', 'void') && this.peek(1).kind === 'punct' && this.peek(1).value === ')') { this.next(); return; }
    let depth = 0;
    while (!(depth === 0 && this.at('punct', ')'))) {
      const t = this.next();
      if (t.kind === 'eof') this.fail('参数列表未闭合。', t.line);
      if (t.kind === 'punct' && t.value === '(') depth++;
      else if (t.kind === 'punct' && t.value === ')') depth--;
    }
  }
  parseType(allowVoid = false) {
    let unsigned = false, isConst = false;
    while (this.at('name', 'unsigned') || this.at('name', 'const')) {
      if (this.at('name', 'unsigned')) { unsigned = true; this.next(); }
      else { isConst = true; this.next(); }
    }
    const t = this.next();
    if (t.kind !== 'name') this.fail('这里需要类型名。', t.line);
    let base = t.value;
    if (base === 'long' || base === 'short') base = 'int';
    if (base === 'void') {
      if (!allowVoid) this.fail('void 只能用作函数返回类型或参数。', t.line);
      return { base: 'void', unsigned: false, isConst: false };
    }
    if (!['int', 'float', 'double', 'char', 'bool'].includes(base)) this.fail(`不支持类型 ${t.value}。`, t.line);
    if (unsigned && !['int', 'char'].includes(base)) this.fail('unsigned 只能修饰 int 或 char。', t.line);
    if (base === 'char' && !this.cpp) base = 'char';
    return { base, unsigned, isConst };
  }
  parseBlock() {
    const open = this.expectPunct('{');
    const nodes = [];
    while (!this.at('punct', '}')) {
      if (this.at('eof')) this.fail('缺少 “}”。', open.line);
      nodes.push(this.parseStatement());
    }
    this.expectPunct('}');
    return nodes;
  }
  parseStatement() {
    const t = this.peek();
    if (t.kind === 'punct' && t.value === '{') return { type: 'block', nodes: this.parseBlock(), line: t.line };
    if (t.kind === 'punct' && t.value === ';') { this.next(); return { type: 'empty', line: t.line }; }
    if (t.kind === 'name' && t.value === 'if') { this.next(); return this.parseIf(t.line); }
    if (t.kind === 'name' && t.value === 'while') { this.next(); return this.parseWhile(t.line); }
    if (t.kind === 'name' && t.value === 'for') { this.next(); return this.parseFor(t.line); }
    if (t.kind === 'name' && t.value === 'return') { this.next(); return this.parseReturn(t.line); }
    if (t.kind === 'name' && t.value === 'break') { this.next(); this.expectPunct(';'); return { type: 'break', line: t.line }; }
    if (t.kind === 'name' && t.value === 'continue') { this.next(); this.expectPunct(';'); return { type: 'continue', line: t.line }; }
    if (t.kind === 'name' && (t.value === 'cout' || t.value === 'std')) return this.parseCout();
    if (this.startsType()) return this.parseDeclaration();
    return this.parseExprStatement();
  }
  startsType() {
    if (!this.at('name')) return false;
    const names = new Set(['int', 'long', 'short', 'float', 'double', 'char', 'bool', 'unsigned', 'const', 'void']);
    return names.has(this.peek().value);
  }
  parseIf(line) {
    this.expectPunct('(');
    const condition = this.parseExpression();
    this.expectPunct(')');
    const body = this.parseStatement();
    const otherwise = this.at('name', 'else') ? (this.next(), this.parseStatement()) : null;
    return { type: 'if', condition, body, otherwise, line };
  }
  parseWhile(line) {
    this.expectPunct('(');
    const condition = this.parseExpression();
    this.expectPunct(')');
    const body = this.parseStatement();
    return { type: 'while', condition, body, line };
  }
  parseFor(line) {
    this.expectPunct('(');
    let init = null;
    if (!this.at('punct', ';')) init = this.startsType() ? this.parseDeclaration(false) : this.parseExprList();
    this.expectPunct(';');
    const condition = this.at('punct', ';') ? null : this.parseExpression();
    this.expectPunct(';');
    const step = this.at('punct', ')') ? null : this.parseExprList();
    this.expectPunct(')');
    const body = this.parseStatement();
    return { type: 'for', init, condition, step, body, line };
  }
  parseReturn(line) {
    if (this.at('punct', ';')) { this.next(); return { type: 'return', value: null, line }; }
    const value = this.parseExpression();
    this.expectPunct(';');
    return { type: 'return', value, line };
  }
  parseDeclaration(needSemicolon = true) {
    const ctype = this.parseType();
    const items = [];
    for (;;) {
      const name = this.expectName();
      if (this.at('punct', '(')) this.fail('教学子集不支持函数声明。', name.line);
      if (this.at('punct', '[')) this.fail('教学子集不支持数组。', name.line);
      if (this.at('punct', '*')) this.fail('教学子集不支持指针。', name.line);
      let init = null;
      if (this.at('punct', '=')) { this.next(); init = this.parseExpression(); }
      items.push({ name: name.value, ctype, init, line: name.line });
      if (this.at('punct', ',')) { this.next(); continue; }
      break;
    }
    if (needSemicolon) this.expectPunct(';');
    return { type: 'decl', items, line: items[0].line };
  }
  parseExprStatement() {
    const value = this.parseExpression();
    this.expectPunct(';');
    return { type: 'expr', value, line: value.line };
  }
  parseExprList() {
    const exprs = [this.parseExpression()];
    while (this.at('punct', ',')) { this.next(); exprs.push(this.parseExpression()); }
    return { type: 'exprlist', exprs };
  }
  parseCout() {
    const start = this.next();
    let stream = start.value;
    if (stream === 'std') {
      this.expectPunct(':'); this.expectPunct(':');
      const name = this.next();
      if (name.kind !== 'name' || name.value !== 'cout') this.fail('只支持 std::cout 输出。', name.line);
      stream = 'cout';
    }
    const items = [];
    if (!this.at('punct', '<<')) this.fail('cout 需要 << 输出内容。', start.line);
    while (this.at('punct', '<<')) {
      this.next();
      items.push(this.parseBinary(6)); // additive precedence: keep << as the cout separator
    }
    this.expectPunct(';');
    return { type: 'cout', items, line: start.line };
  }
  // Precedence-climbing expressions.
  parseExpression() { return this.parseAssignment(); }
  parseAssignment() {
    const left = this.parseBinary(1);
    if (this.at('punct') && ['=', '+=', '-=', '*=', '/='].includes(this.peek().value)) {
      const op = this.next().value;
      const value = this.parseAssignment();
      return { type: 'assign', op, target: left, value, line: left.line };
    }
    return left;
  }
  parseBinary(level) {
    const levels = [
      ['||'], ['&&'], ['==', '!='], ['<', '<=', '>', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%'],
    ];
    if (level > levels.length) return this.parseUnary();
    let left = this.parseBinary(level + 1);
    while (this.at('punct') && levels[level - 1].includes(this.peek().value)) {
      const op = this.next().value;
      const right = this.parseBinary(level + 1);
      left = { type: 'binary', op, left, right, line: left.line };
    }
    return left;
  }
  parseUnary() {
    if (this.at('punct') && ['-', '+', '!'].includes(this.peek().value)) {
      const op = this.next().value;
      const value = this.parseUnary();
      return { type: 'unary', op, value, line: value.line };
    }
    return this.parsePostfix();
  }
  parsePostfix() {
    let node = this.parsePrimary();
    for (;;) {
      if (this.at('punct', '++') || this.at('punct', '--')) {
        const op = this.next().value;
        node = { type: 'incdec', op, prefix: false, target: node, line: node.line };
      } else if (this.at('punct', '(')) {
        const line = this.peek().line; this.next();
        const args = [];
        if (!this.at('punct', ')')) {
          args.push(this.parseExpression());
          while (this.at('punct', ',')) { this.next(); args.push(this.parseExpression()); }
        }
        this.expectPunct(')');
        node = { type: 'call', name: node, args, line };
      } else break;
    }
    return node;
  }
  parsePrimary() {
    const t = this.next();
    if (t.kind === 'number' || t.kind === 'string') return { type: 'literal', value: t.value, isInt: t.kind === 'number' ? t.isInt : false, line: t.line };
    if (t.kind === 'name') {
      if (t.value === 'true') return { type: 'literal', value: 1, isInt: true, line: t.line };
      if (t.value === 'false') return { type: 'literal', value: 0, isInt: true, line: t.line };
      if (t.value === 'endl') return { type: 'literal', value: '\n', isInt: false, line: t.line };
      return { type: 'name', name: t.value, line: t.line };
    }
    if (t.kind === 'punct' && t.value === '(') {
      const inner = this.parseExpression();
      this.expectPunct(')');
      return inner;
    }
    if (t.kind === 'punct' && t.value === '++' || t.kind === 'punct' && t.value === '--') {
      const target = this.parseUnary();
      return { type: 'incdec', op: t.value, prefix: true, target, line: t.line };
    }
    this.fail('这里需要一个表达式。', t.line);
  }
}

function parse(source, cpp) {
  return new Parser(source, cpp).parseProgram();
}

// ---------------------------------------------------------------- runner ---

export class CRunner {
  constructor(callbacks = {}, { cpp = false } = {}) {
    this.callbacks = callbacks;
    this.cpp = cpp;
    this.running = false; this.paused = false; this.time = 0; this.line = 1;
    this.lastError = null; this.error = null;
    this.env = new Map();
    this.pinConfig = new Map(); this.pinValues = new Map(); this.wait = null;
    this.maxStepsPerTick = 1500; this.maxMillisPerTick = 6; this.stepCount = 0;
    this.loopDepth = 0; this.functionDepth = 0;
    this.boardConstants = { LED_BUILTIN: 13, isPi: true };
    this.programFunctions = new Map();
  }
  fail(message, category = '运行时错误') { throw new CError(message, this.line, category); }
  isConst(name) { return this.consts?.has(name) === true; }
  number(value, name = '参数') {
    if (typeof value !== 'number' || !Number.isFinite(value)) this.fail(`${name}需要有限数值。`);
    return value;
  }
  integer(value, name = '参数') { const n = this.number(value, name); if (!Number.isSafeInteger(n)) this.fail(`${name}需要整数。`); return n; }
  truthy(value) { return value !== 0 && value !== false && value !== null && value !== undefined; }
  coerce(value, ctype) {
    if (ctype.base === 'int' || ctype.base === 'bool') return Math.trunc(this.number(value, '值'));
    if (ctype.base === 'char') return Math.trunc(this.number(value, '值'));
    return this.number(value, '值');
  }
  bcmPin(value) {
    const n = this.integer(value, '引脚');
    if (n < 0 || n > 39) this.fail(`GPIO${n} 不在支持范围内（Pi 用 BCM 0–27，Uno 用 D0–D13 / A0–A5，ESP32 用 GPIO 编号，Pico 用 GP 编号）。`);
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
  defineConstants() {
    const put = (name, value) => this.env.set(name, value);
    put('HIGH', 1); put('LOW', 0);
    put('INPUT', 0); put('OUTPUT', 1); put('PWM_OUTPUT', 2);
    put('PUD_OFF', 0); put('PUD_DOWN', 1); put('PUD_UP', 2);
    // 教学子集约定：INPUT_PULLUP=3 / INPUT_PULLDOWN=4（避免与 wiringPi 的 PWM_OUTPUT=2 冲突）。
    put('INPUT_PULLUP', 3); put('INPUT_PULLDOWN', 4);
    put('true', 1); put('false', 0);
    put('LED_BUILTIN', this.boardConstants.LED_BUILTIN);
    if (!this.boardConstants.isPi) {
      for (let i = 0; i <= 13; i++) put(`D${i}`, i);
      for (let i = 0; i <= 5; i++) put(`A${i}`, 14 + i);
      for (let i = 0; i <= 15; i++) { put(`PA${i}`, i); put(`PB${i}`, 16 + i); }
      put('PC13', 32); put('PC14', 33); put('PC15', 34);
    }
  }
  start(source) {
    this.stop('restarted');
    this.lastError = this.error = null;
    let program;
    try { program = parse(source, this.cpp); }
    catch (error) { this.lastError = this.error = error; throw error; }
    this.env = new Map(); this.consts = new Set(); this.defineConstants();
    this.pinConfig.clear(); this.pinValues.clear();
    this.time = 0; this.line = 1; this.stepCount = 0; this.wait = null;
    this.paused = false; this.loopDepth = 0; this.functionDepth = 0;
    this.i2cDevices = new Map(); this.i2cNextFd = 1;
    this.programFunctions = new Map([program.main, program.setup, program.loop].filter(Boolean).map(f => [f.name, f]));
    this.generator = this.executeFunction(program.main);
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
      const wallStarted = Date.now();
      if (this.wait) {
        if (this.wait.kind === 'sleep' && this.time < this.wait.until) return;
        this.wait = null;
      }
      for (let steps = 0; steps < this.maxStepsPerTick; steps++) {
        if (steps > 0 && Date.now() - wallStarted >= this.maxMillisPerTick) return;
        const next = this.generator.next(); this.stepCount++;
        if (next.done) { this.running = false; this.generator = null; this.callbacks.onStop?.('completed'); return; }
        const event = next.value;
        if (event.kind === 'line') { this.line = event.line; this.callbacks.onLine?.(event.line); }
        else if (event.kind === 'sleep') {
          this.wait = { kind: 'sleep', until: this.time + Math.max(0.000001, event.seconds) }; return;
        }
      }
    } catch (error) {
      const err = error instanceof CError ? error : new CError(error.message || String(error), this.line, '运行时错误');
      this.lastError = this.error = err; this.running = false; this.wait = null;
      this.callbacks.log?.(err.toString()); this.callbacks.onStop?.('error');
    }
  }
  *executeFunction(fn) {
    const signal = yield* this.executeBlock(fn.body);
    if (signal && signal.type === 'return') return;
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
    if (node.type === 'empty') return null;
    if (node.type === 'block') return yield* this.executeBlock(node.nodes);
    if (node.type === 'expr') { yield* this.evaluate(node.value); return null; }
    if (node.type === 'decl') {
      for (const item of node.items) {
        if (this.env.has(item.name)) this.fail(`变量 ${item.name} 重复声明。`);
        const value = item.init ? yield* this.evaluate(item.init) : 0;
        this.env.set(item.name, this.coerce(value, item.ctype));
        if (item.ctype.isConst) this.consts.add(item.name);
      }
      return null;
    }
    if (node.type === 'assign') {
      const value = yield* this.evaluate(node.value);
      if (node.op !== '=') {
        if (node.target.type !== 'name' || !this.env.has(node.target.name)) this.fail('复合赋值需要已定义的变量。');
        const current = this.env.get(node.target.name);
        const next = this.arithmetic(node.op[0], current, value);
        this.assign(node.target, next);
      } else this.assign(node.target, value);
      return null;
    }
    if (node.type === 'incdec') {
      if (node.target.type !== 'name' || !this.env.has(node.target.name)) this.fail('++ / -- 只能作用于已定义的变量。');
      if (this.isConst(node.target.name)) this.fail(`不能修改 const 变量 ${node.target.name}。`);
      const old = this.integer(this.env.get(node.target.name), '变量');
      const delta = node.op === '++' ? 1 : -1;
      this.env.set(node.target.name, old + delta);
      return node.prefix ? old + delta : old;
    }
    if (node.type === 'if') {
      if (this.truthy(yield* this.evaluate(node.condition))) return yield* this.execute(node.body);
      if (node.otherwise) return yield* this.execute(node.otherwise);
      return null;
    }
    if (node.type === 'while') {
      this.loopDepth++;
      try {
        while (true) {
          yield { kind: 'line', line: node.line };
          if (!this.truthy(yield* this.evaluate(node.condition))) break;
          const signal = yield* this.execute(node.body);
          if (signal === 'break') break;
        }
      } finally { this.loopDepth--; }
      return null;
    }
    if (node.type === 'for') {
      if (node.init) {
        if (node.init.type === 'decl') yield* this.execute(node.init);
        else for (const expr of node.init.exprs) yield* this.evaluate(expr);
      }
      this.loopDepth++;
      try {
        while (true) {
          yield { kind: 'line', line: node.line };
          if (node.condition && !this.truthy(yield* this.evaluate(node.condition))) break;
          const signal = yield* this.execute(node.body);
          if (signal === 'break') break;
          if (node.step) for (const expr of node.step.exprs) yield* this.evaluate(expr);
        }
      } finally { this.loopDepth--; }
      return null;
    }
    if (node.type === 'break') {
      if (this.loopDepth === 0) this.fail('break 语句不在循环中。');
      return 'break';
    }
    if (node.type === 'continue') {
      if (this.loopDepth === 0) this.fail('continue 语句不在循环中。');
      return null;
    }
    if (node.type === 'return') {
      const value = node.value ? yield* this.evaluate(node.value) : 0;
      return { type: 'return', value };
    }
    if (node.type === 'cout') {
      const parts = [];
      for (const item of node.items) parts.push(this.display(yield* this.evaluate(item)));
      this.callbacks.log?.(parts.join(''));
      return null;
    }
    this.fail('无法执行的语句。');
  }
  assign(target, value) {
    if (target.type !== 'name') this.fail('教学子集只支持给变量赋值。');
    const name = target.name;
    if (!this.env.has(name)) this.fail(`变量 ${name} 尚未声明；请先写 int ${name}; 之类的声明。`);
    if (this.isConst(name)) this.fail(`不能修改 const 变量 ${name}。`);
    const raw = typeof value === 'number' ? value : Number(value);
    this.env.set(name, Number.isFinite(raw) ? raw : value);
  }
  arithmetic(op, left, right) {
    const a = this.number(left, '运算数'), b = this.number(right, '运算数');
    if (op === '+') return a + b;
    if (op === '-') return a - b;
    if (op === '*') return a * b;
    if (op === '/') { if (b === 0) this.fail('除数为 0。'); return a / b; }
    if (op === '%') { if (b === 0) this.fail('除数为 0。'); return a % b; }
    this.fail(`不支持的运算符 ${op}。`);
  }
  display(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(4)));
    return String(value);
  }
  *evaluate(node) {
    if (node.type === 'literal') return node.value;
    if (node.type === 'name') {
      if (!this.env.has(node.name)) this.fail(`变量或常量 ${node.name} 尚未定义。`);
      return this.env.get(node.name);
    }
    if (node.type === 'unary') {
      const value = yield* this.evaluate(node.value);
      if (node.op === '!') return this.truthy(value) ? 0 : 1;
      const n = this.number(value, '运算数');
      return node.op === '-' ? -n : n;
    }
    if (node.type === 'binary') {
      const left = yield* this.evaluate(node.left);
      if (node.op === '&&') return this.truthy(left) ? (this.truthy(yield* this.evaluate(node.right)) ? 1 : 0) : 0;
      if (node.op === '||') return this.truthy(left) ? 1 : (this.truthy(yield* this.evaluate(node.right)) ? 1 : 0);
      const right = yield* this.evaluate(node.right);
      if (['==', '!=', '<', '<=', '>', '>='].includes(node.op)) {
        if (node.op === '==') return left === right ? 1 : 0;
        if (node.op === '!=') return left !== right ? 1 : 0;
        if (node.op === '<') return left < right ? 1 : 0;
        if (node.op === '<=') return left <= right ? 1 : 0;
        if (node.op === '>') return left > right ? 1 : 0;
        return left >= right ? 1 : 0;
      }
      if (node.op === '<<' || node.op === '>>') this.fail('<< 和 >> 只在 cout 输出中使用。');
      return this.arithmetic(node.op, left, right);
    }
    if (node.type === 'assign') {
      const value = yield* this.evaluate(node.value);
      if (node.op !== '=') {
        if (node.target.type !== 'name' || !this.env.has(node.target.name)) this.fail('复合赋值需要已定义的变量。');
        const next = this.arithmetic(node.op[0], this.env.get(node.target.name), value);
        this.assign(node.target, next);
        return this.env.get(node.target.name);
      }
      this.assign(node.target, value);
      return this.env.get(node.target.name);
    }
    if (node.type === 'incdec') {
      if (node.target.type !== 'name' || !this.env.has(node.target.name)) this.fail('++ / -- 只能作用于已定义的变量。');
      if (this.isConst(node.target.name)) this.fail(`不能修改 const 变量 ${node.target.name}。`);
      const old = this.integer(this.env.get(node.target.name), '变量');
      const delta = node.op === '++' ? 1 : -1;
      this.env.set(node.target.name, old + delta);
      return node.prefix ? old + delta : old;
    }
    if (node.type === 'call') return yield* this.call(node);
    this.fail('无法求值的表达式。');
  }
  *call(node) {
    if (node.name.type !== 'name') this.fail('只能调用具名函数。');
    const name = node.name.name;
    const args = [];
    for (const arg of node.args) args.push(yield* this.evaluate(arg));
    const a = (i) => args[i];
    if (name === 'wiringPiSetup' || name === 'wiringPiSetupGpio') { this.checkArgs(name, args, 0, 0); return 0; }
    if (name === 'pinMode') {
      this.checkArgs(name, args, 2, 2);
      const pin = this.bcmPin(a(0));
      const mode = this.integer(a(1), 'mode');
      if (mode === 3) { this.configure(pin, 'in', 'up'); return 0; }
      if (mode === 4) { this.configure(pin, 'in', 'down'); return 0; }
      const map = { 0: 'in', 1: 'out', 2: 'out' };
      if (!Object.hasOwn(map, mode)) this.fail('pinMode 的 mode 需要 INPUT、OUTPUT、PWM_OUTPUT、INPUT_PULLUP 或 INPUT_PULLDOWN。');
      this.configure(pin, map[mode]); return 0;
    }
    if (name === 'analogWrite') {
      this.checkArgs(name, args, 2, 2);
      const pin = this.bcmPin(a(0));
      const value = this.number(a(1), 'analogWrite 值');
      if (value < 0 || value > 255) this.fail('analogWrite 的值需要在 0 到 255 之间。');
      this.configure(pin, 'out', 'none');
      this.output(pin, value / 255); return 0;
    }
    if (name === 'analogRead') {
      this.checkArgs(name, args, 1, 1);
      const pin = this.bcmPin(a(0));
      const v = this.callbacks.readPinVoltage?.(pin);
      return Math.round((v === undefined || v === null ? 0 : v) * 1023);
    }
    if (name === 'setup' || name === 'loop') {
      this.checkArgs(name, args, 0, 0);
      const fn = this.programFunctions.get(name);
      if (!fn) this.fail(`函数 ${name} 未定义。`);
      if (this.functionDepth >= 8) this.fail('函数嵌套调用过深。');
      this.functionDepth++;
      try {
        const signal = yield* this.executeBlock(fn.body);
        if (signal && signal.type === 'return') return signal.value;
        return 0;
      } finally { this.functionDepth--; }
    }
    if (name === 'digitalWrite') {
      this.checkArgs(name, args, 2, 2);
      const pin = this.bcmPin(a(0));
      this.output(pin, this.truthy(a(1)) ? 1 : 0); return 0;
    }
    if (name === 'digitalRead') {
      this.checkArgs(name, args, 1, 1);
      return this.input(this.bcmPin(a(0)));
    }
    if (name === 'pullUpDnControl') {
      this.checkArgs(name, args, 2, 2);
      const pin = this.bcmPin(a(0));
      const pud = this.integer(a(1), 'pud');
      const map = { 0: 'none', 1: 'down', 2: 'up' };
      if (!Object.hasOwn(map, pud)) this.fail('pullUpDnControl 需要 PUD_OFF、PUD_DOWN 或 PUD_UP。');
      this.configure(pin, 'in', map[pud]); return 0;
    }
    if (name === 'softPwmCreate') {
      this.checkArgs(name, args, 3, 3);
      const pin = this.bcmPin(a(0));
      this.configure(pin, 'out', 'none');
      this.softPwm(pin, a(1)); return 0;
    }
    if (name === 'softPwmWrite') {
      this.checkArgs(name, args, 2, 2);
      const pin = this.bcmPin(a(0));
      this.softPwm(pin, a(1)); return 0;
    }
    if (name === 'pwmWrite') {
      this.checkArgs(name, args, 2, 2);
      const pin = this.bcmPin(a(0));
      const value = this.number(a(1), '占空比');
      if (value < 0 || value > 1024) this.fail('pwmWrite 的值需要在 0 到 1024 之间。');
      this.output(pin, value / 1024); return 0;
    }
    if (name === 'delay') {
      this.checkArgs(name, args, 1, 1);
      const ms = this.number(a(0), '毫秒');
      if (ms < 0 || ms > 3600000) this.fail('delay 需要 0 到 3600000 毫秒。');
      yield { kind: 'sleep', seconds: ms / 1000 };
      return 0;
    }
    if (name === 'delayMicroseconds') {
      this.checkArgs(name, args, 1, 1);
      const us = this.number(a(0), '微秒');
      if (us < 0 || us > 3600000000) this.fail('delayMicroseconds 数值超出范围。');
      yield { kind: 'sleep', seconds: us / 1000000 };
      return 0;
    }
    if (name === 'millis') { this.checkArgs(name, args, 0, 0); return this.time * 1000; }
    if (name === 'micros') { this.checkArgs(name, args, 0, 0); return this.time * 1000000; }
    if (name === 'wiringPiI2CSetup') {
      this.checkArgs(name, args, 1, 1);
      const addr = this.integer(a(0), '设备地址');
      if (addr < 0 || addr > 127) this.fail('I²C 地址需要在 0 到 127 之间。');
      const fd = this.i2cNextFd++;
      this.i2cDevices.set(fd, addr);
      return fd;
    }
    if (name === 'wiringPiI2CReadReg8') {
      this.checkArgs(name, args, 2, 2);
      const fd = this.integer(a(0), 'fd');
      const addr = this.i2cDevices.get(fd);
      if (addr === undefined) this.fail('fd 无效；请先用 wiringPiI2CSetup(地址) 打开设备。');
      const reg = this.integer(a(1), '寄存器');
      if (reg < 0 || reg > 255) this.fail('寄存器地址需要在 0 到 255 之间。');
      if (!this.callbacks.readI2C) this.fail('当前实验台没有 I²C 设备可读取。');
      return this.callbacks.readI2C(addr, reg, 1);
    }
    if (name === 'printf') {
      this.checkArgs(name, args, 1, Infinity);
      const fmt = String(a(0));
      let index = 1;
      const text = fmt.replace(/%([-+ 0]*\d*)(\.\d+)?([lhz]*)([diufgcs%])/g, (m, flags, prec, len, conv) => {
        if (conv === '%') return '%';
        if (index >= args.length) this.fail(`printf 缺少第 ${index} 个参数。`);
        const value = args[index++];
        if (conv === 'd' || conv === 'i') return String(Math.trunc(this.number(value, '参数')));
        if (conv === 'u') return String(Math.abs(Math.trunc(this.number(value, '参数'))));
        if (conv === 'f') return this.number(value, '参数').toFixed(prec ? Number(prec.slice(1)) : 2);
        if (conv === 'g') { const n = this.number(value, '参数'); return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(4))); }
        if (conv === 'c') return typeof value === 'number' ? String.fromCharCode(value) : String(value).slice(0, 1);
        return String(value);
      });
      this.callbacks.log?.(text);
      return text.length;
    }
    this.fail(`函数 ${name} 未定义；教学子集只提供 main() / setup() / loop() 与内置 GPIO 函数。`);
  }
  softPwm(pin, value) {
    const n = this.number(value, '占空比');
    if (n < 0 || n > 100) this.fail('softPwmWrite 的值需要在 0 到 100 之间。');
    this.output(pin, n / 100);
  }
  checkArgs(name, args, min, max) {
    if (args.length < min) this.fail(`${name}() 缺少参数（需要 ${min} 个）。`);
    if (args.length > max) this.fail(`${name}() 参数过多（最多 ${max} 个）。`);
  }
}
