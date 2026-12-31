# Pi 4B / Pi 5 自定义硬件设计

Pi Lab 可以从空白实验搭建自己的设备：选择主板，放置摄像头和传感器，安排接口与电源连接，再用 Python 观察数字输入。主板型号、元件位置、元件参数、摄像头接口选择、普通导线及其手动折点、代码都属于项目，可保存在当前浏览器并导出 JSON。

**摄像头提供接口设计能力。图上的“设计连接”表示规划的连接关系，没有检测实物、采集图像或运行视觉识别。** 感应器件提供明确约定的数字教学模型，不能代替具体模块的数据手册或真实测量。

## 1. 从空白实验开始

1. 打开“我的设计”，创建一个自定义设计并为它命名，选择 Raspberry Pi 4B 或 Raspberry Pi 5。也可以从“空白实验”开始。
2. 打开元件库，搜索“摄像头”“PIR”“红外”或“霍尔”。点击添加，也可以拖入画布后调整位置。
3. 点击元件，在属性面板调整参数。摄像头通过专用接口选择主板端口；数字传感器使用 VCC、GND、OUT 端子连接电源、公共地和 GPIO。
4. 先检查接口冲突、供电和导线诊断，再运行需要数字输入的 Python 程序。
5. 使用“导出项目”保存完整设计。“下载 .py”只保存代码，不含接线或主板选择。所有 JSON 导入都会创建新的独立设计，包括旧课程或旧空白实验的导出，不覆盖已有设计或课程草稿；也可以在另一浏览器导入后继续编辑。

主板切换会停止当前运行并复位 GPIO，现有元件、代码与接线保留。Pi 4B 和 Pi 5 的标准 40 针位置可沿用，但摄像头插座不同，切换后应重新查看摄像头的接口分配。主板上画出的芯片和接口用于位置识别，图形尺寸不是机械加工尺寸。

创建设计时可以选择以下模板；每个新设计都有自己的元件、导线和代码，后续可以继续添加、删除和调整。

| 模板 | 初始内容 |
|---|---|
| 空白设计 | 一块所选主板 |
| 人体感应灯 | PIR 输入、330Ω 电阻、LED 和联动程序 |
| 红外障碍提示 | 低电平有效的红外输入、330Ω 电阻、LED 和联动程序 |
| CSI 摄像头设计 | 一个自动分配接口的 CSI 摄像头 |
| USB 摄像头设计 | 一个自动分配接口的 USB 摄像头 |
| 摄像头＋人体感应 | CSI 接口设计和 PIR 感应灯；程序只控制 LED，没有拍照或视频采集 |

感应灯模板将输入接 GPIO17（物理针脚 11），LED 经 330Ω 串联电阻接 GPIO27（物理针脚 13）。运行后切换传感器的感应状态，可观察正确接线下的 LED 联动。

### 先区分物理针脚号与代码 GPIO 编号

**物理针脚号是排针上的位置，BCM GPIO 编号是程序使用的 GPIO 信号编号。** Pi 4B 和 Pi 5 的标准 40 针排针使用相同的对应关系。`gpiozero` 的裸整数参数采用 BCM 编号，因此 `DigitalInputDevice(17)` 读取的是接在**物理针脚 11** 上的 BCM GPIO17，不是物理针脚 17。[GPIO Zero 编号说明](https://gpiozero.readthedocs.io/en/stable/recipes.html#pin-numbering) 与 [树莓派官方排针说明](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio) 给出了这一区分。

| 画布上的接线位置 | 信号或功能 | `gpiozero` 整数参数 | 写法示例 |
|---|---|---:|---|
| 物理针脚 11 | BCM GPIO17 | 17 | `DigitalInputDevice(17)` 或 `LED(17)` |
| 物理针脚 12 | BCM GPIO18 | 18 | `LED(18)` |
| 物理针脚 17 | 3.3V 电源 | 无 | 没有代码 GPIO，不传给 `gpiozero` |

表中的写法仅解释编号，不表示当前程序实际使用了这个 GPIO，也不替代电路所需的器件、限流电阻和输入 / 输出配置。**物理针脚 17 不能被当作 `LED(17)` 的接线位置；`LED(17)` 对应物理针脚 11。** 5V、3.3V 和 GND 均没有 BCM GPIO 编号。

若使用 `RPi.GPIO`，则由 `GPIO.setmode()` 决定整数的含义：`GPIO.setmode(GPIO.BCM)` 后的 `GPIO.setup(17, GPIO.OUT)`，与 `GPIO.setmode(GPIO.BOARD)` 后的 `GPIO.setup(11, GPIO.OUT)` 指向同一个物理针脚 11。这是两个独立的模式示例；本应用常用的 `gpiozero` 整数写法不采用 BOARD 物理编号。编号模式依据 [RPi.GPIO 作者文档](https://sourceforge.net/p/raspberry-gpio-python/wiki/BasicUsage/)；Pi 5 的驱动支持仍按 [主板实机说明](BOARD_COMPARISON.md) 选择。

选中针脚或导线时，先核对物理接线位置，再用对应的 BCM 数字写入代码；“接线表”和下载的实机操作说明也提供这两类编号。项目 JSON 中的 `pi:11` 表示物理针脚 11，不是 BCM GPIO11。

树莓派标准视图中的自动走线避让排针上的其他针脚和其他元件本体。点击导线或“接线表”的对应行，会显示两端圆环、物理针号和代码编号；圆环只标记真实端点，线条交叉不表示电气接通。也可用键盘聚焦导线后按 Enter 查看。若元件端子本身压在其他针脚上，请先把元件拖开。

### 调整并保存导线布局

工具栏“一键优化布线”重新计算全部普通导线，同时清除所有手动折点；撤销一次可恢复被清除的整个手动布局。如果全部导线原本都是自动线，这次重算不增加空历史。只想恢复某一根线时，选中它并点击“恢复自动布线”。布局调整始终保留原来的 `from` / `to` 端点，因此不会把 GPIO17 改接到相邻针脚。

选中导线后，可拖动绿色空心“＋”手柄添加折点，也可使用摘要中的“添加折点”。已有折点显示为实心方块，当前折点有深色外框；拖动方块可调整走向。键盘聚焦折点后，方向键每次移动 5 个画布单位，Shift + 方向键移动 1 个，Delete 只删除这个折点。摘要中的“移除选中折点”提供同样操作。拖动中按 Esc，或发生指针取消、窗口失焦，会回到这次拖动前的状态；一次完成的拖动只占一次撤销记录。

每根导线最多保存 12 个折点。折点使用画布绝对坐标，随课程草稿、自定义设计、复制和 JSON 导入导出保留；单独下载 Python 源码不包含布局。移动元件时，其导线端点跟随移动，手动折点仍留在原画布位置。旧项目没有折点时继续使用自动布线，无需手工迁移。

无法接受的拖动目标会保留上一个有效位置并显示文字说明；拥堵布局可能需要先移动元件。自动路径不保证避开全部文字标签或消除导线交叉。折点不是电气接点，几何提示也不代表短路；接线是否正确仍以实际端点和“接线检查”为准。摄像头专用设计连线不属于普通导线，继续通过接口选择调整。

## 2. 摄像头接哪个接口

| 设计对象 | Raspberry Pi 4B | Raspberry Pi 5 |
|---|---|---|
| CSI 摄像头主板接口 | 1 个独立 CSI / CAMERA，15 针，2-lane | 2 个 CAM/DISP，分别为 CAM/DISP0、CAM/DISP1；22 针，4-lane |
| 本实验 CSI 相机端约定 | 15 针标准相机接口 | 15 针标准相机接口 |
| 对应相机排线 | Standard–Standard，15 针 ↔ 15 针 | Standard–Mini，15 针相机端 ↔ 22 针主板端 |
| DSI 与 CSI 关系 | 独立 DSI 显示口不分配给摄像头 | 每个 CAM/DISP 口可用于相机或显示，同一口只能承担一个设备的连接 |
| 直接连接的 USB 摄像头接口 | 2 个 USB 2.0 + 2 个 USB 3.0 主机口 | 2 个 USB 2.0 + 2 个 USB 3.0 主机口 |

接口数量、通道数和 USB 数量依据 [Pi 4B 官方规格](https://www.raspberrypi.com/products/raspberry-pi-4-model-b/) 与 [Pi 5 官方规格](https://www.raspberrypi.com/products/raspberry-pi-5/)。15 / 22 针及两端排线匹配依据 [摄像头安装文档](https://www.raspberrypi.com/documentation/accessories/camera-software.html#install-a-raspberry-pi-camera) 与 [摄像头硬件文档](https://www.raspberrypi.com/documentation/accessories/camera.html)。

本实验的 CSI 元件代表使用 15 针相机端接口的模块，不是任意 MIPI 设备的通用适配器。Pi 5 主板提供 4-lane 接口，并不使一个 15 针、2-lane 相机自动增加数据通道。选线时按相机型号、主板接口和相机用途核对；不要仅凭“也是 22 针”认定显示排线适用。官方 [Camera Cable](https://www.raspberrypi.com/products/camera-cable/) 页面给出了连接 Pi 5 小型接口的相机排线。

### 自动分配与冲突

新加入的摄像头默认使用“自动分配”。程序先保留显式选择的接口，再按元件顺序给自动分配的摄像头选择空闲口。同一接口被两个元件显式选择时，两者都显示冲突；程序不会悄悄把其中一个移到别处。

Pi 4B 的第二个直接 CSI 摄像头会显示没有可用口；Pi 5 的前两个自动 CSI 摄像头可分别占用 CAM/DISP0 和 CAM/DISP1，第三个会显示容量不足。这里没有模拟相机多路复用扩展板。USB 连接只安排主板自带的四个 USB-A 口，没有模拟 USB Hub。

“未分配”可用来暂存一个摄像头元件。切换主板后，已经指定的 `cam0` 不会被自动改名为 Pi 4B 的 `csi`，需要用户重新选择；选择“自动分配”则会按新主板重新计算。

### 连接关系的能力边界

CSI 和 USB 摄像头均没有普通 GPIO 端子。选择专用接口后，画布可以显示排线或 USB 连线；它们不会写入普通导线列表 `project.wires`，也不参与 GPIO 电平求解。向导入文件手工添加 `camera1:CSI` 等虚构端子会被拒绝。

“已分配”只说明当前摄像头设计中没有重复占用该口。它不证明相机已识别、驱动兼容、功率足够或能够达到某个帧率。本版没有统计其他 USB 外设、DSI 显示设备的占用，也没有计算共享总线带宽与 USB 供电预算。若设计中还要使用显示器、键盘、存储或其他扩展设备，应在实物清单中一并核对。

USB 口的 `usb2-1`、`usb2-2`、`usb3-1`、`usb3-2` 是图上的设计编号，不是 Linux 的 `/dev/videoN`、USB 总线号或稳定设备标识。真实 USB 摄像头的支持格式、设备节点与驱动应由运行中的系统确认；树莓派官方提供了独立的 [USB 摄像头使用指南](https://www.raspberrypi.com/documentation/accessories/camera-software.html#use-a-usb-webcam)。

摄像头元件不会向小车导航提供位置或距离。编码器与自主导航实验的传感器边界继续见 [ENCODER_NAVIGATION.md](ENCODER_NAVIGATION.md)。

## 3. 感应器件的供电与输出

新数字输入模型用于练习“输入状态 → OUT 电平 → GPIO 读取 → 程序行为”。在属性面板改变感应状态后，只有正确供电、接地并连接 OUT 的器件才应影响 GPIO；没有接线的滑块或开关不等于有效传感器反馈。

| 教学元件 / 类型 | 模型 VCC | OUT 电平范围 | 默认有效电平 |
|---|---:|---:|---|
| PIR 人体感应 / `pir_sensor` | 5V | 0 / 3.3V | 高电平 |
| 红外障碍 / 循迹 / `ir_sensor` | 3.3V | 0 / 3.3V | 低电平 |
| 霍尔开关 / `hall_sensor` | 3.3V | 0 / 3.3V | 低电平 |

属性面板的“触发感应 / 恢复未触发”控制 `props.triggered`；“低电平有效”控制 `props.activeLow`。PIR 默认 `activeLow: false`，红外与霍尔默认 `activeLow: true`。这些状态是人为设置的教学输入，没有从真实环境测量运动、距离或磁场。

这是本实验的电气模型约定，不表示所有同名模块都具有相同规格。GPIO Zero 的 [输入设备文档](https://gpiozero.readthedocs.io/en/stable/api_input.html) 将典型 PIR 的 VCC 接到 5V、典型循迹模块接到 3V3；真实霍尔器件、红外比较器模块和 PIR 模块仍需按型号核对供电、输出级、引脚次序与有效电平。特别要区分**模块供电电压**和**模块 OUT 电压**。

Pi 4B 与 Pi 5 的 GPIO 均使用 3.3V 逻辑。传感器如果输出 5V，必须先采用适合该信号的电平转换，再连接 GPIO；不能因为模块供电来自主板 5V，就把它的未知输出直接接到 GPIO。模拟输出需要合适的 ADC，不能靠重命名 GPIO 端子完成模拟电压采样。相关电气边界见 [树莓派官方 GPIO 文档](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio)。

### 最小数字读取实验

单独使用一个传感器时，将 GND 接物理针脚 6，将 OUT 接 GPIO17（物理针脚 11）。PIR 的 VCC 接物理针脚 2 的 5V；本实验红外 / 霍尔模型的 VCC 接物理针脚 1 的 3.3V。不要把多个传感器的 OUT 同时接到这一个 GPIO。

```python
from gpiozero import DigitalInputDevice
from time import sleep

# PIR 默认高电平有效。
sensor = DigitalInputDevice(17, pull_up=False)
# 红外 / 霍尔默认低电平有效，改用：
# sensor = DigitalInputDevice(17, pull_up=True)

while True:
    print(sensor.value)
    sleep(0.1)
```

`pull_up=False` 时，本例的 `.value` 与 OUT 的高 / 低电平对应。默认低电平有效的红外 / 霍尔模型应改用 `pull_up=True`；此时低电平被解释为有效，触发时 `.value` 为 1，`.is_active` 为真。更改“低电平有效”后，需要同步调整程序的有效状态约定。先观察两种状态再写判断条件。

浏览器实现的是 `DigitalInputDevice` 的教学子集，不等于完整 GPIO Zero 的排队滤波、异步回调、线程或精确时序行为；具体支持项以应用的运行器说明为准。

该程序也可作为实机 GPIO Zero 入门思路，但实际模块电平、GPIO 后端与运行权限须匹配目标系统。PIR 的预热、延迟和视场，红外模块的环境光与反射率，霍尔器件的磁场阈值与磁滞，都未由此开关量模型还原。

### 其他感应器件的接线设计

DHT22 温湿度、DS18B20 温度、BH1750 光照和 VL53L0X 测距元件提供端子、供电和接口认识，不生成测量值。DHT22 与 DS18B20 的 DATA 需要各自协议；BH1750 和 VL53L0X 使用 I²C 连接，但本版没有为它们实现地址应答、寄存器或测量驱动。不能用 `DigitalInputDevice` 读取温度、湿度、lux 或毫米距离，也不能把界面上的“已供电”解释为一次有效采样。

这些图形端子按功能排列，供电采用元件说明中的模块约定。实物的模块电压适配、上拉电阻和脚序需要具体型号资料；尤其不要把一个带电平适配的模块接线图直接套到裸芯片上。

## 4. 项目数据示例

以下 JSON 是一个 Pi 5 双 CSI 加 USB 摄像头的接口设计。它不含 GPIO 导线或采集代码，可以作为导入项目的最小例子。保存为 `.json` 后通过“导入”打开。

```json
{
  "version": 1,
  "lessonId": "blank",
  "title": "我的双摄接口设计",
  "customDesign": true,
  "code": "# 摄像头连接设计；本项目不采集图像。\n",
  "project": {
    "board": "pi5",
    "components": [
      {"id":"front_camera","type":"csi_camera","x":690,"y":80,"props":{"port":"cam0"}},
      {"id":"rear_camera","type":"csi_camera","x":690,"y":240,"props":{"port":"cam1"}},
      {"id":"usb_camera1","type":"usb_camera","x":690,"y":400,"props":{"port":"usb3-1"}}
    ],
    "wires": []
  }
}
```

`props.port` 接受 `auto`、`none` 或当前主板的具体接口 ID。Pi 4B 的 CSI ID 为 `csi`；Pi 5 为 `cam0`、`cam1`。两块板的 USB ID 相同，画布位置随主板变化。保存 `auto` 表示保留自动分配规则，增加、删除元件或换板后可能重新分配；需要固定设计口时选择具体 ID。

## 5. 实机摄像头检查

Pi Lab 不向真实树莓派安装软件或访问摄像头。以下步骤在已经连接相机的真实设备上完成。

先关机并断开电源，再按官方安装图确认 FPC 触点方向、锁扣和排线型号。Pi 4B 使用 CAMERA 口；Pi 5 可使用 CAM/DISP0 或 CAM/DISP1。安装步骤和软件栈入口见 [官方摄像头安装说明](https://www.raspberrypi.com/documentation/accessories/camera-software.html#install-a-raspberry-pi-camera)。

使用与当前 Raspberry Pi OS 匹配的 `rpicam-apps` 后，可在实机终端查询已检测到的 CSI 相机：

```bash
rpicam-hello --list-cameras
```

列表中的设备与模式才是实际检测结果。需要拍摄时，再依据官方 [`rpicam-apps` 参数说明](https://www.raspberrypi.com/documentation/accessories/camera-software.html#rpicam-apps) 选择相机和输出；Python 图像程序参照 Picamera2。USB 摄像头则按官方 USB 摄像头指南和设备说明核对 V4L2 支持、权限与格式。浏览器里的 `cam0` / `cam1` 和 USB 设计编号不会自动配置这些实机软件。

本项目没有用 Pi 4B、Pi 5 或真实摄像头执行以上步骤，也没有验证双相机同步、某个模块的自动识别或视频帧率。

## 6. 开发接口与验证

`dist/camera-design.js` 只计算设计关系，没有 DOM、网络、硬件或视频依赖。

| 导出 | 含义 |
|---|---|
| `CAMERA_COMPONENTS` | `csi_camera` / `usb_camera` 元件定义；`terminals: []`；默认 `port: 'auto'` |
| `CAMERA_SOURCES` | 官方来源的 ID、标题与链接 |
| `cameraPorts(boardId)` | 当前主板可分配的 CSI / USB 口、标签和画布坐标 |
| `cameraConnections(project)` | 纯函数，返回接口分配、兼容 / 冲突结果、排线提示与诊断，不修改项目 |

`cameraConnections()` 返回 `{boardId, ports, connections, diagnostics, valid}`。每条连接包括元件 ID、接口种类、请求口、最终口、主板 / 元件端坐标、`status`、`compatible`、`cable`、`note` 与 `sourceIds`。元件端坐标是左侧中点，主板端坐标与现有 `board-drawing.js` 共用 SVG 空间。缺少有效元件坐标时 `componentPoint` 为 `null`，绘图方应跳过这条路径。

| `status` | 意义 |
|---|---|
| `assigned` | 已得到一个没有重复占用的设计接口 |
| `unassigned` | 明确选择未分配，或当前接口容量不足 |
| `conflict` | 多个元件显式选择了同一个口 |
| `incompatible` | 主板、接口种类、接口 ID 或元件 ID 无效 |

`compatible` 为真只代表本模型内可用的接口分配。`valid` 要求所有摄像头均为 `assigned`，且没有错误诊断。每条诊断格式为 `{severity, code, componentId, message}`；接口冲突仍返回目标坐标，方便画布标示问题，但不会被当作有效连接。

在仓库根目录运行摄像头专项测试：

```bash
node --check dist/camera-design.js
node --test tests/camera-design.test.mjs
```

测试覆盖两代接口数量与位置、排线差异、自动分配顺序、显式冲突、容量、换板、跨接口误接、无效项目、伪造 GPIO 端子，以及输入数据不被修改。完整界面、传感器与 Python 集成验证由仓库主测试套件执行。
