import { COMPONENTS } from './simulator.js?v=1.15.0';
import { getBoardProfile, boardPinInfo, BOARD_COMPARISON_ROWS, BOARD_SOURCES, hardwareGuidanceForBoard, normalizeBoardId } from './board-profiles.js?v=1.15.0';
import { BOARD_PIN_SETS, pinNumberLabel, isPiBoard } from './board-pins.js?v=1.15.0';


const md = value => String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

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
    return [{id:wire.id || `wire_${index}`, endpoint, to, target:label(to), physical:pin.physical, num:pin.num, label:pin.label, kind:pin.kind, functions:info.functions, note:info.note}];
  }).sort((a,b) => a.physical-b.physical);
}

export function boardGuideMarkdown({project = {}, code = '', lessonTitle = '我的实验'} = {}) {
  const board = getBoardProfile(project.board);
  const rows = boardConnectionRows(project);
  const guidance = hardwareGuidanceForBoard(code, board.id);
  const pi = isPiBoard(board.id);
  const lines = [
    `# ${board.shortName} · 实机操作说明`, '',
    `当前课程：${md(lessonTitle)}。目标配置：${board.ramLabel}。`, '',
    '本说明由当前项目的主板选择、实际导线和源码直接导入声明生成。请另外使用「下载 .py / .c / .cpp」保存当前源代码。', '',
    '## 当前主板', '',
    `- 处理器：${board.soc} · ${board.cpu}`,
    `- GPIO 控制器：${board.ioController}`,
    `- 主板供电：${board.powerInput}`,
    `- 排针：${board.headerNote}`, '',
    '## 本课当前直接接到排针的导线', '',
    `此表记录项目现有导线，不证明接线正确。与电路的「接线检查」一起使用。${pi ? 'BCM / 物理针号在两代主板上对应相同。' : '代码使用 ' + pinNumberLabel(board.id) + '。'}`,
    '',
    pi
      ? '| 物理针号 | BCM / 功能 | 直接连接到 | 当前主板说明 |\n| --- | --- | --- | --- |'
      : '| 物理针号 | 引脚 / 功能 | 直接连接到 | 当前主板说明 |\n| --- | --- | --- | --- |',
    ...rows.map(row => `| ${board.id==='xiao_s3'&&row.physical>14?'图号 ':''}${row.physical} | ${md(row.label)} | ${md(row.target)} | ${md(row.functions.join(' / ') || row.note)} |`),
    ...(rows.length ? [] : ['| — | — | 当前没有直接连接排针的导线 | 请先接线 |']),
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
    ...BOARD_SOURCES.map(source => `- [${source.title}](${source.url})`), ''
  ];
  return lines.join('\n');
}
