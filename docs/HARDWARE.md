# 树莓派 4B / Pi 5 引脚与元件说明

本文解释实验台采用的硬件编号、元件连接和已经实现的模型。引脚与元件定义以 [dist/simulator.js](../dist/simulator.js) 为准，28 门课程与默认接线见 [LESSONS.md](LESSONS.md)、[dist/lessons.js](../dist/lessons.js)、[dist/rover-lessons.js](../dist/rover-lessons.js) 和 [dist/practical-lessons.js](../dist/practical-lessons.js)。

## 1. 目标板：Raspberry Pi 4 Model B 与 Raspberry Pi 5

两者都是可运行 Raspberry Pi OS / Linux 的单板计算机。Pi 4B 使用 BCM2711，Pi 5 使用 BCM2712，并通过 RP1 提供排针 GPIO 等 I/O；标准 40 针的物理号、BCM 编号、电源和地位置相同。本项目两种配置均标为 4GB，内存容量不会改变这些针脚编号。[Pi 4 规格](https://www.raspberrypi.com/products/raspberry-pi-4-model-b/) · [Pi 5 规格](https://www.raspberrypi.com/products/raspberry-pi-5/)

在顶部“主板版本”选择 4B / Pi 5，“主板与实机”提供当前接线和软件迁移提示。两代 GPIO 接线可以沿用，但 UART 默认设备、硬件 PWM 复用、供电与外部接口有区别，完整说明见 [BOARD_COMPARISON.md](BOARD_COMPARISON.md)。

本实验台在浏览器里提供 GPIO 行为、接线和外设响应的教学模型。CPU、RAM、RP1、USB、以太网和 HDMI 外形用于认识位置；本版本没有启动 ARM CPU 或 Linux，没有模拟 4GB RAM，也没有实现这些物理端口的设备功能。

### Pi 4B / Pi 5 与 Pico 的区别

| 比较项 | Raspberry Pi 4B / Pi 5 | Raspberry Pi Pico 系列 |
| --- | --- | --- |
| 产品类别 | 单板计算机（SBC） | 微控制器开发板（MCU） |
| 典型运行方式 | 启动操作系统，再运行 Python 等应用 | 将程序或固件写入板载存储并执行 |
| Linux | 典型使用方式包含 Linux | Pico 通常不运行 Linux |
| 常见 Python 接口 | `gpiozero` 与相应后端、Linux I²C/SPI；原版 `RPi.GPIO` 不适用于 Pi 5 | MicroPython 的 `machine.Pin` 等接口 |
| 本项目的学习目标 | 两代标准 40 针 GPIO 与常见控制写法 | 第 23 课演示 MicroPython 板载 LED |

两者都有“Raspberry Pi”名称，但针脚、运行环境和库不能直接混用。参考的 Wokwi 链接是 Pico 项目，其模拟范围以 [Wokwi 的支持清单](https://docs.wokwi.com/getting-started/supported-hardware)为准。产品类别的区别也见 [Raspberry Pi 官方硬件文档](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html)。

## 2. 三种容易混淆的“编号”

| 名称 | 表示什么 | 例子 |
| --- | --- | --- |
| 物理编号／BOARD | 40 针排针上的位置，范围 1～40 | 物理 11 |
| BCM GPIO 编号 | 芯片 GPIO 信号编号 | GPIO17 |
| 项目端点 ID | 应用保存连线时使用的端点名称 | `pi:11`、`led1:A` |

`pi:11` 和 GPIO17 指向同一个针脚。`gpiozero` 中 `LED(17)` 的整数参数按 BCM 编号解释。支持的 `RPi.GPIO` 教学接口可以显式选择 BCM 或 BOARD；改变编号模式后也要调整数字含义。[GPIO Zero 编号说明](https://gpiozero.readthedocs.io/en/stable/recipes.html#pin-numbering)

例如，以下两种教学写法表达相同的输出位置。第二种在真实 Pi 5 上需评估 `rpi-lgpio` 兼容层，不能直接安装原版 RPi.GPIO；实机后端说明见 [主板对比](BOARD_COMPARISON.md)。

```python
from gpiozero import LED

led = LED(17)  # GPIO17，物理第 11 针
```

```python
import RPi.GPIO as GPIO

GPIO.setmode(GPIO.BOARD)
GPIO.setup(11, GPIO.OUT)  # 物理第 11 针
GPIO.output(11, GPIO.HIGH)
```

物理第 17 针是 3.3V 电源，不是 GPIO17。供电针脚和 GND 不是可配置成普通输入输出的 GPIO。

## 3. 完整 40 针对应表

排针是两排各 20 针。一排是奇数，另一排是偶数。下面按相邻针脚对列出，不作为特定观看方向的照片：实物应先找到 1 针标记，并确认板子当前朝向，再数针脚。应用的“40 针引脚图”也提供可点击的展开表。

本表的针脚位置、BCM 和电源映射适用于两代。复用一栏只列常见用途，不包含全部 SoC / RP1 复用组合；PWM 通道分配和 UART 默认设备需按板型核对。本版本没有实现完整 SPI、UART 或 PCM / I²S 通信模型。[两代复用差异](BOARD_COMPARISON.md)

| 物理针脚 | 名称 | 常见用途／标注 | 物理针脚 | 名称 | 常见用途／标注 |
| --- | --- | --- | --- | --- | --- |
| 1 | 3.3V | 3.3V 电源 | 2 | 5V | 5V 电源 |
| 3 | GPIO2 | I²C1 SDA | 4 | 5V | 5V 电源 |
| 5 | GPIO3 | I²C1 SCL | 6 | GND | 地 |
| 7 | GPIO4 | 普通 GPIO；复用按板型 | 8 | GPIO14 | UART TXD，需配置 |
| 9 | GND | 地 | 10 | GPIO15 | UART RXD，需配置 |
| 11 | GPIO17 | 普通 GPIO | 12 | GPIO18 | PWM、PCM / I²S |
| 13 | GPIO27 | 普通 GPIO | 14 | GND | 地 |
| 15 | GPIO22 | 普通 GPIO | 16 | GPIO23 | 普通 GPIO |
| 17 | 3.3V | 3.3V 电源 | 18 | GPIO24 | 普通 GPIO |
| 19 | GPIO10 | SPI0 MOSI | 20 | GND | 地 |
| 21 | GPIO9 | SPI0 MISO | 22 | GPIO25 | 普通 GPIO |
| 23 | GPIO11 | SPI0 SCLK | 24 | GPIO8 | SPI0 CE0 |
| 25 | GND | 地 | 26 | GPIO7 | SPI0 CE1 |
| 27 | GPIO0 | ID_SD，HAT 标识 | 28 | GPIO1 | ID_SC，HAT 标识 |
| 29 | GPIO5 | 普通 GPIO | 30 | GND | 地 |
| 31 | GPIO6 | 普通 GPIO | 32 | GPIO12 | PWM，通道按板型 |
| 33 | GPIO13 | PWM，通道按板型 | 34 | GND | 地 |
| 35 | GPIO19 | PWM、PCM / I²S | 36 | GPIO16 | 普通 GPIO |
| 37 | GPIO26 | 普通 GPIO | 38 | GPIO20 | PCM / I²S |
| 39 | GND | 地 | 40 | GPIO21 | PCM / I²S |

GPIO0、GPIO1 通常用于 HAT 标识 EEPROM，普通入门实验优先使用其他 GPIO。即使模型允许配置它们，也不意味着实物上没有用途冲突。完整针脚、电平和复用说明见 [Raspberry Pi 官方 GPIO 文档](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio)。

### 课程实际使用的针脚

| BCM GPIO／电源 | 物理针脚 | 课程中的用途 |
| --- | --- | --- |
| GPIO17 | 11 | 闪灯、交通红灯、NPN 基极；小车 AIN1；夹爪张开按钮、夜灯 / 报警 LED、RGB 红通道 |
| GPIO18 | 12 | PWM 呼吸灯、舵机信号；小车 AIN2；夹爪 / 道闸 / 云台主轴 |
| GPIO19 | 35 | 双轴云台第二舵机信号 |
| GPIO27 | 13 | 按钮输入、交通黄灯；小车 STBY；夹爪闭合按钮、夜灯 / 门磁输入、RGB 绿通道 |
| GPIO22 | 15 | 交通绿灯；小车 BIN1；门磁蜂鸣器、RGB 蓝通道 |
| GPIO23 | 16 | 蜂鸣器输出；小车 BIN2 |
| GPIO25 | 22 | 小车与道闸 HC-SR04 TRIG |
| GPIO24 | 18 | 小车与道闸 HC-SR04 ECHO 分压后的输入 |
| GPIO2 | 3 | BME280 与第 25 课可选 IMU 的 SDA |
| GPIO3 | 5 | BME280 与第 25 课可选 IMU 的 SCL |
| GPIO5 / GPIO6 | 29 / 31 | 第 25 课左轮编码器 A / B |
| GPIO16 / GPIO26 | 36 / 37 | 第 25 课右轮编码器 A / B |
| 3.3V | 1 | BME280 模拟供电、NPN 课程的 LED 负载电源；小车 VCC、PWMA/PWMB |
| 5V | 2 | 第 5 课舵机、HC-SR04 模拟供电；第 13–16 课舵机使用独立 5V |
| GND | 6 | LED、舵机、BME280 回地，以及 NPN 发射极 |
| GND | 9 | 按钮回地 |
| GND | 14 | 蜂鸣器回地 |

这些课程是彼此独立的项目。例如 GPIO27 在按钮课中作为输入，在交通灯课中作为输出。合并多个示例时，应先解决引脚占用冲突。

## 4. 电源、GPIO 与公共地

### 3.3V 逻辑和 5V 电源

Pi 4B 与 Pi 5 的 GPIO 都使用 3.3V 逻辑，GPIO 输入不耐 5V。排针上的 5V 电源针脚与普通 GPIO 有不同用途；不能因为排针上存在 5V，就把 5V 信号直接接入 GPIO。[官方电平说明](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio)

在模型中，3.3V 和 5V 电源是理想电压源，GND 是公共参考。两个 3.3V 针脚内部视为同一电源，两个 5V 针脚内部视为同一电源，所有 GND 互通。导线是双向导通的理想连接，不因颜色或绘制方向改变电气行为。

点击“停止”复位的是模拟 GPIO 配置和输出，并不等于模拟拔掉整个主板电源。因此固定电源针脚仍可显示其电压。

### GPIO 是信号接口

指示灯等小负载也必须核对限流和额定值。电机、舵机、继电器线圈及其他较大负载需要合适电源与驱动。模型没有完整模拟电源容量、每个 GPIO 的实际输出阻抗、所有引脚总电流限制或芯片损坏过程。

第 5 课把舵机 VCC 连到主板模拟 5V，练习三条线的角色；第 13–16 课使用 `supply_5v` 独立 5V 元件，更清楚地区分控制信号和工作电源。实物应按舵机电压、启动和堵转电流选择电源；外部电源地与 Pi 的 GND 共地，控制信号才有共同参考。是否可从 Pi 的 5V 排针供电，需要评估整套真实供电预算，不能由网页运行成功推断。

### 机械场景的独立 5V 电源

`supply_5v` 的 P 接舵机 VCC，N 同时接舵机 GND 和 Pi GND。云台两只舵机使用同一独立电源，各有自己的 GPIO 信号线。不要把 P 或 N 接到 Pi 的 3.3V / 5V 电源针脚，也不要把它与其他电源正极串并接；这个模型只允许相互共地。

电源模型固定为 5V，不模拟可调稳压器、供电电流、峰值负载或掉电。缺少公共地时不提供正常驱动，反接、短接、并接主板电源轨或不支持的电源组合会报告诊断。舵机教学供电判定为 4.5–5.5V，这是当前模型的范围，不是所有舵机的额定范围。

实物按舵机资料选择电源，并检查工作/堵转电流和机械行程。Adafruit 的树莓派舵机教程使用外部电池，说明舵机启动电流可能影响主板稳定性；GPIO 负责控制信号，不负责给电机绕组供电。[Adafruit 舵机供电说明](https://learn.adafruit.com/adafruits-raspberry-pi-lesson-8-using-a-servo-motor/hardware)

### 输入、上拉和下拉

数字输入只判断逻辑状态。按钮课程使用上拉：松开时由内部上拉建立高电平，按下时开关把输入接地。教学模型把按钮当作理想开关，没有触点抖动；真实应用可能需要消抖。

本模型中的浮空输入、逻辑阈值和上拉等效电阻是教学简化，不能用于预测真实引脚在噪声环境中的电压、稳定性或极限电气参数。

## 5. 元件端子与已实现的行为

元件库目前提供 **56 个目录条目、44 种元件类型**。其中 26 种类型具有电路或输入输出教学模型，2 种支持 I²C 识别，14 种只供接线教学，2 种用于摄像头接口设计。LED 颜色和电阻阻值等预设共用底层类型。分类、搜索、拖入画布的用法与完整清单见 [COMPONENT_LIBRARY.md](COMPONENT_LIBRARY.md)。第 24 课的快门、前向灯和专用 USB 台架见 [XIAO_CAMERA.md](XIAO_CAMERA.md)。

| 元件类型 | 端子 | 已实现 | 主要边界 |
| --- | --- | --- | --- |
| LED `led` | 左 A／＋阳极、右 K／−阴极 | 极性、简化正向压降、串联电阻电流估算、亮度 | 左右是本图布局；非完整半导体曲线，不预测温升或寿命 |
| 电阻 `resistor` | A、B | 无极性电阻连接与简化直流求值 | 不验证功率额定值、容差和热效应 |
| 按钮 `button` | A、B | 按下接通、松开断开，配合上拉/下拉读取 | 理想开关，无机械抖动 |
| 有源蜂鸣器 `buzzer` | P 正端、N 负端 | 正向供电下的开关状态 | 图形显示，不播放浏览器音频，不验证负载电流 |
| 舵机 `servo` | VCC、GND、SIG | 供电/共地/信号连接判断，目标值映射为角度 | 不模拟真实脉冲、堵转、负载或机械限位 |
| BME280 `bme280` | VCC、GND、SDA、SCL | I²C 接线、地址探测、芯片 ID 和有限状态读取 | 未实现温湿度测量、配置和补偿流程 |
| SSD1306 OLED `oled` | VCC、GND、SDA、SCL | I²C 接线与地址识别 | 未实现绘图指令、字体或帧缓冲驱动 |
| NPN 三极管 `npn` | E 发射极、B 基极、C 集电极 | 接地发射极的低侧开关、基极驱动与负载回路 | 固定教学参数；非完整放大器模型，不预测温升或高频特性 |
| 共阴 RGB LED `rgb_led` | R、G、B 三个阳极，K 公共阴极 | 三色支路的电流、亮度与教学混色 | 每色需独立串联电阻；不验证色彩校准、光谱或热效应 |
| 拨动开关 `switch` | A、B | 保持闭合或断开的理想两端开关 | 没有三端单刀双掷结构或机械抖动 |
| 电位器 `potentiometer` | A、W、B | 两段电阻、位置变化和分压 | GPIO 仍是数字输入；没有 ADC、接触噪声或实物精度模型 |
| 光敏电阻 `ldr` | A、B | 教学光照参数改变阻值 | 参数不代表 lux 或某个型号的校准曲线 |
| 硅二极管 `diode` | A 阳极、K 阴极 | 固定约 0.7V 的正向导通与反向截止 | 不模拟反向击穿、恢复时间、结电容或实物额定功耗 |
| 独立 5V 电源 `supply_5v` | P 正端、N 负端 | 固定 5V、公共地与部分反接/短接/误并接诊断 | 不模拟电流容量、峰值负载、稳压瞬态或掉电；不是可调电源 |
| 外置电池 `battery` | P 正极、N 负极 | 独立 6V 供电、共地/极性/主板电源误接检查 | 本课程固定 6V，不计算容量、内阻、放电或短路电流 |
| 双路驱动 `tb6612` | VCC、VM、GND、STBY；AIN1/2、PWMA、AO1/2；BIN1/2、PWMB、BO1/2 | 两路方向/PWM、使能、待机与实际输出连接 | 理想 H 桥；没有导通损耗、死区、续流、热保护或电流模型 |
| 直流电机 `dc_motor` | M1、M2 | 同一驱动通道输出接线、方向和归一化速度 | 不计算真实 RPM、惯性、转矩、反电动势或堵转电流 |
| 超声波 `hc_sr04` | VCC、GND、TRIG、ECHO | 5V/共地/输入输出模式与电阻分压检查；读取场景距离 | 最大 2m 的几何教学值，无回波脉宽、传播、串扰或误差分布 |
| Sense 摄像头 `cam_module` | PWR、GND、SCCB、DVP | 扩展座电源组、控制与图像总线接线 | 不采集像素，不测试真实排线 |
| TF 卡槽 `sd_card` | 3V3、GND、SCK、MOSI、MISO、CS | 片选、SPI 接线、FAT 状态和剩余容量 | 不执行 SPI 事务或写入实体卡 |
| USB-A U 盘 `usb_drive` | VBUS、D−、D+、GND | 供电、数据线、挂载条件和写入中断 | 不与真实设备枚举或传输 |
| USB 升压与保护 `usb_power` | IN、GND、OUT | 使能、隔离、保护和模拟过流 | 不计算转换效率和浪涌 |
| 受保护 1S 电池 `lipo_battery` | P、N | 极性、保护状态和模拟余量 | 不预测寿命、真实放电能力或续航 |

另有以下 10 种**接线教学**类型。它们只提供外形、可连接端子及教学供电检查，不产生程序显示内容、像素变化或 I²C 应答。

| 元件类型 | 教学电源 | 端子与边界 |
| --- | --- | --- |
| SH1107 OLED `sh1107_oled` | 3.3V | VCC/GND/SDA/SCL；未实现 I²C 或显示驱动 |
| LCD1602 `lcd1602_parallel`、LCD2004 `lcd2004_parallel` | 5V | VCC/GND、VO、RS/RW/E、D0～D7、A/K；未实现字符、对比度和背光驱动 |
| LCD1602 `lcd1602_i2c`、LCD2004 `lcd2004_i2c` | 5V | VCC/GND/SDA/SCL；未实现转接芯片、地址或字符驱动 |
| ILI9341 `ili9341_tft` | 3.3V | 电源、SPI、片选、复位、D/C、背光；未实现图像、SPI 或触摸驱动 |
| MAX7219 `max7219_matrix` | 5V | VCC/GND、DIN、CLK、LOAD/CS、DOUT；未实现寄存器或点阵扫描 |
| WS2812 `ws2812_pixel`、`ws2812_ring`、`ws2812_strip` | 5V | VCC/GND、DIN/DOUT；未实现数据时序、颜色或供电电流模型 |

这些是教学端子与供电约定，不能据此认定所有同名实物模块的脚序、电源和逻辑电平都相同。`powered` 或 `connected` 在接线教学类型中只说明供电条件符合模型，并不表示驱动完成。接口排列、供电检查和目录字段的详细说明见 [元件库指南](COMPONENT_LIBRARY.md#5-接线教学模块的端子约定)。

### LED 与限流电阻

实验台将 LED 固定画为**左脚 A（＋阳极）、右脚 K（−阴极）**，让符号、端子和接线方向对应起来。阳极和阴极是器件本身的端子名称，实物旋转后左右位置会改变。实物可结合厂商图、外壳平边、引脚长短及测量确认，不能仅记忆“左正右负”。

课程通常使用 330Ω 电阻，LED 默认正向压降为 1.9V；交通灯的各色 LED 设置了不同教学压降。电阻放在 LED 的阳极一侧或阴极一侧，都可起串联限流作用；关键是与 LED 位于同一条串联路径，而不是跨接旁路。

模型会对明显过流进行诊断。代码中的 **20mA 是 LED 教学截断阈值**，不是对 Pi 4B / Pi 5 GPIO 安全输出能力的承诺，也不是适用于所有 LED 的统一额定电流。过流时当前模型会截断该 LED 的输出，不显示可用于实物设计的短路电流预测。

共阴 RGB LED 将三条颜色支路连接到同一个 K，每个 R/G/B 阳极都应独立串联限流电阻。可以分别使用已有的 `LED` 或 `PWMLED` 控制各个 GPIO；没有新增 `RGBLED` Python 类。它与仅供接线的 WS2812 单灯、灯环、灯条属于不同能力。

### 可变电阻与分压

电位器的总阻值为 `ohms`，位置 `position` 为 0～1；A/W 间为 `(1-position)×ohms`，W/B 间为 `position×ohms`。位置为 0 时 W 与 B 相连，为 1 时 W 与 A 相连。默认 10kΩ、中点位置。

光敏电阻用 `light` 的 0～1 教学参数控制阻值，当前关系是 `1000 + 99000×(1-light)` Ω。默认参数为 0.5，不对应真实照度单位。两类元件可以参与分压与数字输入实验，但都没有增加树莓派 GPIO 的模拟采样能力。

### NPN 的 E、B、C 与低侧开关

NPN 三极管有三个功能端子，它们不能简化成“三个正负脚”：

| 端子 | 名称 | 本教学低侧开关的角色 |
| --- | --- | --- |
| E | Emitter／发射极 | 接公共地，作为驱动参考和负载回路的回流端 |
| B | Base／基极 | 经限流电阻接 GPIO，接受控制驱动 |
| C | Collector／集电极 | 接负载的低电位一侧，导通时负载电流经过 C/E 回地 |

本实验台的外形从左到右使用 E、B、C，端点 ID 分别为 `q1:E`、`q1:B`、`q1:C`。这只是教学布局，**不能据此判断某颗实际三极管的脚序**。实物必须核对具体厂商、完整型号、封装以及数据手册规定的观察方向；外壳相似也可能采用不同顺序。

例如 [onsemi 2N3904 数据手册](https://www.onsemi.com/pdf/datasheet/2n3904-d.pdf) 第 1 页标出该器件的 1 脚为 Emitter、2 脚为 Base、3 脚为 Collector；还需结合手册中的封装图确认观察方向。这里引用它是为了学习如何查型号资料，当前 `npn` 是通用教学模型，并未完整复现 2N3904 的器件特性。

第八课采用两条路径：GPIO17 经 1kΩ 基极电阻进入 B，E 接 GND；3.3V 电源经 330Ω 电阻和 LED 进入 C，再由 C/E 回地。基极得到驱动后模型允许负载电流流动，撤去驱动则截止。两个电阻分别约束基极路径和 LED 路径，不应互相替代。

该模型面向**发射极接地的 NPN 开关学习**。它使用固定的教学参数显示导通、截止和电流估算，不是可用于设计任意放大器的晶体管模型；不验证真实 β 分布、线性放大区、高频响应、结电容、反向工作、功率或温升。不能从模型中导通成功推断某颗真实器件可以驱动任意电机或继电器。

当前只支持基极的 0/1 数字控制，不支持把 PWM 中间占空比直接当成基极驱动。模型以约 0.7V 的 B/E 压降和约 0.2V 的导通 C/E 压降作教学计算，并检查基极电流是否超过约 5mA、负载是否满足 `Ic ≤ 10 × Ib`。这些是本模型的检查条件，**不是实物电流额定值，也不表示三极管的 β 固定为 10**。条件不满足时模型报错并截断该开关输出。

### 小车：独立电源、H 桥与电机

第 9–12 课的小车共用同一套硬件接线。第 25 课另加[编码器与可选 IMU](ENCODER_NAVIGATION.md)。前四课的完整项目在 [rover-lessons.js](../dist/rover-lessons.js)，符号尺寸和端点在 [rover-components.js](../dist/rover-components.js)。驱动器上方为 VCC、VM、GND、STBY，左侧为 A 通道控制、右侧为 B 通道控制、下方为电机输出；这是网页布局，不能代替实物模块的丝印和脚序。

| 回路 | 默认连接 |
| --- | --- |
| 逻辑电源 | Pi 3.3V（物理 1）→ VCC；PWMA、PWMB 也固定接此 3.3V |
| 电机电源 | 外置电池 P → VM；N → 驱动 GND；驱动 GND → Pi GND（物理 6） |
| 待机控制 | GPIO27（物理 13）→ STBY；程序置高才允许驱动 |
| 左电机 A | GPIO17/18（物理 11/12）→ AIN1/AIN2；AO1/AO2 → 左电机 M1/M2 |
| 右电机 B | GPIO22/23（物理 15/16）→ BIN1/BIN2；BO1/BO2 → 右电机 M1/M2 |

GPIO Zero 的 `Motor` 使用两个方向输入的 PWM；可选 `enable` 是数字使能。因此本课把 PWMA/PWMB 固定为高，速度来自 AIN/BIN 的占空比。两根电机线交换会反转模型中的正负方向；跨接不同驱动通道、遗漏 VM/共地/STBY/控制线或任一电机线都不能得到正常运动。[Motor 官方接口](https://gpiozero.readthedocs.io/en/stable/api_output.html#motor)、[官方实现](https://gpiozero.readthedocs.io/en/stable/_modules/gpiozero/output_devices.html#Motor)

驱动模型只支持 VCC 直接接 Pi 3.3V、VM 来自有效的外置 6V 电池以及控制端直接接输出 GPIO/3.3V/GND。这比真实器件的可用条件窄，是当前教学边界。Toshiba 手册给出的输入高电平下限为 `0.7×VCC`，所以不能把 VCC=5V 时的 3.3V GPIO 高电平当作保证条件。[TB6612FNG 原厂数据手册](https://toshiba-semicon-storage.com/info/TB6612FNG_datasheet_en_20141001.pdf?did=10660&prodName=TB6612FNG)

`speed` 的 -1～1 表示归一化驱动效果；模型不计算电流，电池、驱动和电机返回 `currentMa=null`、`currentModeled=false`。实际电源、电机额定电压、启动/堵转电流、退耦和热设计仍需单独核对。独立电池 P/N 不能与 Pi 的 3.3V/5V 电源轨并接；“共地”只连接地参考，不表示把两套正电源连在一起。

### HC-SR04：5V 回波与电阻分压

课程中 VCC 接 Pi 5V（物理 2）、GND 共地、TRIG 接 GPIO25（物理 22）。ECHO 经 **330Ω 上臂**接 GPIO24（物理 18），GPIO24 再经 **470Ω 下臂**接 GND。理想高电平为 `5×470/(330+470)=2.9375V`，约 2.94V；这是 GPIO Zero 官方示例的分压接法。[DistanceSensor 官方文档](https://gpiozero.readthedocs.io/en/stable/api_input.html#distancesensor)

本模型把 ECHO 的 5V 高电平作为接线探针，参与实际电阻网络求解。运行器把 ECHO 配置为输入下拉，模型中的 50kΩ 下拉会轻微加载 470Ω，因此界面读数与理想 2.9375V 略有差别。只有存在外部上下臂电阻、输入高电平位于 2.31～3.3V、TRIG 是输出且供电与共地正确，`DistanceSensor.distance` 才能读取。直接 ECHO→GPIO、仅串联一个电阻、分压过高或过低、断线都会报错，不返回假的默认距离。

距离来自小车世界的几何障碍关系，或独立传感器的 `distanceCm` 教学参数（如道闸课程），最大返回 2m；它不包含真实声速、回波等待时间、目标材质、盲区或噪声。`pi_lab.arena` 提供的地图和位姿也是网页内的已知场景信息，并非 HC-SR04 测出了整张地图；A* 课程不是 SLAM。

### PWM 与舵机的两个数值范围

| 接口 | 用户设置范围 | 教学解释 |
| --- | --- | --- |
| `PWMLED.value` | 0～1 | 占空比与平均亮度 |
| `Servo.value` | -1～1 | 最小到最大目标位置 |
| 模型内部 GPIO 输出值 | 0～1 | 数字输出或教学用占空比／位置映射 |

`Servo.value` 在运行器里映射为 0～1，电路模型再显示为 0～180°；这是位置示意，真实舵机的行程不保证恰好为 180°。PWM 的中间数值也不是持续的模拟电压。

夹爪、道闸和云台把电路求得的舵机角度转成示意姿态；物块达到几何接触时不反馈阻力、不测夹紧力，也不阻挡后续角度命令。停止或失电后保留最后姿态便于观察，不表示真实舵机还能保持负载。默认 BCM18／物理 12 控制主轴，云台第二轴用 BCM19／物理 35；详细参数和操作见 [机械场景指南](MECHANISMS_AND_SCENARIOS.md)。

### I²C 的接线与实现范围

当前 I²C 模型只使用 GPIO2／物理 3 作为 SDA、GPIO3／物理 5 作为 SCL，器件需要 3.3V 和公共地。不能把 GPIO2 或 GPIO3 同时作为普通数字输出占用。模型允许多个不同地址的器件共享总线；同地址器件会产生冲突。

| 器件 | 默认地址 | 当前实现 |
| --- | --- | --- |
| BME280 | `0x76` | 地址探测；读取 `0xD0` 得到 `0x60`；读取 `0xF3` 得到教学状态值 `0` |
| SSD1306 OLED | `0x3C` | 接线判断和地址探测 |

运行器提供的 `SMBus(1).read_byte(...)`／`write_quick(...)` 在此用于探测地址；不要把成功探测的结果当作温度或屏幕像素。`read_byte_data(...)` 和 `read_i2c_block_data(...)` 的能力仍受具体元件模型限制。BME280 未实现的寄存器、OLED 绘图命令不会被伪装成真实功能。

真实 BME280 的身份寄存器和测量流程见 [Bosch 数据手册](https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme280-ds002.pdf)。实物还需核对地址脚、转接模块电平、上拉和驱动；模型没有完整模拟 I²C 时序、总线电容、时钟延伸或线缆质量。

## 6. 为什么没有直接读取电位器的课程

Pi 4B / Pi 5 的标准 GPIO 接口不提供通用模拟电压采样输入。要读取电位器、电阻式传感器等模拟电压，通常需增加 ADC，或者选择带数字接口的传感器。GPIO Zero 文档中的 MCP3008 是通过 SPI 连接的外部 ADC。[GPIO Zero SPI 与 ADC 文档](https://gpiozero.readthedocs.io/en/stable/api_spi.html)

当前元件盒没有 MCP3008、ADS1115 等 ADC，也没有实现 `MCP3008(...)` 控制接口。引脚图上标注 SPI 的目的是认识这些针脚；不能直接照其他平台的模拟输入案例在本应用里使用 `analogRead` 或 `machine.ADC`。

元件库中的电位器和光敏电阻可以改变分压，界面可以观察模型计算的电压；程序通过 GPIO 读取时仍得到数字逻辑状态。观察到分压数值不等于运行器已经提供 ADC API。第 16 课“智能夜灯”正是这种数字阈值练习：3.3V 经 LDR 和 10kΩ 分压，GPIO27 只读取高低状态，再控制 GPIO17 上的 LED。光照参数 0–1 不表示 lux。

## 7. 接线诊断能说明什么

| 诊断类别 | 模型检查内容 | 应如何处理 |
| --- | --- | --- |
| `SUPPLY_5V_VOLTAGE` | 独立电源被设成非固定 5V | 恢复本模型的 5V 参数 |
| `SUPPLY_5V_GROUND` | 外部负端未与 Pi 共地 | 将 N、舵机 GND、Pi GND 正确相连 |
| `SUPPLY_5V_SHORT` / `SUPPLY_5V_POLARITY` | 独立电源短接或正端接地 | 修正 P/N 与负载端连接 |
| `SUPPLY_5V_PI_RAIL` / `SUPPLY_5V_MULTIPLE` | 误并主板电源轨或不支持的多电源连接 | 移除电源端串并接，按课程只共地 |
| `SERVO_SIGNAL_CONFLICT` | 舵机 SIG 网络连到多个输出 GPIO，即使其平均电平相同 | 分开输出引脚，保持一个控制源 |
| `SERVO_VOLTAGE` | 舵机供电超出当前模型的 4.5–5.5V | 使用独立 5V 教学电源并核对接线 |
| `POWER_SHORT` | 电源与地直接短接 | 删除误接导线，核对电源端点 |
| `SOURCE_CONFLICT` | 不同电压源或高低输出直接连接 | 检查是否把多个输出当作同一信号线 |
| `FIVE_VOLT_GPIO` | 5V 或过高电压接到 GPIO | 改用适合的逻辑电平与接口 |
| `LED_OVERCURRENT` | LED 超过教学限值 | 恢复限流电阻，检查阻值与旁路线 |
| `LED_REVERSED` | LED 极性与电位方向相反 | 核对 A/K |
| `OPEN_CIRCUIT` | LED 回路未闭合 | 检查 GPIO、电阻、LED 和回地线 |
| `NPN_EMITTER_GROUND` | E 未按低侧开关要求接公共地 | 将 E 接 GND，核对三端名称 |
| `NPN_BASE_OPEN` / `NPN_COLLECTOR_OPEN` | 基极控制路径或负载路径不完整 | 检查 B 的电阻与 GPIO 配置、C 的电阻与负载电源 |
| `NPN_TERMINAL_SHORT` / `NPN_COLLECTOR_SHORT` | 三端被短接，或 C 直接接到了电源 | 恢复独立三端及串联负载路径 |
| `NPN_BASE_LIMIT` / `NPN_BASE_OVERCURRENT` | B 缺少基极电阻，或超过教学电流检查值 | 保留基极电阻，核对阻值与旁路线 |
| `NPN_BASE_DRIVE` | 负载未通过模型的饱和开关驱动检查 | 核对基极驱动和负载，不能用它推断真实放大倍数 |
| `NPN_COLLECTOR_POLARITY` | 集电极回路极性不符合本低侧模型 | 核对 C/E 与电源、负载和地 |
| `NPN_PWM_UNSUPPORTED` | 基极收到了未实现的 PWM 中间占空比 | 用 `LED(...).on()` / `.off()` 做数字开关学习 |
| `SERVO_WIRING` | 舵机缺少满足模型条件的供电、地或信号 | 按三端接线逐项检查 |
| `I2C_WIRING` | I²C 供电、接地、SDA/SCL 或引脚占用不符合模型 | 核对四条线与 GPIO 配置 |
| `I2C_ADDRESS_CONFLICT` | 多个模块使用同一地址 | 调整设备地址或连接方案 |
| `BATTERY_VOLTAGE` / `BATTERY_GROUND` | 外置电池不是支持的 6V，或未共地 | 恢复本课程 6V 参数，连接 N、驱动 GND 和 Pi GND |
| `BATTERY_SHORT` / `BATTERY_POLARITY` / `BATTERY_PI_RAIL` | 电池短接、P 接地或电池并接 Pi 电源轨 | 纠正 P/N，仅给 VM 提供独立动力电源 |
| `DRIVER_VM` / `DRIVER_GROUND` / `DRIVER_LOGIC_SUPPLY` | 驱动缺有效动力电源、共地或 3.3V 逻辑电源 | 分别核对 VM、GND、VCC；不能以 Pi 5V 代替本模型的电池 |
| `DRIVER_CONTROL_WIRING` / `DRIVER_CONTROL_LEVEL` / `DRIVER_STANDBY_PWM` | 控制线未配置、逻辑错误或 STBY 使用中间 PWM | 检查 IN1/2、PWM、STBY 的实际接线与代码 |
| `DRIVER_OUTPUT_SHORT` / `DRIVER_OUTPUT_GPIO` / `DRIVER_OUTPUT_SOURCE` | 输出互接、输出接 GPIO 或输出并到固定电源 | 只把同一通道 O1/O2 连接到电机 M1/M2 |
| `MOTOR_DRIVER_WIRING` | 两根电机线缺失或不能匹配同一驱动通道 | 修复 M1/M2；程序变量不会补足缺失导线 |
| `HC_SR04_SUPPLY` / `HC_SR04_TRIGGER` / `HC_SR04_ECHO_MODE` | 测距供电、触发或回波 GPIO 配置不符 | 核对 5V、共地、TRIG 输出与 ECHO 输入 |
| `HC_SR04_ECHO_WIRING` / `HC_SR04_ECHO_DIVIDER` / `HC_SR04_ECHO_LEVEL` / `HC_SR04_ECHO_OVERVOLTAGE` | 分压路径、电平过低或回波过压 | 检查 ECHO→330Ω→GPIO→470Ω→GND；错误时读距不会成功 |

电源冲突等全局故障会暂停元件输出，界面会暂停运行以便检查。LED 过流等局部诊断有对应的元件处理。没有诊断只表示未触发已实现的检查，不表示接线已经通过真实硬件的电气、功耗和可靠性验证。

## 8. 从浏览器到实物的对应关系

| 浏览器中的学习结果 | 迁移到实物时还需要完成 |
| --- | --- |
| 选择 4B / Pi 5，观察共同接线与板型说明 | 核对实际主板、系统与 GPIO 后端；Pi 5 优先使用支持 RP1 的 lgpio，不照搬旧库的底层访问方式 |
| 认识 BCM 与物理编号 | 确认真实板子的朝向和 1 针位置 |
| Python 改变模拟 GPIO | 安装系统、库及合适的 GPIO 后端，确认访问权限 |
| LED 正常亮灭 | 按器件参数核对限流、电流和供电 |
| NPN 能控制负载亮灭 | 核对具体器件的 E/B/C 脚序、基极驱动、负载电流、功耗和保护要求 |
| 舵机角度改变 | 核对电源容量、共地、脉宽范围及机械限位 |
| I²C 读取芯片 ID | 启用 I²C、确认地址、电平与驱动；测量还需初始化和补偿 |
| 小车按归一化轮速运动 | 核对电源/驱动额定值，实测轮速/轮距与方向，另外处理加速、制动和打滑 |
| HC-SR04 返回场景距离 | 实测分压，核对目标、距离范围、回波时序与真实测量误差 |
| A* 按已知地图到达目标 | 提供真实地图与定位/里程计，不能直接使用网页的 `pi_lab` 理想真值 |
| 普通课程结束保持末状态；小车课程结束复位停止 | 这是当前 UI 的生命周期规则；实机 Python 进程退出时库可能清理引脚，持续控制需要保持进程运行 |

本项目适合学习程序、连接与元件响应之间的关系。实物的精确时间、CPU 性能、内存使用、无线通信、功耗、噪声和测量精度不在当前模型的验证范围内。

## 官方参考

- [Raspberry Pi 4 Model B 规格](https://www.raspberrypi.com/products/raspberry-pi-4-model-b/)
- [Raspberry Pi 5 规格](https://www.raspberrypi.com/products/raspberry-pi-5/)
- [两代单板计算机接口说明](https://www.raspberrypi.com/documentation/computers/sbcs.html)
- [GPIO Zero 引脚后端与 Pi 5 支持](https://gpiozero.readthedocs.io/en/stable/api_pins.html)
- [Raspberry Pi 官方硬件与 GPIO 文档](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio)
- [GPIO Zero 基础教程](https://gpiozero.readthedocs.io/en/stable/recipes.html)
- [GPIO Zero SPI 与 ADC](https://gpiozero.readthedocs.io/en/stable/api_spi.html)
- [GPIO Zero Motor](https://gpiozero.readthedocs.io/en/stable/api_output.html#motor)
- [GPIO Zero DistanceSensor 与 ECHO 分压](https://gpiozero.readthedocs.io/en/stable/api_input.html#distancesensor)
- [Toshiba TB6612FNG 原厂手册](https://toshiba-semicon-storage.com/info/TB6612FNG_datasheet_en_20141001.pdf?did=10660&prodName=TB6612FNG)
- [Bosch BME280 数据手册](https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme280-ds002.pdf)
- [onsemi 2N3904 数据手册](https://www.onsemi.com/pdf/datasheet/2n3904-d.pdf)：具体实物型号的引脚和电气参数参考，不是本模型的完整实现声明。
- [Wokwi 支持的硬件](https://docs.wokwi.com/getting-started/supported-hardware)

主板与 GPIO 后端资料核查日期：2026-12-22。官方硬件能力与本项目已实现的模拟能力是两个层面，应分别查阅。
