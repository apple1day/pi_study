import { PINS, COMPONENTS } from './simulator.js?v=1.7.1';
import { getBoardProfile, boardPinInfo, BOARD_COMPARISON_ROWS, BOARD_SOURCES, hardwareGuidanceForBoard } from './board-profiles.js?v=1.7.1';

const byPhysical = new Map(PINS.map(pin => [pin.physical, pin]));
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
  const pin = Number.isInteger(physical) ? byPhysical.get(physical) : null;
  if (!pin) throw new RangeError('物理针脚号必须是 1–40 的整数。');
  const isGpio = pin.kind === 'gpio' && Number.isInteger(pin.bcm);
  const rail = pin.kind === 'gnd' ? '地线 GND' : `${pin.label} 电源`;
  return {
    physical:pin.physical,
    bcm:isGpio ? pin.bcm : null,
    kind:pin.kind,
    label:pin.label,
    isGpio,
    physicalLabel:`物理针脚 ${pin.physical}`,
    bcmLabel:isGpio ? `BCM GPIO${pin.bcm}` : '无 BCM GPIO',
    codeNumber:isGpio ? pin.bcm : null,
    codeLabel:isGpio ? `代码 GPIO ${pin.bcm}（BCM）` : '无代码 GPIO',
    codeExample:isGpio ? `LED(${pin.bcm})` : null,
    inputExample:isGpio ? `DigitalInputDevice(${pin.bcm})` : null,
    explanation:isGpio
      ? `接线位置是物理针脚 ${pin.physical}，对应 BCM GPIO${pin.bcm}。gpiozero 的裸整数参数按 BCM 编号解释，因此代码使用 ${pin.bcm}，不是物理位置 ${pin.physical}。`
      : `物理针脚 ${pin.physical} 是${rail}，没有 BCM GPIO 编号，也没有可传给 gpiozero 或 GPIO.setup 的代码 GPIO 编号。不要把物理针脚号 ${pin.physical} 当作这个电源或地线的代码参数。`,
    exampleNote:'gpiozero 写法示例只说明编号，不表示当前程序实际使用了此 GPIO。',
    rpiGpioBcmExample:isGpio ? `GPIO.setmode(GPIO.BCM)\nGPIO.setup(${pin.bcm}, GPIO.OUT)` : null,
    rpiGpioBoardExample:isGpio ? `GPIO.setmode(GPIO.BOARD)\nGPIO.setup(${pin.physical}, GPIO.OUT)` : null,
    sourceIds:PIN_NUMBERING_SOURCES.map(source => source.id),
  };
}

/** Actual wires touching the Pi header, not a generated recommended circuit. */
export function boardConnectionRows(project = {}) {
  const board = getBoardProfile(project.board);
  const components = new Map((project.components || []).map(part => [part.id, part]));
  const label = endpoint => {
    const [owner, terminal] = String(endpoint).split(':');
    if (owner === 'pi') {
      const pin = byPhysical.get(Number(terminal));
      return pin ? `${pin.label} · 物理 ${pin.physical}` : endpoint;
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
    const numbering = pinNumberingInfo(pin);
    const targetPin = typeof to === 'string' && to.startsWith('pi:') ? byPhysical.get(Number(to.slice(3))) : null;
    return [{id:wire.id || `wire_${index}`, endpoint, to, target:label(to), physical:pin.physical, bcm:pin.bcm, label:pin.label, kind:pin.kind, functions:info.functions, note:info.note,
      numbering, codeNumber:numbering.codeNumber, codeExample:numbering.codeExample,
      targetNumbering:targetPin ? pinNumberingInfo(targetPin) : null}];
  }).sort((a,b) => a.physical-b.physical);
}

export function boardGuideMarkdown({project = {}, code = '', lessonTitle = '我的实验'} = {}) {
  const board = getBoardProfile(project.board);
  const rows = boardConnectionRows(project);
  const guidance = hardwareGuidanceForBoard(code, board.id);
  const numberingExamples = [11,12,17].map(pinNumberingInfo);
  const wireCodeLabel = row => row.targetNumbering
    ? `起点：${row.numbering.codeLabel}；终点物理 ${row.targetNumbering.physical}：${row.targetNumbering.codeLabel}`
    : row.numbering.codeLabel;
  const lines = [
    `# ${board.shortName} · 实机操作说明`, '',
    `当前课程：${md(lessonTitle)}。目标配置：${board.ramLabel}。`, '',
    '本说明由当前项目的主板选择、实际导线和 Python 直接导入声明生成。请另外使用「下载 .py」保存当前源代码。', '',
    '## 当前主板', '',
    `- 处理器：${board.soc} · ${board.cpu}`,
    `- GPIO 控制器：${board.ioController}`,
    `- 主板供电：${board.powerInput}`,
    `- 排针：${board.headerNote}`, '',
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
    '## 本课当前直接接到排针的导线', '',
    '此表记录项目现有导线，不证明接线正确。与电路的「接线检查」一起使用。BCM / 物理针号在两代主板上对应相同。', '',
    '| 物理针号 | BCM / 功能 | 直接连接到 | gpiozero 整数编号 | 当前主板说明 |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map(row => `| ${row.physical} | ${md(row.label)} | ${md(row.target)} | ${md(wireCodeLabel(row))} | ${md(row.functions.join(' / ') || row.note)} |`),
    ...(rows.length ? [] : ['| — | — | 当前没有直接连接排针的导线 | — | 请先接线 |']),
    '', '## 当前源码的实机迁移提示', '',
    ...guidance.flatMap(note => [`### ${note.title}`, '', note.text, '']),
    '## 实机操作', '',
    ...board.runtime.guidance.map(text => `- ${text}`),
    '', '以下命令在真实 Raspberry Pi OS 终端执行。GPIO Zero 启动命令只用于使用 gpiozero 的程序，不会转换 RPi.GPIO 或模拟器专用代码。', '',
    ...board.runtime.commands.flatMap(item => [`### ${item.label}`, '', '```sh', item.command, '```', '', item.note, '']),
    '## Pi 4B / Pi 5 差异对照', '',
    '| 项目 | Pi 4B | Pi 5 | 操作建议 |',
    '| --- | --- | --- | --- |',
    ...BOARD_COMPARISON_ROWS.map(row => `| ${md(row.topic)} | ${md(row.pi4b)} | ${md(row.pi5)} | ${md(row.action)} |`),
    '', '## 模拟与实物的边界', '',
    board.simulationNote,
    '标准 GPIO 接线兼容不等于所有 HAT、内核驱动、底层寄存器程序或精确时序都兼容。电机和舵机仍需合适的驱动、电源与共地；GPIO 信号保持 3.3V。',
    '本说明不执行安装、不改写 Python，也不验证实物负载、电流容量、温升或精确时序。',
    '', '## 官方与库作者资料', '',
    ...[...BOARD_SOURCES, ...PIN_NUMBERING_SOURCES].map(source => `- [${source.title}](${source.url})`), ''
  ];
  return lines.join('\n');
}
