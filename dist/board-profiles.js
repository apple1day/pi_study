/**
 * Teaching board profiles, not CPU/OS emulation.
 * Both boards use the same standard 40-pin power/GND/BCM endpoint mapping.
 * Real-machine notes are kept separate from the browser's Python subset.
 */
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

export const DEFAULT_BOARD_ID = 'pi4b';

export const BOARD_SOURCES = freeze([
  {id:'sense',title:'Seeed Studio XIAO ESP32-S3 Sense 引脚和供电',url:'https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/'},
  {id:'s3-host',title:'Espressif USB Host · ESP32-S3',url:'https://docs.espressif.com/projects/esp-usb/en/latest/esp32s3/usb_host.html'},
  {id:'pi4-product',title:'Raspberry Pi 4 Model B 官方规格',url:'https://www.raspberrypi.com/products/raspberry-pi-4-model-b/'},
  {id:'pi5-product',title:'Raspberry Pi 5 官方规格',url:'https://www.raspberrypi.com/products/raspberry-pi-5/'},
  {id:'pi-hardware',title:'Raspberry Pi 官方硬件、GPIO 与供电',url:'https://www.raspberrypi.com/documentation/computers/raspberry-pi.html'},
  {id:'pi-configuration',title:'Raspberry Pi 官方接口与串口配置',url:'https://www.raspberrypi.com/documentation/computers/configuration.html'},
  {id:'bcm2711-peripherals',title:'BCM2711 外设手册与 GPIO 复用表',url:'https://datasheets.raspberrypi.com/bcm2711/bcm2711-peripherals.pdf'},
  {id:'rp1-peripherals',title:'RP1 外设手册与 GPIO 复用表',url:'https://pip-assets.raspberrypi.com/categories/892-raspberry-pi-5/documents/RP-008370-DS-1-rp1-peripherals.pdf?disposition=inline'},
  {id:'pi-overlays',title:'Raspberry Pi 官方设备树 overlay 参数',url:'https://github.com/raspberrypi/firmware/blob/master/boot/overlays/README'},
  {id:'gpiozero-pins',title:'GPIO Zero 引脚后端与 LGPIOFactory',url:'https://gpiozero.readthedocs.io/en/stable/api_pins.html'},
  {id:'gpiozero-install',title:'GPIO Zero 安装说明',url:'https://gpiozero.readthedocs.io/en/stable/installing.html'},
  {id:'rpi-lgpio-install',title:'rpi-lgpio 安装与 RPi.GPIO 命名冲突',url:'https://rpi-lgpio.readthedocs.io/en/latest/install.html'},
  {id:'rpi-lgpio-differences',title:'rpi-lgpio 与 RPi.GPIO 的差异',url:'https://rpi-lgpio.readthedocs.io/en/latest/differences.html'},
  {id:'uno-product',title:'Arduino UNO R3 官方产品页',url:'https://www.arduino.cc/en/hardware'},
  {id:'arduino-language',title:'Arduino 语言参考（pinMode / digitalWrite / analogWrite）',url:'https://www.arduino.cc/reference/en/'},
  {id:'esp32-product',title:'乐鑫 ESP32 产品与数据手册',url:'https://www.espressif.com/en/products/socs/esp32'},
  {id:'esp32-pinout',title:'ESP32 DevKit 常用引脚与限制',url:'https://docs.espressif.com/projects/esp-idf/en/latest/esp32/api-reference/peripherals/gpio.html'},
  {id:'micropython-docs',title:'MicroPython 官方文档（machine.Pin / PWM / ADC）',url:'https://docs.micropython.org/en/latest/library/machine.html'},
  {id:'stm32-product',title:'STM32F103C8T6 产品页',url:'https://www.st.com/en/microcontrollers-microprocessors/stm32f103c8.html'},
  {id:'stm32duino',title:'STM32duino Arduino 核心与 Blue Pill 支持',url:'https://github.com/stm32duino/Arduino_Core_STM32'},
  {id:'pico-product',title:'Raspberry Pi Pico 官方产品页',url:'https://www.raspberrypi.com/products/raspberry-pi-pico/'},
  {id:'pico-pinout',title:'Pico 官方引脚图（GP0–GP28）',url:'https://www.raspberrypi.com/documentation/microcontrollers/raspberry-pi-pico.html'},
]);

const gpiozeroCommands = () => [
  {
    label:'实机终端：安装 GPIO Zero 与 lgpio',
    command:'sudo apt update\nsudo apt install python3-gpiozero python3-lgpio',
    note:'用于 Raspberry Pi OS 的系统 Python；采用与当前系统及内核匹配的软件包。浏览器教学运行器不执行这些终端命令。',
  },
  {
    label:'实机终端：查询已安装后端版本',
    command:'python3 -c \'from importlib.metadata import version; print("gpiozero", version("gpiozero")); print("lgpio", version("lgpio"))\'',
    note:'版本不符合当前主板或 GPIO 芯片识别失败时，先检查系统与软件包更新。不要直接复制固定 gpiochip 编号。',
  },
  {
    label:'实机终端：运行 gpiozero 程序',
    command:'GPIOZERO_PIN_FACTORY=lgpio python3 main.py',
    note:'只为使用 gpiozero 的程序选择 lgpio 后端；不会把原 RPi.GPIO 程序转换为 Pi 5 兼容程序。也可由新版 GPIO Zero 自动选择可用后端。',
  },
];

export const BOARD_PROFILES = freeze([
  {
    id:'pi4b',name:'Raspberry Pi 4 Model B',shortName:'Raspberry Pi 4B',ramLabel:'4 GB',
    soc:'BCM2711',cpu:'四核 Arm Cortex-A72',ioController:'BCM2711 GPIO',
    powerInput:'USB-C · 推荐 5.1V / 3A 电源',
    usbPower:'USB 外设共用供电预算，不能把 GPIO 或排针当作大负载电源。',
    cameraDisplay:'独立的 15 针 CSI 摄像头口与 15 针 DSI 显示口，各为 2-lane。',
    audio:'有 3.5mm 音频 / 复合视频插孔。',
    extras:'40 针排针、双 micro-HDMI、USB 与以太网；无 Pi 5 的专用风扇、RTC 电池和 PCIe FPC 接口。',
    headerNote:'标准 40 针：GPIO 使用 BCM 编号与 3.3V 逻辑；与 Pi 5 的电源、GND 和 BCM 位置一致。',
    simulationNote:'4GB 是目标配置标注。本实验台不启动 BCM2711、操作系统或模拟 4GB 内存。',
    runtime:{
      recommendedApi:'gpiozero',pinFactory:'lgpio（GPIO Zero 后端）',
      guidance:[
        '本实验的 gpiozero 源码使用 BCM 编号。Pi 4B 与 Pi 5 的基础 LED、按钮、舵机控制接线可保持一致。',
        '在真实 Pi 4B 上，GPIO Zero 可使用多个受支持的本地后端；本指南选择 lgpio，方便与 Pi 5 使用同一套上层 API。',
        '原 RPi.GPIO 支持 Pi 4 系列，但软件包、系统版本、权限和复用配置仍需核对。模拟器的 RPi.GPIO 教学子集不是实机驱动。',
        'I²C / SPI 需要在实机系统中启用相应接口。UART 的设备节点受蓝牙及配置影响；不要把设备节点名称当作固定接线。',
      ],
      commands:gpiozeroCommands(),
    },
  },
  {
    id:'pi5',name:'Raspberry Pi 5',shortName:'Raspberry Pi 5',ramLabel:'4 GB',
    soc:'BCM2712',cpu:'四核 Arm Cortex-A76',ioController:'RP1 I/O 控制器',
    powerInput:'USB-C · 推荐 5.1V / 5A USB-PD 电源',
    usbPower:'USB 外设与专用风扇共享电流预算：使用 3A 电源时默认 600mA；识别到合适的 5A 电源后可提高到 1.6A。',
    cameraDisplay:'两个 22 针、4-lane MIPI 接口，每个可配置为 CSI 摄像头或 DSI 显示；排线需按两端接口匹配。',
    audio:'取消 3.5mm 音频 / 复合视频插孔，可使用 HDMI、USB 等适配音频输出。',
    extras:'新增电源按钮、4 针风扇口、RTC 电池口、PCIe FPC 与独立 3 针调试 UART；USB / 网口布局有变化。',
    headerNote:'标准 40 针的电源、GND 和 BCM 位置保持兼容；排针 GPIO 由 RP1 管理，实机访问后端与部分复用配置不同。',
    simulationNote:'官方名称是 Raspberry Pi 5。本实验台保留 4GB 参考配置，不模拟 BCM2712、RP1 时序、操作系统或内存容量。',
    vref:3.3,
    runtime:{
      recommendedApi:'gpiozero',pinFactory:'lgpio（GPIO Zero 后端）',
      guidance:[
        '推荐使用当前系统支持的新版 GPIO Zero 与 lgpio。GPIO Zero 的可用后端中，lgpio 支持 Pi 5 的 RP1 GPIO。',
        '不要继续依赖原 RPi.GPIO 对旧 Broadcom GPIO 寄存器的访问方式。设置 GPIOZERO_PIN_FACTORY 只影响 gpiozero，不能修复原 RPi.GPIO。',
        '需要保留 import RPi.GPIO 的旧代码时，可单独评估 rpi-lgpio 兼容层。它与原 RPi.GPIO 提供同名模块，不能在同一 Python 环境混装；去抖与资源占用等行为也有差异。',
        '不要固定 gpiochip4 或 gpiochip0。GPIO 芯片编号会随内核与系统变化，应使用能识别当前主板的后端版本。',
        '默认 /dev/serial0 指向独立调试 UART（UART10），不是排针 8 / 10。使用 GPIO14 / GPIO15 的 RP1 UART 时需按当前系统文档配置。',
      ],
      commands:gpiozeroCommands(),
    },
  },
  {
    id:'uno',name:'Arduino UNO R3',shortName:'Arduino UNO',ramLabel:'ATmega328P',
    soc:'ATmega328P',cpu:'8 位 AVR @ 16 MHz',ioController:'ATmega328P 数字 / 模拟引脚',
    powerInput:'USB-B 或 DC 插孔（推荐 7–12V）',
    usbPower:'5V 引脚来自板载稳压或 USB；负载电流按稳压器能力评估。',
    cameraDisplay:'无板载显示 / 摄像头接口。',
    audio:'无板载音频输出。',
    extras:'14 路数字引脚（D0–D13，其中 6 路 PWM）、6 路模拟输入（A0–A5，可作数字引脚 14–19）。',
    headerNote:'GPIO 为 5V 逻辑（教学模拟按 5V 参考，输入阈值不同）；D13 与板载 LED 相连。',
    simulationNote:'教学模型使用 D0–D13 / A0–A5 编号，不仿真 AVR 指令集、bootloader 或 Fuse 位。',
    vref:5,
    builtinLed:{num:13,activeLow:false},
    runtime:{
      apiFile:'ino 文件',toolchain:'Arduino IDE', recommendedApi:'Arduino C++（setup / loop）',pinFactory:'Arduino 核心库（digitalWrite 等）',
      guidance:[
        '本实验台的教学子集支持 setup() / loop() 与 pinMode、digitalWrite、digitalRead、delay、analogWrite、analogRead。',
        '真机在 Arduino IDE 中选择 Arduino UNO，通过 USB 上传；D13 与板载 LED 连接，写 HIGH 点亮。',
        'Uno 的 GPIO 是 5V 逻辑；3.3V 器件需要电平匹配，LED 仍按电流选限流电阻。',
      ],
      commands:[
        {label:'Arduino IDE 工作流',command:'1. 安装 Arduino IDE\n2. 工具 → 开发板 → Arduino UNO\n3. 用 USB 连接并选择端口\n4. 点击“上传”（→）',note:'教学运行器不执行上传；真机编译与烧录在 Arduino IDE 中完成。'},
      ],
    },
  },
  {
    id:'esp32',name:'ESP32 DevKit V1（30 针）',shortName:'ESP32 DevKit',ramLabel:'双核 Xtensa LX6',
    soc:'ESP32-WROOM-32',cpu:'双核 Xtensa LX6 @ 240 MHz',ioController:'ESP32 GPIO / ADC / DAC',
    powerInput:'micro-USB · 5V；3V3 由板载稳压提供',
    usbPower:'USB 仅供电与串口下载；大负载使用独立电源并共地。',
    cameraDisplay:'无板载显示 / 摄像头接口。',
    audio:'无板载音频接口。',
    extras:'30 针开发板，GPIO 编号直接用于代码；部分引脚在上电时有电平要求（EN、GPIO0 下载模式）。',
    headerNote:'GPIO 为 3.3V 逻辑；VP / VN（GPIO36 / 39）仅输入。GPIO2 与板载蓝色 LED 相连。',
    simulationNote:'教学模型使用 GPIO 编号与 MicroPython / Arduino 风格 API，不仿真 FreeRTOS、Wi-Fi 射频或 ESP-IDF。',
    vref:3.3,
    builtinLed:{num:2,activeLow:false},
    runtime:{
      apiFile:'main.py（MicroPython）或 ino 文件（Arduino）',toolchain:'Thonny / esptool 或 Arduino IDE', recommendedApi:'MicroPython（machine.Pin）或 Arduino C++',pinFactory:'machine.Pin / Arduino 核心',
      guidance:[
        'MicroPython：led = Pin(2, Pin.OUT)；Arduino：pinMode(2, OUTPUT)。两种方式在本实验台都可运行。',
        '真机使用 Thonny / esptool 烧录 MicroPython，或 Arduino IDE 选择 ESP32 Dev Module。',
        'ESP32 所有可编程引脚为 3.3V；VP / VN 只作输入，EN 与 GPIO0 与启动模式有关。',
      ],
      commands:[
        {label:'Arduino IDE 工作流',command:'1. 安装 ESP32 板卡包（开发板管理器）\n2. 选择 “ESP32 Dev Module”\n3. 连接 USB，选择端口并上传',note:'部分板子需要按住 BOOT（GPIO0）进入下载模式。'},
        {label:'MicroPython 工作流',command:'1. esptool.py 擦除并烧录 MicroPython 固件\n2. Thonny / mpremote 连接 REPL\n3. 上传 main.py 并运行',note:'教学运行器不执行这些命令；它模拟 main.py 的教学子集。'},
      ],
    },
  },
  {
    id:'stm32f103c8',name:'STM32F103C8T6 Blue Pill',shortName:'STM32 Blue Pill',ramLabel:'STM32F103C8T6',
    soc:'STM32F103C8T6',cpu:'Arm Cortex-M3 @ 72 MHz',ioController:'GPIO 端口 A / B / C',
    powerInput:'micro-USB · 5V；板上 3V3 稳压',
    usbPower:'USB 供电 / 下载；负载使用独立电源并共地。',
    cameraDisplay:'无板载显示 / 摄像头接口。',
    audio:'无板载音频接口。',
    extras:'40 针排针：PA0–PA15、PB0–PB15、PC13–PC15；PC13 与板载 LED 相连（低电平点亮）。',
    headerNote:'GPIO 为 3.3V 逻辑，部分引脚容忍 5V（教学模拟不区分）；PC13 板载 LED 低电平点亮。',
    simulationNote:'教学模型使用 Arduino 核心的引脚编号（PA0=0 … PC15=34），不仿真 Cortex-M3、HAL 寄存器或调试接口。',
    vref:3.3,
    builtinLed:{num:32,activeLow:true},
    runtime:{
      apiFile:'ino 文件',toolchain:'Arduino IDE（STM32 核心）或 PlatformIO', recommendedApi:'Arduino C++（setup / loop）',pinFactory:'STM32duino Arduino 核心',
      guidance:[
        '教学子集支持 setup() / loop() 与 pinMode、digitalWrite、delay；PC13（LED_BUILTIN）低电平点亮。',
        '真机在 Arduino IDE 安装 STM32duino 核心，选择 Blue Pill（F103C8），通过 ST-Link 或串口 bootloader 上传。',
        'Blue Pill 常见 PA 端口按 Arduino 核心编号 0–15，PB 为 16–31，PC13–15 为 32–34。',
      ],
      commands:[
        {label:'Arduino IDE 工作流',command:'1. 安装 STM32duino 板卡包\n2. 选择 “Generic STM32F1 series” → Blue Pill F103C8\n3. 连接 ST-Link / USB-TTL 并上传',note:'教学运行器不执行上传；板载 LED 低电平点亮，与 Uno 的 D13 相反。'},
      ],
    },
  },
  {
    id:'pico',name:'Raspberry Pi Pico',shortName:'Raspberry Pi Pico',ramLabel:'RP2040',
    soc:'RP2040',cpu:'双核 Arm Cortex-M0+ @ 133 MHz',ioController:'RP2040 GPIO（GP0–GP28）',
    powerInput:'micro-USB · 5V（VBUS）；板载 3V3 稳压',
    usbPower:'VBUS 来自 USB 5V；外部供电经 VSYS，注意与 USB 不要同时接。',
    cameraDisplay:'无板载显示 / 摄像头接口。',
    audio:'无板载音频接口。',
    extras:'40 针排针：GP0–GP28（GP26–28 可作 ADC）；GP25 与板载 LED 相连，不引出到排针。',
    headerNote:'GPIO 为 3.3V 逻辑；GP25 板载 LED 只能通过代码点亮。',
    simulationNote:'教学模型使用 GP 编号与 MicroPython（machine.Pin），不仿真 RP2040 双核、PIO 或 UF2 bootloader。',
    vref:3.3,
    builtinLed:{num:25,activeLow:false},
    runtime:{
      apiFile:'main.py',toolchain:'Thonny / mpremote（MicroPython）', recommendedApi:'MicroPython（machine.Pin）',pinFactory:'machine.Pin / PWM',
      guidance:[
        'led = Pin(25, Pin.OUT) 控制板载 LED；led = Pin("LED", Pin.OUT) 在真机 MicroPython 上等价。',
        '真机按住 BOOTSEL 插入 USB 进入 UF2 模式，拖入 MicroPython 固件；用 Thonny 上传 main.py。',
        '所有 GP 引脚为 3.3V；GP26–28 可作 ADC，板载 LED 在 GP25。',
      ],
      commands:[
        {label:'MicroPython 工作流',command:'1. 按住 BOOTSEL 插 USB，拖入 MicroPython UF2\n2. Thonny 选择解释器并连接\n3. 保存 main.py 到 Pico 并运行',note:'教学运行器模拟 main.py 的教学子集，不执行固件烧录。'},
      ],
    },
  },
  {
    id:'xiao_s3', name:'Seeed Studio XIAO ESP32-S3 Sense', shortName:'XIAO ESP32-S3 Sense',
    ramLabel:'8 MB PSRAM', soc:'ESP32-S3R8', cpu:'双核 Xtensa LX7', ioController:'ESP32-S3 GPIO',
    vref:3.3, pinModel:'14 个侧边焊盘 + 背面及接口网络',
    powerInput:'受保护的 1S 电池 → BAT±，5V 脚悬空',
    usbPower:'U 盘需独立升压、限流和防反灌。专用数据转接板隔离板端 VBUS。',
    cameraDisplay:'Sense 扩展板 + 配套摄像头排线，需完整 DVP 与 SCCB。',
    audio:'默认关闭 PDM 麦克风。', extras:'板载 LED 与 TF 片选共用 GPIO21。',
    headerNote:'1–14 对应主板 U9。15–22 只是接线图中的网络编号，按名称识别背面焊盘、USB-C 数据对和扩展座。请勿按数字焊线。',
    simulationNote:'仅检查接线和设置的驱动状态，不模拟枚举报文、真实影像、供电瞬态或磁盘速度。',
    runtime:{
      apiFile:'main/main.c', toolchain:'ESP-IDF 5.5.2', recommendedApi:'ESP-IDF C', pinFactory:'gpio',
      guidance:[
        'D1 / GPIO2 上拉接常开按键到地。D3 / GPIO4 经 470 Ω 串联前向红灯到地。禁止用 GPIO21 兼作拍摄灯。',
        '相机通过扩展座和 FPC 接入。TF 用 SPI 7/8/9/21。不要把电池直接接摄像头。',
        '第 24 课 USB 模式使用定制 USB-C 公头，仅引出 D− / IO19、D+ / IO20 和 GND。板侧 VBUS 断开，USB-A 母座 1 脚单独接受保护的 5V 电源。不要同时接电脑。',
        '只在征得同意后拍摄，保持红灯清晰可见，麦克风关闭。接线和验收见仓库 docs/XIAO_CAMERA.md。',
      ],
      commands:[
        {media:'sd_card',label:'第 24 课 TF 卡 · 构建示例',command:'cd examples/xiao_tf_camera\nidf.py set-target esp32s3\nidf.py build',note:'从仓库根目录执行。使用扩展板 FAT32 卡槽，保存 JPG 和静音 MOV。USB-C 可烧录和查看日志。待机按 BOOT，看到 unmounted 再取卡。'},
        {media:'usb_drive',label:'第 24 课 USB 模式 · 构建示例',command:'cd examples/xiao_usb_camera\nidf.py set-target esp32s3\nidf.py build',note:'从仓库根目录执行。先移除 Host 转接板再烧录。USB Host 独占内置 PHY，日志走 UART。'},
      ],
    },
  },
]);

export const BOARD_COMPARISON_ROWS = freeze([
  {topic:'40 针直接接线',pi4b:'电源、GND 与 BCM GPIO 的标准 40 针位置。',pi5:'对应位置保持相同。',action:'本课 LED、按钮、I²C、舵机与电机驱动的导线无需因切换主板而自动重接。',sourceIds:['pi-hardware']},
  {topic:'GPIO 电平与负载',pi4b:'3.3V GPIO，不耐 5V。',pi5:'仍为 3.3V GPIO，不耐 5V。',action:'保留 LED 限流、HC-SR04 ECHO 分压、舵机 / 电机独立供电与共地。',sourceIds:['pi-hardware']},
  {topic:'GPIO 控制器',pi4b:'BCM2711 内的 GPIO 外设。',pi5:'BCM2712 配合 RP1，排针 GPIO 由 RP1 管理。',action:'相同 BCM 编号不意味着可复制底层寄存器地址或旧驱动。',sourceIds:['pi4-product','pi5-product','gpiozero-pins']},
  {topic:'Python 操作',pi4b:'GPIO Zero 可使用多种本地后端，原 RPi.GPIO 支持 Pi 4。',pi5:'推荐新版 GPIO Zero + lgpio；原 RPi.GPIO 不直接支持 Pi 5。',action:'先确认导入库与后端；rpi-lgpio 兼容层需独立评估，不能与原 RPi.GPIO 混装。',sourceIds:['gpiozero-pins','rpi-lgpio-install','rpi-lgpio-differences']},
  {topic:'供电',pi4b:'推荐 5.1V / 3A USB-C 电源。',pi5:'推荐 5.1V / 5A USB-PD；3A 供电时默认 USB 电流预算较小。',action:'主板供电升级不等于可以用 GPIO 直接驱动电机；仍按负载设计独立驱动和电源。',sourceIds:['pi-hardware','pi4-product','pi5-product']},
  {topic:'常用 I²C / SPI',pi4b:'I²C1 常用 GPIO2 / 3；SPI0 常用 GPIO7–11。',pi5:'这组常见排针接线保持可用，底层控制器与配置由系统处理。',action:'本实验 I²C 地址识别接线不变；真实系统仍须启用接口、核对总线与驱动。',sourceIds:['pi-hardware','pi-configuration']},
  {topic:'UART 与复用',pi4b:'GPIO14 / 15 可作 UART；默认串口受蓝牙与系统配置影响。',pi5:'GPIO14 / 15 可配置 RP1 UART；默认 serial0 在独立调试 UART。',action:'不能把“/dev/serial0”直接等同于排针 8 / 10；PWM、I²S 等复用也应按主板手册配置。',sourceIds:['pi-configuration']},
  {topic:'硬件 PWM 通道',pi4b:'GPIO12 / 18 对应 PWM0 通道 0；GPIO13 / 19 对应通道 1，共两路。',pi5:'GPIO12 / 13 / 18 / 19 分别对应 RP1 PWM0 通道 0 / 1 / 2 / 3。',action:'同样四个引脚不代表同样的独立通道数。需配置硬件复用；本实验的 PWMLED、Motor、Servo 不声明自动使用硬件 PWM。',sourceIds:['bcm2711-peripherals','rp1-peripherals']},
  {topic:'摄像头与显示排线',pi4b:'一个 15 针 CSI 与一个 15 针 DSI，职责分开。',pi5:'两个 22 针 MIPI 接口，每个可作 CSI 或 DSI。',action:'更换主板时核对排线针数与方向；本实验只展示位置，不模拟摄像头 / 显示数据。',sourceIds:['pi4-product','pi5-product']},
  {topic:'板载接口与操作',pi4b:'有 3.5mm 插孔；接口布局按 Pi 4B。',pi5:'无 3.5mm 插孔，增加电源按钮、风扇、RTC 电池、PCIe 与调试 UART 接口。',action:'点击板载部件查看说明；这些专用接口不作为本实验的普通 GPIO 端子。',sourceIds:['pi4-product','pi5-product','pi-hardware']},
]);

export function normalizeBoardId(value) {
  if (value === undefined) return DEFAULT_BOARD_ID;
  if (typeof value !== 'string' || !BOARD_PROFILES.some(board => board.id === value)) throw new Error('主板版本应为 pi4b、pi5、uno、esp32、stm32f103c8、pico 或 xiao_s3。');
  return value;
}

export function getBoardProfile(value) {
  return BOARD_PROFILES.find(board => board.id === normalizeBoardId(value));
}

// Only selected, documented header functions are listed. This is not a full ALT table.
const commonFunctions = freeze({
  0:['ID_SD · HAT EEPROM'],1:['ID_SC · HAT EEPROM'],
  2:['I²C1 SDA'],3:['I²C1 SCL'],
  7:['SPI0 CE1'],8:['SPI0 CE0'],9:['SPI0 MISO'],10:['SPI0 MOSI'],11:['SPI0 SCLK'],
  12:['PWM0 通道 0（RP1 复用）'],13:['PWM0 通道 1（RP1 复用）'],
  14:['UART0 TXD（需配置）','PWM0 通道 2（RP1 复用）'],15:['UART0 RXD（需配置）','PWM0 通道 3（RP1 复用）'],
  18:['PWM0 通道 2（RP1 复用）','I²S SCLK'],19:['PWM0 通道 3（RP1 复用）','I²S WS'],
  20:['I²S SDI0'],21:['I²S SDO0'],
});

export function boardPinInfo(boardId, pinMeta) {
  const board=getBoardProfile(boardId);
  if (!pinMeta || !Number.isInteger(pinMeta.physical) || pinMeta.physical<1) throw new Error('请选择当前主板排针中的有效引脚。');
  const isPi=board.id==='pi4b'||board.id==='pi5';
  if (isPi && (pinMeta.physical>40 || !['gpio','gnd','power3','power5'].includes(pinMeta.kind))) throw new Error('请选择标准 40 针排针中的有效引脚。');
  const functions=isPi ? [...(commonFunctions[pinMeta.num]||[])] : [...(pinMeta.functions||[])];
  if (board.id==='pi4b' && [12,13,18,19].includes(pinMeta.num)) {
    const channel=[12,18].includes(pinMeta.num)?0:1;
    const i=functions.findIndex(label=>/^PWM/.test(label));
    if(i>=0)functions[i]=`PWM0 通道 ${channel}（BCM2711 复用）`;
  }
  let note;
  if (pinMeta.kind==='gnd') note='公共参考地（GND）。';
  else if (pinMeta.kind==='power3') note='3.3V 电源针，与可编程 GPIO 区分。';
  else if (pinMeta.kind==='power5') note='5V 电源针；可编程 GPIO 是 3.3V 逻辑，不要直接接入 5V 信号。';
  else if (pinMeta.kind==='special') note='专用 / 保留针脚，不作为普通 GPIO 接线端子。';
  else if (pinMeta.kind==='adc') note=pinMeta.inputOnly?'仅输入的 ADC 引脚，不能配置为输出。':'模拟输入（ADC）引脚，也可以按数字输入使用。';
  else note=isPi?'BCM 编号与物理针号在两代主板上对应相同。':'代码使用主板的原生引脚编号。';
  if (pinMeta.senseNet) note=functions.join(' / ');
  if (pinMeta.kind==='gpio') {
    if (board.id==='pi5') note+=' 此针由 RP1 管理；这里仅标常用接口，不表示其它复用不可用。';
    if ([0,1].includes(pinMeta.num)&&isPi) note+=' 通常预留给 HAT EEPROM，普通实验优先使用其它 GPIO。';
    if ([14,15].includes(pinMeta.num)&&isPi) note+=board.id==='pi5' ? ' Pi 5 默认 /dev/serial0 位于独立调试 UART；排针 8 / 10 需配置 RP1 UART。' : ' UART 设备节点与蓝牙 / 系统配置有关，实机连接前核对。';
    if ([12,13,18,19].includes(pinMeta.num)&&isPi) note+=board.id==='pi5' ? ' RP1 在 GPIO12 / 13 / 18 / 19 上可分别选择硬件 PWM0 的四个通道；教学 PWM 不声明使用硬件 PWM。' : ' GPIO12 / 18 共享硬件 PWM0 通道 0，GPIO13 / 19 共享通道 1；教学 PWM 不声明使用硬件 PWM。';
    if (board.id==='uno'&&pinMeta.num===13) note+=' D13 与板载 LED 相连。';
    if (board.id==='esp32'&&pinMeta.num===2) note+=' GPIO2 与板载蓝色 LED 相连。';
    if (board.id==='stm32f103c8'&&pinMeta.num===32) note+=' PC13 与板载 LED 相连，低电平点亮。';
  }
  return {...pinMeta,functions,controller:pinMeta.senseNet?'Sense 接口':pinMeta.kind==='gpio'||pinMeta.kind==='adc'?board.ioController:'电源 / 公共地',note};
}

/** Remove strings/comments only to locate direct import statements; not a Python parser. */
function importStatements(source) {
  let masked='',quote='',triple=false;
  for (let i=0;i<source.length;i++) {
    const c=source[i];
    if (quote) {
      if (c==='\\') { masked+=' ';if (i+1<source.length) { i++;masked+=source[i]==='\n'?'\n':' '; }continue; }
      if (c===quote && (!triple || source.slice(i,i+3)===quote.repeat(3))) { masked+=' '.repeat(triple?3:1);if(triple)i+=2;quote='';triple=false; }
      else masked+=c==='\n'?'\n':' ';
    } else if (c==='#') {
      while (i<source.length && source[i]!=='\n') { masked+=' ';i++; }
      if (i<source.length) masked+='\n';
    } else if (c==='"'||c==="'") {
      quote=c;triple=source.slice(i,i+3)===c.repeat(3);masked+=' '.repeat(triple?3:1);if(triple)i+=2;
    } else masked+=c;
  }
  const modules=new Set();
  for (const line of masked.split(/\r?\n/)) {
    const direct=line.match(/^\s*import\s+([^;]+)(?:;|$)/),from=line.match(/^\s*from\s+([A-Za-z_][\w.]*)\s+import\s+(.+)/);
    if (direct) for (const part of direct[1].split(',')) { const module=part.trim().match(/^([A-Za-z_][\w.]*)\b/);if(module)modules.add(module[1]); }
    if (from) { modules.add(from[1]);if(from[1]==='RPi'&&/(?:^|[\s,(])GPIO\b/.test(from[2]))modules.add('RPi.GPIO'); }
  }
  return modules;
}

export function hardwareGuidanceForBoard(code, boardId) {
  const board=getBoardProfile(boardId);
  if (typeof code!=='string') throw new Error('实机提示需要 Python 源码文本。');
  const imports=importStatements(code),has=name=>[...imports].some(module=>module===name||module.startsWith(name+'.'));
  const notes=[];
  if (board.id==='xiao_s3') return [
    {level:'warning',title:'实机接线与驱动',text:'pi_lab.glasses 仅用于教学。根据接线选择一套固件。TF 卡用 SDSPI 和 FAT，U 盘用 USB Host、MSC 和 FAT。'+board.usbPower,sourceIds:['sense','s3-host']},
  ];
  if (has('gpiozero')) notes.push({level:'info',title:'检测到 gpiozero 导入',text:board.id==='pi5'?'实机 Pi 5 推荐新版 GPIO Zero + lgpio。BCM 编号和本课接线可保留；由后端识别 GPIO 芯片，勿固定 gpiochip 编号。':'实机可使用 GPIO Zero + lgpio，与 Pi 5 共用上层 API。仍需核对系统软件包、权限、接口配置和负载供电。',sourceIds:['gpiozero-pins','gpiozero-install']});
  if (has('RPi.GPIO')) notes.push({level:board.id==='pi5'?'warning':'info',title:'检测到 RPi.GPIO 导入',text:board.id==='pi5'?'原 RPi.GPIO 不直接支持 Pi 5。GPIOZERO_PIN_FACTORY=lgpio 只影响 gpiozero，不能转换这段代码。可改用 gpiozero，或在独立环境评估 rpi-lgpio；不能与原 RPi.GPIO 混装，且行为并非完全一致。':'原 RPi.GPIO 支持 Pi 4，但当前浏览器只实现教学子集。迁移仍需匹配实际软件包、权限与接口配置；若换 Pi 5，应重新选择后端。',sourceIds:['gpiozero-pins','rpi-lgpio-install','rpi-lgpio-differences']});
  if (has('smbus2')) notes.push({level:'info',title:'检测到 smbus2 导入',text:'本课常用 I²C1 的 SDA / SCL 仍是 GPIO2 / GPIO3（物理 3 / 5）。真实系统须启用 I²C、安装对应库并确认总线、地址、器件电平和实际驱动；浏览器的地址 / ID 识别不是完整传感器驱动。',sourceIds:['pi-configuration']});
  if (has('pi_lab')) notes.push({level:'warning',title:'检测到模拟器专用 pi_lab',text:'pi_lab 是浏览器教学接口。旧 A* 课使用理想定位；编码器导航课使用传感器计数、角速度与预设任务。两者都不能原样当作实机驱动，需按 examples/encoder_navigation_hw.py 接入实际传感器并完成标定。',sourceIds:[]});
  notes.push({level:'info',title:'检查范围',text:'以上只检查直接 import / from 声明，不分析动态导入或证明整段源码可在实机运行。主板切换保留接线与源码，不模拟 Linux、CPU、RP1 时序或外设驱动安装。',sourceIds:[]});
  return notes;
}
