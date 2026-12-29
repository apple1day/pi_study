import { getBoardProfile } from './board-profiles.js?v=1.13.2-sense1';

/**
 * Board recognition artwork, not an engineering drawing or an extra circuit.
 * GPIO terminals belong to app.js: physical 1 starts at (108,272), pitch 19.
 * Interface positions were checked against the official Pi 4B / Pi 5 photos:
 * https://www.raspberrypi.com/documentation/computers/images/rpi4b.jpg
 * https://www.raspberrypi.com/documentation/computers/images/rpi5.jpg
 * Specifications: https://www.raspberrypi.com/documentation/computers/sbcs.html
 */

const isPiBoard = boardId => boardId === 'pi4b' || boardId === 'pi5';

const escapeXML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function label(x, y, value, size=10, fill='#d6e6d5', anchor='middle') {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${fill}" font-size="${size}" font-family="monospace">${escapeXML(value)}</text>`;
}

function part(boardId, partId, drawing) {
  const info=boardPartInfo(boardId,partId);
  return `<g class="board-port" data-board-part="${escapeXML(partId)}" role="button" tabindex="0" aria-label="${escapeXML(info.title+'，点击查看接口用途')}" style="cursor:pointer"><title>${escapeXML(info.title)}</title>${drawing}</g>`;
}

function usb(boardId, version, y) {
  const blue=version===3, fill=blue?'#246f9d':'#273932';
  return part(boardId,`usb${version}`,`<rect x="482" y="${y}" width="67" height="62" rx="3" fill="#b6c1ba" stroke="#71877a"/><path d="M489 ${y+5}h44m-44 51h44" stroke="#d8e1d9"/><rect x="528" y="${y+8}" width="22" height="21" rx="1" fill="${fill}"/><rect x="528" y="${y+34}" width="22" height="21" rx="1" fill="${fill}"/>${label(506,y+27,`USB ${version}`,9,'#465e4d')}${label(506,y+42,'× 2',9,'#607866')}`);
}

function ethernet(boardId, y) {
  return part(boardId,'ethernet',`<rect x="477" y="${y}" width="73" height="65" rx="3" fill="#bac5bd" stroke="#71877a"/><path d="M484 ${y+6}h48m-48 51h48" stroke="#dce4dc"/><rect x="531" y="${y+10}" width="20" height="45" rx="2" fill="#3e5145"/><rect x="533" y="${y+10}" width="5" height="5" fill="#e0cb68"/><rect x="545" y="${y+10}" width="4" height="5" fill="#9bc783"/>${label(504,y+30,'GbE',11,'#496451')}${label(504,y+44,'LAN',9,'#6a7e6d')}`);
}

function processor(board, x, y) {
  return part(board.id,'cpu',`<rect x="${x}" y="${y}" width="108" height="88" rx="4" fill="#8f9f96" stroke="#2c4935" stroke-width="2"/><rect x="${x+5}" y="${y+5}" width="98" height="78" rx="3" fill="#b8c4ba" stroke="#d1dad1"/>${label(x+54,y+28,'BROADCOM',11,'#4d6255')}${label(x+54,y+47,board.soc,12,'#425c4b')}${label(x+54,y+66,board.id==='pi5'?'Cortex-A76':'Cortex-A72',10,'#647867')}`);
}

function memory(board, x, y) {
  return part(board.id,'ram',`<rect x="${x}" y="${y}" width="76" height="47" rx="3" fill="#263d31" stroke="#1b3024"/>${label(x+38,y+19,board.id==='pi5'?'LPDDR4X':'LPDDR4',10,'#a8bcaa')}${label(x+38,y+36,board.ramLabel,12,'#d2e1ce')}`);
}

function ribbon(boardId, partId, x, y, height, name) {
  const contacts=Array.from({length:9},(_,i)=>`<path d="M${x+4} ${y+7+i*(height-14)/8}h10" stroke="#baa76c" stroke-width="1.5"/>`).join('');
  return part(boardId,partId,`<rect x="${x-4}" y="${y-3}" width="27" height="${height+6}" rx="2" fill="#263f2d"/><rect x="${x}" y="${y}" width="17" height="${height}" rx="2" fill="#e2dec1"/>${contacts}<rect x="${x+12}" y="${y}" width="7" height="${height}" rx="2" fill="#907b62"/>${label(x+9,y-9,name,8)}`);
}

function smallConnector(boardId, partId, x, y, width, name, contacts) {
  const pins=Array.from({length:contacts},(_,i)=>`<rect x="${x+6+i*(width-12)/contacts}" y="${y+5}" width="3" height="9" rx="1" fill="#b8a36b"/>`).join('');
  return part(boardId,partId,`<rect x="${x}" y="${y}" width="${width}" height="21" rx="3" fill="#e4dfbf" stroke="#a7a78d"/><rect x="${x+4}" y="${y+3}" width="${width-8}" height="13" rx="2" fill="#f5f0d6"/>${pins}${label(x+width/2,y-6,name,8)}`);
}

function commonPorts(board) {
  return part(board.id,'wireless',`<rect x="119" y="316" width="72" height="52" rx="4" fill="#a9b8a8" stroke="#5b7761"/><path d="M126 323h58v38" fill="none" stroke="#d8e1d2"/>${label(155,337,'Wi-Fi',11,'#5c755f')}${label(155,354,'Bluetooth',8,'#6c806b')}`)
    +part(board.id,'power',`<rect x="94" y="488" width="44" height="37" rx="6" fill="#b7c5bc" stroke="#748979"/><rect x="101" y="514" width="30" height="9" rx="4" fill="#536c5c"/>${label(116,482,'USB-C',8)}`)
    +part(board.id,'hdmi',`<rect x="185" y="492" width="38" height="31" rx="3" fill="#afbeb4" stroke="#698273"/><rect x="265" y="492" width="38" height="31" rx="3" fill="#afbeb4" stroke="#698273"/><path d="M191 516h26m54 0h26" stroke="#425e4d" stroke-width="4"/>${label(204,486,'HDMI 0',8)}${label(284,486,'HDMI 1',8)}`);
}

function pi4Drawing(board) {
  return processor(board,223,337)+memory(board,357,349)
    +ethernet(board.id,299)+usb(board.id,3,369)+usb(board.id,2,439)
    +ribbon(board.id,'dsi',91,331,66,'DSI')
    +ribbon(board.id,'csi',344,414,66,'CSI')
    +part(board.id,'audio',`<rect x="385" y="481" width="35" height="42" rx="3" fill="#283f30" stroke="#1b3022"/><rect x="391" y="485" width="23" height="12" fill="#8ca192"/><ellipse cx="403" cy="518" rx="13" ry="8" fill="#1d2c22" stroke="#829883" stroke-width="3"/>${label(403,475,'A/V',8)}`)
    +`<circle cx="79" cy="448" r="3" fill="#df8581"/>${label(88,451,'PWR',8,'#cfdfc9','start')}<circle cx="79" cy="462" r="3" fill="#8cc781"/>${label(88,465,'ACT',8,'#cfdfc9','start')}`
    +`<text x="130" y="450" class="board-wordmark">Raspberry Pi 4B</text>${label(131,465,'BCM2711 GPIO · 3.3V',9,'#c8dfc9','start')}`;
}

function pi5Drawing(board) {
  return processor(board,231,362)+memory(board,236,302)
    +part(board.id,'rp1',`<rect x="372" y="331" width="73" height="62" rx="3" fill="#293e32" stroke="#1c3023"/><path d="M379 336h58m-58 52h58" stroke="#3f5744"/>${label(408,356,'RP1',18,'#d7e1ce')}${label(408,374,'I/O',10,'#8ea58e')}`)
    +usb(board.id,2,299)+usb(board.id,3,369)+ethernet(board.id,439)
    +ribbon(board.id,'pcie',91,389,55,'PCIe')
    +ribbon(board.id,'mipi0',402,423,67,'CAM 0')
    +ribbon(board.id,'mipi1',441,423,67,'CAM 1')
    +`${label(430,509,'CAM / DISP',8,'#d6e6d5')}`
    +smallConnector(board.id,'fan',435,301,30,'FAN',4)
    +smallConnector(board.id,'rtc',149,493,25,'BAT',2)
    +smallConnector(board.id,'uart',233,496,24,'UART',3)
    +part(board.id,'power-button',`<rect x="62" y="452" width="19" height="22" rx="3" fill="#263c2d" stroke="#14291c"/><rect x="61" y="457" width="8" height="12" rx="3" fill="#d4dfcc"/>${label(88,464,'PWR',8,'#d6e6d5','start')}`)
    +`<text x="130" y="467" class="board-wordmark">Raspberry Pi 5</text>${label(131,389,'RP1 GPIO · 3.3V',8,'#c8dfc9','start')}`;
}

/** Return artwork only. app.js draws and owns all electrical terminals. */
export function boardDrawingSVG(boardId) {
  const board=getBoardProfile(boardId);
  const traces=Array.from({length:14},(_,i)=>`<path d="M${130+i*19} 293v${16+i%3*10}l${i%2?23:-23} 22v${41+i%2*24}" fill="none" stroke="#57915d" stroke-width="1.25" opacity=".55"/>`).join('');
  const holes=[[79,240],[516,240],[79,498],[516,498]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="7" fill="#c9cd87"/><circle cx="${x}" cy="${y}" r="4" fill="#eaf0e7"/>`).join('');
  if(boardId==='xiao_s3')return `<g data-board-id="xiao_s3" role="group" aria-label="XIAO ESP32-S3 Sense 接口展开图">
    <rect x="214" y="190" width="284" height="350" rx="20" fill="#173e42" stroke="#46878a" stroke-width="2"/>
    <rect x="319" y="178" width="74" height="35" rx="8" fill="#adc1c4"/>
    <rect x="327" y="185" width="58" height="13" rx="6" fill="#223437"/>
    <g text-anchor="middle" fill="#f0faf9" font-family="system-ui">
      <text x="356" y="232" font-size="13">XIAO ESP32-S3 Sense</text>
      <rect x="308" y="268" width="96" height="92" rx="7" fill="#315b60" stroke="#5b8389"/>
      <text x="356" y="312" font-size="14">S3R8</text><text x="356" y="334" font-size="11">3.3 V I/O</text>
      <path d="M240 416H393V527H240Z" fill="#102f34"/>
      <text x="310" y="436" font-size="11">背面 / 内部网络</text>
      <text x="347" y="474" font-size="12" fill="#a3dfce">Sense · B2B</text>
      <text x="347" y="511" font-size="12" fill="#a3dfce">USB-C · PHY</text>
    </g>
    <text x="224" y="565" class="svg-sub">接口展开示意 · 按名称接线，非焊盘位置图</text>
  </g>`;
  if(boardId==='uno')return unoDrawing(board);
  if(boardId==='esp32')return esp32Drawing(board);
  if(boardId==='stm32f103c8')return stm32Drawing(board);
  if(boardId==='pico')return picoDrawing(board);
  return `<g data-board-id="${board.id}" role="group" aria-label="${escapeXML(board.shortName+' 主板结构示意图')}">
    <text x="70" y="202" class="board-caption">主板俯视图 · USB / 网口朝右 · 教学布局，非比例</text>
    <g filter="url(#boardShadow)"><rect x="65" y="224" width="470" height="294" rx="15" fill="${board.id==='pi5'?'#347b4d':'#367746'}" stroke="#2a633d" stroke-width="2"/></g>
    ${traces}${holes}
    ${part(board.id,'header','<rect x="93" y="233" width="393" height="51" rx="3" fill="#172b20" stroke="#102118"/>')}
    <path d="M88 269l-7-5v10z" fill="#f2df91"/><text x="73" y="291" class="board-part-label">PIN 1</text>
    ${commonPorts(board)}${board.id==='pi5'?pi5Drawing(board):pi4Drawing(board)}
    <text x="70" y="552" class="svg-sub">代码使用 BCM 编号，导线连接物理针脚</text>
    <text x="70" y="572" class="svg-sub">点击针脚接线 · 点击板载接口查看用途（仅位置教学）</text>
  </g>`;
}

function headerRail(boardId, x, yTop, count, pitch) {
  const h = count * pitch + 30;
  return `<g>${part(boardId,'header',`<rect x="${x-14}" y="${yTop-16}" width="28" height="${h}" rx="3" fill="#172b20" stroke="#102118"/>`)}<path d="M${x-20} ${yTop+10}l-7-5v10z" fill="#f2df91"/><text x="${x-26}" y="${yTop+27}" class="board-part-label" text-anchor="end">PIN 1</text></g>`;
}

function builtinLed(boardId, num, x, y, activeLow, labelText) {
  return `<g data-builtin-led="${num}" data-active-low="${activeLow?'1':'0'}"><circle cx="${x}" cy="${y}" r="6" fill="#12302a" stroke="#0e241f"/><text x="${x}" y="${y+20}" class="board-part-label">板载 LED${labelText?' · '+labelText:''}</text></g>`;
}

function chipPart(boardId, partId, x, y, w, h, fill, stroke, title) {
  return part(boardId, partId, `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="2"/><text x="${x+w/2}" y="${y+h/2+5}" text-anchor="middle" fill="#e2ece4" font-size="12" font-family="monospace">${escapeXML(title)}</text>`);
}

function usbPart(boardId, partId, x, y, w, labelText) {
  return part(boardId, partId, `<rect x="${x}" y="${y}" width="${w}" height="26" rx="4" fill="#b6c1ba" stroke="#71877a"/><path d="M${x+5} ${y+6}h${w-10}" stroke="#d8e1d9"/><rect x="${x+w-16}" y="${y+6}" width="12" height="14" rx="1" fill="#273932"/>${label(x+w/2,y-5,labelText,8)}`);
}

function unoDrawing(board) {
  return `<g data-board-id="uno" role="group" aria-label="Arduino UNO 主板结构示意图">
    <text x="70" y="202" class="board-caption">主板俯视图 · USB 朝下 · 教学布局，非比例</text>
    <g filter="url(#boardShadow)"><rect x="65" y="224" width="470" height="294" rx="15" fill="#0b5c86" stroke="#084a6c" stroke-width="2"/></g>
    <text x="150" y="300" class="board-wordmark">Arduino UNO</text>
    ${headerRail('uno',132,252,13,20)}
    ${headerRail('uno',466,244,16,17)}
    ${chipPart('uno','chip',205,330,160,80,'#24313a','#16232b','ATmega328P')}
    ${usbPart('uno','usb',255,476,80,'USB-B')}
    ${part('uno','power-jack',`<circle cx="368" cy="488" r="13" fill="#1e3038" stroke="#141f26"/><circle cx="368" cy="488" r="6" fill="#4a5d66"/><text x="368" y="516" text-anchor="middle" class="board-part-label">DC 7–12V</text>`)}
    ${builtinLed('uno',13,300,428,false,'D13')}
    <text x="70" y="552" class="svg-sub">代码使用 D0–D13 / A0–A5 编号，导线连接物理针脚</text>
    <text x="70" y="572" class="svg-sub">点击针脚接线 · 点击板载接口查看用途（仅位置教学）</text>
  </g>`;
}

function esp32Drawing(board) {
  return `<g data-board-id="esp32" role="group" aria-label="ESP32 DevKit 主板结构示意图">
    <text x="70" y="202" class="board-caption">主板俯视图 · USB 朝下 · 教学布局，非比例</text>
    <g filter="url(#boardShadow)"><rect x="65" y="224" width="470" height="294" rx="15" fill="#21242e" stroke="#15171f" stroke-width="2"/></g>
    <text x="150" y="290" class="board-wordmark">ESP32 DevKit</text>
    ${headerRail('esp32',132,248,15,19)}
    ${headerRail('esp32',466,248,15,19)}
    ${part('esp32','module',`<rect x="215" y="320" width="140" height="120" rx="6" fill="#8f979e" stroke="#5c636b"/><rect x="222" y="327" width="126" height="106" rx="4" fill="#c3c9cd" stroke="#a7adb1"/><text x="285" y="386" text-anchor="middle" fill="#5a626a" font-size="11" font-family="monospace">ESP32-WROOM-32</text>`)}
    ${usbPart('esp32','usb',255,476,80,'micro-USB')}
    ${builtinLed('esp32',2,290,470,false,'GPIO2')}
    <text x="70" y="552" class="svg-sub">代码使用 GPIO 编号，导线连接物理针脚</text>
    <text x="70" y="572" class="svg-sub">点击针脚接线 · 点击板载接口查看用途（仅位置教学）</text>
  </g>`;
}

function stm32Drawing(board) {
  return `<g data-board-id="stm32f103c8" role="group" aria-label="STM32 Blue Pill 主板结构示意图">
    <text x="70" y="202" class="board-caption">主板俯视图 · USB 朝下 · 教学布局，非比例</text>
    <g filter="url(#boardShadow)"><rect x="65" y="224" width="470" height="294" rx="15" fill="#2a5aa8" stroke="#1f4482" stroke-width="2"/></g>
    <text x="150" y="288" class="board-wordmark">STM32 Blue Pill</text>
    ${headerRail('stm32f103c8',132,244,20,13.5)}
    ${headerRail('stm32f103c8',466,244,20,13.5)}
    ${chipPart('stm32f103c8','chip',240,340,120,80,'#18222c','#0e141b','STM32F103C8T6')}
    ${usbPart('stm32f103c8','usb',255,476,80,'micro-USB')}
    ${builtinLed('stm32f103c8',32,290,320,true,'PC13 低电平')}
    <text x="70" y="552" class="svg-sub">代码使用 Arduino 核心引脚号（PA0=0 … PC15=34），导线连接物理针脚</text>
    <text x="70" y="572" class="svg-sub">点击针脚接线 · 点击板载接口查看用途（仅位置教学）</text>
  </g>`;
}

function picoDrawing(board) {
  return `<g data-board-id="pico" role="group" aria-label="Raspberry Pi Pico 主板结构示意图">
    <text x="70" y="202" class="board-caption">主板俯视图 · USB 朝左 · 教学布局，非比例</text>
    <g filter="url(#boardShadow)"><rect x="65" y="224" width="470" height="294" rx="15" fill="#0f7a48" stroke="#0b5f38" stroke-width="2"/></g>
    <text x="150" y="290" class="board-wordmark">Raspberry Pi Pico</text>
    ${headerRail('pico',132,244,20,13.5)}
    ${headerRail('pico',466,244,20,13.5)}
    ${chipPart('pico','chip',250,360,90,60,'#3d4348','#272c31','RP2040')}
    ${usbPart('pico','usb',150,470,80,'micro-USB')}
    ${part('pico','bootsel',`<rect x="330" y="330" width="46" height="22" rx="3" fill="#e2dec1" stroke="#a7a78d"/><text x="353" y="345" text-anchor="middle" fill="#6a6250" font-size="8" font-family="monospace">BOOTSEL</text>`)}
    ${builtinLed('pico',25,240,480,false,'GP25')}
    <text x="70" y="552" class="svg-sub">代码使用 GP 编号，导线连接物理针脚</text>
    <text x="70" y="572" class="svg-sub">点击针脚接线 · 点击板载接口查看用途（仅位置教学）</text>
  </g>`;
}

/** Plain text paragraphs: callers should escape them before rendering HTML. */
export function boardPartInfo(boardId, partId) {
  const board=getBoardProfile(boardId), pi5=board.id==='pi5';
  const info={
    header:{title:'标准 40 针 GPIO 排针',text:[board.headerNote,'物理 1 针由三角标记指出。代码中的 GPIO17 对应物理 11 针；电源、GND 和可编程 GPIO 要分清。两代都是 3.3V 逻辑，GPIO 不耐 5V；电机、舵机仍须按负载选择驱动与独立供电。点击单个针脚可接线。']},
    cpu:{title:`${board.soc} 主处理器`,text:[`${board.shortName} 使用 ${board.soc}，包含${board.cpu}。${pi5?'排针的 GPIO、I²C、SPI 等 I/O 主要由旁边的 RP1 提供。':'排针 GPIO 外设属于 BCM2711。'}`,`${board.simulationNote} 浏览器执行的是教学 Python 子集；切换主板不会让小车因 CPU 型号变化而自动变快。`]},
    ram:{title:`${board.ramLabel} ${pi5?'LPDDR4X':'LPDDR4'} 内存`,text:[`这里展示 ${board.shortName} 的 ${board.ramLabel} 参考配置，真实内存用于操作系统与程序的数据。容量不改变 40 针 GPIO 的位置。`,'本实验台不分配或仿真整块板载内存，也不依据该容量限制教学程序。主板切换保留你的课程、接线与源码。']},
    wireless:{title:'Wi-Fi / 蓝牙无线模块',text:['用于连接无线网络以及蓝牙键盘、鼠标等设备。它是主板自带模块，无需把无线信号接到本课的 GPIO 元件上。','此处用于识别器件位置；浏览器没有模拟无线电、网络配对、远程 GPIO 或操作系统网络配置。']},
    usb2:{title:'两个 USB 2.0 接口',text:[`黑色接口可连接键盘、鼠标等 USB 外设。GPIO 位于上方时，${pi5?'Pi 5 的 USB 2.0 位于右侧上部；Pi 4B 同位置是网口。':'Pi 4B 的 USB 2.0 位于右侧下部；Pi 5 将它移到了上部。'}`,`${board.usbPower} 这里不模拟 USB 协议、设备枚举或热插拔；它们不是可点击接线的 GPIO 端子。`]},
    usb3:{title:'两个 USB 3.0 接口',text:['蓝色接口适合 USB 存储等需要更高传输带宽的设备。两代均在右侧中部；USB 2.0 和以太网接口在两代中的上下位置不同。',`${board.usbPower} 本实验台只展示接口位置，不模拟 USB 数据、磁盘或 USB 电流分配。`]},
    ethernet:{title:'千兆以太网接口',text:[`用网线连接路由器、交换机或局域网。GPIO 位于上方时，它在 ${pi5?'Pi 5 的右侧下部；Pi 4B 在右侧上部。':'Pi 4B 的右侧上部；Pi 5 在右侧下部。'}`,'此接口不直接连接 LED、舵机或电机。当前实验台不模拟以太网、IP 地址、SSH 或网络寻路；小车的 A* 寻路是在教学地图中运行。']},
    power:{title:'USB-C 主板电源接口',text:[`${board.powerInput}。${pi5?'使用可提供所需 5V 电流的兼容电源与线缆；额定总瓦数相同不代表支持所需供电档。':'真实连接多个外设时，仍需按总负载核对电源与线缆。'}`,`${board.usbPower} 模拟器不计算 USB-PD 协商、供电瞬态或欠压。点击这个接口查看说明，不会给虚拟元件增添电源线路。`]},
    hdmi:{title:'双 micro-HDMI 显示接口',text:['用于连接外部显示器，通过 HDMI 传输数字视频及音频。它们不同于连接摄像头或小型显示屏的 MIPI 排线接口。','当前实验台不模拟桌面、显卡、视频输出或 HDMI 握手。GPIO 上的 OLED、LCD 等元件有各自的接线与模拟范围。']},
  };
  if(pi5) Object.assign(info,{
    rp1:{title:'RP1 I/O 控制器',text:['RP1 为 Pi 5 管理标准排针 GPIO 以及多种 I/O 外设。常见接线可沿用 Pi 4B 的物理针号与 BCM 编号，底层寄存器和部分复用功能却不同。','实机建议使用当前系统支持的 GPIO Zero + lgpio。不要依赖原 RPi.GPIO 的旧寄存器访问，也不要固定 gpiochip4 或 gpiochip0。本实验台不模拟 RP1 寄存器或精确时序。']},
    pcie:{title:'PCIe 2.0 x1 排线接口',text:['这是 16 针 FFC 接口，可经匹配的 HAT 或转接板连接 NVMe SSD 等 PCIe 设备。Pi 4B 没有这个外露接口，不能把它当成摄像头排线口。','位置用于认识 Pi 5 的扩展方式；本实验台不模拟 PCIe、NVMe、系统启动或扩展板驱动。实际连接应匹配排线与转接板规格。']},
    mipi0:{title:'CAM / DISP 0：摄像头或显示接口',text:[board.cameraDisplay,'与 Pi 4B 的独立 15 针 CSI / DSI 接口不同，不能仅凭排线外观直接互换。实际连接前断电并核对方向、针数及转接线；本实验台不模拟相机、显示数据或驱动。']},
    mipi1:{title:'CAM / DISP 1：摄像头或显示接口',text:['第二个 22 针、4-lane MIPI 接口同样可配置为摄像头或显示输出；两口可连接两个摄像头、两个显示器，或各一个。','这里不作为普通 GPIO 端子，也不模拟图像识别或视频传输。实机需要匹配相机 / 显示器、排线与系统配置；本课小车不会自动获得摄像头视觉。']},
    fan:{title:'四针专用 PWM 风扇接口',text:['连接兼容的 Pi 5 主动散热器或机箱风扇，实机系统可依据温度调速。它位于 GPIO 右端与 USB 2.0 之间，区别于 Pi 4B 从排针取电的风扇方案。','风扇与 USB 外设共享供电预算。这里不模拟 CPU 发热、温度调速、转速反馈或风扇供电，也不能当作本课电机输出端子。']},
    rtc:{title:'BAT：RTC 备份电池接口',text:['两针接口连接匹配的备份电池，使 Pi 5 的板载实时时钟在主电源断开后仍能保持时间。电池为时钟备份，不是为整块树莓派或电机供电。','Pi 4B 没有这个板载 RTC 电池接口；需要时可另接兼容 RTC 模块。本实验台不模拟电池电量、充电或实时时钟。']},
    uart:{title:'独立三针调试 UART',text:['位于两个 micro-HDMI 之间。Pi 5 默认主串口 /dev/serial0 对应这里的 UART10（通常为 /dev/ttyAMA10），不是 40 针排针上的物理 8 / 10。','排针 GPIO14 / 15 仍可另行配置 RP1 UART0，例如按系统文档启用 uart0-pi5 overlay。真实串口须匹配 3.3V 电平与 TX / RX / GND；本实验台不模拟串口传输或系统控制台。']},
    'power-button':{title:'板载电源按钮',text:['Pi 5 增加了板载电源按钮，配合电源管理和操作系统进行开机、唤醒或关机操作。Pi 4B 没有这个同位置的板载按钮。','此处只说明真实主板的操作差异。点击图中的按钮不会运行或停止教学程序；实验仍使用代码区的“运行”“停止”按钮。']},
  });
  else Object.assign(info,{
    dsi:{title:'15 针 DSI 显示排线接口',text:['Pi 4B 左侧的 15 针、2-lane DSI 接口用于兼容的显示屏。它与摄像头 CSI 接口职责分开；Pi 5 改为两个可配置为摄像头或显示的 22 针接口。','实机连接前断电并核对屏幕、排线与方向。本实验台只展示接口位置，不模拟 MIPI 显示数据或屏幕驱动。']},
    csi:{title:'15 针 CSI 摄像头排线接口',text:['Pi 4B 的 15 针、2-lane CSI 接口用于兼容摄像头。Pi 5 使用 22 针 CAM / DISP 接口，迁移时需要匹配相机端与主板端的排线。','本实验台不模拟相机采集、图像处理或视觉寻路。小车课程使用已有的距离传感器或教学地图，不能从此接口直接获得真实图像。']},
    audio:{title:'3.5 mm 音频 / 复合视频接口',text:['Pi 4B 的四极 3.5 mm 插孔可输出立体声音频及复合视频。Pi 5 取消了这一插孔，可按需要使用 HDMI、USB 等适配的音频输出方式。','这里用于识别主板差异，不模拟音频或复合视频。课程中的蜂鸣器通过 GPIO 元件模型学习控制，并不连接这个插孔。']},
  });
  if(partId==='usb') return {title:'USB 2.0 / USB 3.0 接口',text:['黑色为 USB 2.0，蓝色为 USB 3.0。两代均有各两个接口，但 USB 2.0 和以太网的上下位置互换。',`${board.usbPower} 当前实验台不模拟 USB 数据或设备枚举。`]};
  if(!isPiBoard(board.id)) {
    const other = {
      header:{title:'排针（数字 / 模拟 / 电源）',text:[board.headerNote,'排针按物理位置编号。代码使用主板的原生引脚编号（Uno 用 D0–D13 / A0–A5，ESP32 用 GPIO 编号，Pico 用 GP 编号，Blue Pill 用 Arduino 核心引脚号）；点击单个针脚可接线。']},
      chip:{title:`${board.soc} 主芯片`,text:[`${board.shortName} 使用 ${board.soc}（${board.cpu}）。${board.ioController}。`,`${board.simulationNote} 浏览器执行的是教学子集，不仿真指令集、时钟与外设寄存器。`]},
      usb:{title:'USB 接口',text:[`${board.powerInput}。USB 兼作供电与程序下载 / 调试串口。`,`${board.usbPower} 这里不模拟 USB 协议、下载流程或串口输出。`]},
      module:{title:'ESP32-WROOM-32 模组',text:['板载模组内含 ESP32 芯片、晶振与天线等。GPIO 编号直接对应模组引脚。','本实验台只展示模组位置，不模拟 Wi-Fi / 蓝牙射频、天线匹配或固件分区。']},
      'power-jack':{title:'DC 电源插孔',text:['Uno 可经 DC 插孔输入 7–12V，由板载稳压器转换后供 5V 使用。','教学模型不计算稳压效率、电流预算或发热；大负载建议独立供电。']},
      bootsel:{title:'BOOTSEL 按键',text:['Pico 按住 BOOTSEL 插入 USB 可进入 UF2 下载模式，用于烧录 MicroPython 等固件。','这里只展示位置；教学程序不模拟固件烧录或文件系统。']},
      led:{title:'板载 LED',text:['部分开发板把 LED 直接连在某个引脚上：Uno 是 D13、ESP32 是 GPIO2、Pico 是 GP25、Blue Pill 是 PC13（低电平点亮）。','教学模拟中，程序驱动对应引脚时板载 LED 同步点亮；它不占用外部导线。']},
    };
    if(Object.hasOwn(other,partId))return other[partId];
  }
  return typeof partId==='string'&&Object.hasOwn(info,partId)?info[partId]:{title:`${board.shortName} 主板结构`,text:[board.headerNote,'这是一张教学布局示意图，不按工程比例绘制。排针可用于实验接线；其他板载器件只提供用途和实机操作说明，不模拟相应协议、操作系统或硬件性能。']};
}
