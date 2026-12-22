# 树莓派 4B / Pi 5 切换、接线与实机操作

[返回首页](../README.md) · [使用指南](../how_to_use.md) · [完整 40 针表](HARDWARE.md) · [Python 教学接口](PYTHON_API.md)

Pi Lab 支持 **Raspberry Pi 4 Model B** 和 **Raspberry Pi 5** 两种主板。用户常说的“5B”在本项目中对应官方产品 Raspberry Pi 5，界面采用“Pi 5”名称。两种教学配置都标为 4GB；本应用不模拟内存容量、CPU 指令、Linux 或 RP1 寄存器。

对本项目的 LED、按钮、I²C、TB6612 小车、舵机夹爪等实验，**两代的物理针号、BCM 编号和 3.3V GPIO 电平保持一致**。需要学习的差异主要是主板接口位置、部分引脚复用、供电条件，以及实机操作系统与 GPIO 库的配置。[Pi 4 官方规格](https://www.raspberrypi.com/products/raspberry-pi-4-model-b/) · [Pi 5 官方规格](https://www.raspberrypi.com/products/raspberry-pi-5/)

## 1. 在实验台切换主板

1. 在顶部“主板版本”中选择 Raspberry Pi 4B 或 Raspberry Pi 5。
2. 主板示意图、芯片与接口标识、引脚复用说明随选择更新。GPIO 端点仍是 `pi:1` 至 `pi:40`，现有导线不会换到别的针脚。
3. 切换会停止当前执行并清除 GPIO 输出，同时取消尚未完成的接线。再次点击“运行”，从当前编辑器代码开始实验。
4. 打开“主板对比”或“主板与实机”视图，查看两代差异、本实验直接接到主板排针的导线和当前代码的实机迁移提示。
5. 需要准备实物时，下载实机操作说明，并单独下载当前 `.py` 或导出项目 JSON。说明文件按 `pi-lab-<课程ID>-<主板ID>-hardware.md` 命名，例如 `pi-lab-gripper-pi5-hardware.md`。

切换保留元件、位置、参数、导线和 `main.py`，也可通过撤销 / 重做恢复板型。主板选择会随当前草稿和项目 JSON 保存，刷新会恢复；继续选别的课程或“重置本课”时沿用当前主板。导入 JSON 时以文件中的 `project.board` 为准：`pi4b` 表示 4B，`pi5` 表示 Pi 5；旧文件缺少这个字段时按 4B 打开，未知板型或显式 `null` 会被拒绝。

“实机操作说明”整理板型、接线与迁移事项，不会自动改写 Python、安装真实库或启用系统接口。程序提示基于可识别的直接导入语句，不能证明任意自写程序可以在实机完整运行。

“当前直接接到排针的导线”读取当前项目，移动 / 断开 / 重接后会反映实际导线变化。它不是接线正确性的结论，也不展开所有中间元件路径；结合“接线检查”和小车 / 机械接线详图阅读。

点击表中的“编辑端子”会进入电路实验台，从该排针开始一根新接线；再点目标端子完成，按 `Esc` 取消。要改接已有导线，先选中并删除旧线，再连接新端点。主板上的 CPU、RP1、CAM/DISP、RTC、FAN 等部件可点开说明，专用插座不作为本实验的普通电气端子。

## 2. 哪些接线可以直接沿用

以下是两代共同的排针连接。完整 40 针对照见 [HARDWARE.md](HARDWARE.md)。物理号是排针位置，BCM 是代码中的 GPIO 名称；例如 `LED(17)` 对应物理 11，而物理 17 是 3.3V 电源。

| 功能 / 本项目用途 | BCM GPIO | Pi 4B 物理针 | Pi 5 物理针 | 接线操作 |
| --- | --- | --- | --- | --- |
| 3.3V 供电 | — | 1、17 | 1、17 | 用于相容的 3.3V 模块 / 逻辑供电 |
| 5V 供电 | — | 2、4 | 2、4 | 这是电源针，不是可配置的 5V GPIO |
| 公共地 | — | 6、9、14、20、25、30、34、39 | 相同 | Pi、驱动器与外部负载电源按课程共地 |
| LED / 小车左轮 AIN1 | 17 | 11 | 11 | 原导线与代码引脚号可沿用 |
| 舵机主轴 / 小车左轮 AIN2 | 18 | 12 | 12 | 作为 GPIO 控制信号的位置相同 |
| 双轴云台第二舵机 | 19 | 35 | 35 | 信号线仍接物理 35 |
| 按钮输入 / 小车 STBY | 27 | 13 | 13 | 上拉输入或数字输出按当前程序设置 |
| 小车右轮 BIN1 / BIN2 | 22 / 23 | 15 / 16 | 15 / 16 | 驱动方向线保持原对应关系 |
| HC-SR04 TRIG / 分压后 ECHO | 25 / 24 | 22 / 18 | 22 / 18 | ECHO 在两代上都需要适当降压 |
| I²C1 SDA / SCL | 2 / 3 | 3 / 5 | 3 / 5 | 接线相同，实机仍需启用 I²C |
| SPI0 MOSI / MISO / SCLK | 10 / 9 / 11 | 19 / 21 / 23 | 19 / 21 / 23 | 基本 SPI0 接线相同，需启用接口与设备驱动 |
| SPI0 CE0 / CE1 | 8 / 7 | 24 / 26 | 24 / 26 | 按外设片选连接 |

GPIO 输入输出在两代上都采用 **3.3V 逻辑，不能直接输入 5V**。Pi 5 电源能力变化并不让 GPIO 变成 5V 信号或电机供电输出。[官方 GPIO 文档](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio)

### 示例：把机械夹爪从 4B 切到 Pi 5

| 夹爪连接 | 两代共同接法 |
| --- | --- |
| 舵机 SIG | GPIO18 / 物理 12 |
| 舵机 VCC | 独立 5V 教学电源 P |
| 舵机 GND | 独立电源 N |
| 公共地 | 电源 N 连接 Pi GND / 物理 6 |

切换主板后这些线保持原样，课程中的 `Servo(18)` 也保持原样。准备实物时，核对舵机的电压、峰值电流和脉宽范围，再选择实际电源及支持 Pi 5 的 GPIO 后端。外部电源正端不应因为“共地”而再接到 Pi 的 5V 电源针。详见 [机械场景教程](MECHANISMS_AND_SCENARIOS.md)。

小车同理：GPIO 只控制 TB6612 的方向和使能，电机仍接驱动器 AO/BO 输出，VM 仍由独立动力电源供电。换 Pi 5 不会省掉驱动器，也不会自动改变左右轮正反转。[完整小车接线](ROVER_GUIDE.md)

## 3. 主板硬件与直接连接的差异

| 项目 | Raspberry Pi 4 Model B | Raspberry Pi 5 | 学习与连接时的影响 |
| --- | --- | --- | --- |
| 处理器与外设控制 | BCM2711，Cortex-A72；排针 GPIO 由 SoC 外设控制 | BCM2712，Cortex-A76；排针 GPIO 由 RP1 I/O 控制器提供 | 高层 GPIO 编号保持相同，底层访问机制变化 |
| 电源 | 常用官方 15W USB-C 电源，5V / 3A 级别 | 推荐官方 27W USB-C PD 电源，为 Pi 5 提供约 5.1V / 5A | 按主板选择合适电源；27W 是电源产品额定名称，不是把全部功率直接送入 GPIO |
| USB 与网口位置 | GPIO 朝上、USB / 网口朝右时，右侧从上到下为网口、USB 3.0、USB 2.0 | 同一朝向下，从上到下为 USB 2.0、USB 3.0、网口 | 核对外壳和线缆位置；不要按旧照片认 1 针 |
| 摄像头 / DSI | 独立 15 针 CSI 与 DSI 接口 | 两个 22 针、可配置为摄像头或显示的 MIPI 接口 | 核对排线规格和连接器，原排线不能直接按宽度照搬 |
| 模拟音频接口 | 有 3.5mm 音频 / 复合视频接口 | 无该 3.5mm 接口 | 音频连接方案需要调整；本模拟器不提供音频设备仿真 |
| 其他板上接口 | 以 4B 原有接口为准 | 增加 PCIe 排线口、专用风扇口、RTC 电池口、电源键和独立调试 UART | 在示意图认识位置，接实物时使用对应规格的附件 |

硬件来源：[Pi 4 规格](https://www.raspberrypi.com/products/raspberry-pi-4-model-b/)、[Pi 5 规格](https://www.raspberrypi.com/products/raspberry-pi-5/)、[官方主板接口表](https://www.raspberrypi.com/documentation/computers/sbcs.html)、[官方电源文档](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html)。Pi 5 使用 3A 电源时，USB 外设与专用风扇共享的默认电流预算为 600mA；采用被识别的 5A 供电时可提高到 1.6A。这里不能换算成 GPIO 可供给负载的电流。

### UART：同一对针脚，不代表同一个默认设备

物理 8 / 10 在两代上都对应 GPIO14 / GPIO15，可承担 UART TX / RX。实机上还要检查接口是否被启用、是否被串口控制台占用，以及 Linux 实际分配的设备名。

Pi 5 的默认 `/dev/serial0` 对应独立三针调试口的 UART10，通常为 `/dev/ttyAMA10`；它默认不指向 40 针排针的物理 8 / 10。要在 Pi 5 排针启用 UART0，可按系统的设备树配置使用 `dtoverlay=uart0-pi5`，该 overlay 使用 GPIO14 / GPIO15。不要仅添加 `enable_uart=1` 就认定 `serial0` 已改为排针。[官方 UART 配置](https://www.raspberrypi.com/documentation/computers/configuration.html#configuring-uarts) · [官方 overlay 说明](https://github.com/raspberrypi/firmware/blob/master/boot/overlays/README)

现代 Raspberry Pi OS 的配置文件通常是 `/boot/firmware/config.txt`。更改接口配置并重启后，检查实际设备：

```bash
ls -l /dev/serial*
ls -l /dev/ttyAMA* /dev/ttyS*
```

根据当前系统和接口分配选择设备路径，不把教程中的设备号视为所有系统的固定值。本项目只显示 UART 接线与复用说明，没有串口数据、设备树或 Linux 控制台模拟。

### PWM：GPIO 位置相同，硬件通道组合不同

| GPIO / 物理针 | Pi 4B 的硬件 PWM 复用 | Pi 5 RP1 的硬件 PWM 复用 |
| --- | --- | --- |
| GPIO12 / 32 | PWM0 通道 0 | PWM0 通道 0 |
| GPIO13 / 33 | PWM0 通道 1 | PWM0 通道 1 |
| GPIO18 / 12 | PWM0 通道 0 | PWM0 通道 2 |
| GPIO19 / 35 | PWM0 通道 1 | PWM0 通道 3 |

Pi 4B 的 12/18、13/19 分别共享相应 PWM 通道；Pi 5 上表四个引脚可对应 RP1 PWM0 的四个不同通道。这里列的是芯片可选复用，仍须由系统配置、驱动和库实际启用。[BCM2711 外设手册](https://datasheets.raspberrypi.com/bcm2711/bcm2711-peripherals.pdf) · [RP1 外设手册，Table 4](https://pip-assets.raspberrypi.com/categories/892-raspberry-pi-5/documents/RP-008370-DS-1-rp1-peripherals.pdf?disposition=inline)

写下 `PWMLED(18)`、`Motor(17, 18)` 或 `Servo(18)` 不等于已经启用芯片硬件 PWM。Pi Lab 仍用统一的占空比 / 舵机位置教学模型；它不模拟两代通道资源、波形抖动或 Linux 调度性能。

## 4. 真实树莓派上的软件怎么选

### 新实验：优先 GPIO Zero + lgpio

本项目多数课程使用 `gpiozero`。在真实 Pi 5 上，需要支持 RP1 的后端。GPIO Zero 当前支持表中，`lgpio` 可用于 Pi 5；`rpigpio`、`pigpio` 和 `native` 后端不能作为 Pi 5 的替代方案。Pi 4B 也可以使用 `lgpio`，便于共用高层写法。[GPIO Zero 后端支持表](https://gpiozero.readthedocs.io/en/stable/api_pins.html)

在支持该主板的 Raspberry Pi OS 中安装 / 更新发行版包，然后运行已经核对过接线的程序：

```bash
sudo apt update
sudo apt install python3-gpiozero python3-lgpio
GPIOZERO_PIN_FACTORY=lgpio python3 main.py
```

这些命令在**真实树莓派的终端**执行，不能粘贴到 Pi Lab 的 Python 编辑器。`GPIOZERO_PIN_FACTORY=lgpio` 为这次进程选择后端，不需要把 `LGPIOFactory` 等新导入插进浏览器课程。安装方式参考 [GPIO Zero 安装文档](https://gpiozero.readthedocs.io/en/stable/installing.html) 和 [lgpio 的发行版安装示例](https://rpi-lgpio.readthedocs.io/en/latest/install.html)。

上游 GPIO Zero 在 2.0.1.post3 修复了 Pi 5 在内核 GPIO 设备重编号后的默认 chip 选择问题。使用已包含修复的发行版包或合适的新版本；不能把早期资料中“Pi 5 必须使用 gpiochip4”或“pip 版永远不能用于 Pi 5”继续当作规则。[更新记录](https://gpiozero.readthedocs.io/en/stable/changelog.html)

若出现找不到 chip、权限不足或资源已占用，应先核对所用 Python 环境、已安装后端、`/dev/gpiochip*` 的实际枚举与访问权限，再检查是否有系统接口或别的进程占用了该线。不要盲目把 `chip=4` 或 `chip=0` 固定写入所有程序。[LGPIOFactory 当前实现](https://gpiozero.readthedocs.io/en/stable/_modules/gpiozero/pins/lgpio.html)

### 旧教程使用 `import RPi.GPIO as GPIO` 时

浏览器中的同名接口是教学适配器，选择 Pi 5 后仍可用于学习 `BOARD` / `BCM`、输入、输出和 PWM。**这不表示原版 RPi.GPIO 可以直接驱动真实 Pi 5。** 实物迁移有两条路径：将程序改为 GPIO Zero，并使用 `lgpio` 后端；或评估以 `lgpio` 为基础的 `rpi-lgpio` 兼容层。

`rpi-lgpio` 仍提供 `RPi.GPIO` 导入名称，因此能保留不少旧程序写法；它不是原版 RPi.GPIO 的一次普通升级。两者安装到同一 Python 环境会占用相同模块命名空间，不能共存。需要保留原环境时，可在独立干净的虚拟环境中试验兼容层：[rpi-lgpio 官方安装说明](https://rpi-lgpio.readthedocs.io/en/latest/install.html)

```bash
python3 -m venv pi-lab-rpi-lgpio
source pi-lab-rpi-lgpio/bin/activate
python3 -m pip install rpi-lgpio
python3 main.py
```

该示例不启用 `--system-site-packages`，以免把系统里的原版 RPi.GPIO 一起带入。发行版若提供 `python3-rpi-lgpio` 也可采用其包管理方案，先确认与现有包的关系；不需要为了此教程使用 `--break-system-packages`。

兼容层的消抖、占用检查、PWM 生命周期及 `gpio_function()` 行为与原库存在差别，必须按用到的功能复验。特别是按钮消抖，旧库的“先报告边沿再屏蔽一段时间”与兼容层的“稳定一段时间后报告”会影响响应时机。[官方兼容性差异](https://rpi-lgpio.readthedocs.io/en/latest/differences.html)

### I²C、SPI、UART 与模拟专用接口

| 程序内容 | 实机还要完成的操作 |
| --- | --- |
| `smbus2.SMBus(1)` / BME280 | 在系统启用 I²C，安装相应 Python 包，确认 `/dev/i2c-1`、模块地址和实际寄存器驱动；网页的 ID 读取不包含完整测量补偿 |
| SPI 屏幕 / 点阵 | 启用对应 SPI 接口并使用型号匹配的驱动；本项目“接线学习”卡片没有生成显示内容的程序 |
| 排针 UART | 检查控制台占用、设备树与真实设备路径，尤其区分 Pi 5 的独立调试口和排针 UART |
| `from pi_lab import arena` | 将已知地图、理想定位与规划展示接口换成实机的数据来源；`pi_lab` 不能在真实 Pi 上直接安装导入 |
| 舵机 / 电机 PWM | 根据所选后端、频率、脉宽与负载测试真实动作；网页角度和轮速不验证精度或实时性 |

接口启用步骤参考 [Raspberry Pi 系统配置](https://www.raspberrypi.com/documentation/computers/configuration.html)。小车与机械的独立电源、共地、驱动器和 ECHO 分压要求，在两代上都继续适用。

## 5. 本次切换功能能验证到哪里

主板选择让同一实验对照两代外形、引脚说明、直接接线与实机准备过程。对已经支持的教学接口，切换后仍按当前代码和当前导线求值；不会为了表现“Pi 5 更快”而加快小车或舵机动画。

本项目不启动 Linux，不加载真实 `lgpio` / RPi.GPIO，不模拟 USB PD、电源电流预算、RP1 时序、硬件 PWM 通道占用、PCIe、MIPI、UART 数据或风扇温控。“主板与实机”中的建议和下载文档是迁移说明，不是硬件兼容证书。更完整的边界见 [SIMULATION_LIMITS.md](SIMULATION_LIMITS.md)。

硬件与软件资料核查日期：**2026-12-22**。系统版本和库实现会变化，实际使用时以已安装版本及所链接的官方文档为准。
