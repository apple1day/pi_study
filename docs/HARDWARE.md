# 树莓派 4B 引脚与元件说明

本文解释实验台采用的硬件编号、元件连接和已经实现的模型。引脚与元件定义以 [dist/simulator.js](../dist/simulator.js) 为准，七个课程的默认接线见 [LESSONS.md](LESSONS.md) 和 [dist/lessons.js](../dist/lessons.js)。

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
| GPIO17 | 11 | 闪灯、按钮控制的 LED、交通红灯 |
| GPIO18 | 12 | PWM 呼吸灯、舵机信号 |
| GPIO27 | 13 | 按钮输入、交通黄灯 |
| GPIO22 | 15 | 交通绿灯 |
| GPIO23 | 16 | 蜂鸣器输出 |
| GPIO2 | 3 | BME280 的 SDA |
| GPIO3 | 5 | BME280 的 SCL |
| 3.3V | 1 | BME280 模拟供电 |
| 5V | 2 | 舵机模拟供电 |
| GND | 6 | LED、舵机、BME280 回地 |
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

元件盒目前有七种元件类型。存在某个外形或名称，表示有下表所述模型，不代表器件整本数据手册都已实现。

| 元件类型 | 端子 | 已实现 | 主要边界 |
| --- | --- | --- | --- |
| LED `led` | A 阳极、K 阴极 | 极性、简化正向压降、串联电阻电流估算、亮度 | 非完整半导体曲线；不预测温升或寿命 |
| 电阻 `resistor` | A、B | 无极性电阻连接与简化直流求值 | 不验证功率额定值、容差和热效应 |
| 按钮 `button` | A、B | 按下接通、松开断开，配合上拉/下拉读取 | 理想开关，无机械抖动 |
| 有源蜂鸣器 `buzzer` | P 正端、N 负端 | 正向供电下的开关状态 | 图形显示，不播放浏览器音频，不验证负载电流 |
| 舵机 `servo` | VCC、GND、SIG | 供电/共地/信号连接判断，目标值映射为角度 | 不模拟真实脉冲、堵转、负载或机械限位 |
| BME280 `bme280` | VCC、GND、SDA、SCL | I²C 接线、地址探测、芯片 ID 和有限状态读取 | 未实现温湿度测量、配置和补偿流程 |
| SSD1306 OLED `oled` | VCC、GND、SDA、SCL | I²C 接线与地址识别 | 未实现绘图指令、字体或帧缓冲驱动 |

### LED 与限流电阻

课程通常使用 330Ω 电阻，LED 默认正向压降为 1.9V；交通灯的各色 LED 设置了不同教学压降。电阻放在 LED 的阳极一侧或阴极一侧，都可起串联限流作用；关键是与 LED 位于同一条串联路径，而不是跨接旁路。

模型会对明显过流进行诊断。代码中的 **20mA 是 LED 教学截断阈值**，不是对 Pi 4 GPIO 安全输出能力的承诺，也不是适用于所有 LED 的统一额定电流。过流时当前模型会截断该 LED 的输出，不显示可用于实物设计的短路电流预测。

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

## 7. 接线诊断能说明什么

| 诊断类别 | 模型检查内容 | 应如何处理 |
| --- | --- | --- |
| `POWER_SHORT` | 电源与地直接短接 | 删除误接导线，核对电源端点 |
| `SOURCE_CONFLICT` | 不同电压源或高低输出直接连接 | 检查是否把多个输出当作同一信号线 |
| `FIVE_VOLT_GPIO` | 5V 或过高电压接到 GPIO | 改用适合的逻辑电平与接口 |
| `LED_OVERCURRENT` | LED 超过教学限值 | 恢复限流电阻，检查阻值与旁路线 |
| `LED_REVERSED` | LED 极性与电位方向相反 | 核对 A/K |
| `OPEN_CIRCUIT` | LED 回路未闭合 | 检查 GPIO、电阻、LED 和回地线 |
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
- [Wokwi 支持的硬件](https://docs.wokwi.com/getting-started/supported-hardware)

资料核查日期沿用主 README：2026-12-21。官方硬件能力与本项目已实现的模拟能力是两个层面，应分别查阅。
