# 开发与部署

[返回首页](../README.md) · [架构](ARCHITECTURE.md) · [测试](TESTING.md)

## 技术结构

项目使用原生 HTML、CSS、JavaScript ES modules 与 SVG。浏览器中运行 GPIO、电路和 Python 教学解释器，不需要后端、数据库、编译器下载或第三方 npm 包。

`dist/` 当前就是源码目录和可部署目录。不要在没有备份的情况下把它当作可随时删除的构建产物。未来如果引入 `src/` 与构建工具，应同时迁移测试导入路径和文档。

| 文件 | 修改入口 |
| --- | --- |
| `dist/index.html` | 页面结构、可访问名称、控件入口 |
| `dist/glasses/` | lab.js 管理交互和仪表，bench.js 连接导线网络、芯片与 CRunner，tft.js 解析 SPI 并维护屏幕 RAM，layout.js 画电路，kit/ 是 Wokwi 工程，parts/ 收录开源元件和许可。用 `npm run export:glasses` 打包离线版 |
| `dist/glasses/birdbath.html` | 双目投屏、视频输入和独立光学组演示。运行 `npm run test:birdbath` 复验 |
| `dist/local-camera.js`、`dist/local-media-store.js`、`dist/local-camera-panel.js` | 第 24 课电脑实拍、浏览器本地媒体写入和预览 |
| `dist/sense.js`、`dist/capture.js` | 第 24 课的 Sense 电路条件、拍摄状态、模拟写入及记录。编写 TF 或 USB 台架固件前读 [接线说明](XIAO_CAMERA.md) |
| `dist/camera-lesson.js` | 眼镜相机交互、草稿迁移和参考接线核对。配套图为 `camera-frame.svg`、`sense-tf.svg` 和 `sense-wiring.svg` |
| `dist/styles.css` | 布局、主题、响应式样式 |
| `dist/app.js` | SVG 绘制、交互、代码编辑、项目保存、运行调度 |
| `dist/board-profiles.js` | 主板档案、严格板型 ID、复用、实机提示和来源 |
| `dist/board-learning.js` | 当前项目主板直连表、实机 Markdown 说明生成 |
| `dist/board-drawing.js` | 4B / Pi 5 芯片和接口示意图 |
| `dist/simulator.js` | 针脚、元件定义、电路求值、诊断与 I²C 模型 |
| `dist/python.js` | 教学语法、解释执行、GPIO 适配与协作调度 |
| `dist/custom-projects.js`、`dist/learning-storage.js` | 自定义设计与学习草稿的保存、迁移及校验 |
| `dist/design-templates.js`、`dist/design-components.js`、`dist/camera-design.js` | 起步模板、数字感应器与摄像头接口分配 |
| `dist/wire-layout.js`、`dist/wire-routing.js` | 折点保存、校验和走线 |
| `dist/vision-lessons.js`、`dist/vision-model.js`、`dist/vision-lab.js` | 第 26–28 课、像素分析和视觉工作区 |
| `dist/catalog.js` | 搜索、分类与元件预设目录 |
| `dist/extra-components.js` | 仅接线教学的显示 / 灯光元件定义 |
| `dist/part-icons.js` | 原创 SVG 元件缩略图 |
| `dist/lessons.js` | 组合基础八课、小车四课、实用七课、板载 LED 四课、眼镜相机一课、编码器导航一课和视觉感知三课。TF / USB 共用 `glasses-photo` |
| `dist/rover-components.js` | 小车四类元件的端子、默认值与范围 |
| `dist/rover-lessons.js` | 四个小车案例的代码、接线与地图 |
| `dist/rover-world.js` | 地图校验、差速积分、碰撞和射线测距；不负责规划 |
| `dist/rover-view.js` | 场景 SVG 绘制；不改变位置或替代码规划 |
| `dist/rover-controls.js` | 试车设置校验、方向命令和可执行 Python 预览生成 |
| `dist/rover-wiring.js` | 基于当前导线的分组接线学习模型、BCM 映射与详图 SVG |
| `dist/navigation-lesson.js` | 第 25 课代码、地图和预接线 |
| `dist/navigation-model.js` / `navigation-bridge.js` | 参数、传感器帧、故障注入、静态任务与数据边界 |
| `dist/navigation-sensors.js` / `encoder-navigation.js` | 传感器接线校验与详图、里程计和轮速 PI 基础 |
| `dist/mechanism-components.js` | 独立 5V 电源定义、P/N 与模型范围 |
| `dist/mechanism-world.js` | 机构配置校验与舵机角度到几何姿态的映射；不模拟夹持力 |
| `dist/mechanism-controls.js` | 机械试动 Python 生成，从当前姿态插值到参数目标 |
| `dist/practical-lessons.js` | 夹爪、按钮、道闸、云台、夜灯、门磁、RGB 七课与输入描述 |
| `dist/practice-view.js` | 应用场景与机械接线 SVG，按当前导线生成连通与定位数据 |
| `examples/xiao_tf_camera/`、`examples/xiao_usb_camera/` | 两个 ESP-IDF 工程共用 `examples/sense_common/`。修改快门或相机配置时，运行 [主机回归](../examples/xiao_tf_camera/README.md) 并分别编译 |
| `examples/rover_avoidance.py` | 实机 CPython 参考，带退出清理，不由浏览器执行 |
| `examples/encoder_navigation_hw.py` | Pi 4B / Pi 5 编码器导航迁移参考，默认 dry-run；可选 MPU6050，无实机验收 |
| `tests/` | 电路模型、运行器、实际课程代码的联调测试 |

## 本地开发流程

1. 克隆仓库并创建工作分支。
2. 用本地 HTTP 服务运行 `dist/`。
3. 编辑对应源码后刷新页面。浏览器会恢复自己的草稿，验证默认课程时先导出草稿，再重置该课。
4. 运行语法检查和与变更相关的测试。
5. 在浏览器中验证受影响的操作。
6. 同步更新课程说明、API 和模拟边界，提交变更。

```bash
git clone https://github.com/apple1day/pi_study.git
cd pi_study
git switch -c feature/my-change
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

另开终端，在同一项目目录验证：

```bash
npm run check
npm test
npm run test:hardware
```

可使用 `node --test tests/circuit.test.mjs` 等命令运行相关测试文件。测试不需要网络或 npm 安装。不同版本的验证环境见 [TESTING.md](TESTING.md)。

## 常见扩展任务

### 添加课程

基础课程在 `lessons.js` 的 `CORE_LESSONS` 中增加，小车课程在 `rover-lessons.js` 的 `ROVER_LESSONS`、机械及实用场景在 `practical-lessons.js` 的 `PRACTICAL_LESSONS` 中增加唯一 `id`、标题、教学文字、`code` 和 `project`。优先复用已实现元件与 Python API。接线使用物理端点，代码使用对应的 BCM 编号。为课程添加能验证行为的联调测试，例如断开关键导线后不应继续显示成功。

### 添加元件

需要同时考虑元件定义、端子、默认参数、`Circuit` 模型、画布表现、属性面板、导入校验和必要的 Python 接口。只添加图形不能视为外设已实现。具体入口见 [ARCHITECTURE.md](ARCHITECTURE.md)。

### 扩展 Python

先明确要支持的语法或 API，再扩展解析器 / 运行器，增加对实际语义和报错行为的验证。不要把用户文本交给 `eval` 或 `new Function`，也不要把未实现的硬件调用当作成功返回。

### 扩展主板对照

主板事实放在 `board-profiles.js`，图形放在 `board-drawing.js`，当前导线和实机说明放在 `board-learning.js`。4B / Pi 5 共用同一套 `PINS` 和电气模型，不能为制造区别而改动物理针号、GPIO 电平或场景速度。新增复用说明须查该板的官方资料，不能把 4B 的全部功能标签原样当成 Pi 5 RP1 的复用表。

新增板型或字段应同步选择器、导入、草稿、撤销 / 重做、课程切换 / 重置、下载和文档。实际切换停止执行、清 GPIO 并取消待接线，保留源码与元件参数。导入遵循文件 `project.board`，旧文件缺省 4B；更改该兼容约定需明确迁移。用两板同一课程的实际源码 / 电路验证共用模型，而不是只检查选择器文字。

实机提示只说明当前可识别的直接导入和板型条件，不做自动代码改写。安装指令和 GPIO chip 选择随系统变化，需要保留来源，不能固定 `gpiochip4`，也不能把原版 RPi.GPIO 与 `rpi-lgpio` 混写成同一安装包。交付时区分模型测试、浏览器交互和未经实机验证的部分。

### 扩展小车控制与接线教学

方向按钮通过 `rover-controls.js` 生成 Python，再由原运行器配置 GPIO；不要在按钮事件中直接给 `RoverWorld.step()` 填入期望轮速。电路断线、STBY、VM 和电机极性必须继续影响结果。新增可视化参数时，同步设置校验、项目导入、草稿、撤销与说明，并保持原编辑器代码与试车代码的边界。

`rover-wiring.js` 根据当前导线网络展示连通关系，接线编辑仍交给 `app.js` 的真实端点流程。新增教学分组时验证断线、改 GPIO 和通过中间端点连接的路径，不能只按预设课程返回固定的“已连接”。SVG 中的动态文本与属性须转义，不能把导入项目内容当作标记执行。

### 扩展机械与常见场景

机械控制从 `mechanism-controls.js` 生成 Python，运行器输出 GPIO，`Circuit` 求值后 `MechanismWorld` 再读取 Servo 状态。按钮事件不能直接把目标角度写进世界，供电与信号错误必须影响驱动。物块是几何示意，不添加假夹力、假抓取成功或物体检测回调。

参数变化需要同时考虑校验、当前试动停止、源码预览、草稿、导入和撤销。右侧原源码只在显式写入时替换，撤回保留写入前文本。双轴表单拒绝重复 GPIO，但运行器不具有真实 GPIO Zero 的完整资源占用检查；不要把没有异常当作符合真实库行为。

常见场景通过实际元件输入驱动源码：按钮为瞬时按住，门磁为保持开关，HC-SR04 用教学距离，LDR 只改变阻值。只有新增并验证了对应模型与接口，才能宣称支持 ADC、lux、磁场、音频或图像。

### 修改项目格式

导出文件当前使用 `version: 1`。调整格式前检查 `snapshot()`、`validateDocument()`、历史草稿恢复和导入流程。当前版本字段只是写出的标记，导入器并非完整的版本迁移框架；不兼容变更应设计显式迁移和清晰提示。

## 第 24 课离线版

从仓库根目录运行 `npm run export:camera`。脚本 [export-camera.mjs](../scripts/export-camera.mjs) 默认写入仓库的上一级目录 `../Pi-Lab-Camera.html`。也可以用 `npm run export:camera -- ./build/Pi-Lab-Camera.html` 指定输出位置。再次导出会覆盖对应目标文件。

生成页内置主实验台的脚本、样式、镜架图、TF 与 USB 接线图，打开时选择 `glasses-photo`。更新源码后需重新生成离线 HTML，普通静态部署仍使用完整的 `dist/`。独立 UNO 双屏与投屏实验由 `npm run export:glasses` 另行打包。

## 静态部署

将 **`dist/` 内的文件**提供为网站根目录即可。入口是 `index.html`，相对模块路径允许放在子路径下。服务器应正确提供 HTML、CSS、JavaScript 的内容类型。

可选的服务方式包括自己的静态 Web 服务器或支持静态目录的托管平台。浏览器中的代码和实验状态不需要上传到服务端执行。应用运行时没有接入云同步；单纯部署网页不会同步学习草稿。

不要把 `python3 -m http.server` 当作正式互联网服务方案。本文命令绑定 `127.0.0.1`，用于本机开发预览。

### 发布缓存与资源版本

v1.1.1 针对一次实际发布问题增加资源版本：生产浏览器已加载新 `app.js`，但仍使用旧 `styles.css`，导致新元件目录和极性标注缺少相应样式。网页代码更新与样式更新必须作为同一版本交付。

`index.html` 中的样式和入口脚本使用 `styles.css?v=1.16.0`、`app.js?v=1.16.0`；模块之间的相对导入也携带同一版本，例如 `./catalog.js?v=1.16.0`。查询参数改变资源请求 URL，让新发布与旧版缓存地址分开。它不是项目 JSON 格式版本，也不会修改浏览器中的实验草稿。

后续发布涉及资源变更时，按以下顺序处理：

1. 同步 `package.json` 中的版本、HTML 中的 CSS/脚本 URL，以及各 ES module 的相对导入版本，避免遗漏依赖模块。
2. 完整发布对应版本的 `dist/` 文件，包括入口 HTML；只替换部分文件可能继续混用新旧资源。
3. 在目标站点检查实际请求的版本 URL 和加载内容，确认新的元件目录、LED 极性等样式已经进入页面。若入口 HTML 仍旧，应核查托管缓存和重新加载行为。
4. 在新生产页面复验相关交互后，另行更新 [TESTING.md](TESTING.md) 中的验收记录；本地测试或添加版本参数本身不等于生产验收通过。

v1.1.1 已在生产浏览器确认加载版本化样式，元件目录、分类筛选和 LED 极性标注恢复正常。具体结果见 [TESTING.md](TESTING.md)。

### GitHub Pages

本仓库本次只上传源码与文档，**没有自动启用 GitHub Pages，也没有添加自动发布工作流**。如后续使用 Pages，应选择能够把 `dist/` 发布为站点内容的部署方式；直接发布仓库根目录时入口位于 `/dist/`。

### 已有 Sites 网页

GitHub 仓库提交与已发布的 Sites 网页是独立的发布过程。GitHub main 更新本身不会自动更新既有网页。本项目沿用独立的静态发布流程同步同一套源码；应把对应提交的完整 `dist/` 部署到目标站点，并记录版本与实际验收结果。

## 源码分发与目录约定

帮助弹窗的源码链接指向本仓库及 GitHub 生成的 `main` 分支 ZIP。仓库不存放重复生成的源码 ZIP，以免压缩包与实际文件不同步。需要固定版本时，使用提交链接或 Git 标签。

`.gitignore` 排除了本地环境文件、编辑器缓存、可选依赖目录、生成 ZIP 和 `.openai/` 站点身份目录。环境变量、部署凭据和个人实验导出文件不属于共享源码。

## 后续扩展方向

以下内容是后续开发方向，**尚未在 v1.16.0 中实现**：

- OLED 像素 / 字符绘制协议与帧缓冲。
- BME280 初始化、原始采样值和校准补偿流程。
- 外接 ADC、SPI 和更多传感器课程。
- 更多布局操作、项目多文件支持。
- 绝对定位、SLAM、多传感器概率建图、更多误差模型与真实硬件验证；v1.16.0 已增加编码器、轮速 PI、可调漂移及观测驱动的障碍重规划。
- 完整 Python 运行时集成，以及与当前教学接口的兼容设计。

CPU / Linux 整机仿真是另一种工程目标；若后续需要，应单独定义运行环境、硬件覆盖和与本实验台的接口，不能通过修改主板图片来实现。
