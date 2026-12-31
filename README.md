# Pi Lab · 多主板元件实验台

一个支持 **Raspberry Pi 4 Model B / Pi 5（均采用 4GB 教学配置）与 Arduino UNO、ESP32 DevKit、XIAO ESP32-S3 Sense、STM32F103C8T6（Blue Pill）、Raspberry Pi Pico** 的中文 GPIO 学习模拟器。在浏览器里连接元器件、用 Python / MicroPython / C / C++ 编写教学程序，观察引脚电平、元件响应，并用树莓派控制二维场景中的差速小车、自动避障、A* 寻路、视觉巡线、编码器反馈导航、机械夹爪、道闸和双轴云台。

**定位：排针 GPIO 行为模型 + 简化电路模型 + Python / MicroPython / C / C++ 教学子集。** 本项目不启动 Raspberry Pi OS / Linux，不仿真 BCM2711 / BCM2712 / ATmega328P / Xtensa / Cortex-M3 / RP2040 指令集或寄存器，也不提供完整 CPython 或 C 编译环境。4GB 是目标树莓派主板的配置说明。

仓库：[apple1day/pi_study](https://github.com/apple1day/pi_study)。界面、课程与模拟实现为本项目编写；本项目不是 Wokwi 或 Raspberry Pi 官方产品。

## 双目投屏眼镜 · USB-C 直连

运行 `npm run serve`，从左侧进入 **[双目投屏眼镜](http://localhost:8000/glasses/birdbath.html)**。也可以运行 `npm run export:glasses` 后双击 `build/glasses/Pi-Lab-Birdbath.html`，无需联网。

先看横屏影片和手机竖屏，再切换「佩戴视野」。在接线图里拔下右排线，右侧 Micro-OLED 熄灭。装回排线，再移除右侧 Birdbath，右屏仍然亮着，右眼却看不到图像。支持本地静音视频和授权窗口预览。

[打开硬件调试台](http://localhost:8000/glasses/birdbath.html#hardware)，由「基准点亮」开始，依次注入供电、视频协商、排线和光路故障。点选 8 个虚拟测点查看工具和排查顺序。「装配眼位」对比瞳距和镜框偏移，「采购清单」按套件核对报价，「实测记录」把台架读数与当时的模型分列导出。报价及实测保存在当前浏览器，请定期导出 CSV。

这是独立的 DP 驱动板功能模型，保留原有 UNO 与眼镜相机实验。手机接口、供电、光学和时序均为模拟参数。详见[操作与故障对照](how_to_use.md#birdbath)和[估算依据](docs/SIMULATION_LIMITS.md#birdbath)。

## 第 24 课 · 眼镜相机（原拍照与录像两课已合并）

**[电脑实拍](http://localhost:8000/?lesson=glasses-video&mode=local)**　启动本地服务后用桌面 Chrome 或 Edge 打开。先选择 U 盘中的文件夹并允许读写，再开启摄像头。单击拍 JPG，长按 2 秒开始静音录像，再按停止。网页会在本机写入文件，支持预览和手动下载。详见[实拍操作](how_to_use.md#local-camera)。

**[Sense 实机拍摄](examples/xiao_tf_camera/README.md)**　眼镜样机使用扩展板 TF 卡，保存 JPG 和静音 MOV。长按 2 秒开录，再按一次保存。使用前征得同意，保持前向红灯可见。另有独立的 [USB Host 台架工程](examples/xiao_usb_camera/)，保存 JPG 和裸 MJPEG（.MJP）。两种工程的实机表现都需台架验证。

### 模拟拍摄

**离线体验**　已有 `Pi-Lab-Camera.html` 时，下载后用桌面浏览器直接打开。要从源码生成，在仓库根目录运行以下命令，需安装 Node.js 和 npm。

```bash
npm run export:camera
```

默认生成在仓库的上一级目录 `../Pi-Lab-Camera.html`。双击即可进入第 24 课，无须启动服务。也可按下方「快速运行」启动本地服务，打开 **[第 24 课](http://localhost:8000/?lesson=glasses-photo)**。

在「眼镜相机」面板用同一个快门完成拍照和录像。

1. 单击「快门」，松手时拍一张照片。查看前向红灯和「拍摄记录」中的 JPG 条目。
2. 按住快门满 2 秒，等红灯常亮后松手。录像会继续，再按一次快门停止并保存 AVI 记录。
3. 打开「镜架布局」查看鼻梁镜头和左右镜腿，再用「接线详图」核对 D1 / GPIO2 快门、D3 / GPIO4 指示灯和存储线路。默认使用 TF 卡，可切换到 U 盘测试 USB Host 及独立的 5 V 供电支路。

**[供电与续航](docs/XIAO_CAMERA.md#供电与续航)**　选「TF 卡」，打开「供电与续航」，设电量 50% 并接入模拟 USB-C。把 CC1 设为开路，翻转插头，观察主板在电池和 USB 之间切换。断开 USB-C 后，在相同电量和录像电流下比较 200 与 400 mAh 的剩余录像时间。

「模拟拍摄」使用虚拟电源和存储，不调用电脑摄像头，也不生成媒体文件。功耗和续航均为估算。UNO 双屏和投屏实验在[智能眼镜模拟器](http://localhost:8000/glasses/)中单独运行，未打包进相机离线版。

[操作步骤](how_to_use.md#sense-camera) · [镜架布局](dist/camera-frame.svg) · [TF 接线图](dist/sense-tf.svg) · [USB 台架图](dist/sense-wiring.svg) · [实机接线与验收](docs/XIAO_CAMERA.md) · [TF 烧录与故障恢复](examples/xiao_tf_camera/README.md)

## 自定义设计、反馈导航与视觉感知

[自定义设计](docs/CUSTOM_DESIGN.md)提供 6 个模板，可单独保存、多次复制。先从“人体感应灯”开始，切换感应状态观察 LED，再为树莓派安排 CSI / USB 摄像头接口。物理第 11 针对应 GPIO17，物理第 17 针是 3.3V 电源。树莓派标准视图可[自动布线和调整折点](how_to_use.md#5-添加元件和接线)。

第 25 课用[编码器反馈导航](docs/ENCODER_NAVIGATION.md)练习里程计、轮速控制与障碍重规划。第 26–28 课在[视觉感知](docs/VISION_LAB.md)工作区依次练习颜色目标定位、连续画面运动检测和黑线循迹。用内置演示、本地图片或授权的本机摄像头比较原图与阈值图、质心、边框、占比和方向建议。参数随设计保存，图像只在本页处理。图像输入独立于相机接口设计，未接入远程树莓派实时视频或电机控制。

## 快速运行（源码版）

需要 Git、Python 3 和支持 JavaScript / ES modules 的现代浏览器。不需要先安装 npm 依赖，也不需要树莓派实物。

```bash
git clone https://github.com/apple1day/pi_study.git
cd pi_study
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

已有本地仓库时，可在仓库目录执行 `git switch main` 和 `git pull --ff-only origin main` 更新主线。之后只需运行静态服务命令。

打开 **[http://localhost:8000](http://localhost:8000)**，首次使用会打开第 1 课。点击“运行”观察 LED 闪烁，也可打开“我的设计”选择模板。在启动服务的终端按 `Ctrl+C` 可停止服务。

Windows 可使用：

```powershell
py -3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

也可以在 GitHub 页面先选择需要的分支，再点击 **Code → Download ZIP**，解压后在项目根目录执行对应静态服务命令。不要直接双击 `dist/index.html`：应用需要通过 HTTP 加载 ES modules。

详细操作与常见问题见 **[how_to_use.md](how_to_use.md)**。

### 智能眼镜模拟器

**[实时投屏测速](http://localhost:8000/glasses/mirror.html)**（先运行 `npm run serve`）可把窗口画面送到两块模拟 ILI9341。选一个播放动态内容的窗口，保持测速页可见，读取前 10 秒平均 FPS。也可以先跑不需要共享权限的动态图。双屏直写测试浏览器，UNO 串口模型用于对照低分辨率传输。要把像素真正送入 Wokwi 仿真，请使用 [VS Code 串口桥](tools/wokwi-screen/README.md)。

从实验台左侧进入 **智能眼镜模拟器**，或打开 [http://localhost:8000/glasses/](http://localhost:8000/glasses/)。实验默认启动 Arduino UNO，按 [diagram.json](dist/glasses/kit/diagram.json) 连接 17 个元件，执行可编辑的 [sketch.ino](dist/glasses/kit/sketch.ino)。

1. 打开“接线表”，选择 `lcdR:CS ↔ uno:8`，点击“断开选中线”。右屏接收字节归零，左屏应正常。点击“撤销”恢复。
2. 接通左侧或右侧 Type-C，再打开“视频 D4”。在“电脑传图”里给主屏 M 和扩展屏 E 各画一帧，分别发送。拨动 D5，检查两片 ILI9341 的像素。
3. 拔掉两侧供电回到单色模式。按住 S 拍摄并改变曝光，观察 D7 指示灯、A4 像素读数和 A5 产生的采样时钟。查看 SPI 面板中的指令与数据。
4. 修改程序后点“运行”。“导出 Wokwi 工程”会把当前接线、程序、驱动和两类自定义芯片一起打包。

[实验步骤](how_to_use.md#glasses) · [Wokwi 工程及引脚表](dist/glasses/kit/README.md) · [开源元件及许可](dist/glasses/parts/README.md)

Pi Lab 在浏览器中解释 Arduino 代码，通过接线网络和 SPI 字节驱动屏幕。Type-C 检测和视频锁定由开关代替，相机与串口帧为 12 × 8 测试数据。安装 Node.js 后也可执行 `npm run export:glasses`，在 `build/glasses/` 生成可直接离线打开的 HTML 与 Wokwi 源码 ZIP。

## 已实现的能力

| 能力 | 当前实现 |
| --- | --- |
| 浏览课程 | 桌面左侧列表与右侧实验区独立滚动；选课保留左侧位置，仅将右侧回到顶部，课程 / 元件页签分别记住位置 |
| 认识主板 | 4B / Pi 5 / UNO / ESP32 DevKit / XIAO ESP32-S3 Sense / Blue Pill / Pico 七板切换、对应芯片与接口示意、各板排针物理号 / 原生编号、随板型更新的复用说明 |
| 两代实机对照 | “主板与实机”中的硬件差异、当前实验接线、代码迁移提示；可下载实机操作说明 |
| 我的实验 | 手动保存当前接线和代码，在本机浏览器中保留最近 30 份实验快照 |
| 我的设计 | 选择主板与模板，为设计命名，分别保存、打开、复制与导入；课程草稿与自定义设计独立保留 |
| 元件库 | 56 张卡片、44 种类型、6 个分类；提供搜索、缩略图、点击添加与拖入画布，本版新增编码器、IMU 和 9 类摄像头与感应器件 |
| 摄像头接口设计 | Pi 4B 的独立 CSI、Pi 5 的双 CAM/DISP，以及两板 USB 口分配；检查冲突、容量和排线，不生成视频 |
| 视觉感知 | 演示 / 本地图片 / 本机摄像头，HSV 最大色块、亮度帧差、底部 ROI 黑线；原图与分割图、丢失和歧义状态，阈值参数保存 |
| 数字感应器 | PIR、红外、霍尔输入的供电、公共地、OUT、触发状态和有效电平；可通过 `DigitalInputDevice` 控制 LED |
| 接线实验 | 点击引脚开始拉线，再点另一引脚完成；移动 / 删除元件，参数修改、撤销与重做；「极简图」一键隐藏主板、只显示本课用到的针脚 |
| 导线布局 | 10 色导线，按数字键 0–9 切换。树莓派标准视图支持一键优化、手动折点、键盘微调和单线恢复自动，其他主板及极简图保留中点手柄 |
| 亮暗主题 | 顶栏一键切换亮色 / 暗色模式；默认跟随系统，手动切换后记住选择，电路画布与全部面板同步适配 |
| 程序运行 | 编辑当前 Python / C / C++ 源码，运行、暂停、继续、停止、0.1 秒仿真步进、速度调整 |
| 电路响应 | 连通关系、LED 极性与串联电阻、数字输入输出、PWM 平均效果、RGB 共阴极、二极管、可调电阻与保持开关 |
| 外设入门 | 按钮、蜂鸣器状态、舵机位置、NPN 低侧开关、BME280 芯片 ID、OLED 地址识别 |
| 排错观察 | 当前执行行、程序输出、针脚状态、接线表与部分电气冲突诊断 |
| 小车场景 | 障碍栅格、目标点、测距扇区、规划路线 / 实际轨迹、轮速与位置；电路真实输出决定运动 |
| 编码器导航 | 左右轮反馈、PI 轮速控制、里程计、可选陀螺仪增量融合、动态障碍重规划与异常停车；同时显示真实模拟轨迹和机器人估算轨迹 |
| 小车接线学习 | 按电源、左轮、右轮、测距、编码器和可选 IMU 分组查看详图；同时显示 BCM / 物理针号、驱动器端名，按当前导线核对连通情况 |
| 试车与调参 | 前进 / 后退 / 原地左右转、左右轮独立速度、动作时长、GPIO 配置、对应 Python 预览和写入编辑器；车体几何参数可视化修改 |
| 机械场景 | 单舵机夹爪、超声波道闸、双轴云台；角度来自真实接线后的舵机模型，开合与双轴动作可观察 |
| 机械调参 | 打开 / 闭合 / 目标角度、动作时间、GPIO、物块宽度与几何接触；试动生成 Python，代码可显式写入和撤回 |
| 常见学习场景 | 双按钮开合、光控夜灯、保持开关门磁报警、三路 PWM 的共阴 RGB 混色 |
| 实验保存 | 每课草稿和多个自定义设计自动保存在浏览器中，Python / C / C++ 源码分别保存。支持带主板、接口、导线折点和场景参数的 JSON 导入导出、代码文件下载及手动学习进度 |

LED 左右端子常驻显示“＋ 阳极 A”和“− 阴极 K”；NPN 三极管显示 E 发射极、B 基极、C 集电极，点选后可查看引脚职责和开关状态。引脚位置是教学图示，实物按具体型号核对。

程序与接线共同决定模拟结果。例如，删除 LED 回到 GND 的导线会让灯熄灭；把代码改为控制其他 GPIO，原接线不会继续按旧课程播放动画。

### 切换 4B / Pi 5，比较接线与操作

在顶部“主板版本”选择 4B 或 Pi 5，再打开“主板对比”。切换会停止当前程序、清除 GPIO 输出并取消待接线，保留元件、参数、导线和 `main.py`，支持撤销 / 重做与刷新恢复。再次运行可在相同实验上学习两代差异；切换课程和重置本课沿用当前主板，导出 JSON 记录 `project.board`，旧 JSON 缺省为 4B。

也可以切换到 Arduino UNO、ESP32 DevKit、XIAO ESP32-S3 Sense、STM32F103C8T6（Blue Pill）或 Raspberry Pi Pico：电路实验台与排针引脚图换成对应主板，代码使用各板原生编号（Uno 的 D0–D13 / A0–A5、ESP32 与 Pico 的 GPIO / GP、Blue Pill 的 Arduino 核心映射），语言支持随主板变化（UNO / Blue Pill 用 Arduino C++，ESP32 支持 MicroPython 与 C++，Pico 用 MicroPython，树莓派支持 Python / C / C++）。第 20–23 课是四块新板的“板载 LED”入门课，无需元件和导线即可运行。第 24 课使用 XIAO ESP32-S3 Sense，在同一课内切换 TF 卡与 USB 存储。非树莓派主板暂无小车 / 机械场景。

两代的标准 40 针物理号、BCM 编号和 3.3V GPIO 关系保持相同，因此 LED、按钮、TB6612 小车、舵机和 I²C 课程不需要因换板而重接。实机差异包括 Pi 5 的 RP1、主板供电与接口、PWM 复用通道，以及默认 `serial0` 指向独立调试口。原版 RPi.GPIO 不能直接用于 Pi 5；本项目实机说明优先介绍 GPIO Zero + `lgpio`，旧代码可另行评估 `rpi-lgpio` 兼容层。[硬件规格](https://www.raspberrypi.com/products/raspberry-pi-5/) · [GPIO Zero 后端支持](https://gpiozero.readthedocs.io/en/stable/api_pins.html)

“主板与实机”按当前实验显示排针直连表和可识别的导入提示，并可下载实机操作说明（Markdown）。导线表不代替接线检查，说明不会自动改写代码或配置真实硬件。完整操作、UART / PWM 对照、安装命令和兼容边界见 **[BOARD_COMPARISON.md](docs/BOARD_COMPARISON.md)**。

### 元件卡片与能力标签

56 张卡片包含不同 LED 颜色、电阻值等预设，底层共有 44 种类型。目录用四个标签说明当前支持范围。

| 标签 | 卡片数 | 当前含义 |
| --- | ---: | --- |
| 功能模拟 `simulation` | 38 | 有明确的简化电路或逻辑响应，例如 LED/RGB、电阻、开关、电位器、LDR、二极管、NPN、数字感应输入、编码器、IMU 和 Sense 相机 |
| 接线与识别 `identification` | 2 | BME280 的有限身份读取、SSD1306 的地址识别；不包含完整测量或显示驱动 |
| 接线学习 `wiring` | 14 | 显示屏、点阵、NeoPixel、协议传感器等的端点与供电示意；没有设备驱动、图像/颜色控制或总线地址响应 |
| 接口设计 `interface` | 2 | CSI / USB 摄像头的专用主板口、排线与冲突检查；不检测实物、采集图像或解码协议 |

仅接线模块显示“供电已连接”，只代表教学供电检查通过；摄像头显示“设计连接”，只代表接口安排。两者都不表示实物已检测或设备驱动已经工作。完整条目与边界见 [COMPONENT_LIBRARY.md](docs/COMPONENT_LIBRARY.md) 与 [CUSTOM_DESIGN.md](docs/CUSTOM_DESIGN.md)。

## 直接创建自己的硬件设计

打开“我的设计”，填写名称、选择 Pi 4B 或 Pi 5，再选一个模板。每个设计独立保存自己的主板、代码、元件位置、导线与接口参数，可以打开已有设计继续修改，也可以复制后比较不同方案。

| 起步模板 | 可以先做什么 |
| --- | --- |
| 空白设计 | 从元件库自由添加器件并接线 |
| 人体感应灯 | 运行程序，切换 PIR 感应状态，观察 LED |
| 红外障碍提示 | 观察低电平有效输入与 LED 联动 |
| CSI 摄像头设计 | 切换主板，对照 CSI / CAM/DISP 插座和相机排线 |
| USB 摄像头设计 | 为相机指定 USB 口，检查重复占用 |
| 摄像头＋人体感应 | 规划相机接口并运行感应灯；程序只控制 LED，没有拍照 |

两个感应灯模板使用 GPIO17 输入、GPIO27 经 330Ω 电阻控制 LED。PIR 教学模型为 5V 供电、3.3V OUT，默认高电平有效；红外 / 霍尔为 3.3V 供电，默认低电平有效。属性面板可以切换感应状态与有效电平，Python 通过 `DigitalInputDevice` 读取对应状态。模块的供电电压和 OUT 电压要分别检查。

CSI 摄像头默认自动分配接口。Pi 4B 只有一个独立 15 针 CSI；Pi 5 有两个 22 针 CAM/DISP，连接本模型的 15 针相机端需要 Standard–Mini 相机排线。相机没有普通 GPIO 端子，专用设计连接不会变成 GPIO 导线。重复选同一口或摄像头超过直接接口容量时会提示问题。接口依据见 [树莓派官方摄像头安装说明](https://www.raspberrypi.com/documentation/accessories/camera-software.html#install-a-raspberry-pi-camera)。

使用“导出项目”备份当前设计。所有项目 JSON，包括旧课程导出，均导入为新的独立设计，现有设计与课程草稿保留。保存发生在当前浏览器的当前站点；换设备、清除浏览器数据或换站点地址时，需要通过 JSON 迁移。DHT22、DS18B20、BH1750 和 VL53L0X 目前只用于接口与供电设计，不返回温度、湿度、照度或距离。完整步骤、示例 JSON 和实机边界见 **[自定义硬件设计指南](docs/CUSTOM_DESIGN.md)**。

## 28 门实验

| 顺序 | 课程 | 主要知识 |
| --- | --- | --- |
| 1 | 第一颗闪烁的 LED | GPIO17 / 物理 11、LED 极性、330Ω 限流电阻、循环 |
| 2 | 按钮控制 LED | GPIO27 输入、上拉、按钮接地、条件判断 |
| 3 | PWM 呼吸灯 | GPIO18、占空比、循环中的亮度变化 |
| 4 | 三色交通灯 | GPIO17 / 27 / 22、多路输出与时间顺序 |
| 5 | 舵机的位置控制 | 信号、5V、共地、最小 / 中间 / 最大位置 |
| 6 | I²C 识别传感器 | GPIO2 SDA、GPIO3 SCL、地址 0x76、芯片 ID 0x60 |
| 7 | 蜂鸣器提示节奏 | GPIO23、开关节奏与输出控制 |
| 8 | NPN 三极管开关 | E / B / C、基极限流、GPIO 控制负载 |
| 9 | 差速小车：从电机到运动 | TB6612、独立电机电源、左右轮速度与转向 |
| 10 | 超声波小车：自动避障 | HC-SR04、ECHO 分压、距离反馈与反应式控制 |
| 11 | A* 小车：已知地图目标寻路 | Python A* 搜索、航点跟踪、地图编辑与不可达处理 |
| 12 | 视觉巡线小车：车载摄像头 | 虚拟相机画面、黑线位置误差修正、终点二维码识别 |
| 13 | 机械夹爪：舵机开合 | 独立 5V 电源、共地、开合角度与几何接触 |
| 14 | 双按钮夹爪：按住开合 | 两路上拉输入、开合指令、松开保持最近位置 |
| 15 | 感应道闸：测距抬杆 | 距离条件、ECHO 分压、舵机抬杆 / 落杆 |
| 16 | 双轴云台：协调两个舵机 | 两路独立 Servo、水平 / 俯仰姿态 |
| 17 | 智能夜灯：光暗自动开关 | LDR 分压、数字阈值、条件输出 |
| 18 | 门磁报警：开门亮灯提示 | 保持开关、上拉输入、LED 与蜂鸣器状态 |
| 19 | RGB 情景灯：三路亮度混色 | 共阴极、每色独立限流、三路 PWMLED |
| 20 | Arduino UNO · 板载 LED | D 编号、`setup()` / `loop()`、`LED_BUILTIN` = D13 |
| 21 | ESP32 · 板载 LED | GPIO 编号、MicroPython `machine.Pin`、板载 LED GPIO2 |
| 22 | STM32 Blue Pill · 板载 LED | Arduino 核心映射、PC13 低电平点亮 |
| 23 | Raspberry Pi Pico · 板载 LED | GP 编号、MicroPython、板载 LED GP25 |
| 24 | [眼镜相机](docs/XIAO_CAMERA.md) | XIAO ESP32-S3 Sense、单击拍照、长按录像、TF / USB 存储与故障排查 |
| 25 | 编码器小车：反馈定位与自主导航 | 双轮计数、PI、里程计、可选 IMU、漂移与障碍重规划 |
| 26 | 颜色目标：从图像找到位置 | 本地图像输入、HSV、最大连通区域、质心与占比 |
| 27 | 画面运动：比较前后两帧 | 亮度帧差、变化面积、基线与曝光误报 |
| 28 | 视觉循迹：读出线路偏差 | 底部 ROI、暗色阈值、偏差与丢线停止建议 |

每课接线、操作、观察与修改练习见 **[docs/LESSONS.md](docs/LESSONS.md)**。预计时长是体验建议，“学会”由学习者手动标记。

## 直接体验自动寻路

1. 打开第 11 课 **“A* 小车：已知地图目标寻路”**，默认进入“小车场景”。
2. 点击“运行”。Python 根据栅格地图计算蓝色虚线路线，再通过 GPIO、TB6612 和两个电机跟踪航点；橙线记录实际走过的位置。
3. 点击“设置终点”再点空白格，或用“编辑障碍”切换墙格。编辑会停止并复位场景，点击运行从起点重新规划。
4. 在场景内打开“接线详图”，按“电源与使能 / 左电机 / 右电机 / 测距与分压”逐组查看 Pi 针脚、TB6612 和电机之间的具体连接；点击端子进入电路编辑。断开驱动电源或使能，再运行比较车轮输出与场景运动。
5. 使用“复位位置”重放自己的地图，或“重置本课”恢复原始代码、接线与地图。导出 JSON 保留自己的实验。

第 10 课只根据前方距离反应，不保证到达某个目标；第 11 课明确使用预先给定地图和模拟器的理想定位。完整原理、GPIO 对照和实机参考程序见 [小车实作指南](docs/ROVER_GUIDE.md)。

### 先接线，再手动试车

小车场景中的“试车控制”提供方向按钮、速度百分比、动作时长与左右轮独立速度。每次点击产生一段可查看的 Python 短程序，由同一个运行器控制真实电路模型；动作从当前位置开始，到时停止。电源或电机线断开时，按钮不会绕过接线直接移动小车。

试车时保留右侧原课程代码。展开“查看对应 Python 操作”，可阅读预览并点击“写入编辑器”；“撤回原代码”恢复最近一次写入前的文本，这份备份在刷新或切换课程后清空。改 GPIO 配置只改变生成代码的引脚号，需到电路实验台同步改线。“车体与场景参数”可修改满速、轮距、半径和起始朝向，点击“应用并复位”回到起点，便于比较同一动作的结果。完整操作见 [使用指南的小车部分](how_to_use.md#61-小车场景操作)。

## 直接体验编码器反馈导航

打开第 25 课，先运行默认程序，再对照橙色真实模拟轨迹与绿色估算轨迹。右轮默认速度比例为90%，程序通过测量轮速调整输出；定位来自累计编码器计数，不读取 `arena.x/y/heading`。界面中的位置误差只供观察，控制器不能读取它。

展开“误差与障碍实验参数”，分别调整左右轮速度比例、右编码器标定偏差、两轮地面打滑、IMU 开关与零偏。点击“应用参数并复位”后重新运行。把障碍出现时间设为5秒，默认第3行第5列会出现新障碍；程序通过测距发现它并重新规划。也可使用“动态障碍”或“立即加入设定障碍”，以及冻结编码器 / 时间戳等故障注入，观察停车原因。行列在界面从1开始，代码和 JSON 从0开始。

这仍是已知初始地图和已知摆放起点的教学实验；编码器无法独立识别打滑，陀螺仪不能给出绝对位置。浏览器 `.py` 不能直接在 Pi 导入 `pi_lab`。实机参考见 [encoder_navigation_hw.py](examples/encoder_navigation_hw.py)，默认只执行无硬件 dry-run；完整参数与接线见 [第 25 课指南](docs/ENCODER_NAVIGATION.md)。

## 直接体验机械夹爪

打开第 13 课，先运行课程程序，再进入“应用场景”观察开合。查看接线时，重点区分 GPIO18／物理 12 的信号线、独立 5V 的正端和共同地线。场景内的试动可修改开合角、目标角、动作时间和物块参数；它生成 Python 并经过当前电路执行。修改 GPIO 后需要同步改线，右侧原课程代码只有在显式写入时才替换。

夹爪显示“几何接触”表示开口和物块宽度达到教学接触条件，不代表抓取成功、夹紧力已验证或可以搬运物体。点击停止会清除 GPIO，画面保留最后姿态并显示未驱动；这个画面约定不表示真实舵机断电后能够保持负载。完整操作和其他六个场景见 [MECHANISMS_AND_SCENARIOS.md](docs/MECHANISMS_AND_SCENARIOS.md)。

## 独立学习路线：DIY 电路设计（30 课）

新增 [DIY 电路设计学习课程](docs/diy-electronics/README.md)，从欧姆定律、数字电路、Pico 接口到 USB-C 取电、电机驱动、KiCad / 嘉立创 EDA 制板与微型摄像项目。含 30 个编号独立的实验、Falstad / Wokwi 示例、接线与公式、实测记录模板；不改变现有 Pi Lab 28 门内置课程。各课外部仿真和实机状态分开记录，未验证不标记为通过。

## 文档导航

| 文档 | 适合什么时候看 |
| --- | --- |
| [how_to_use.md](how_to_use.md) | 第一次安装运行、界面操作、保存、常见问题 |
| [docs/BOARD_COMPARISON.md](docs/BOARD_COMPARISON.md) | 切换 4B / Pi 5，对照共同接线、RP1、UART / PWM 与实机 GPIO 库 |
| [docs/COMPONENT_LIBRARY.md](docs/COMPONENT_LIBRARY.md) | 查看 56 张卡片、44 种类型、分类、引脚与实际支持级别 |
| [docs/LESSONS.md](docs/LESSONS.md) | 按顺序学习 28 个实验、核对接线 |
| [docs/XIAO_CAMERA.md](docs/XIAO_CAMERA.md) | 对照镜架布局、Sense 接线、USB Host 台架与固件测试步骤 |
| [docs/CUSTOM_DESIGN.md](docs/CUSTOM_DESIGN.md) | 新建自己的设计、选择模板、安排摄像头接口、连接数字感应器与了解实机边界 |
| [docs/ENCODER_NAVIGATION.md](docs/ENCODER_NAVIGATION.md) | 第 25 课接线、传感器定位、闭环控制、漂移实验、实机参考与验证边界 |
| [docs/VISION_LAB.md](docs/VISION_LAB.md) | 选择图像来源、查看阈值和识别结果、了解实机采集边界 |
| [docs/ROVER_GUIDE.md](docs/ROVER_GUIDE.md) | 小车完整接线、三层控制方案、真实树莓派迁移与后续定位 / SLAM |
| [docs/MECHANISMS_AND_SCENARIOS.md](docs/MECHANISMS_AND_SCENARIOS.md) | 夹爪、道闸、云台及常见场景的接线、参数、程序和实物边界 |
| [docs/HARDWARE.md](docs/HARDWARE.md) | 理解主板、针脚、电平、元件和实物接线 |
| [docs/PYTHON_API.md](docs/PYTHON_API.md) | 查询 Python 运行器实际支持的语法和接口 |
| [docs/C_API.md](docs/C_API.md) | 查询 C / C++ 教学子集支持的语法、函数与边界 |
| [docs/SIMULATION_LIMITS.md](docs/SIMULATION_LIMITS.md) | 判断模拟结果能说明什么、哪些能力尚未实现 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 理解代码模块、数据流、项目格式和扩展方法 |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | 本地修改、目录约定、部署与贡献流程 |
| [docs/TESTING.md](docs/TESTING.md) | 运行已有测试、查看覆盖范围和人工验收方法 |
| [CHANGELOG.md](CHANGELOG.md) | 查看版本记录 |

## 目录

```text
pi_study/
  README.md
  how_to_use.md
  CHANGELOG.md
  package.json
  dist/
    index.html
    styles.css
    glasses/           # 双目投屏、智能眼镜电路、开源元件、Wokwi 工程及原外观演示
    sense.js           # Sense 扩展座、供电、TF / USB 挂载和前向指示灯
    capture.js         # 第 24 课拍摄状态与存储用量
    camera-lesson.js   # 眼镜相机面板、存储切换和旧草稿迁移
    local-camera.js    # 电脑实拍
    local-media-store.js
    local-camera-panel.js
    camera-frame.svg   # 镜架布局
    sense-tf.svg       # TF 卡接线
    sense-wiring.svg   # USB Host 台架接线
    app.js
    board-pins.js
    board-profiles.js
    board-learning.js
    board-drawing.js
    learning-storage.js
    custom-projects.js
    design-templates.js
    design-components.js
    design-view.js
    camera-design.js
    vision-lab.js
    vision-model.js
    vision-lessons.js
    examples/vision_capture.py
    wire-routing.js
    wire-layout.js
    catalog.js
    extra-components.js
    part-icons.js
    simulator.js
    python.js
    c-runner.js
    lessons.js
    rover-components.js
    rover-lessons.js
    rover-world.js
    rover-view.js
    rover-controls.js
    rover-wiring.js
    encoder-navigation.js
    navigation-lesson.js
    navigation-model.js
    navigation-sensors.js
    navigation-bridge.js
    mechanism-components.js
    mechanism-world.js
    mechanism-controls.js
    practical-lessons.js
    practice-view.js
  docs/
    diy-electronics/   # 独立的 30 课学习路线
  tests/
    birdbath.test.mjs
    diy-electronics.test.mjs
    glasses-hardware.test.mjs
    glasses.test.mjs
    sense.test.mjs
    board-profiles.test.mjs
    board-learning.test.mjs
    board-drawing.test.mjs
    circuit.test.mjs
    python.test.mjs
    lessons.test.mjs
    catalog.test.mjs
    custom-projects.test.mjs
    design-components.test.mjs
    camera-design.test.mjs
    vision-model.test.mjs
    vision-lab.test.mjs
    wire-layout.test.mjs
    wire-routing.test.mjs
    wire-interaction.test.mjs
    navigation-lesson.test.mjs
    rover-world.test.mjs
    rover-lessons.test.mjs
    rover-controls.test.mjs
    rover-wiring.test.mjs
    mechanism.test.mjs
    practical-lessons.test.mjs
    practice-view.test.mjs
  examples/
    sense_common/      # Sense 快门状态机与相机引脚
    xiao_tf_camera/    # ESP-IDF TF 卡拍照与静音 MOV 录像
    xiao_usb_camera/   # ESP-IDF USB Host 台架参考固件
    rover_avoidance.py
    encoder_navigation_hw.py
```

`dist/` 目前直接存放可编辑的网页源码，同时是静态部署目录；没有额外的编译或打包步骤。

## 测试

自动化测试使用 Node.js 内置测试运行器，无 npm 第三方依赖。各版本的验证环境和结果见 [TESTING.md](docs/TESTING.md)。

```bash
npm run check
npm test
npm run test:hardware
```

也可以直接执行：

```bash
node --test --test-concurrency=1 tests/*.test.mjs
```

### 历史测试记录

自定义设计分支 v1.7.0 新增自定义项目存储、摄像头接口分配、数字感应器和 Python 输入等测试。摄像头专项测试覆盖两代接口位置、排线差异、自动分配、冲突、容量、换板和伪造 GPIO 端子。完整执行结果与浏览器验收范围见 [TESTING.md](docs/TESTING.md)；没有进行真实硬件测试。

**编码器导航分支 v1.6.0 历史验证：269 项 JavaScript 回归测试与21项 Python 实机参考的无硬件测试通过。** `npm test` 串行运行，减少生产预算测试受多个测试进程争用 CPU 的影响。该版本新增测试覆盖传感器模型、接线、真实课程控制、动态障碍、漂移及失效停车；当时浏览器预览环境未能连通，未完成当时第 19 课界面的浏览器交互验收。

v1.5.0 自动化验证 **221 项全部通过，0 失败、0 取消、0 跳过**；原有 196 项回归及新增主板档案 10 项、直连表 / 实机说明 8 项、主板图形 7 项通过。`npm run check` 对 21 个 JavaScript 模块的语法检查通过。课程测试执行真实 Python 源码，再检查当前电路和世界结果；主板对照测试还检查共用针脚、18 课的跨板型教学响应、板型校验及迁移提示边界。完整覆盖与浏览器记录见 [TESTING.md](docs/TESTING.md)。

v1.4.0 历史自动化验证 **196 项全部通过，0 失败、0 取消、0 跳过**，包括原有 146 项回归，以及 16 项机械 / 电源、19 项实用课程与试动源码联调、15 项应用场景与接线视图。该版本对 18 个 JavaScript 模块的语法检查通过。

v1.4.0 浏览器实测已验证：135° 目标和 0.1 秒参数刷新恢复、到位保持与停止后未驱动、181° 非法值拒绝、预览代码精确写入 / 撤回、SIG 断线 4/4→3/4 与撤销恢复、点 GPIO18 到物理 12 编辑、双轴 30°/140°、距离控制道闸、双按钮按住 / 释放、夜灯明暗与暂停 / 继续、门磁报警解除，以及 RGB 改码后的三路响应。原小车界面的 22/22 接线与启动试车也正常，本轮未单独记录其最终位移。详见 [实际验收记录](docs/TESTING.md#v140-已完成的浏览器验收)。

v1.2.0 浏览器实测验证了默认 A* 到达、改终点与障碍后刷新恢复、改图重新到达、ECHO 断线停止和缺少绑定电机的诊断；长程序在编辑器内滚动。详见 [TESTING.md](docs/TESTING.md)。

v1.3.0 浏览器实测已验证 22/22 默认接线、前进定时停止、左转与原代码保留、非法速度输入停机、GPIO17 改 GPIO5 的实际重接、独立轮速代码写入及逐字撤回、车体参数应用、刷新保存和参数撤销。还验证了详图重复点脚不会把上次待接端子误连，以及键盘切换测距分组。未实测的场景继续作为复验方法列出，不计入已通过记录；详情见 [TESTING.md](docs/TESTING.md)。

v1.1.1 浏览器实测已验证 NPN 导通与观察面板、电位器卡片拖到指定位置只添加一次、点脚生成两根导线后 W 显示 1.65V、Esc 取消、LCD 分类搜索及“驱动未实现”提示、元件移动与撤销。Node 自动化测试与这些浏览器交互验收分别记录；具体操作和结果见 [TESTING.md](docs/TESTING.md)。

## 使用前了解的边界

- `gpiozero`、`RPi.GPIO`、`smbus2` 在本应用中是已实现的教学接口，不表示浏览器加载了真实 Python 库。不能运行任意 Python 包或 `pip`。
- 选择 Pi 5 不会把教学接口变成真实 RP1 驱动；主板切换不验证 Linux 库安装、设备树、GPIO 访问权限、硬件 PWM 时序或电源能力。实机迁移说明不会改写当前程序。
- 蜂鸣器仅显示状态；OLED 仅支持接线 / 地址识别；BME280 课程用于芯片识别，未实现完整测量和补偿。
- RGB 为共阴极，三个通道各需独立限流电阻，可用三个 `LED` / `PWMLED` 控制；当前没有 `RGBLED` Python 类。电位器与 LDR 计算电阻和电压，Pi GPIO 仍只作数字判断，没有内建或外接 ADC 模型。
- 标为“接线学习”的屏幕、点阵和 NeoPixel 不显示程序图像、不解码协议，也不响应总线扫描。
- PIR、红外、霍尔使用人为设置的数字触发状态，不测量真实环境或模拟传感器预热、反射率、磁场阈值。DHT22、DS18B20、BH1750、VL53L0X 仅提供接线设计，没有相应协议或测量读数。
- NPN 目前限定 E 接公共地的低侧数字开关；未实现 PNP、线性放大、高频响应或通用三极管器件模型。
- 第11课继续从 `pi_lab.arena` 读取已知地图与理想位姿；第 25 课使用独立的 `pi_lab.navigation` 传感器接口进行里程计与动态重规划。两课都不是 SLAM，也没有实现视觉定位；`pi_lab` 不能直接拿到实机上导入。
- 小车采用简化差速运动和几何测距；第 25 课可注入比例速度误差、编码器偏差、打滑与陀螺仪零偏，但未模拟真实轮胎动力学、惯性、超声波脉冲时序或电机电流；固定 6V 电源是本课模型组合，不是所有实物的通用规格。
- 机械夹爪、道闸、云台是舵机姿态示意；物块只做几何接触，不计算夹持力、摩擦、转矩、限位或物体搬运。外部 5V 为固定教学电源，不核算真实供电能力。
- 智能眼镜和小车的模拟拍摄使用虚拟画面。电脑实拍与视觉感知可读取授权的本机摄像头，独立投屏页可在授权后读取电脑画面。
- CSI / USB 摄像头支持接口设计，不模拟视频、设备枚举或 CSI / USB 协议；没有 HDMI 输出、完整 SPI / UART、操作系统与硬件驱动。接口分配也不验证真实供电预算、带宽或其他外设占用。
- 电流、亮度、舵机位置和 PWM 均为教学估算，不作为实物的功率、温升、电源能力或实时性能验证。
- 普通元件实验的有限程序完成后保留最后 GPIO 状态供观察；小车实验完成、停止或运行错误时复位 GPIO，使电机停止。真实 Python 进程退出时，库的清理行为可能不同。
- 草稿保存在当前浏览器的当前站点，不会自动跨设备同步。导出 JSON 适合备份完整实验；下载 `.py` 只包含代码。

实物接线前请核对模块说明：Pi GPIO 为 3.3V 逻辑，不直接接入 5V；LED 需要串联限流电阻；舵机 / 电机等负载需要合适的电源与驱动。具体说明见 [HARDWARE.md](docs/HARDWARE.md)。

## 官方参考

主板与 GPIO 后端资料核查日期：2026-12-22。官方硬件能力与本项目已实现的教学能力需要区分。

- [Raspberry Pi 4 Model B 官方规格](https://www.raspberrypi.com/products/raspberry-pi-4-model-b/)
- [Raspberry Pi 5 官方规格](https://www.raspberrypi.com/products/raspberry-pi-5/)
- [Raspberry Pi GPIO 与硬件文档](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio)
- [Raspberry Pi 摄像头安装、排线与 USB 摄像头](https://www.raspberrypi.com/documentation/accessories/camera-software.html)
- [Raspberry Pi 摄像头接口硬件](https://www.raspberrypi.com/documentation/accessories/camera.html)
- [GPIO Zero 数字输入、PIR 与循迹模块](https://gpiozero.readthedocs.io/en/stable/api_input.html)
- [GPIO Zero 后端与 Pi 5 支持](https://gpiozero.readthedocs.io/en/stable/api_pins.html)
- [rpi-lgpio 安装与同名模块冲突](https://rpi-lgpio.readthedocs.io/en/latest/install.html)
- [GPIO Zero 基础示例](https://gpiozero.readthedocs.io/en/stable/recipes.html)
- [GPIO Zero SPI 与 ADC](https://gpiozero.readthedocs.io/en/stable/api_spi.html)
- [GPIO Zero Servo](https://gpiozero.readthedocs.io/en/stable/api_output.html#servo)
- [Adafruit 舵机外部供电](https://learn.adafruit.com/adafruits-raspberry-pi-lesson-8-using-a-servo-motor/hardware)
- [Adafruit 双轴云台](https://learn.adafruit.com/mini-pan-tilt-kit-assembly)
- [Bosch BME280 数据手册](https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme280-ds002.pdf)
- [Wokwi 支持硬件列表](https://docs.wokwi.com/getting-started/supported-hardware)
