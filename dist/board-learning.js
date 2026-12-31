import { COMPONENTS } from './simulator.js?v=1.16.1';
import { getBoardProfile, boardPinInfo, BOARD_COMPARISON_ROWS, BOARD_SOURCES, hardwareGuidanceForBoard } from './board-profiles.js?v=1.16.0';
import { BOARD_PIN_SETS, pinNumberLabel, isPiBoard } from './board-pins.js?v=1.16.0';

const piByPhysical = new Map(BOARD_PIN_SETS.pi4b.map(pin => [pin.physical, pin]));
const md = value => String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

export const PIN_NUMBERING_SOURCES = Object.freeze([
  Object.freeze({id:'gpiozero-numbering', title:'GPIO Zero · Pin Numbering', url:'https://gpiozero.readthedocs.io/en/stable/recipes.html#pin-numbering'}),
  Object.freeze({id:'raspberry-pi-numbering', title:'Raspberry Pi · GPIO 排针与编号', url:'https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio'}),
  Object.freeze({id:'rpi-gpio-numbering', title:'RPi.GPIO 作者文档 · Pin numbering', url:'https://sourceforge.net/p/raspberry-gpio-python/wiki/BasicUsage/'}),
]);

/** Resolve only a physical header position; supplied object metadata is never trusted.
 * Code examples explain numbering, not which pins the current program uses.
 */
export function pinNumberingInfo(physicalOrPin) {
  const physical = physicalOrPin !== null && typeof physicalOrPin === 'object'
    ? physicalOrPin.physical : physicalOrPin;
  const pin = Number.isInteger(physical) ? piByPhysical.get(physical) : null;
  if (!pin) throw new RangeError('物理针脚号必须是 1–40 的整数。');
  const isGpio = pin.kind === 'gpio' && Number.isInteger(pin.num);
  const rail = pin.kind === 'gnd' ? '地线 GND' : `${pin.label} 电源`;
  return {
    physical:pin.physical,
    bcm:isGpio ? pin.num : null,
    kind:pin.kind,
    label:pin.label,
    isGpio,
    physicalLabel:`物理针脚 ${pin.physical}`,
    bcmLabel:isGpio ? `BCM GPIO${pin.num}` : '无 BCM GPIO',
    codeNumber:isGpio ? pin.num : null,
    codeLabel:isGpio ? `代码 GPIO ${pin.num}（BCM）` : '无代码 GPIO',
    codeExample:isGpio ? `LED(${pin.num})` : null,
    inputExample:isGpio ? `DigitalInputDevice(${pin.num})` : null,
    explanation:isGpio
      ? `接线位置是物理针脚 ${pin.physical}，对应 BCM GPIO${pin.num}。gpiozero 的裸整数参数按 BCM 编号解释，因此代码使用 ${pin.num}，不是物理位置 ${pin.physical}。`
      : `物理针脚 ${pin.physical} 是${rail}，没有 BCM GPIO 编号，也没有可传给 gpiozero 或 GPIO.setup 的代码 GPIO 编号。不要把物理针脚号 ${pin.physical} 当作这个电源或地线的代码参数。`,
    exampleNote:'gpiozero 写法示例只说明编号，不表示当前程序实际使用了此 GPIO。',
    rpiGpioBcmExample:isGpio ? `GPIO.setmode(GPIO.BCM)\nGPIO.setup(${pin.num}, GPIO.OUT)` : null,
    rpiGpioBoardExample:isGpio ? `GPIO.setmode(GPIO.BOARD)\nGPIO.setup(${pin.physical}, GPIO.OUT)` : null,
    sourceIds:PIN_NUMBERING_SOURCES.map(source => source.id),
  };
}

/** Actual wires touching the board header, not a generated recommended circuit. */
export function boardConnectionRows(project = {}) {
  const board = getBoardProfile(project.board);
  const byPhysical = new Map(BOARD_PIN_SETS[board.id].map(pin => [pin.physical, pin]));
  const components = new Map((project.components || []).map(part => [part.id, part]));
  const label = endpoint => {
    const [owner, terminal] = String(endpoint).split(':');
    if (owner === 'pi') {
      const pin = byPhysical.get(Number(terminal));
      return pin ? `${pin.label} · ${pin.internal?'图号':'物理'} ${pin.physical}` : endpoint;
    }
    const part = components.get(owner), definition = part && COMPONENTS[part.type];
    const pin = definition?.terminals.find(item => item.id === terminal);
    return `${definition?.label || owner} · ${owner}:${pin?.label || terminal}`;
  };
  return (project.wires || []).flatMap((wire, index) => {
    const endpoint = wire.from?.startsWith('pi:') ? wire.from : wire.to?.startsWith('pi:') ? wire.to : null;
    if (!endpoint) return [];
    const pin = byPhysical.get(Number(endpoint.slice(3)));
    if (!pin) return [];
    const to = endpoint === wire.from ? wire.to : wire.from;
    const info = boardPinInfo(board.id, pin);
    const numbering = isPiBoard(board.id) ? pinNumberingInfo(pin) : null;
    const targetPin = typeof to === 'string' && to.startsWith('pi:') ? byPhysical.get(Number(to.slice(3))) : null;
    return [{id:wire.id || `wire_${index}`, endpoint, to, target:label(to), physical:pin.physical, num:pin.num, bcm:numbering?.bcm ?? null, label:pin.label, kind:pin.kind, functions:info.functions, note:info.note,
      numbering, codeNumber:pin.num, codeExample:numbering?.codeExample ?? null,
      targetNumbering:numbering && targetPin ? pinNumberingInfo(targetPin) : null}];
  }).sort((a,b) => a.physical-b.physical);
}

export function boardGuideMarkdown({project = {}, code = '', lessonTitle = '我的实验'} = {}) {
  const board = getBoardProfile(project.board);
  const rows = boardConnectionRows(project);
  const guidance = hardwareGuidanceForBoard(code, board.id);
  const pi = isPiBoard(board.id);
  const numberingExamples = [11,12,17].map(pinNumberingInfo);
  const wireCodeLabel = row => row.targetNumbering
    ? `起点：${row.numbering.codeLabel}；终点物理 ${row.targetNumbering.physical}：${row.targetNumbering.codeLabel}`
    : row.numbering.codeLabel;
  const lines = [
    `# ${board.shortName} · 实机操作说明`, '',
    `当前课程：${md(lessonTitle)}。目标配置：${board.ramLabel}。`, '',
    '本说明由当前项目的主板选择、实际导线和源码直接导入声明生成。请另外使用「下载 .py / .c / .cpp」保存当前源代码。', '',
    '## 当前主板', '',
    `- 处理器：${board.soc} · ${board.cpu}`,
    `- GPIO 控制器：${board.ioController}`,
    `- 主板供电：${board.powerInput}`,
    `- 排针：${board.headerNote}`, '',
    ...(pi ? [
      '## 接线位置与代码 GPIO 编号', '',
      '物理针脚号表示 40 针排针上的位置；BCM GPIO 编号表示程序控制的 GPIO 信号。两者不是同一套编号。Pi 4B 与 Pi 5 的标准 40 针映射相同。', '',
      'gpiozero 的裸整数参数使用 BCM 编号：LED(17) 或 DigitalInputDevice(17) 对应物理针脚 11。GPIO Zero 也支持带前缀的名称；本应用课程常用的整数写法仍按 BCM 解释。', '',
      '| 接线位置 | 排针功能 | 代码 GPIO 编号 | gpiozero 写法示例 |',
      '| --- | --- | --- | --- |',
      ...numberingExamples.map(info => `| 物理 ${info.physical} | ${md(info.isGpio ? info.bcmLabel : `${info.label} 电源`)} | ${md(info.codeLabel)} | ${info.codeExample ? `\`${info.codeExample}\`` : '不传给 gpiozero'} |`),
      '', '上表的 gpiozero 写法示例只解释编号，不表示当前程序实际使用了这些 GPIO。电源和 GND 没有代码 GPIO 编号；尤其物理针脚 17 是 3.3V 电源，LED(17) 操作的是物理针脚 11 上的 BCM GPIO17。', '',
      'RPi.GPIO 则必须先选择编号模式。以下是两个独立的编号示例，它们都指向物理针脚 11；不要在同一程序中未经清理就切换模式。', '',
      '```python', 'import RPi.GPIO as GPIO', 'GPIO.setmode(GPIO.BCM)', 'GPIO.setup(17, GPIO.OUT)  # BCM GPIO17，即物理针脚 11', '```', '',
      '```python', 'import RPi.GPIO as GPIO', 'GPIO.setmode(GPIO.BOARD)', 'GPIO.setup(11, GPIO.OUT)  # 物理针脚 11，即 BCM GPIO17', '```', '',
      '编号示例不代表原 RPi.GPIO 兼容所有主板；Pi 5 的驱动选择仍按下方实机迁移提示处理。', '',
    ] : []),
    '## 本课当前直接接到排针的导线', '',
    `此表记录项目现有导线，不证明接线正确。与电路的「接线检查」一起使用。${pi ? 'BCM / 物理针号在两代主板上对应相同。' : '代码使用 ' + pinNumberLabel(board.id) + '。'}`,
    '',
    ...(pi ? [
      '| 物理针号 | BCM / 功能 | 直接连接到 | gpiozero 整数编号 | 当前主板说明 |',
      '| --- | --- | --- | --- | --- |',
      ...rows.map(row => `| ${row.physical} | ${md(row.label)} | ${md(row.target)} | ${md(wireCodeLabel(row))} | ${md(row.functions.join(' / ') || row.note)} |`),
      ...(rows.length ? [] : ['| — | — | 当前没有直接连接排针的导线 | — | 请先接线 |']),
    ] : [
      '| 物理针号 | 引脚 / 功能 | 直接连接到 | 当前主板说明 |\n| --- | --- | --- | --- |',
      ...rows.map(row => `| ${board.id==='xiao_s3'&&row.physical>14?'图号 ':''}${row.physical} | ${md(row.label)} | ${md(row.target)} | ${md(row.functions.join(' / ') || row.note)} |`),
      ...(rows.length ? [] : ['| — | — | 当前没有直接连接排针的导线 | 请先接线 |']),
    ]),
    ...(board.id==='xiao_s3'?[
      '', '## 板外连接与扩展板', '',
      '图号 15–22 代表内部接口。核对原理图，不可据图号找焊盘。',
      ...(project.components?.some(c=>c.type==='sd_card') ? ['TF 卡使用原装扩展板卡槽，SCK 7、MISO 8、MOSI 9、CS 21。无需 USB Host 转接板，挂载失败不会格式化。'] : []),
      '仅 USB Host 台架使用专用转接板。USB-C 公头仅取 D−、D+、GND。USB-A 母座 1 脚经受保护升压支路供 5V，2 脚 D−，3 脚 D+，4 脚接地。切勿并接电脑或板侧 VBUS。',
      ...(project.wires||[]).filter(w=>![w.from,w.to].some(s=>s.startsWith('pi:'))).map(w=>'- '+md(w.from)+' ↔ '+md(w.to)),
    ]:[]),
    '', '## 当前源码的实机迁移提示', '',
    ...guidance.flatMap(note => [`### ${note.title}`, '', note.text, '']),
    '## 实机操作', '',
    ...board.runtime.guidance.map(text => `- ${text}`),
    '', pi
      ? '以下命令在真实 Raspberry Pi OS 终端执行。GPIO Zero 启动命令只用于使用 gpiozero 的程序，不会转换 RPi.GPIO 或模拟器专用代码。'
      : `${board.runtime.recommendedApi} 代码写在 ${board.runtime.apiFile} 里，经 ${board.runtime.toolchain} 编译 / 运行；浏览器中的「运行」使用教学解释器，不生成固件。`,
    '',
    ...board.runtime.commands.filter(item=>!item.media || project.components?.some(c=>c.type===item.media)).flatMap(item => [`### ${item.label}`, '', '```sh', item.command, '```', '', item.note, '']),
    ...(pi
      ? ['## Pi 4B / Pi 5 差异对照', '',
        '| 项目 | Pi 4B | Pi 5 | 操作建议 |',
        '| --- | --- | --- | --- |',
        ...BOARD_COMPARISON_ROWS.map(row => `| ${md(row.topic)} | ${md(row.pi4b)} | ${md(row.pi5)} | ${md(row.action)} |`)]
      : []),
    '', '## 模拟与实物的边界', '',
    board.simulationNote,
    pi
      ? '标准 GPIO 接线兼容不等于所有 HAT、内核驱动、底层寄存器程序或精确时序都兼容。电机和舵机仍需合适的驱动、电源与共地；GPIO 信号保持 3.3V。'
      : '教学解释器只覆盖常用 GPIO 操作，不等于真实工具链与固件。电机和舵机仍需合适的驱动、电源与共地；逻辑电平遵循主板电压（' + board.vref + 'V）。',
    '本说明不执行安装、不改写代码，也不验证实物负载、电流容量、温升或精确时序。',
    '', '## 官方与库作者资料', '',
    ...[...BOARD_SOURCES, ...(pi ? PIN_NUMBERING_SOURCES : [])].map(source => `- [${source.title}](${source.url})`), ''
  ];
  return lines.join('\n');
}
