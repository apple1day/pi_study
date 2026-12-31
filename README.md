# Pi Lab · 树莓派 4B / Pi 5 元件实验台

一个支持 **Raspberry Pi 4 Model B / Raspberry Pi 5（均采用 4GB 教学配置）** 的中文硬件设计与 GPIO 学习实验台。在浏览器里创建、命名并保存自己的设计，安排摄像头接口，连接感应器件，编辑 Python 教学程序，观察引脚电平与元件响应。课程还提供二维场景中的差速小车、自动避障、A* 寻路、编码器反馈导航、机械夹爪、道闸和双轴云台。

**定位：40 针 GPIO 行为模型 + 简化电路模型 + Python 教学子集 + 浏览器像素视觉实验。** 本项目不启动 Raspberry Pi OS / Linux，不仿真 BCM2711 / BCM2712 指令集、RP1 寄存器或 4GB 内存，也不提供完整 CPython。4GB 是目标主板的配置说明。

仓库：[apple1day/pi_study](https://github.com/apple1day/pi_study)。界面、课程与模拟实现为本项目编写；本项目不是 Wokwi 或 Raspberry Pi 官方产品。

**v1.8.0**增加“视觉感知”工作区与第20–22课：颜色目标定位、连续画面运动检测、黑线循迹。可输入内置演示、本地图片或当前设备摄像头，比较原图与阈值图、质心、边框、占比和方向建议；参数随设计保存，图像只在本页处理。相机接口设计与真实输入分别选择，暂未接入远程树莓派实时视频或电机控制。操作与实机采集参考见 [VISION_LAB.md](docs/VISION_LAB.md)。

**v1.7.2**增加“一键优化布线”和可保存的手动折点。自动走线避让其他针脚与元件本体；选中导线后，可拖绿色“＋”手柄添加折点，再拖方块或用方向键调整。单线可恢复自动布线，全局优化会清除全部导线的手动折点，均支持撤销。布线只改变画面路径，两个实际端点与电气连接保持不变。操作见 [添加元件和接线](how_to_use.md#5-添加元件和接线)。

**v1.7.1**修正排针附近的导线走向：下排针脚从列间绕出，选中导线时标记两个真实端点；实验指南、针脚详情、接线表及下载说明同时展示物理位置、BCM 编号和代码参数。物理第 11 针对应 GPIO17，物理第 17 针是 3.3V 电源，不是 GPIO17。

**v1.7.0**增加独立保存的自定义设计、6 个起步模板与 9 类新器件：CSI / USB 摄像头、PIR / 红外 / 霍尔数字输入，以及 DHT22 / DS18B20 / BH1750 / VL53L0X 接线示意。摄像头提供专用接口分配、冲突检查和排线提示，不采集图像；数字感应器通过实际接线影响 GPIO。详细操作见 [CUSTOM_DESIGN.md](docs/CUSTOM_DESIGN.md)。

原有 19 课全部保留，包括第19课“编码器小车：反馈定位与自主导航”。反馈定位原理、接线和实机迁移步骤继续见 [ENCODER_NAVIGATION.md](docs/ENCODER_NAVIGATION.md)。

## 快速运行

需要 Git、Python 3 和支持 JavaScript / ES modules 的现代浏览器。不需要先安装 npm 依赖，也不需要树莓派实物。

```bash
git clone https://github.com/apple1day/pi_study.git
cd pi_study
git switch --track origin/feature/vision-perception
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

本次开发对应 `feature/vision-perception` 分支；上面的新克隆步骤会切到该分支。已经有本地分支时，改用 `git switch feature/vision-perception`。

打开 **[http://localhost:8000](http://localhost:8000)**，首次使用从空白设计开始；也可打开“我的设计”选择模板，或进入实验课程后点击“运行”。在启动服务的终端按 `Ctrl+C` 可停止服务。

Windows 可使用：

```powershell
py -3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

也可以在 GitHub 页面先选择需要的分支，再点击 **Code → Download ZIP**，解压后在项目根目录执行对应静态服务命令。不要直接双击 `dist/index.html`：应用需要通过 HTTP 加载 ES modules。

详细操作与常见问题见 **[how_to_use.md](how_to_use.md)**。

## 已实现的能力

| 能力 | 当前实现 |
| --- | --- |
| 浏览课程 | 桌面左侧列表与右侧实验区独立滚动；选课保留左侧位置，仅将右侧回到顶部，课程 / 元件页签分别记住位置 |
| 认识主板 | 4B / Pi 5 版本切换、对应芯片与接口示意、40 针物理编号 / BCM 编号、随板型更新的复用说明 |
| 两代实机对照 | “主板与实机”中的硬件差异、当前实验接线、代码迁移提示；可下载实机操作说明 |
| 自定义设计 | 选择主板与模板，为设计命名，分别保存、打开、复制与导入；课程草稿与自定义设计独立保留 |
| 元件库 | 51 张卡片、39 种类型、6 个分类；提供搜索、缩略图、点击添加与拖入画布，本版新增 9 类摄像头和感应器件 |
| 摄像头接口设计 | Pi 4B 的独立 CSI、Pi 5 的双 CAM/DISP，以及两板 USB 口分配；检查冲突、容量和排线，不生成视频 |
| 视觉感知 | 演示 / 本地图片 / 本机摄像头，HSV 最大色块、亮度帧差、底部 ROI 黑线；原图与分割图、丢失和歧义状态，阈值参数保存 |
| 数字感应器 | PIR、红外、霍尔输入的供电、公共地、OUT、触发状态和有效电平；可通过 `DigitalInputDevice` 控制 LED |
| 接线实验 | 点击引脚开始拉线，再点另一引脚完成；移动 / 删除元件，参数修改、撤销与重做 |
| 导线布局 | 自动避让针脚与其他元件本体；全局优化、手动折点、键盘微调和单线恢复自动；折点随项目保存 |
| 程序运行 | 编辑当前 Python 源码，运行、暂停、继续、停止、0.1 秒仿真步进、速度调整 |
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
| 实验保存 | 每课草稿与多个自定义设计、本地自动保存、含主板 / 接口 / 导线折点 / 场景参数的 JSON 导入导出、Python 文件下载、手动学习进度 |

LED 左右端子常驻显示“＋ 阳极 A”和“− 阴极 K”；NPN 三极管显示 E 发射极、B 基极、C 集电极，点选后可查看引脚职责和开关状态。引脚位置是教学图示，实物按具体型号核对。

程序与接线共同决定模拟结果。例如，删除 LED 回到 GND 的导线会让灯熄灭；把代码改为控制其他 GPIO，原接线不会继续按旧课程播放动画。

### 切换 4B / Pi 5，比较接线与操作

在顶部“主板版本”选择 4B 或 Pi 5，再打开“主板对比”。切换会停止当前程序、清除 GPIO 输出并取消待接线，保留元件、参数、导线和 `main.py`，支持撤销 / 重做与刷新恢复。再次运行可在相同实验上学习两代差异；切换课程和重置本课沿用当前主板，导出 JSON 记录 `project.board`，旧 JSON 缺省为 4B。

两代的标准 40 针物理号、BCM 编号和 3.3V GPIO 关系保持相同，因此 LED、按钮、TB6612 小车、舵机和 I²C 课程不需要因换板而重接。实机差异包括 Pi 5 的 RP1、主板供电与接口、PWM 复用通道，以及默认 `serial0` 指向独立调试口。原版 RPi.GPIO 不能直接用于 Pi 5；本项目实机说明优先介绍 GPIO Zero + `lgpio`，旧代码可另行评估 `rpi-lgpio` 兼容层。[硬件规格](https://www.raspberrypi.com/products/raspberry-pi-5/) · [GPIO Zero 后端支持](https://gpiozero.readthedocs.io/en/stable/api_pins.html)

“主板与实机”按当前实验显示排针直连表和可识别的导入提示，并可下载实机操作说明（Markdown）。导线表不代替接线检查，说明不会自动改写代码或配置真实硬件。完整操作、UART / PWM 对照、安装命令和兼容边界见 **[BOARD_COMPARISON.md](docs/BOARD_COMPARISON.md)**。

### 元件卡片与能力标签

元件卡片包含不同 LED 颜色、电阻值等预设；卡片数量不等于独立驱动模型数量。目录的能力标签用于说明当前支持范围：

| 标签 | 当前含义 |
| --- | --- |
| 功能模拟 `simulation` | 有明确的简化电路或逻辑响应，例如 LED/RGB、电阻、开关、电位器、LDR、二极管、NPN，以及数字感应输入 |
| 接线与识别 `identification` | BME280 的有限身份读取、SSD1306 的地址识别；不包含完整测量或显示驱动 |
| 接线学习 `wiring` | 显示屏、点阵、NeoPixel、协议传感器等的端点与供电示意；没有相应驱动或测量值 |
| 接口设计 `interface` | CSI / USB 摄像头的专用主板口、排线与冲突检查；不检测实物、采集图像或解码协议 |

仅接线模块显示“供电已连接”，只代表教学供电检查通过；摄像头显示“设计连接”，只代表接口安排。两者都不表示实物已检测或设备驱动已经工作。完整条目与边界见 [COMPONENT_LIBRARY.md](docs/COMPONENT_LIBRARY.md) 与 [CUSTOM_DESIGN.md](docs/CUSTOM_DESIGN.md)。

## 直接创建自己的硬件设计

打开自定义设计入口，填写名称、选择 Pi 4B 或 Pi 5，再选一个模板。每个设计独立保存自己的主板、代码、元件位置、导线与接口参数，可以打开已有设计继续修改，也可以复制后比较不同方案。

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

## 二十二个实验：接线、导航、机械控制与视觉感知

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
| 12 | 机械夹爪：舵机开合 | 独立 5V 电源、共地、开合角度与几何接触 |
| 13 | 双按钮夹爪：按住开合 | 两路上拉输入、开合指令、松开保持最近位置 |
| 14 | 感应道闸：测距抬杆 | 距离条件、ECHO 分压、舵机抬杆 / 落杆 |
| 15 | 双轴云台：协调两个舵机 | 两路独立 Servo、水平 / 俯仰姿态 |
| 16 | 智能夜灯：光暗自动开关 | LDR 分压、数字阈值、条件输出 |
| 17 | 门磁报警：开门亮灯提示 | 保持开关、上拉输入、LED 与蜂鸣器状态 |
| 18 | RGB 情景灯：三路亮度混色 | 共阴极、每色独立限流、三路 PWMLED |
| 19 | 编码器小车：反馈定位与自主导航 | 双轮计数、PI、里程计、可选 IMU、漂移与障碍重规划 |
| 20 | 颜色目标：从图像找到位置 | 本地图像输入、HSV、最大连通区域、质心与占比 |
| 21 | 画面运动：比较前后两帧 | 亮度帧差、变化面积、基线与曝光误报 |
| 22 | 视觉循迹：读出线路偏差 | 底部 ROI、暗色阈值、偏差与丢线停止建议 |

每课接线、操作、观察与修改练习见 **[docs/LESSONS.md](docs/LESSONS.md)**。预计时长是体验建议，“学会”由学习者手动标记。

## 直接体验自动寻路

1. 打开第 11 课 **“A* 小车：已知地图目标寻路”**，默认进入“小车场景”。
2. 点击“运行”。Python 根据栅格地图计算蓝色虚线路线，再通过 GPIO、TB6612 和两个电机跟踪航点；橙线记录实际走过的位置。
3. 点击“设置终点”再点空白格，或用“编辑障碍”切换墙格。编辑会停止并复位场景，点击运行从起点重新规划。
4. 在场景内打开“接线详图”，按“电源与使能 / 左电机 / 右电机 / 测距与分压”逐组查看 Pi 针脚、TB6612 和电机之间的具体连接；点击端子进入电路编辑。断开驱动电源或使能，再运行比较车轮输出与场景运动。
5. 使用“复位位置”重放自己的地图，或“重置本课”恢复原始代码、接线与地图。导出 JSON 保留自己的实验。

第 10 课只根据前方距离反应，不保证到达某个目标；第 11 课明确使用预先给定地图和模拟器的理想定位。完整原理、GPIO 对照和实机参考程序见 [小车实作指南](docs/ROVER_GUIDE.md)。

### 先接线，再手动试车

第 9–11 课的“试车控制”提供方向按钮、速度百分比、动作时长与左右轮独立速度。每次点击产生一段可查看的 Python 短程序，由同一个运行器控制真实电路模型；动作从当前位置开始，到时停止。电源或电机线断开时，按钮不会绕过接线直接移动小车。

试车时保留右侧原课程代码。展开“查看对应 Python 操作”，可阅读预览并点击“写入编辑器”；“撤回原代码”恢复最近一次写入前的文本，这份备份在刷新或切换课程后清空。改 GPIO 配置只改变生成代码的引脚号，需到电路实验台同步改线。“车体与场景参数”可修改满速、轮距、半径和起始朝向，点击“应用并复位”回到起点，便于比较同一动作的结果。完整操作见 [使用指南的小车部分](how_to_use.md#61-小车场景操作)。

## 直接体验编码器反馈导航

打开第19课，先运行默认程序，再对照橙色真实模拟轨迹与绿色估算轨迹。右轮默认速度比例为90%，程序通过测量轮速调整输出；定位来自累计编码器计数，不读取 `arena.x/y/heading`。界面中的位置误差只供观察，控制器不能读取它。

展开“误差与障碍实验参数”，分别调整左右轮速度比例、右编码器标定偏差、两轮地面打滑、IMU 开关与零偏。点击“应用参数并复位”后重新运行。把障碍出现时间设为5秒，默认第3行第5列会出现新障碍；程序通过测距发现它并重新规划。也可使用“动态障碍”或“立即加入设定障碍”，以及冻结编码器 / 时间戳等故障注入，观察停车原因。行列在界面从1开始，代码和 JSON 从0开始。

这仍是已知初始地图和已知摆放起点的教学实验；编码器无法独立识别打滑，陀螺仪不能给出绝对位置。浏览器 `.py` 不能直接在 Pi 导入 `pi_lab`。实机参考见 [encoder_navigation_hw.py](examples/encoder_navigation_hw.py)，默认只执行无硬件 dry-run；完整参数与接线见 [第19课指南](docs/ENCODER_NAVIGATION.md)。

## 直接体验机械夹爪

打开第 12 课，先运行课程程序，再进入“应用场景”观察开合。查看接线时，重点区分 GPIO18／物理 12 的信号线、独立 5V 的正端和共同地线。场景内的试动可修改开合角、目标角、动作时间和物块参数；它生成 Python 并经过当前电路执行。修改 GPIO 后需要同步改线，右侧原课程代码只有在显式写入时才替换。

夹爪显示“几何接触”表示开口和物块宽度达到教学接触条件，不代表抓取成功、夹紧力已验证或可以搬运物体。点击停止会清除 GPIO，画面保留最后姿态并显示未驱动；这个画面约定不表示真实舵机断电后能够保持负载。完整操作和其他六个场景见 [MECHANISMS_AND_SCENARIOS.md](docs/MECHANISMS_AND_SCENARIOS.md)。

## 文档导航

| 文档 | 适合什么时候看 |
| --- | --- |
| [how_to_use.md](how_to_use.md) | 第一次安装运行、界面操作、保存、常见问题 |
| [docs/BOARD_COMPARISON.md](docs/BOARD_COMPARISON.md) | 切换 4B / Pi 5，对照共同接线、RP1、UART / PWM 与实机 GPIO 库 |
| [docs/CUSTOM_DESIGN.md](docs/CUSTOM_DESIGN.md) | 新建自己的设计、选择模板、安排摄像头接口、连接数字感应器与了解实机边界 |
| [docs/COMPONENT_LIBRARY.md](docs/COMPONENT_LIBRARY.md) | 查看卡片、类型、分类、引脚与实际支持级别；新增反馈器件详见第19课指南 |
| [docs/LESSONS.md](docs/LESSONS.md) | 按顺序学习 19 个实验、核对接线 |
| [docs/ENCODER_NAVIGATION.md](docs/ENCODER_NAVIGATION.md) | 第19课接线、传感器定位、闭环控制、漂移实验、实机参考与验证边界 |
| [docs/ROVER_GUIDE.md](docs/ROVER_GUIDE.md) | 小车完整接线、三层控制方案、真实树莓派迁移与后续定位 / SLAM |
| [docs/MECHANISMS_AND_SCENARIOS.md](docs/MECHANISMS_AND_SCENARIOS.md) | 夹爪、道闸、云台及常见场景的接线、参数、程序和实物边界 |
| [docs/HARDWARE.md](docs/HARDWARE.md) | 理解主板、针脚、电平、元件和实物接线 |
| [docs/PYTHON_API.md](docs/PYTHON_API.md) | 查询本运行器实际支持的语法和接口 |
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
    app.js
    board-profiles.js
    board-learning.js
    board-drawing.js
    custom-projects.js
    design-templates.js
    design-components.js
    design-view.js
    camera-design.js
    catalog.js
    extra-components.js
    part-icons.js
    simulator.js
    python.js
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
  tests/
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
    rover-world.test.mjs
    rover-lessons.test.mjs
    rover-controls.test.mjs
    rover-wiring.test.mjs
    mechanism.test.mjs
    practical-lessons.test.mjs
    practice-view.test.mjs
  examples/
    rover_avoidance.py
    encoder_navigation_hw.py
```

`dist/` 目前直接存放可编辑的网页源码，同时是静态部署目录；没有额外的编译或打包步骤。

## 测试

自动化测试使用 Node.js 内置测试运行器，无 npm 第三方依赖。本次验证环境为 Node.js 24.24.0、Python 3.12.16。

```bash
npm run check
npm test
npm run test:hardware
```

也可以直接执行：

```bash
node --test --test-concurrency=1 tests/*.test.mjs
```

v1.7.0 新增自定义项目存储、摄像头接口分配、数字感应器和 Python 输入等测试。摄像头专项测试覆盖两代接口位置、排线差异、自动分配、冲突、容量、换板和伪造 GPIO 端子。完整执行结果与浏览器验收范围见 [TESTING.md](docs/TESTING.md)；没有进行真实硬件测试。

**v1.6.0 历史验证：269 项 JavaScript 回归测试与21项 Python 实机参考的无硬件测试通过。** `npm test` 串行运行，减少生产预算测试受多个测试进程争用 CPU 的影响。该版本新增测试覆盖传感器模型、接线、真实课程控制、动态障碍、漂移及失效停车；当时浏览器预览环境未能连通，未完成第19课界面的浏览器交互验收。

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
- 第11课继续从 `pi_lab.arena` 读取已知地图与理想位姿；第19课使用独立的 `pi_lab.navigation` 传感器接口进行里程计与动态重规划。两课都不是 SLAM，也没有实现视觉定位；`pi_lab` 不能直接拿到实机上导入。
- 小车采用简化差速运动和几何测距；第19课可注入比例速度误差、编码器偏差、打滑与陀螺仪零偏，但未模拟真实轮胎动力学、惯性、超声波脉冲时序或电机电流；固定 6V 电源是本课模型组合，不是所有实物的通用规格。
- 机械夹爪、道闸、云台是舵机姿态示意；物块只做几何接触，不计算夹持力、摩擦、转矩、限位或物体搬运。外部 5V 为固定教学电源，不核算真实供电能力。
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
