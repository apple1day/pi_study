# Pi Lab 架构与扩展指南

Pi Lab 是纯静态 ES module 网页。浏览器加载界面、课程、Python 教学运行器和电路模型，所有实验计算与草稿保存都在浏览器端完成。当前没有应用后端、数据库、Python 服务、CPU 虚拟机或远程 GPIO 通道。

本文以仓库源码为依据。用户侧语法和库接口详见 [Python API](PYTHON_API.md)。

## 1. 文件职责

| 文件 | 职责 |
| --- | --- |
| [`dist/index.html`](../dist/index.html) | 页面结构、工具栏、编辑器、SVG 图层、控制台、对话框 |
| [`dist/styles.css`](../dist/styles.css) | 布局、响应式适配、代码和元件视觉样式 |
| [`dist/vision-model.js`](../dist/vision-model.js) | 纯 RGBA 像素分析、配置校验和确定性合成演示；不读取相机或驱动 GPIO |
| [`dist/vision-lab.js`](../dist/vision-lab.js) | 图片 / 摄像头生命周期、帧处理、调参、可视化与结果导出 |
| [`dist/vision-lessons.js`](../dist/vision-lessons.js) | 第 26–28 课的相机设计、参数、步骤与边界，排在第 25 课之后 |
| [`dist/app.js`](../dist/app.js) | 状态管理、DOM 交互、接线编辑、运行控制、项目导入导出和本地保存 |
| [`dist/learning-storage.js`](../dist/learning-storage.js) | 课程存储结构校验与增量合并，保留其他标签页的课程和完成状态 |
| [`dist/custom-projects.js`](../dist/custom-projects.js) | 独立设计列表的校验、创建、保存、复制、改名、最近打开记录、旧空白实验迁移与并发写入保护 |
| [`dist/design-templates.js`](../dist/design-templates.js) | 六种起步模板，生成独立项目文档、接线与可执行数字输入示例 |
| [`dist/design-components.js`](../dist/design-components.js) | PIR / 红外 / 霍尔数字输入和四种仅接线传感器的元数据、功能端子与供电约定 |
| [`dist/camera-design.js`](../dist/camera-design.js) | CSI / USB 元件定义、两代主板接口坐标、纯函数分配与冲突 / 排线诊断；不生成电气导线或视频 |
| [`dist/design-view.js`](../dist/design-view.js) | 新增器件与摄像头专用接口连接的 SVG 绘制；不控制 GPIO 或采集图像 |
| [`dist/board-profiles.js`](../dist/board-profiles.js) | 两代主板档案、板型校验、复用说明、差异与来源、按直接导入生成实机提示 |
| [`dist/board-learning.js`](../dist/board-learning.js) | 统一物理位置 / BCM / 代码编号语义，从当前导线生成直连表与 Markdown 操作说明 |
| [`dist/board-drawing.js`](../dist/board-drawing.js) | 绘制 4B / Pi 5 芯片、接口和布局；不模拟端口设备 |
| [`dist/wire-routing.js`](../dist/wire-routing.js) | 排针坐标、自动路径与按手动折点的绕行；避让其他针脚与元件本体，输出 SVG 路径及几何检查结果 |
| [`dist/wire-layout.js`](../dist/wire-layout.js) | 手动折点的数量 / 坐标校验、独立副本与恢复自动布局；保留导线的电气端点和其他数据 |
| [`dist/catalog.js`](../dist/catalog.js) | `PART_CATALOG` 与 `PART_CATEGORIES`；元件分类、检索信息、预设参数和能力标签 |
| [`dist/extra-components.js`](../dist/extra-components.js) | `WIRING_COMPONENTS`；仅接线模块的尺寸、端点、外观与供电元数据 |
| [`dist/rover-components.js`](../dist/rover-components.js) | `ROVER_COMPONENTS`；6V 电池、TB6612、直流电机和 HC-SR04 的端子、尺寸、默认属性 |
| [`dist/simulator.js`](../dist/simulator.js) | `PINS`、`COMPONENTS`、`Circuit`；接线图求值、元件状态、电气诊断、I²C 部分行为 |
| [`dist/python.js`](../dist/python.js) | `PythonRunner`、`PythonError`、`API_SUPPORTED`；解析 Python 教学子集并调度 callbacks |
| [`dist/c-runner.js`](../dist/c-runner.js) | `CRunner`、`CError`、`C_SUBSET_HELP`；解析 C / C++ 教学子集（wiringPi 风格），与 Python 运行器共用同一 callback 接口 |
| [`dist/lessons.js`](../dist/lessons.js) | `LESSONS`、`SOURCES`；课程目标、说明、可编辑代码、预接线项目和参考链接 |
| [`dist/sense.js`](../dist/sense.js) | XIAO ESP32-S3 Sense 扩展座、BAT±、TF / USB 接线与挂载条件、前向灯检查 |
| [`dist/capture.js`](../dist/capture.js) | 通过当前电路检查拍摄条件，记录模拟写入、用量、时长和中断 |
| [`dist/camera-lesson.js`](../dist/camera-lesson.js) | 管理眼镜相机面板、参考连线匹配、存储支路切换和旧课草稿迁移 |
| [`dist/rover-lessons.js`](../dist/rover-lessons.js) | 四门小车课程的代码、硬件接线、地图与初始场景 |
| [`dist/navigation-lesson.js`](../dist/navigation-lesson.js) | 第 25 课预接线与实际执行的 Python；里程计、轮速 PI、A* 与障碍投影均在课程源码内 |
| [`dist/encoder-navigation.js`](../dist/encoder-navigation.js) | 可独立验证的圆弧里程计与归一化轮速 PI 基础 |
| [`dist/navigation-model.js`](../dist/navigation-model.js) | 传感器累计计数、角速度、故障注入、参数校验与静态任务快照 |
| [`dist/navigation-bridge.js`](../dist/navigation-bridge.js) | 只开放静态任务与传感器帧，检查当前接线并在读取异常时清除驱动 |
| [`dist/navigation-sensors.js`](../dist/navigation-sensors.js) | 编码器和 IMU 元件、导线连通校验、物理针脚映射与接线 SVG |
| [`dist/rover-world.js`](../dist/rover-world.js) | `RoverWorld`、`validateRoverConfig`；差速积分、碰撞、测距及第 25 课的轮速差异、打滑与动态环境 |
| [`dist/rover-view.js`](../dist/rover-view.js) | 小车世界的 SVG 展示；不直接设置电机速度或运行 A* |
| [`dist/rover-controls.js`](../dist/rover-controls.js) | 试车参数默认值与校验、方向命令和可执行 Python 短程序生成；不直接推进世界 |
| [`dist/rover-wiring.js`](../dist/rover-wiring.js) | 从当前导线网络生成分组接线学习模型与 SVG，映射 BCM / 物理针和端子 |
| [`dist/mechanism-components.js`](../dist/mechanism-components.js) | 独立 5V 电源定义、P/N 端子与默认电压 |
| [`dist/mechanism-world.js`](../dist/mechanism-world.js) | `MechanismWorld`、配置验证与默认参数；从有效 Servo 状态得到夹爪 / 道闸 / 云台几何姿态 |
| [`dist/mechanism-controls.js`](../dist/mechanism-controls.js) | 从当前姿态和配置生成可执行 Python；不直接改变机构角度 |
| [`dist/practical-lessons.js`](../dist/practical-lessons.js) | 七个机械与常见场景的实际代码、接线、交互描述和机械配置 |
| [`dist/practice-view.js`](../dist/practice-view.js) | 各应用场景 SVG、当前导线的机械接线模型与详图；只展示状态，不写 GPIO |
| [`tests/mechanism.test.mjs`](../tests/mechanism.test.mjs) | 独立电源、Servo 供电与驱动、几何状态和配置边界 |
| [`tests/practical-lessons.test.mjs`](../tests/practical-lessons.test.mjs) | 七课源码与电路联调、真实输入、试动代码和故障行为 |
| [`tests/practice-view.test.mjs`](../tests/practice-view.test.mjs) | 只读场景、真实连通路径、端子映射、断线与 SVG 内容处理 |
| [`tests/circuit.test.mjs`](../tests/circuit.test.mjs) | 电路单元测试 |
| [`tests/board-profiles.test.mjs`](../tests/board-profiles.test.mjs) | 两代同针脚、板型校验、复用差异、实机提示和课程跨板型输出约定 |
| [`tests/board-learning.test.mjs`](../tests/board-learning.test.mjs) | 当前排针直连、导线改动、板型校验和 Markdown 内容 / 不变性 |
| [`tests/pin-numbering.test.mjs`](../tests/pin-numbering.test.mjs) | 物理位置与代码映射、电源 / 地无 GPIO、BCM0、输入校验与两端编号说明 |
| [`tests/wire-routing.test.mjs`](../tests/wire-routing.test.mjs) | 导线对非端点针脚及元件本体的几何避让、两端对称处理、手动折点与端点不变性 |
| [`tests/wire-layout.test.mjs`](../tests/wire-layout.test.mjs) | 旧导线、有限坐标与范围、12 点上限、严格拒绝、数据隔离及重置后端点不变 |
| [`tests/board-drawing.test.mjs`](../tests/board-drawing.test.mjs) | 两代芯片 / 接口 / 布局差异、说明入口与键盘可访问标记、不重复创建电气端子 |
| [`tests/python.test.mjs`](../tests/python.test.mjs) | 运行器独立测试，使用可控的 GPIO callbacks |
| [`tests/lessons.test.mjs`](../tests/lessons.test.mjs) | 课程代码与电路连接的集成测试 |
| [`tests/catalog.test.mjs`](../tests/catalog.test.mjs) | 元件目录到模型的实例化约束、RGB 源码联调与仅接线模块的能力边界 |
| [`tests/custom-projects.test.mjs`](../tests/custom-projects.test.mjs) | 多设计隔离、复制 / 迁移、存储错误和并发改动保护 |
| [`tests/design-components.test.mjs`](../tests/design-components.test.mjs) | 数字感应器供电、真实输入网络、错误接线与协议示意能力边界 |
| [`tests/camera-design.test.mjs`](../tests/camera-design.test.mjs) | 主板接口与坐标、自动 / 固定分配、冲突、容量、换板与数据不变性 |
| [`tests/rover-world.test.mjs`](../tests/rover-world.test.mjs) | 地图、差速运动、碰撞和测距等世界行为 |
| [`tests/rover-lessons.test.mjs`](../tests/rover-lessons.test.mjs) | 三门课程的 Python→电路→世界闭环，断线停止、避障和 A* 改图行为 |
| [`tests/rover-controls.test.mjs`](../tests/rover-controls.test.mjs) | 试车代码经运行器、电路和世界执行后的方向、停止、断线和引脚修改 |
| [`tests/rover-wiring.test.mjs`](../tests/rover-wiring.test.mjs) | 接线学习模型的真实连通、断线、反接、BCM 映射与 SVG 文本处理 |
| [`package.json`](../package.json) | ES module 声明与 Node 测试入口，无应用依赖安装步骤 |

`dist/` 当前直接存放可部署源码，文件名虽然叫 dist，但不是需要从另一套源文件生成的构建产物。网页使用本地 CSS、JavaScript 与代码绘制的 SVG，不需要打包器或第三方前端框架。

树莓派标准视图的普通导线由 `routeWire()` 根据实际端点、物理针脚出口、其他元件本体与可选手动折点生成路径。自动路径用于普通导线的日常显示；“一键优化布线”清除手动折点后重新计算全部普通导线。图形路由不修改 `from` / `to`，也不保证消除所有文字遮挡或线间交叉。

几何缓存与端点位置、障碍布局和手动折点一起失效，避免拖动元件、编辑折点或恢复历史后沿用旧路径。选线时，两个实际端点的圆环只用于标记，不接收指针事件；添加 / 移动折点使用独立的交互手柄，不进入端子接线流程。真实端子层位于手柄层上方，端子命中优先；交互编辑还拒绝将折点放入排针区域，避免放大的手柄命中范围挡住相邻针脚。几何拥堵作为布局说明展示，不设置 `Circuit` 的电气故障；网络仍只依赖 `project.wires` 的端点。

## 2. 数据如何流动

```mermaid
flowchart TD
    L["课程与项目 JSON"] --> U["app.js：编辑、接线、运行控制"]
    S["浏览器 localStorage"] <--> U
    U --> P["PythonRunner：解析并执行当前源码"]
    P -->|"GPIO / I²C callbacks"| C["Circuit：连接关系与元件模型"]
    U -->|"按钮、导线、参数变化"| C
    C -->|"输入读数"| P
    C -->|"evaluate 结果"| V["SVG、属性面板、诊断"]
    P -->|"行号与日志"| V
```

核心约束是：**课程名称不决定元件动画。**Python 输出必须经过回调进入 `Circuit`，`Circuit` 必须读取当前项目的导线和参数，界面再渲染求值结果。新增案例也应保持这条路径，避免在 UI 中按课程 ID 写死亮灯时间。

小车课程在此基础上形成闭环：`Circuit` 的两个电机 `speed` 推动 `RoverWorld`，世界把几何距离送回 HC-SR04，Python 再通过 `DistanceSensor` 读取。A* 本身是课程中的 Python 源码，不能绕过电路直接驱动车体。原第11课使用已知地图与理想位姿；第 25 课通过传感器帧估算位置，动态环境与机器人掌握的地图分别保存。

机械场景沿用这条链路：参数与动作 → `mechanismCommand()` 生成 Python → `PythonRunner` 配置 / 输出 GPIO → `Circuit.evaluate()` 得到 Servo 状态 → `MechanismWorld.step()` 读有效角度 → SVG 展示。按钮、距离、光照和保持开关只改变元件输入；课程程序读取后才决定输出。

数字感应器沿用相同的电气路径：属性中的触发 / 有效电平 → 供电与共地检查 → OUT 网络电平 → `DigitalInputDevice` / `GPIO.input()` → 用户程序。摄像头使用独立设计路径：`project.board` 与各元件 `props.port` → `cameraConnections()` → 接口诊断、排线说明和 SVG。专用相机连接不进入 GPIO 导线图，不产生图像或传感器读数。

### 一次典型运行

1. `app.js` 将课程或保存草稿载入 `project`、`source`。
2. 点击运行时复位旧电路运行状态，然后 `runner.start(source)` 解析源码。
3. `runner.tick(0)` 先执行到第一个等待点或预算边界。
4. 解释器执行 `LED(17)`、`led.on()` 等调用，通过 callbacks 配置和设置 BCM GPIO。
5. `Circuit.evaluate()` 合并导线网络，求出电位、元件状态与诊断。
6. SVG、实时针脚面板和控制台展示结果；后续动画帧继续推进 tick。
7. 用户按下按钮时只修改按钮的 `props.pressed`；Python 下次读取输入时，电路模型才将接地或上拉结果返回。

## 3. 三种编号与对象标识

项目同时使用物理针脚号、BCM GPIO 号和元件端点 ID。它们不能互换。

| 表达 | 含义 |
| --- | --- |
| `pi:11` | 主板物理针脚 11 |
| `LED(17)` | 通过 gpiozero 教学接口控制 BCM GPIO17 |
| `configurePin(17, 'out')` | JavaScript 回调同样使用 BCM GPIO17 |
| `led1:A` | 元件 ID 为 `led1` 的 A 端子 |
| `r1:B` | 元件 ID 为 `r1` 的 B 端子 |
| `q1:B` | NPN 元件 `q1` 的基极；不是 BCM 编号或电阻 B 端的别名 |

`PINS` 数组按物理针脚 1–40 排列，每项结构为：

```javascript
{
  physical: 11,
  bcm: 17,
  label: 'GPIO17',
  kind: 'gpio',
  functions: []
}
```

`kind` 为 `gpio`、`power3`、`power5` 或 `gnd`。电源和地线的 `bcm` 为 `null`。

完整 GPIO 对应关系如下，格式为“物理 → BCM”：

| 物理针脚 | BCM GPIO | 物理针脚 | BCM GPIO |
| --- | --- | --- | --- |
| 3 | 2 | 5 | 3 |
| 7 | 4 | 8 | 14 |
| 10 | 15 | 11 | 17 |
| 12 | 18 | 13 | 27 |
| 15 | 22 | 16 | 23 |
| 18 | 24 | 19 | 10 |
| 21 | 9 | 22 | 25 |
| 23 | 11 | 24 | 8 |
| 26 | 7 | 27 | 0 |
| 28 | 1 | 29 | 5 |
| 31 | 6 | 32 | 12 |
| 33 | 13 | 35 | 19 |
| 36 | 16 | 37 | 26 |
| 38 | 20 | 40 | 21 |

3.3V 位于物理 1、17；5V 位于 2、4；GND 位于 6、9、14、20、25、30、34、39。当前模型把相同电源轨内部合并。

`simulator.js` 的 `PINS` 与 `python.js` 的 `physicalToBcm` 各自维护映射。当前 4B / Pi 5 共用这套物理 / BCM 映射，不因切换而更改它们。其他主板的针脚表见 [board-pins.js](../dist/board-pins.js)。导入和运行时按当前板型选择针脚映射。GPIO 复用标签用于教学说明；出现 SPI、UART、PCM 名称并不表示这些协议已经被模拟。

### 主板档案与接线学习

`board-profiles.js` 将硬件事实与统一教学电路分开：

| 导出 | 行为 |
| --- | --- |
| `DEFAULT_BOARD_ID` | `pi4b`，用于缺少板型字段的旧项目 |
| `BOARD_PROFILES` | 七种主板的档案；包含名称、4GB 标注、SoC、I/O 控制器、接口、供电与实机命令 |
| `normalizeBoardId(value)` | 接受 `pi4b` / `pi5` / `uno` / `esp32` / `stm32f103c8` / `pico` / `xiao_s3`；`undefined` 补为 4B；`null`、未知字符串和其他类型拒绝 |
| `getBoardProfile(value)` | 按规范化 ID 返回板型档案 |
| `boardPinInfo(boardId, pinMeta)` | 保留 physical / BCM / kind / label，返回按板型说明的 functions / controller / note；不修改原 `PINS` |
| `BOARD_COMPARISON_ROWS` / `BOARD_SOURCES` | 对照条目与官方 / 库作者来源，供页面和下载说明共用 |
| `hardwareGuidanceForBoard(code, boardId)` | 从可识别的直接 `import` / `from` 生成 `{level,title,text,sourceIds}` 提示；去除注释和字符串后判断，不改写源码 |

提示分析器不执行代码，不证明依赖可以安装或所有 API 兼容，也不把注释中的库名当成已导入模块。`RPi.GPIO`、`gpiozero`、`smbus` / `smbus2`、`pi_lab` 的建议分别说明迁移条件；未识别的依赖仍需实机核对。

`board-learning.js` 的 `boardConnectionRows(project)` 只读取实际导线中接触 `pi:*` 的项目，返回物理号、GPIO / 电源、对端元件、导线 ID 和该板说明。它不是推荐接线生成器，也不是对整条电气通路的合格判定；通过电阻中转的全部路径仍由电路检查及小车 / 机械详图处理。

`boardGuideMarkdown({project, code, lessonTitle})` 将上述直连表、板型差异、当前源码提示、实机命令与来源合成 Markdown。它不包含可恢复的项目快照，不安装软件，不修改 Python。完整实验备份仍使用 JSON，源码另行下载 `.py`。

## 4. 项目 JSON

### 4.1 导出文档

界面导出的是包装后的项目文档：

```json
{
  "version": 1,
  "lessonId": "blink",
  "title": "第一颗闪烁的 LED",
  "code": "from gpiozero import LED\nled = LED(17)\nled.on()\n",
  "project": {
    "board": "pi4b",
    "components": [
      {
        "id": "r1",
        "type": "resistor",
        "x": 650,
        "y": 240,
        "props": { "ohms": 330 }
      },
      {
        "id": "led1",
        "type": "led",
        "x": 850,
        "y": 240,
        "props": { "color": "#ff6478", "vf": 1.9 }
      }
    ],
    "wires": [
      { "id": "w1", "from": "pi:11", "to": "r1:A", "color": "#55c9ff" },
      { "id": "w2", "from": "r1:B", "to": "led1:A", "color": "#ff9a70" },
      { "id": "w3", "from": "led1:K", "to": "pi:6", "color": "#8392a7" }
    ]
  }
}
```

`Circuit` 接收内部 `project`，求值使用元件与导线，不接收外层 `code` 或 `lessonId`；`board` 不改变当前统一 GPIO 电气模型。元件的 x/y 只影响画布位置；导线两端引用端点 ID，移动元件不会改变电气连接。导线交叉也不形成接点，只有显式端点连接会合并网络。

普通导线可带可选的 `waypoints` 数组。例如：

```json
{
  "id": "w1",
  "from": "pi:11",
  "to": "r1:A",
  "color": "#55c9ff",
  "waypoints": [{"x": 450.5, "y": 140}, {"x": 620, "y": 140}]
}
```

这些点按顺序保存为 SVG 画布绝对坐标，不是新的电气端子，也不是元件相对坐标。每根线最多 12 点，`x` 必须在 0–1100、`y` 必须在 0–650 范围内，均为有限数字；小数坐标保留，不把字符串转换成数字。缺省字段或空数组表示自动布线，空布局在输出时省略 `waypoints`。移动元件只改变对应端点的画布位置，手动折点留在原位。

`normalizeWireWaypoints(value, {strict})` 返回独立坐标副本。严格模式对错误类型、非有限坐标、越界或超过上限直接抛错；非严格模式整组丢弃无效布局，不截断数组或部分修补。`withWireWaypoints()` 默认严格校验并保留其他导线数据，`resetWireWaypoints()` 只移除折点。普通项目加载 / 导入应走严格入口，不能用宽松模式静默改写用户保存的布局。字段实现见 [`wire-layout.js`](../dist/wire-layout.js)。

`version` 当前输出固定为 1；导入允许缺省或明确为 1，其他版本被拒绝，没有通用的跨版本迁移器。所有 JSON 导入都会在校验后创建一个新的独立设计；即使输入 `lessonId` 指向旧课程，也不会回写该课程草稿。

`project.board` 接受 `pi4b` / `pi5` / `uno` / `esp32` / `stm32f103c8` / `pico` / `xiao_s3`；旧文档缺失时补为 `pi4b`，显式 `null` 或未知值被拒绝。增加这个可选字段不提升外层版本号，也不改变现有 `pi:<物理号>` 端点。

由元件库添加的实例还可带 `catalogId`，用于保留“绿色 LED”“10kΩ 电阻”等卡片名称。它必须引用一个与实例 `type` 相同的目录项；无效值在导入时丢弃。电气计算仍以已经保存的 `type`、`props`、导线为准，不在每次求值时重新套用卡片预设，因此修改阻值后保存不会被原始目录值覆盖。

元件可带独立的 `label`，最长 48 个字符，用于用户命名；它不替换实例 `id`、类型或端点。自定义设计导出使用 `lessonId: 'blank'`，并可带 `customDesign: true` 提示字段；导入为独立设计的行为不依赖这个提示，旧课程 JSON 同样适用。

摄像头实例的 `props.port` 为 `auto`、`none` 或具体接口 ID。`csi_camera`、`usb_camera` 的 `terminals` 均为空，故不会产生 `camera1:CSI` 等电气端点。主板专用连接由配置推导，而不是加入 `project.wires`；自动分配结果不写回 `props.port`。

### 4.2 元件元数据

`COMPONENTS[type]` 描述元件的名称、说明、颜色、尺寸、端子和默认参数：

```javascript
{
  label: '电阻',
  description: '无正负极。改变阻值，观察 LED 电流和亮度。',
  color: '#c5a977',
  width: 100,
  height: 72,
  terminals: [
    { id: 'A', label: 'A', x: 0, y: 36 },
    { id: 'B', label: 'B', x: 100, y: 36 }
  ],
  defaults: { ohms: 330 }
}
```

| 类型 | 端子 | 当前行为 |
| --- | --- | --- |
| `led` | A、K | 左 A＋为阳极、右 K−为阴极；简化二极管、限流、平均电流与亮度 |
| `rgb_led` | R、G、B、K | 三条 LED 支路共阴，各自计算电流与 PWM 平均亮度 |
| `resistor` | A、B | 电阻网络求值 |
| `switch` | A、B | `closed=true` 时合并两端网络；状态保持到下一次切换 |
| `potentiometer` | A、W、B | 总阻值 `ohms` 与滑动位置 `position` 决定两段电阻 |
| `ldr` | A、B | 光照教学参数 `light` 转为电阻并参与节点求值 |
| `diode` | A、K | 固定约 0.7V 正向压降的单向支路与教学过流检查 |
| `npn` | E、B、C | E 共地、B 经外部电阻控制、C 连接负载的低侧数字开关 |
| `button` | A、B | `pressed=true` 时合并两端网络 |
| `buzzer` | P、N | 电压条件对应开关状态；无音频输出 |
| `servo` | VCC、GND、SIG | 供电和信号连通后，将输出值映射成示意角度 |
| `bme280` | VCC、GND、SDA、SCL | 地址响应、ID/状态寄存器 |
| `oled` | VCC、GND、SDA、SCL | 地址响应和连接状态 |
| `battery` | P、N | 固定 6V 教学电源；共地、极性、短路和 Pi 电源轨误接检查 |
| `tb6612` | VCC、VM、GND、STBY；AIN1/2、PWMA、AO1/2；BIN1/2、PWMB、BO1/2 | 两路理想 H 桥，接线/供电/控制决定输出 |
| `dc_motor` | M1、M2 | 从实际连接的同一驱动通道得到有符号 `speed` |
| `hc_sr04` | VCC、GND、TRIG、ECHO | ECHO 高态分压验证、GPIO 模式/配对检查和米制读距 |
| `WIRING_COMPONENTS` 中的类型 | 各模块元数据声明的端子 | 仅接线与供电检查，无设备驱动或总线响应 |

LED 的 A/K 端点 ID 与位置在极性标注更新中保持不变，旧项目 JSON 不需要换线。NPN 的 E/B/C 分别是发射极、基极和集电极；图示从左到右 E–B–C 仅是教学布局，不保证任何实物封装都使用这个顺序。

`npn` 的尺寸为 128×130，端点相对坐标分别是 E `(16,112)`、B `(64,112)`、C `(112,112)`。它的 `defaults` 是空对象，项目中写成 `{id: 'q1', type: 'npn', x, y, props: {}}` 即可；没有可配置的增益、型号或额定电流属性。导入会按通用规则过滤未声明的 props，不会把用户填写的 `beta` 等字段变成模型参数。

### 4.3 元件目录与模型类型

元件目录中的卡片不是新的物理模型。`PART_CATALOG` 每项包含 `{id, type, name, category, description, keywords, props, capability}`：`id` 标识一个可选择的预设，`type` 选择 `COMPONENTS` 中的模型，`props` 覆盖其默认参数。同一个 `type` 可以有不同颜色、阻值等多张卡片。

分类和检索使用目录字段；实例放入项目后，电气计算读取元件的 `type`、`props` 和导线。拖动位置或选择某张卡片本身不会代替接线，也不会绕过 Python→GPIO→电路的执行路径。能力标签 `simulation`、`identification`、`wiring`、`interface` 用于说明支持范围，不能只根据“可添加到画布”就判定某设备已实现通信协议。v1.16.0 目录为 56 张卡片、44 种类型、6 个分类；摄像头的 `interface` 标签与仅接线传感器的 `wiring` 标签分别处理。

仅接线元数据在 `WIRING_COMPONENTS` 中维护，包含 `capability: 'wiring'`、`visual`、端子/尺寸、`defaults`，以及供电说明 `power: {positive, ground, voltage}`。引擎可以据此辨认供电，仍不会为其生成显示内容、传感器业务数据或 I²C 响应。新增这种模块应同时保留明确的“驱动未实现”状态，不能复用已有 OLED/BME280 的成功状态来充当新器件驱动。

### 4.4 小车场景配置

普通项目仍只需要 `components/wires`，小车项目额外保存 `project.rover`。元件目录目前有 56 张卡片、44 个模型类型，场景配置引用的是实例 ID。

| 字段 | 含义与校验 |
| --- | --- |
| `scenario` | `drive`、`avoid`、`path`；决定场景编辑说明，不决定电机运动 |
| `leftMotorId/rightMotorId/sensorId` | 场景读取的两个电机和测距模块实例 ID；左右电机 ID 必须不同 |
| `map` | 3～40 行、3～40 列等宽的 `0/1` 字符串；0 为空地、1 为障碍 |
| `start` | `{row,col,heading}`；格子须为空地，heading 为弧度 |
| `goal` | `{row,col}`；地图内的空地 |
| `cellSize` | 每格厘米数，20～100，默认 25 |
| `maxSpeed` | 归一化轮速 1 对应的 cm/s，1～60，默认 30 |
| `wheelBase` | 左右轮距厘米数，8～30，默认 16 |
| `radius` | 圆形车体半径厘米数，4～15，默认 8，且小于半格 |
| `controls` | 可选试车设置；旧项目缺省时补齐默认值，具体字段见下表 |

`validateRoverConfig()` 验证并复制这些参数；世界位置 x/y 使用厘米，heading 使用弧度，地图 row/col 从 0 开始。坐标 x 向右、y 向下，heading=0 朝右，正角在画面中顺时针。元件位置 x/y 仍是电路 SVG 坐标，与小车世界坐标无关。

`map/start/goal` 和接线随项目 JSON 保存；瞬时位姿、走过的轨迹、测距缓存和 Python 变量不作为程序断点存档。没有 `rover` 配置时只运行普通实验台，添加一个电机图形不会自动创建世界。

`controls` 由 `validateRoverControls()` 校验并复制，不接收代码字符串或任意可执行表达式：

| 字段 | 默认值 | 范围与作用 |
| --- | ---: | --- |
| `leftForward` / `leftBackward` | 17 / 18 | 左电机 `Motor` 的两个 BCM 引脚 |
| `rightForward` / `rightBackward` | 22 / 23 | 右电机 `Motor` 的两个 BCM 引脚 |
| `standby` | 27 | `DigitalOutputDevice` 控制 STBY 的 BCM 引脚 |
| `speed` | 40 | 常规方向动作的百分比，0–100 |
| `duration` | 1 | 单次动作的仿真秒数，0.1–10 |
| `leftSpeed` / `rightSpeed` | 40 / 40 | 自定义左右速度百分比，−100–100 |

五个 BCM 字段须为 0–27 内的不同整数。设置改变的是生成代码使用的 GPIO，不改变项目导线或编辑器里的任意原程序。UI 以 −180–180° 展示初始朝向，保存到 `start.heading` 时换算为弧度；车体参数经原世界校验后应用并复位。

### 4.5 机械场景配置

机械项目在 `components/wires` 之外保存 `project.mechanism`。单夹爪示例：

```json
{
  "kind": "gripper",
  "servoId": "servo1",
  "controls": {
    "pin": 18,
    "secondPin": 19,
    "openAngle": 120,
    "closedAngle": 30,
    "targetAngle": 90,
    "secondAngle": 90,
    "moveSeconds": 1,
    "holdSeconds": 0.5,
    "objectWidth": 30,
    "objectPresent": true,
    "maxGap": 70
  }
}
```

`kind` 允许 `gripper`、`gate`、`gimbal`；云台还需要不同的 `secondServoId`。ID 引用实际元件实例。`validateMechanismConfig()` 保留支持的字段，补足缺省 controls，拒绝非法值而不对导入值做隐式数字转换。角度范围 0–180°，开合至少差 5°，允许反向标定；两轴 GPIO 必须不同，物块宽度必须小于最大开口。其余具体范围见 [机械教程](MECHANISMS_AND_SCENARIOS.md)。

配置和运行状态分离：实时 `angle/secondAngle/driven/contact/elapsed` 不写进项目。`MechanismWorld.reset()` 对夹爪 / 道闸从闭合角示意开始，云台从 90° 开始；姿态变化必须等到有效电路输出。没有 `project.mechanism` 的旧项目继续作为普通电路或小车项目使用。UI 导入器拒绝同时含 `project.rover` 和 `project.mechanism` 的项目；两种运动场景应分别保存。

`practice-view.js` 的 `mechanismConnections()` 按每轴四项关系检查当前导线网络：信号、独立 5V、负端共地、舵机共地。双轴对应八项，生成 `wireIds` 供定位真实导线；连通不等于电气条件全部正确，仍需读 `Circuit` 诊断。`mechanismWiringSVG()` 和 `practiceSceneSVG()` 只返回经过转义的图形标记，不改变输出或世界状态。

`app.js` 在运行前核对绑定 ID 对应的元件确实存在且为 `servo`。允许编辑过程暂时删除元件，重新运行时则给出缺失提示；不能让配置引用变成无条件的有效舵机。

场景元数据 `lesson.scene` 描述教学场景类型和可操作输入，例如按钮、距离、LDR、保持开关；它不替代项目中的元件、导线或 Python 控制逻辑，也不是用于直接播放动作的时间表。

## 5. `Circuit` 接口与电路求值

### 公共方法

| 方法 | 参数与行为 |
| --- | --- |
| `new Circuit(project)` | 保存项目引用，初始化引脚配置和输出 Map |
| `setProject(project)` | 更新项目引用，不自动复位 GPIO；只要求有 components/wires 数组，完整导入校验在 UI 层 |
| `configurePin(bcm, mode='out', pull='none')` | BCM 编号；mode 为 `in/out`，pull 为 `up/down/none`；切换输入时清除该引脚输出 |
| `setPin(bcm, value)` | 输出 0–1；未配置时自动设为输出，已设输入时拒绝写入 |
| `readPin(bcm)` | 调用 evaluate 后返回逻辑 0/1 |
| `reset()` | 清除配置、输出和缓存结果，保留接线与元件 |
| `evaluate()` | 返回元件、针脚、诊断、I²C 设备和故障状态 |
| `getI2CAddresses()` | 对在线设备地址去重并排序 |
| `readI2C(address, register, length)` | 读取当前已实现的寄存器；无设备、地址冲突或未实现寄存器会抛 Error |
| `setDistance(componentId, cm)` | 仅接收已存在的 `hc_sr04`；要求非负有限厘米数，超过 200 截为 200；更新环境缓存，不修改项目 props |
| `readDistance(triggerBcm, echoBcm)` | 按实际接线找 HC-SR04；要求 TRIG 输出、ECHO 输入及供电/分压有效，返回米；模式错误、缺线、过压或来源不明确时抛 Error |

### 求值过程

1. 用并查集合并所有导线、同类板载电源轨、处于按下状态的按钮和闭合开关。电位器位置为 0/1 时，分别把 W 与 B/A 端理想短接。
2. 为电源轨和输出 GPIO 建立理想电压源；为输入上拉/下拉建立简化的 50kΩ 弱拉电阻。检查外置电池的 6V、极性、共地与电源轨误接，只给有效电池建立参考源。
3. 正确供电的 HC-SR04 向 ECHO 网络加入 5V 高电平接线探针；检查同网不同电压源与电源接地。
4. 建立普通电阻、光敏电阻与电位器支路。TB6612 检查 VCC/VM/GND、直接控制信号和输出冲突，计算两通道状态，再加入活动 H 桥的理想输出源。它不建立电机线圈或功耗支路。
5. 建立 LED/RGB、二极管与 NPN 支路。检查 NPN 是否符合 E 直接共地、B 经电阻驱动、C 连接负载等条件；先求 B–E 支路以估算基极电流，再加入可导通的 C–E 支路。
6. 对电阻及当前导通支路建立节点方程，用消元法求电位；没有参考电源的孤立网络返回 `null`。LED/RGB、二极管与 B–E 结使用固定压降和 1Ω 数值斜率的分段线性模型，单次结状态求解最多迭代 20 次。
7. 检查 NPN 集电极电流方向和 `Ic ≤ 10 × Ib` 的教学饱和条件；移除不合条件的开关支路后重新求解，外层最多执行 NPN 数量加 1 次。
8. 检查求解后的 GPIO 过压。HC-SR04 检查 TRIG 配置、ECHO 的外部上下臂电阻路径和实际高态电位；高于 3.3V 设置全局故障，低于 2.31V 或路径/模式错误拒绝读距。
9. 根据电位、连线和 PWM 平均效果生成元件状态。电机通过 M1/M2 实际网络匹配单一驱动通道；无有效匹配或故障时速度为 0。
10. 生成诊断与 I²C 地址清单，供 UI 和下一次 Python 输入读取使用；小车器件不加入 I²C 清单。

1Ω LED 斜率用于数值求解，不表示真实 LED 或 GPIO 的短路内阻。LED 峰值电流超过约 20mA 的教学阈值时，模型给出过流诊断并截断该 LED 的显示输出，不能把算出的短路电流当成真实硬件能力。

PWM 采用高电平时的电路解乘以占空比的平均效果。没有逐个 PWM 边沿，也没有源阻抗、温度、电容瞬态或电源限流模型。数字输入以原始节点电压约 1.65V 为门限；悬空输入当前返回低电平并保留未定义电压状态，不应据此推断真实悬空引脚稳定为低。

NPN 只支持 0/1 基极控制，中间 PWM 值会被拒绝。模型固定 B–E 压降为 0.7V、C–E 压降为 0.2V，支路数值斜率均为 1Ω。基极过流阈值实现为 `Ib > 5.01mA`，饱和检查实现为 `Ic > 10 × Ib + 0.001mA` 时截断；小余量用于计算比较。这些是教学检查值，并不是实物晶体管 β、最大额定值或精度保证。

### evaluate 返回值

```javascript
{
  components: {
    led1: {
      on: true,
      brightness: 0.5,
      currentMa: 4.2,
      voltage: 1.9,
      connected: true,
      error: null
      // 不同元件还可能有 peakCurrentMa、currentValid、angle、address 等字段
    }
  },
  pins: {
    11: {
      voltage: 3.3,
      mode: 'out',
      level: 1,
      duty: 1,
      bcm: 17
    }
  },
  diagnostics: [],
  i2c: [],
  fault: false,
  model: 'GPIO behaviour + simplified DC; PWM averaged'
}
```

上面的数字仅为字段形状示例，不是一组必须同时出现的精确计算结果。UI 应读取返回值，不另行猜测电流或连接状态。

诊断为 `{severity, code, message, componentId?}`，severity 是 `info/warning/error`。`POWER_SHORT`、`SOURCE_CONFLICT` 和 `FIVE_VOLT_GPIO` 等会设置全局 `fault`；界面据此暂停运行。某个元件的错误诊断不一定设置全局 fault，例如 LED 过流首先截断该 LED 的输出。

### RGB、可变电阻与二极管状态

| 类型 | 主要新增状态 |
| --- | --- |
| `rgb_led` | `channels.R/G/B` 各含 `on`、`brightness`、`currentMa`、`currentValid`、`connected`、`voltage`、`error`；顶层 `currentMa` 为三通道之和，`color` 为归一化混色的 `#rrggbb` |
| `switch` | `closed` 与 `on` 表示开关触点是否闭合，不表示已经存在负载电流 |
| `potentiometer` | `position`、`ohms`、`resistanceAW`、`resistanceWB`、`wiperVoltage`；总端电压为 `voltage` |
| `ldr` | `light`、`resistance`、`ohms`；另有通用电压与电流字段 |
| `diode` | `reverseBiased`、`on`、`currentMa`、`voltage`；过流时 `currentValid=false` |

电位器默认 10kΩ、位置 0.5，按 `R_AW=(1−position)R`、`R_WB=position×R` 构成两支路；中间位置的数值支路最低电阻为 0.01Ω，端点位置另做网络合并。光敏电阻按 `R=1000+99000×(1−light)Ω` 转换，`position`/`light` 在引擎内约束为 0–1。这些计算直接参与其他元件的电位和 GPIO 数字输入结果，没有隐藏 ADC 接口。

RGB 通道要求阳极侧各有独立的普通 `resistor` 元件。直接驱动、共用阴极电阻或可识别的共用限流路径会产生 `RGB_CHANNEL_LIMIT`，关闭受影响通道；超出约 20mA 的通道分别报告 `RGB_R_OVERCURRENT`、`RGB_G_OVERCURRENT`、`RGB_B_OVERCURRENT`。其他无错通道仍可工作，UI 应同时读取每通道状态与顶层错误。

普通二极管固定压降为 0.7V；`DIODE_REVERSE_BIASED` 为反向偏置 info，`DIODE_OVERCURRENT` 为超过约 20mA 后的显示截断。二极管与 LED/RGB 的过流状态不会把电源物理断开，不能由显示的 0mA 推断其他支路已经无电流。

### 数字感应器与摄像头状态

`DESIGN_COMPONENTS` 中的三个数字输入类型使用 `props.triggered`、`props.activeLow`。供电与公共地有效且没有输出冲突时，OUT 电平为 `Number(triggered !== activeLow)`，乘以固定 3.3V 加入电路网络。PIR 的目标供电是 5V，红外 / 霍尔为 3.3V；供电与 OUT 逻辑电压分别定义。无效供电时不加入输出源。

数字器件求值返回 `triggered`、`activeLow`、`powered`、`connected`、`outputLevel`、`outputVoltage`、`inputBcMs` 与状态说明。`outputLevel=null` 表示当前没有有效驱动；`connected` 还要求 OUT 所达 GPIO 已配置为输入。输出短接、重复输出源或误接输出 GPIO 会产生 `DIGITAL_SENSOR_*` 诊断；`currentMa=null/currentModeled=false` 避免把未模拟电流写成实测零值。

摄像头由 `cameraConnections(project)` 得到 `{boardId, ports, connections, diagnostics, valid}`，每条设计连接包含目标接口、绘图坐标、状态和排线说明。显式端口先保留，重复占用的所有显式请求都标记冲突，自动分配不占用这些冲突口；容量不足则未分配。Pi 4B 的 `csi` 与 Pi 5 的 `cam0` / `cam1` 分属不同板型，换板不静默改写已保存的固定口。

`Circuit.evaluate()` 为摄像头返回 `cameraDesign=true`、`wiringOnly=true`、`connection`，仅当分配状态为 `assigned` 且兼容时 `connected=true`。此处 `connected` 是接口规划结果，不是电气连通、设备检测或视频采集；相机不进入普通仅接线模块的供电求值，也不提供电流或 I²C 地址。`design-view.js` 根据同一份关系绘制专用线，缺失坐标时不生成路径。

### 仅接线模块的状态约定

`WIRING_COMPONENTS` 合并进 `COMPONENTS` 后能使用同样的实例、端点、保存和拖动流程。模型返回 `wiringOnly=true`、`state='wiring-only'`，并一直保持 `on=false`、`brightness=0`；这些状态必须在 UI 中按接线能力解释。

`supplyVoltage` 是正电源端与地端的电压差；在公共地连接正确、没有全局 fault 且读数处于元数据目标电压 ±0.25V 时，`powered=true`。其 `connected` 等于 `powered`，**仅说明供电连接，不代表数据线正确、驱动完成或器件已响应**。所有这类模块都会给出 `WIRING_ONLY` info；已能测得电压但超出容差时再给出 `WIRING_SUPPLY` warning。

仅接线模块不加入 `i2c` 数组，也没有命令、帧缓冲或 NeoPixel 数据解码器。`visual`、`rows`、`cols`、`pixels` 只用于静态外观，不得用于伪造程序驱动的显示结果。

`DESIGN_COMPONENTS` 中的 DHT22、DS18B20、BH1750、VL53L0X 沿用这种供电 / 接线状态；没有 DHT、1-Wire 或 I²C 测量协议。相机虽同样返回 `wiringOnly=true`，但其接口设计状态按上一节单独处理。

### NPN 状态与诊断

`components.q1` 除通用字段外返回：

| 字段 | 含义 |
| --- | --- |
| `state` | `on`：开关支路启用；`off`：接线成立但截止；`unwired`：必要回路未完成或控制脚未配置；`error`：器件错误或全局电路故障 |
| `on` / `brightness` | `state === 'on'` 时分别为 true / 1，否则 false / 0；这里表示开关状态，不保证一定有负载电流 |
| `connected` | E 共地、B 有线且经电阻网络找到电源参考、C 经负载网络找到正电源，并且没有器件自身错误 |
| `baseCurrentMa` | B–E 支路估算电流；器件错误或全局 fault 时显示 0 |
| `collectorCurrentMa` / `currentMa` | 导通时的 C–E 支路估算电流，否则 0 |
| `currentValid` | 器件错误或全局 fault 时为 false；不表示已经验证实物电流能力 |
| `vbe` / `vce` | B–E / C–E 电压差，无法确定时为 null；通用 `voltage` 等于 `vce` |
| `error` | 器件自身错误文字；仅有全局 fault 时可能仍为 null，应同时读 `state` 和全局结果 |

NPN 诊断会带 `componentId`：

| code | 条件及影响 |
| --- | --- |
| `NPN_EMITTER_GROUND` | E 未连线时是 info；E 已连线却没有直接共地时是 error |
| `NPN_BASE_OPEN` | B 断线，或电阻网络找不到配置输出/电源参考；info |
| `NPN_COLLECTOR_OPEN` | C 未通过电阻/LED 负载网络连接正电源；info |
| `NPN_TERMINAL_SHORT` | B/C/E 任意两个端子同网；error |
| `NPN_BASE_LIMIT` | B 直接与非 GND 主板针脚同网，绕过外部基极电阻；error |
| `NPN_PWM_UNSUPPORTED` | 基极电阻网络中存在占空比介于 0 与 1 的 GPIO 输出；error |
| `NPN_COLLECTOR_SHORT` | C 直接连接正电源或高电平输出；error |
| `NPN_BASE_OVERCURRENT` | 基极电流超过教学阈值；error |
| `NPN_COLLECTOR_POLARITY` | 启用开关后出现超出数值容差的反向集电极电流；error |
| `NPN_BASE_DRIVE` | 基极电流不足以通过当前集电极负载的教学饱和检查；error |

这些 NPN 错误会关闭相应开关，不会仅因这个 code 就设置全局 `fault`。若接线同时造成电源冲突或 GPIO 过压，仍会按原有全局规则暂停。被截断后的 0mA 是显示约定，不是实物自动断电或安全性结论。

### 小车器件状态与错误边界

| 类型 | 主要输出字段 |
| --- | --- |
| `battery` | `voltage/connected/on/state/error`，只有当前模型支持的 6V 和实际共地才有效 |
| `tb6612` | `channels.A/B` 中的 `in1/in2/enable/speed/connected/state/error`，以及 `powered/enabled/logicVoltage/voltage` |
| `dc_motor` | `speed`（-1～1）、`on/connected/state/error/driverId/channel/voltage`；voltage 是有符号平均教学值 |
| `hc_sr04` | `distanceCm/echoVoltage/echoVoltages/triggerBcm/echoBcm/triggerBcMs/echoBcMs/powered/connected/error` |

电池、驱动与电机的 `currentMa` 为 `null`，`currentModeled=false`；UI 不应把它格式化成已计算的 0mA。电机 `speed` 与电流、真实 RPM 或转矩无换算关系；`RoverWorld.maxSpeed` 才把它映射为场景中的 cm/s。

有效驱动下通道 `speed=(in1-in2)×enable`；STBY=0 为 `standby`，两个 IN 都低且 enable>0 为 `coast`，enable=0 或两 IN 同为高为 `brake`。这些停止状态速度都为零。方向 PWM 的高态电位仍为 3.3V，不能拿平均电压代替 VIH 检查；STBY 的中间 PWM 值则明确拒绝。

| 诊断组 | 当前处理 |
| --- | --- |
| `BATTERY_VOLTAGE/BATTERY_GROUND` | 不提供有效 VM；驱动停止，保留具体供电诊断 |
| `BATTERY_SHORT/BATTERY_POLARITY/BATTERY_PI_RAIL` | 设置全局 `fault`，抑制运动和正常元件输出 |
| `DRIVER_VM/DRIVER_GROUND/DRIVER_LOGIC_SUPPLY` | 无效供电，关闭本驱动 |
| `DRIVER_CONTROL_WIRING/DRIVER_CONTROL_LEVEL/DRIVER_STANDBY_PWM` | 缺少有效直接控制或逻辑不符，关闭受影响通道；STBY 错误影响两路 |
| `DRIVER_OUTPUT_SHORT/DRIVER_OUTPUT_GPIO` | 驱动输出相连或误接 GPIO，设置全局故障 |
| `DRIVER_OUTPUT_SOURCE` | 输出端直接并到电源、地或已有源，关闭受影响通道 |
| `MOTOR_DRIVER_WIRING` | 电机无法匹配同一有效通道的两根实际输出线，速度为 0 |
| `HC_SR04_SUPPLY/TRIGGER/ECHO_WIRING/ECHO_DIVIDER/ECHO_MODE/ECHO_LEVEL` | 对应供电、控制、外部分压、模式或电平错误；读距抛 Error |
| `HC_SR04_ECHO_OVERVOLTAGE` | 有电源的 ECHO 到 GPIO 高于 3.3V，设置全局故障并拒绝读距 |

诊断组中的 HC-SR04 简写均带 `HC_SR04_` 前缀。独立 `FIVE_VOLT_GPIO` 和源冲突检查仍然有效。错误状态中的零轮速是教学关闭约定，不能解释成真实电机或主板自带同样的自动保护。

距离环境缓存保存在 `Circuit.distances`；`reset()` 复位 GPIO，不抹去世界环境。`setProject()` 移除项目中已不存在的测距元件缓存。`readDistance()` 每次重新求值，因此运行中拔掉分压或电源不会继续返回上一次的有效距离。

### 独立 5V 与机械状态

`supply_5v` 只支持固定 5V；N 必须直接归入 Pi 公共地网络。只有电源配置与接法有效时才向 P 所在网络加入理想 5V 源。P/N 短接、正端接地、任一端误接 Pi 电源轨、不支持的外部电源串并接或非法电压会产生相应 `SUPPLY_5V_*` 诊断。电源 `currentMa=null/currentModeled=false`，避免把未建模电流伪装为实测 0mA。

Servo 根据真实供电差、公共地、SIG 所连 GPIO 及输出模式求得 `on/connected/angle`。教学供电接受 4.5–5.5V，6V 电机电源不能作为本模型的有效舵机电源。SIG 网络必须只有一个已配置输出的 GPIO；多个输出短接到同一信号网络，即使平均电压或命令相同，也产生 `SERVO_SIGNAL_CONFLICT` 全局故障。一个 GPIO 向两个 Servo 输入分送同一信号与多个输出彼此短接不同；前者允许，但不提供两轴独立控制。`MechanismWorld` 接受有效 Servo 的角度；驱动失效时保留最后几何姿态，`driven=false`，接触标记清除。

夹爪开口是开合校准角之间的比例乘 `maxGap`，接触为“物块存在且开口不大于物块宽度且主轴受驱动”。它不更改 GPIO、程序、Servo 命令或角度，没有力与阻挡反馈。云台两轴独立检查，第二轴断线不能直接让第一轴也失效，除非存在全局电气故障。

### I²C 连通判定

I²C 连通判定要求正确的 3.3V 供电、共地、SDA 接物理 3、SCL 接物理 5，而且 GPIO2/3 未配置为数字输出。多个设备地址相同时扫描列表去重，诊断给出冲突，寄存器读取拒绝选取不明确的设备。

## 6. `PythonRunner` 与回调协议

运行器不导入 `Circuit`，通过构造 callbacks 对接外设，所以可以独立测试或替换底层模型：

```javascript
import { Circuit } from './simulator.js';
import { PythonRunner } from './python.js';

const circuit = new Circuit(project);
const runner = new PythonRunner({
  configurePin: (bcm, mode, pull) => circuit.configurePin(bcm, mode, pull),
  setPin: (bcm, value) => circuit.setPin(bcm, value),
  readPin: bcm => circuit.readPin(bcm),
  getI2CAddresses: () => circuit.getI2CAddresses(),
  readI2C: (address, register, length) => circuit.readI2C(address, register, length),
  readDistance: (trigger, echo) => circuit.readDistance(trigger, echo),
  log: message => console.log(message),
  onLine: lineNumber => { /* 更新执行位置 */ },
  onStop: reason => { /* completed / error / stopped / restarted */ }
});

circuit.reset();
runner.start(source);
runner.tick(0);
const firstFrame = circuit.evaluate();
```

### 状态与生命周期

| 成员 | 含义 |
| --- | --- |
| `start(source)` | 停止旧执行，解析源码，建立变量环境和生成器；不会替调用者清理外部 Circuit |
| `tick(dtSeconds)` | 推进仿真时间，在预算内执行到等待点或让出点 |
| `stop(reason='stopped')` | 停止执行、清等待与生成器；不复位外部 GPIO，不自动清除旧时间和错误 |
| `running` / `paused` | 执行状态；paused 时 tick 直接返回 |
| `time` | 当前程序的仿真秒数 |
| `line` | 最近执行的源代码行号 |
| `lastError` / `error` | 最近的 PythonError 引用 |
| `maxStepsPerTick` | 默认 1500 |
| `maxMillisPerTick` | 默认 6 |
| `stepCount` | 本次运行累计的协作推进次数，不是 ARM 指令计数 |

语法错误由 start 抛出；运行错误在 tick 内捕获，保存后先 log 完整错误，再触发 `onStop('error')`。UI 不应再额外输出一行裸 `error`。普通 callback Error 会被包装成带当前行号的 RuntimeError。

解释器只调用带 `native` 标记的适配函数，属性访问也由白名单分派。它不使用 `eval` 或 `new Function` 执行源码，也不将 Python 对象映射成可任意访问的浏览器对象。不过这是一套教学运行器，不应扩展成允许执行不受限制系统操作的公共 Python 服务。

小车场景还提供 `getArena: () => world.getArena()`、`showPath: path => world.setPath(path)`、`arenaStatus: text => world.setStatus(text)`。Python `pi_lab.arena` 只读地图、目标、尺寸与动态位姿；`show_path/status` 仅更新展示。`DistanceSensor` 的 callback Error 会转成带行号的 `OSError`。这些回调不包含自动 A*、寻路捷径、定位推断或直接改变小车位置的接口。

## 7. UI 调度与状态管理

`app.js` 分别维护：

- `project/source`：当前编辑中的电路与代码。
- `startedSource`：最近启动的代码文本，用来判断修改是否需要重新运行。
- `programState`：`idle/running/completed/error`，不通过仿真时间是否为零猜测执行是否完成。
- `selection/tool/pendingEndpoint`：选择、接线工具和待连接端点。
- `runner/circuit/result`：执行器、电路模型和最近求值结果。
- `logs/logsDirty/dirty`：日志与界面刷新标记。

动画帧将墙钟增量限制到 0.08 秒，乘速度后调用 `advanceSimulation(dt)`，普通实验直接进入 tick，小车实验先推进世界再 tick。画面和日志在脏状态下约每 90ms 集中刷新；日志不会在每次 print 时重建 DOM。暂停后，如果没有新交互，不持续替换 SVG 节点，便于接线和选择。

“停止”同时停止运行器、清时间和错误、复位 Circuit、释放按钮、清执行高亮并回到 idle。普通元件课程正常结束保留最后 GPIO 状态；小车场景在 `onStop` 中额外 `circuit.reset()` 并将左右轮速归零，正常完成和运行错误同样适用。切换课程或导入项目先复位旧执行。改源码不会修改已存在 AST，点击重新运行才重新解析。

电路编辑与运行可以同时存在：更新导线或参数后 `setProject()` 保留当前 GPIO 配置，因此下一次求值立刻体现接线改变。需要从干净状态验证时点击停止后再运行。

导线折点编辑只改变布局数据。开始拖动时保留项目快照，松开并接受有效修改后写入一条项目历史；Esc、`pointercancel` 和窗口失焦恢复这次拖动前的布局。拖动到无效位置时保留最后一个有效点并显示原因。全局优化清除手动折点时也只写入一条历史，撤销可一起恢复所有被清除的折点；若本来全是自动线，则只使几何缓存失效并重绘，不创建空历史。

折点手柄具有独立的键盘焦点：方向键移动 5 个 SVG 单位，Shift + 方向键移动 1 个；Delete 在手柄聚焦时删除该折点，不能落入删除整根导线的分支。SVG 重绘后按导线和折点身份恢复焦点。添加折点、移除当前折点、恢复自动布线也提供 HTML 按钮，移动端与键盘用户不必依赖颜色或拖动操作。

### 世界推进的固定顺序

`advanceSimulation(dt)` 先调用 `circuit.evaluate()`；从 `project.rover.leftMotorId/rightMotorId` 对应的元件读取真实 `speed`，全局故障或元件缺失都传 0。接着调用 `world.step(dt,left,right)`，再通过 `syncRoverSensor()` 把 `world.distanceCm` 送到 `circuit.setDistance(sensorId,cm)`，最后才调用 `runner.tick(dt)`。新的 GPIO 输出影响下一步运动；测距 callback 也会先同步世界距离，再调用电路验证。

世界按 `v=(left+right)×maxSpeed/2`、`omega=(left-right)×maxSpeed/wheelBase` 积分，每步内部再分成不超过 0.02s 的几何子步。当前位置用圆形车体与障碍矩形检测；发生接触时阻止该步位置穿透并记录次数，朝向仍可更新。`sense()` 从车头的五条射线取最近距离，最大 200cm。这些都不是车辆动力学或声学模拟。

第9～11课的世界坐标和 `arena` 字段是理想真值，地图是用户已知的静态格网。Python A* 负责计算路线，world 只存储展示路径；路线可以显示但车辆仍可能因电路断线不动。这条分离是闭环联调的重要约束，也说明这些课程不含 SLAM。

### 第 25 课的传感器边界

`scenario: 'navigation'` 明确拒绝 `arena` 真值访问。`navigationMission()` 只返回初始地图、人工给定的起点、目标和标定参数；运行中的传感器帧为 `[time, left_count, right_count, gyro_rate]`。`navigation.pose()` 只更新显示用的估算轨迹，不能修改世界真实位置。参数、数据格式、接线及 GPIO 输入模式都通过校验后才允许读数。

`groundMap` 保存环境障碍，课程的 `grid` 是初始地图副本。动态障碍先改变环境与前向测距，Python 用估算位置投影观测后更新自己的地图并重新规划。真实位姿只供场景、碰撞和教学误差显示；控制程序不能借显示接口回读真值。左右电机增益改变轴速；打滑改变地面运动但不改变轴上计数；编码器比例误差和陀螺仪零偏改变传感器观测。

反馈中断、无效时间、无路、测距故障及停转由课程和桥接边界停车；世界还检查已启用反馈时的0.6秒读数租约。该租约随仿真时间推进，只是软件模型保护。实机参考 [encoder_navigation_hw.py](../examples/encoder_navigation_hw.py) 有独立的设备适配与有界运行逻辑；本仓库测试没有连接真实硬件。

### 接线详图与试车命令

`roverWiringModel(project, result, controls)` 根据项目端点和当前导线构建连接关系，把期望连接与实际路径一起提供给 UI。`roverWiringSVG()` 只负责按分组渲染；端点的 `data-wiring-endpoint` 交给已有电路编辑入口，并明确重置待接状态，从所点端子开始新线；关联导线交给已有选择/删除流程。详图不是第二套电路求值器，也不能替代 `Circuit` 的电压、故障和驱动判定。

`roverCommand(action, settings)` 返回动作名称、左右归一化命令以及完整 Python 源码。UI 使用同一个 `PythonRunner` 启动短程序，停止已有控制但保留当前世界位姿；原编辑器源码仍单独保存。接下来的推进顺序与普通小车程序相同，因而 VM、STBY、方向线和 M1/M2 都能影响试车结果。完成、停止或出错时沿用小车 GPIO 复位逻辑。

显式“写入编辑器”把生成文本放入编辑器，并保留最近一次替换前文本供“撤回原代码”恢复；备份只在当前会话使用，刷新或切换课程会清空。这不是完整代码版本管理。普通项目撤销/重做仍恢复电路及小车配置，不能据此自动恢复任意编辑器历史。修改控制参数会停止当前动作并保留位姿，包括输入不合法值的情况；应用车体参数则停止控制并重新配置世界。试车控制与原程序运行互斥。

## 8. 本地保存、导入与导出

### 保存内容

课程与学习进度使用 localStorage 键 `pi-lab-learning-v1`，数据大致为：

```json
{
  "current": "blink",
  "preferredBoard": "pi4b",
  "drafts": {
    "blink": { "version": 1, "lessonId": "blink", "title": "...", "code": "...", "project": { "board": "pi4b", "components": [], "wires": [] } }
  },
  "completed": ["blink"]
}
```

代码、主板选择、接线、手动折点和元件参数按课程保存草稿；学习完成情况由用户手动标记。常规编辑使用 400ms 防抖保存，切换课程、导出和 pagehide 也会保存。日志、仿真时间、变量、暂停位置和电路运行状态不属于存档。读取草稿时按钮恢复为释放状态。

自定义设计另外使用 `pi-lab-custom-projects-v1`，结构为：

```json
{
  "version": 1,
  "projects": [
    {
      "id": "project_example",
      "document": {"version":1,"lessonId":"blank","title":"我的设计","code":"","project":{"board":"pi5","components":[],"wires":[]}},
      "createdAt": 1000,
      "updatedAt": 1000,
      "lastOpenedAt": 1000
    }
  ],
  "legacyBlankId": null
}
```

`pi-lab-learning-v1.current` 可保存 `custom:<设计ID>` 作为当前选择；这不是文档的 `lessonId`。每个设计独立保存主板、元件、接口参数与代码。复制生成新的设计 ID 和独立数据，打开时恢复该设计保存的板型。旧 `drafts.blank` 通过 `migrateLegacyBlank()` 一次性迁移，原草稿不删除；设计列表损坏时报告错误，不以空列表覆盖原存储。

`custom-projects.js` 的变更函数返回新列表，持久化前比较上次读取的原始存储值。其他标签页改动过同一键时保存失败并保留对方数据；额度和权限错误同样向 UI 传播。这个检查用于避免同一浏览器内的静默覆盖，不提供跨设备同步。

课程存储先读取最新值，再通过 `mergeLearningState()` 合并本标签页待保存的课程与完成状态。没有修改的课程不写回旧快照；存储失败时保留待保存队列，成功后才清空。这是按课程合并，不是多键事务，也不提供同时编辑同一课程的锁。项目快照验证失败时，界面阻止切换并保留当前源码供导出。

当前项目的 `board` 在刷新后恢复，`preferredBoard` 用于没有有效当前草稿时的板型初值；旧偏好缺省或损坏时默认 4B。选别的课程和重置本课时沿用当前板型，即使目标课程保存过另一板型，也用当前选择打开并保存；打开自定义设计则恢复它自己的板型。JSON 导入以文件中的 `project.board` 为准，缺失字段按 4B。切换板型先停止执行并清 GPIO，清除待接线，保留组件、参数、导线和源码，再保存并重新渲染；摄像头固定口可能随之变为不兼容，自动口重新分配。主板选择属于项目撤销 / 重做的内容。

这是当前浏览器、当前站点来源下的数据，不会自动同步到其他设备或 GitHub。项目 JSON 导出用于备份与迁移；单独下载 `.py` 只包含代码。存储失败会显示提示，用户应导出文件保留实验。

### 导入校验

`validateDocument()` 是 UI 层入口，当前执行以下检查与规范化：

| 项目 | 处理 |
| --- | --- |
| 上传文件 | 大小不超过 500000 字节，再使用 JSON.parse |
| 文档形状 | 必须有 project 对象和字符串 code |
| version | 允许缺省或 1，其他版本拒绝 |
| code | 最长 100000 个 JavaScript 字符串单元；执行时还有运行器的 64000 限制 |
| project.board | `BOARD_PROFILES` 中的板型 ID；缺失补 4B，显式 null、未知值或错误类型拒绝 |
| 元件与导线 | 最多 60 个元件、180 根导线 |
| 元件 ID | 1–60 个英文字母、数字、下划线或连字符，唯一，不能是 `pi` |
| 元件类型 | 必须是 COMPONENTS 自有的已知类型 |
| catalogId | 仅保留目录中存在且 type 相符的预设 ID；不参与电气求值 |
| 元件 label | 字符串去首尾空白后截到 48 个字符；只影响显示名称 |
| 元件 props | 只保留 defaults 已声明的键与字符串、数字、布尔标量；字符串截到 300 个单元 |
| triggered / activeLow | 必须为布尔值；不把字符串 `"false"` 转换成真值 |
| 摄像头 port | 若提供，必须为字符串；不存在或错种类的具体口交给接口设计诊断，不自动重接 |
| 参数范围 | 颜色只接受六位十六进制；ohms 限 1–1000000；vf 限 1–3.2；position/light 限 0–1；closed 转成布尔；按钮 pressed 强制恢复 false |
| 坐标 | 规范到当前画布与元件尺寸所允许的范围 |
| 导线端点 | 必须都存在，且不能连接同一个端点 |
| 导线 ID | 按导入顺序重建为 `wire_0` 等 |
| 导线 waypoints | 可缺省或为空；提供时严格校验为至多 12 个 `{x,y}`，x 为 0–1100、y 为 0–650 的有限数字，保持顺序与小数值；错误整项拒绝，不悄悄截断或改坐标 |
| 标题 | 转成字符串并截到 80 个单元 |
| lessonId | 结构校验保留已知课程 ID；真正导入时统一另存为 `blank` 独立设计，不覆盖课程草稿 |
| project.rover | 若存在，交给 `validateRoverConfig()` 检查地图、起终点、实例 ID、几何参数及试车 controls；缺省 controls 使用默认值；不保存运行中的真实位置或 Python 状态 |
| project.mechanism | 若存在，交给 `validateMechanismConfig()` 验证机构类型、绑定 ID、GPIO、角度、时间和物块几何；不保存运行姿态或接触状态 |

`Circuit.setProject()` 不执行上述完整校验。开发者直接构造项目时仍需保证 ID、端点、参数和数量合理。模型内部另有 100 元件/400 导线的处理截断，它不是 UI 导入上限，也不应作为扩容承诺。

文件导入入口将校验后的文档交给 `createAndOpenDesign()`；所有有效 JSON 都创建新的设计，包括旧课程导出、旧空白实验与新自定义设计。已存在的同名设计不会因名称相同被覆盖。摄像头没有电气端子，因此导入 `camera1:CSI` 等伪造导线会在端点校验阶段被拒绝。

代码编辑与电路撤销是分开的：项目历史保存 board、components/wires 和可选 rover / mechanism 配置的快照；代码使用编辑器文本状态。试车写入有单独的撤回入口。新增 UI 行为时不要假设撤销一次可以同时恢复代码和电路。

## 9. 如何新增一个元件

按下面顺序实现，可以避免“界面出现了元件，但没有电气行为”的情况：

1. **先定义行为范围。**明确端子、电源、输入/输出，以及哪些真实器件特性暂不模拟。例如只支持数字距离输入时，不承诺超声波传播和精确回波时序。
2. **添加元数据。**在 `COMPONENTS` 注册唯一 type、端子 ID/坐标、尺寸和 defaults。需要存档的属性必须放进 defaults，否则导入时会被过滤。
3. **实现电路响应。**在 `Circuit.evaluate()` 中根据连接网络、供电和输入生成状态，并为断线、错误极性或错误电压提供明确诊断。不要只根据 Python 变量或课程名称直接设动画。
4. **实现协议入口。**如果是 I²C 器件，明确地址和逐个寄存器范围，扩展 `readI2C()`；未知寄存器继续报错。若需要新的 Python API，再扩展 `makeModules()` 或设备方法，并更新 `API_SUPPORTED`。
5. **实现 SVG 和属性面板。**在 `componentSVG()`、`renderInspector()`、`updateInspectorLive()` 等入口展示模型输出，新增属性输入和元件盒图标。
6. **检查导入校验。**为新参数增加必要的范围校验，不依赖界面控件替导入文件做校验。
7. **增加验证。**至少覆盖正确接线、断线、错误电源/参数、Python 调用与元件响应。已有元件回归测试也要通过。
8. **更新用户文档。**说明哪些构造参数、方法和寄存器已实现。接受但不生效的参数应明确标出，避免形成完整驱动兼容的印象。

需要出现在元件库的模型，还应在 `PART_CATALOG` 增加稳定唯一的卡片 ID、合法分类、搜索关键词、可保存的 props 和准确的能力标签。只新增颜色或阻值预设时沿用已有 type。纯接线模块则在 `WIRING_COMPONENTS` 定义元数据并标明 `capability: 'wiring'`；不能为了让卡片看起来可用而加入虚假的地址响应。

扩展现有电机类设备时，仍需区分“数字 H 桥/归一化速度教学”与“功率、电流和机械模型”；不能把已实现的轮速动画当作后者。当前理想电源不能验证实际负载能力。

`npn` 是沿用现有接口的例子：它在电路层识别 B/C/E 与两条回路，Python 层继续通过 `LED(17).on()/off()` 或 `GPIO.output()` 设置 BCM GPIO17。不要为了每个物理元件都新增同名 Python 类，也不要把 `LED` 这个适配器类名误当作电路负载类型。

## 10. 如何新增一门课程

在 `LESSONS` 中新增对象，结构遵循现有课程：

```javascript
{
  id: 'my_lesson',
  title: '课程标题',
  subtitle: '一句话说明目标',
  level: '入门',
  minutes: 5,
  concept: 'GPIO 输出 · 接线',
  goals: ['可以独立检查的学习目标'],
  steps: ['依次操作的步骤'],
  explanation: '输入、程序和输出怎样配合。',
  realWorld: '迁移到真实硬件时需要重新确认的具体事项。',
  code: 'from gpiozero import LED\nled = LED(17)\nled.on()\n',
  project: { components: [], wires: [] }
}
```

示意结构中的空 project 需要替换为完整接线，才能得到亮灯效果。

- `id` 应稳定且唯一，因为它也是浏览器草稿与学习标记的索引。
- Python 整数 GPIO 使用 BCM，预接线 `pi:N` 使用物理针脚。
- `minutes` 是建议体验时间，不是自动记录的用户耗时。
- 课文要说明改变哪个输入会产生什么结果，避免只描述最终画面。
- 如果已有用户草稿，更新课程默认值不会自动覆盖该草稿；用户需选择“恢复初始”才载入新默认内容。
- 新课程应在 `lessons.test.mjs` 中连通 PythonRunner 和 Circuit，验证源码修改、交互输入或断线能改变结果。

第八课的稳定 ID 为 `transistor`，预接线使用 `q1`（`type: 'npn'`）、`rb`（1kΩ 基极电阻）、`r1`（330Ω LED 电阻）和 `led1`。BCM GPIO17 对应 `pi:11`，控制 B；LED 从 3.3V 经电阻接到 C，E 接地。代码仅改变 GPIO 输出，集电极负载状态由同一套电路求值路径得出。

第 9～12 课由 `rover-lessons.js` 提供，稳定 ID 为 `rover_drive/rover_avoid/rover_path/rover_line`；课程沿用同一驱动/电机/超声波接线，区别在 Python 控制策略、地图或轨道。`rover_line` 额外使用 `project.rover.track` 轨道点与可选的 `project.rover.qr` 二维码标记，画面与读数由 `camera-bridge.js` 的纯函数渲染，不绕过电路。`project.rover` 的电机与传感器 ID 必须与实际实例匹配，不应把场景的速度直接绑定到课程名称或程序变量。

第 13–19 课由 `practical-lessons.js` 提供，稳定 ID 为 `gripper/gripper_buttons/servo_gate/pan_tilt/night_light/door_alarm/rgb_mixer`。机械四课额外使用 `project.mechanism`；夜灯、门磁和 RGB 沿用现有 LDR、保持开关与 RGB 电路模型。新增课程应直接测试 Python 源码与实际接线，不按 lesson ID 返回预定结果。

第 20–23 课使用 `BOARD_LESSONS`。第 24 课由 `GLASSES_LESSONS` 提供，ID 为 `glasses-photo`，板型为 `xiao_s3`。`glassesProject('sd')` 和 `glassesProject('usb')` 分别创建 TF 和 USB 预设，共用同一份 Python 按键程序。主板上的 15–22 是接口网络图号，与真实排针分开处理。快门输入由课程代码读取，`pi_lab.glasses` 通过回调调用 `Capture`，每次写入都复查电路。独立的 `dist/glasses/` 使用另一套 UNO / SPI 双屏模型。

第 24 课的 `project.cameraLog` 保存照片数、录像数、最近 20 条模拟记录和另一种介质的可用空间。当前介质余量保存在元件的 `props.freeMb`。切换时 `switchCameraMedia` 替换存储支路，保留用户对公共部分的修改。`cameraWires` 根据预设两端的 ID 检查直连，电气有效性仍由 `Circuit` 求值。迁移时 `migrateCameraDrafts` 归档旧相机草稿，合并两课的学习状态。

## 11. 运行与测试

本地网页需要 HTTP 服务，因为浏览器要加载 ES modules。项目根目录运行：

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

打开 `http://localhost:8000`。测试使用 Node.js 的内置测试运行器，不需要安装前端依赖：

```bash
npm test
```

按修改范围运行：

```bash
node --test tests/circuit.test.mjs
node --test tests/python.test.mjs
node --test tests/lessons.test.mjs
node --test tests/catalog.test.mjs
node --test tests/rover-world.test.mjs tests/rover-lessons.test.mjs
node --test tests/board-profiles.test.mjs tests/board-learning.test.mjs tests/board-drawing.test.mjs
```

| 修改内容 | 应重点验证 |
| --- | --- |
| 主板档案、图形、保存和实机说明 | board-profiles / board-learning：共同 40 针、真实复用差异、旧字段缺省、源码导入提示、当前直连及 Markdown；另在浏览器核对切换停机、保留参数、撤销与恢复 |
| 引脚映射、求解、电流、元件行为 | circuit：40 针、LED 正反接/断路/电阻、NPN 导通/截止与异常接线、PWM、按钮、短路、5V、舵机、I²C |
| 词法语法、API、等待、错误处理 | python：行号、分支循环、时钟与暂停、输入等待、编号、预算、模块与属性边界 |
| 课程代码和接线 | lessons：从源码到回调到电路的整条路径，以及断线、NPN 基极/集电极回路、错误地址行为 |
| 元件库、预设、仅接线模块 | catalog：目录唯一性和实例化、props/端点契约、RGB Python 联调、电位器数字阈值、供电状态与真实 I²C 响应边界 |
| 小车器件与场景闭环 | circuit/rover：IN PWM、enable/STBY、独立 VM/共地/断线、ECHO 分压与错误、世界碰撞、Python 避障、A* 改图与无路处理 |
| 机械与常见案例 | mechanism/practical-lessons：独立电源错误、单轴与双轴断线、角度及物块范围、试动生成代码、按钮保持、道闸双阈值、夜灯数字读取、门磁语义与 RGB 单路断线 |
| app.js / HTML / CSS | 以上适用测试，加浏览器人工验收；Node 测试不覆盖 DOM、拖拽、导入控件或响应式布局 |

浏览器验收可聚焦：运行/暂停/停止、运行中修改代码后重新运行、按住和释放按钮、删除并重接导线、出错后切换课程、导出再导入、刷新恢复草稿，以及缩小窗口后的可操作性。

LED/NPN 相关界面改动另外核对：A＋/K−标记是否清晰且与端点对应；E/B/C 标签与连线命中区是否一致；选中 NPN 后显示的状态、电流与电压是否直接来自 `Circuit.evaluate()`；导出导入后的 `npn` 类型和接线是否保留。

元件库界面另核对分类、中文/英文搜索、点击添加、拖入位置、引脚直接接线和 Esc 取消，以及新实例参数不会修改目录预设。仅接线模块的供电提示必须与“驱动未实现”同时保留。

普通 Python、课程和目录联调测试把每 tick 的墙钟预算放宽到 1000ms，避免 Node 并行测试调度造成“还未运行到目标语句就断言”的偶发失败；它们仍保留指令预算及 sleep/等待语义。预算专项测试使用默认构造器，并单独验证生产默认 6ms 与协作让出。不要为通过功能测试而修改网页的生产预算。

目前测试验证教学模型的一致性，不证明真实树莓派上的电气安全、驱动兼容、定时精度或测量准确性。扩展范围时应同时扩展模型、接口、测试和文档，保持这四者一致。

### 场景绑定与独立测距输入

地图校验允许暂时缺少已绑定的元件，以便用户删除元件后仍能保存、重开并撤销。UI 的 `roverBindingError()` 会核对左右绑定是否为现存 `dc_motor`、测距绑定是否为现存 `hc_sr04`；缺失或类型不符时显示 `ROVER_BINDING`，并拒绝运行，运行中删除则停止并复位 GPIO。

每次求值或读距前，`syncRoverSensor()` 给绑定场景的传感器回填世界距离，其余 HC-SR04 回填手动 `props.distanceCm`（0–200cm）。因此移除 `project.rover` 后不会继续使用旧场景缓存，手动距离也可生效。
