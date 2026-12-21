# 树莓派 4B 引脚与元件说明

本文解释实验台采用的硬件编号、元件连接和已经实现的模型。引脚与元件定义以 [dist/simulator.js](../dist/simulator.js) 为准，八个课程的默认接线见 [LESSONS.md](LESSONS.md) 和 [dist/lessons.js](../dist/lessons.js)。

## 1. 目标板：Raspberry Pi 4 Model B，4GB RAM

真实 Raspberry Pi 4 Model B 是可以运行 Raspberry Pi OS / Linux 的单板计算机，具有 BCM2711 处理器、内存和标准 40 针接口。4GB 表示 RAM 容量，内存版本不会改变这里学习的标准 40 针编号。[官方规格](https://www.raspberrypi.com/products/raspberry-pi-4-model-b/)

本实验台在浏览器里提供 GPIO 行为、接线和外设响应的教学模型。主板上的 CPU、RAM、USB、以太网和 HDMI 外形用于认识位置；本版本没有启动 ARM CPU 或 Linux，没有模拟 4GB RAM，也没有实现这些物理端口的设备功能。

### Pi 4 与 Pico 的区别

| 比较项 | Raspberry Pi 4 Model B | Raspberry Pi Pico 系列 |
| --- | --- | --- |
| 产品类别 | 单板计算机（SBC） | 微控制器开发板（MCU） |
| 典型运行方式 | 启动操作系统，再运行 Python 等应用 | 将程序或固件写入板载存储并执行 |
| Linux | 典型使用方式包含 Linux | Pico 通常不运行 Linux |
| 常见 Python 接口 | `gpiozero`、`RPi.GPIO`、Linux I²C/SPI 接口 | MicroPython 的 `machine.Pin` 等接口 |
| 本项目的学习目标 | Pi 4 的标准 40 针 GPIO 与常见控制写法 | 没有作为本项目的目标板 |

两者都有“Raspberry Pi”名称，但针脚、运行环境和库不能直接混用。参考的 Wokwi 链接是 Pico 项目；[Wokwi 的支持清单](https://docs.wokwi.com/getting-started/supported-hardware)列出 Pico/Pico 2 微控制器，未列出 Pi 4 单板计算机。产品类别的区别也见 [Raspberry Pi 官方硬件文档](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html)。

## 2. 三种容易混淆的“编号”

| 名称 | 表示什么 | 例子 |
| --- | --- | --- |
| 物理编号／BOARD | 40 针排针上的位置，范围 1～40 | 物理 11 |
| BCM GPIO 编号 | 芯片 GPIO 信号编号 | GPIO17 |
| 项目端点 ID | 应用保存连线时使用的端点名称 | `pi:11`、`led1:A` |

`pi:11` 和 GPIO17 指向同一个针脚。`gpiozero` 中 `LED(17)` 的整数参数按 BCM 编号解释。支持的 `RPi.GPIO` 教学接口可以显式选择 BCM 或 BOARD；改变编号模式后也要调整数字含义。[GPIO Zero 编号说明](https://gpiozero.readthedocs.io/en/stable/recipes.html#pin-numbering)

例如，这两种写法表达相同的输出位置：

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

表中复用功能用于认识接口，列的是本项目标注的常见功能，不是 BCM2711 所有可能的复用配置。本版本没有实现完整 SPI、UART 或 PCM 通信模型。

| 物理针脚 | 名称 | 常见用途／标注 | 物理针脚 | 名称 | 常见用途／标注 |
| --- | --- | --- | --- | --- | --- |
| 1 | 3.3V | 3.3V 电源 | 2 | 5V | 5V 电源 |
| 3 | GPIO2 | I²C1 SDA | 4 | 5V | 5V 电源 |
| 5 | GPIO3 | I²C1 SCL | 6 | GND | 地 |
| 7 | GPIO4 | GPCLK0 | 8 | GPIO14 | UART TXD |
| 9 | GND | 地 | 10 | GPIO15 | UART RXD |
| 11 | GPIO17 | 普通 GPIO | 12 | GPIO18 | PWM0、PCM CLK |
| 13 | GPIO27 | 普通 GPIO | 14 | GND | 地 |
| 15 | GPIO22 | 普通 GPIO | 16 | GPIO23 | 普通 GPIO |
| 17 | 3.3V | 3.3V 电源 | 18 | GPIO24 | 普通 GPIO |
| 19 | GPIO10 | SPI0 MOSI | 20 | GND | 地 |
| 21 | GPIO9 | SPI0 MISO | 22 | GPIO25 | 普通 GPIO |
| 23 | GPIO11 | SPI0 SCLK | 24 | GPIO8 | SPI0 CE0 |
| 25 | GND | 地 | 26 | GPIO7 | SPI0 CE1 |
| 27 | GPIO0 | ID_SD，HAT 标识 | 28 | GPIO1 | ID_SC，HAT 标识 |
| 29 | GPIO5 | 普通 GPIO | 30 | GND | 地 |
| 31 | GPIO6 | 普通 GPIO | 32 | GPIO12 | PWM0 |
| 33 | GPIO13 | PWM1 | 34 | GND | 地 |
| 35 | GPIO19 | PWM1、PCM FS | 36 | GPIO16 | 普通 GPIO |
| 37 | GPIO26 | 普通 GPIO | 38 | GPIO20 | PCM DIN |
| 39 | GND | 地 | 40 | GPIO21 | PCM DOUT |

GPIO0、GPIO1 通常用于 HAT 标识 EEPROM，普通入门实验优先使用其他 GPIO。即使模型允许配置它们，也不意味着实物上没有用途冲突。完整针脚、电平和复用说明见 [Raspberry Pi 官方 GPIO 文档](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio)。

### 课程实际使用的针脚

| BCM GPIO／电源 | 物理针脚 | 课程中的用途 |
| --- | --- | --- |
| GPIO17 | 11 | 闪灯、按钮控制的 LED、交通红灯、NPN 基极驱动 |
| GPIO18 | 12 | PWM 呼吸灯、舵机信号 |
| GPIO27 | 13 | 按钮输入、交通黄灯 |
| GPIO22 | 15 | 交通绿灯 |
| GPIO23 | 16 | 蜂鸣器输出 |
| GPIO2 | 3 | BME280 的 SDA |
| GPIO3 | 5 | BME280 的 SCL |
| 3.3V | 1 | BME280 模拟供电、NPN 课程的 LED 负载电源 |
| 5V | 2 | 舵机模拟供电 |
| GND | 6 | LED、舵机、BME280 回地，以及 NPN 发射极 |
| GND | 9 | 按钮回地 |
| GND | 14 | 蜂鸣器回地 |

这些课程是彼此独立的项目。例如 GPIO27 在按钮课中作为输入，在交通灯课中作为输出。合并多个示例时，应先解决引脚占用冲突。

## 4. 电源、GPIO 与公共地

### 3.3V 逻辑和 5V 电源

Pi 4 的 GPIO 使用 3.3V 逻辑，GPIO 输入不耐 5V。排针上的 5V 电源针脚与普通 GPIO 有不同用途；不能因为排针上存在 5V，就把 5V 信号直接接入 GPIO。[官方电平说明](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio)

在模型中，3.3V 和 5V 电源是理想电压源，GND 是公共参考。两个 3.3V 针脚内部视为同一电源，两个 5V 针脚内部视为同一电源，所有 GND 互通。导线是双向导通的理想连接，不因颜色或绘制方向改变电气行为。

点击“停止”复位的是模拟 GPIO 配置和输出，并不等于模拟拔掉整个主板电源。因此固定电源针脚仍可显示其电压。

### GPIO 是信号接口

指示灯等小负载也必须核对限流和额定值。电机、舵机、继电器线圈及其他较大负载需要合适电源与驱动。模型没有完整模拟电源容量、每个 GPIO 的实际输出阻抗、所有引脚总电流限制或芯片损坏过程。

舵机课程把 VCC 连到模拟 5V，目的是练习三条线的角色。实物应按舵机电压、启动和堵转电流选择电源；外部电源地与 Pi 的 GND 共地，控制信号才有共同参考。是否可从 Pi 的 5V 排针供电，需要评估整套真实供电预算，不能由网页运行成功推断。

### 输入、上拉和下拉

数字输入只判断逻辑状态。按钮课程使用上拉：松开时由内部上拉建立高电平，按下时开关把输入接地。教学模型把按钮当作理想开关，没有触点抖动；真实应用可能需要消抖。

本模型中的浮空输入、逻辑阈值和上拉等效电阻是教学简化，不能用于预测真实引脚在噪声环境中的电压、稳定性或极限电气参数。

## 5. 元件端子与已实现的行为

元件库目前提供 **33 个目录条目、23 种元件类型**：其中 11 种类型具有电路或输入输出教学模型，2 种支持 I²C 识别，10 种只供接线教学。LED 颜色和电阻阻值等预设共用底层类型。存在某个外形或名称，表示有下表所述能力，不代表器件整本数据手册都已实现。分类、搜索、拖入画布的用法与完整清单见 [COMPONENT_LIBRARY.md](COMPONENT_LIBRARY.md)。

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

模型会对明显过流进行诊断。代码中的 **20mA 是 LED 教学截断阈值**，不是对 Pi 4 GPIO 安全输出能力的承诺，也不是适用于所有 LED 的统一额定电流。过流时当前模型会截断该 LED 的输出，不显示可用于实物设计的短路电流预测。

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

### PWM 与舵机的两个数值范围

| 接口 | 用户设置范围 | 教学解释 |
| --- | --- | --- |
| `PWMLED.value` | 0～1 | 占空比与平均亮度 |
| `Servo.value` | -1～1 | 最小到最大目标位置 |
| 模型内部 GPIO 输出值 | 0～1 | 数字输出或教学用占空比／位置映射 |

`Servo.value` 在运行器里映射为 0～1，电路模型再显示为 0～180°；这是位置示意，真实舵机的行程不保证恰好为 180°。PWM 的中间数值也不是持续的模拟电压。

### I²C 的接线与实现范围

当前 I²C 模型只使用 GPIO2／物理 3 作为 SDA、GPIO3／物理 5 作为 SCL，器件需要 3.3V 和公共地。不能把 GPIO2 或 GPIO3 同时作为普通数字输出占用。模型允许多个不同地址的器件共享总线；同地址器件会产生冲突。

| 器件 | 默认地址 | 当前实现 |
| --- | --- | --- |
| BME280 | `0x76` | 地址探测；读取 `0xD0` 得到 `0x60`；读取 `0xF3` 得到教学状态值 `0` |
| SSD1306 OLED | `0x3C` | 接线判断和地址探测 |

运行器提供的 `SMBus(1).read_byte(...)`／`write_quick(...)` 在此用于探测地址；不要把成功探测的结果当作温度或屏幕像素。`read_byte_data(...)` 和 `read_i2c_block_data(...)` 的能力仍受具体元件模型限制。BME280 未实现的寄存器、OLED 绘图命令不会被伪装成真实功能。

真实 BME280 的身份寄存器和测量流程见 [Bosch 数据手册](https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme280-ds002.pdf)。实物还需核对地址脚、转接模块电平、上拉和驱动；模型没有完整模拟 I²C 时序、总线电容、时钟延伸或线缆质量。

## 6. 为什么没有直接读取电位器的课程

Pi 4 的标准 GPIO 接口不提供通用模拟电压采样输入。要读取电位器、电阻式传感器等模拟电压，通常需增加 ADC，或者选择带数字接口的传感器。GPIO Zero 文档中的 MCP3008 是通过 SPI 连接的外部 ADC。[GPIO Zero SPI 与 ADC 文档](https://gpiozero.readthedocs.io/en/stable/api_spi.html)

当前元件盒没有 MCP3008、ADS1115 等 ADC，也没有实现 `MCP3008(...)` 控制接口。引脚图上标注 SPI 的目的是认识这些针脚；不能直接照其他平台的模拟输入案例在本应用里使用 `analogRead` 或 `machine.ADC`。

元件库中的电位器和光敏电阻可以改变分压，界面可以观察模型计算的电压；程序通过 GPIO 读取时仍得到数字逻辑状态。观察到分压数值不等于运行器已经提供 ADC API。

## 7. 接线诊断能说明什么

| 诊断类别 | 模型检查内容 | 应如何处理 |
| --- | --- | --- |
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

电源冲突等全局故障会暂停元件输出，界面会暂停运行以便检查。LED 过流等局部诊断有对应的元件处理。没有诊断只表示未触发已实现的检查，不表示接线已经通过真实硬件的电气、功耗和可靠性验证。

## 8. 从浏览器到实物的对应关系

| 浏览器中的学习结果 | 迁移到实物时还需要完成 |
| --- | --- |
| 认识 BCM 与物理编号 | 确认真实板子的朝向和 1 针位置 |
| Python 改变模拟 GPIO | 安装系统、库及合适的 GPIO 后端，确认访问权限 |
| LED 正常亮灭 | 按器件参数核对限流、电流和供电 |
| NPN 能控制负载亮灭 | 核对具体器件的 E/B/C 脚序、基极驱动、负载电流、功耗和保护要求 |
| 舵机角度改变 | 核对电源容量、共地、脉宽范围及机械限位 |
| I²C 读取芯片 ID | 启用 I²C、确认地址、电平与驱动；测量还需初始化和补偿 |
| 项目运行完成后保持末状态 | 实机 Python 进程退出时库可能清理引脚，持续控制需要保持进程运行 |

本项目适合学习程序、连接与元件响应之间的关系。实物的精确时间、CPU 性能、内存使用、无线通信、功耗、噪声和测量精度不在当前模型的验证范围内。

## 官方参考

- [Raspberry Pi 4 Model B 规格](https://www.raspberrypi.com/products/raspberry-pi-4-model-b/)
- [Raspberry Pi 官方硬件与 GPIO 文档](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio)
- [GPIO Zero 基础教程](https://gpiozero.readthedocs.io/en/stable/recipes.html)
- [GPIO Zero SPI 与 ADC](https://gpiozero.readthedocs.io/en/stable/api_spi.html)
- [Bosch BME280 数据手册](https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme280-ds002.pdf)
- [onsemi 2N3904 数据手册](https://www.onsemi.com/pdf/datasheet/2n3904-d.pdf)：具体实物型号的引脚和电气参数参考，不是本模型的完整实现声明。
- [Wokwi 支持的硬件](https://docs.wokwi.com/getting-started/supported-hardware)

资料核查日期沿用主 README：2026-12-21。官方硬件能力与本项目已实现的模拟能力是两个层面，应分别查阅。
