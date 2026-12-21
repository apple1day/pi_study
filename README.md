# Pi Lab · 树莓派 4B 元件实验台

一个面向 **Raspberry Pi 4 Model B（4GB）** 的中文 GPIO 学习模拟器。在浏览器里连接元器件、编辑 Python 教学程序，观察引脚电平、LED、电阻、按钮、舵机与 I²C 外设的响应。

**定位：40 针 GPIO 行为模型 + 简化电路模型 + Python 教学子集。** 本项目不启动 Raspberry Pi OS / Linux，不仿真 BCM2711 指令集或 4GB 内存，也不提供完整 CPython。4GB 是目标主板的配置说明。

仓库：[apple1day/pi_study](https://github.com/apple1day/pi_study)。界面、课程与模拟实现为本项目编写；本项目不是 Wokwi 或 Raspberry Pi 官方产品。

## 快速运行

需要 Git、Python 3 和支持 JavaScript / ES modules 的现代浏览器。不需要先安装 npm 依赖，也不需要树莓派实物。

```bash
git clone https://github.com/apple1day/pi_study.git
cd pi_study
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

打开 **[http://localhost:8000](http://localhost:8000)**，选择第一节课并点击“运行”。在启动服务的终端按 `Ctrl+C` 可停止服务。

Windows 可使用：

```powershell
py -3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

也可以在 GitHub 页面选择 **Code → Download ZIP**，解压后在项目根目录执行对应命令。不要直接双击 `dist/index.html`：应用需要通过 HTTP 加载 ES modules。

详细操作与常见问题见 **[how_to_use.md](how_to_use.md)**。

## 已实现的能力

| 能力 | 当前实现 |
| --- | --- |
| 认识主板 | 树莓派 4B 示意图、40 针物理编号 / BCM 编号、复用功能查询 |
| 元件库 | 33 张卡片、23 种类型、5 个分类，提供型号 / 名称搜索、缩略图、点击添加与拖入画布 |
| 接线实验 | 点击引脚开始拉线，再点另一引脚完成；移动 / 删除元件，参数修改、撤销与重做 |
| 程序运行 | 编辑当前 Python 源码，运行、暂停、继续、停止、0.1 秒仿真步进、速度调整 |
| 电路响应 | 连通关系、LED 极性与串联电阻、数字输入输出、PWM 平均效果、RGB 共阴极、二极管、可调电阻与保持开关 |
| 外设入门 | 按钮、蜂鸣器状态、舵机位置、NPN 低侧开关、BME280 芯片 ID、OLED 地址识别 |
| 排错观察 | 当前执行行、程序输出、针脚状态、接线表与部分电气冲突诊断 |
| 实验保存 | 每课浏览器草稿、项目 JSON 导入导出、Python 文件下载、手动学习进度 |

LED 左右端子常驻显示“＋ 阳极 A”和“− 阴极 K”；NPN 三极管显示 E 发射极、B 基极、C 集电极，点选后可查看引脚职责和开关状态。引脚位置是教学图示，实物按具体型号核对。

程序与接线共同决定模拟结果。例如，删除 LED 回到 GND 的导线会让灯熄灭；把代码改为控制其他 GPIO，原接线不会继续按旧课程播放动画。

### 元件卡片与能力标签

33 张卡片包含不同 LED 颜色、电阻值等预设，底层共有 23 种类型；选择更多卡片不等于增加同样数量的独立驱动模型。目录用三个标签说明当前支持范围：

| 标签 | 卡片数 | 当前含义 |
| --- | ---: | --- |
| 功能模拟 `simulation` | 21 | 有明确的简化电路或逻辑响应，例如 LED/RGB、电阻、开关、电位器、LDR、二极管和 NPN |
| 接线与识别 `identification` | 2 | BME280 的有限身份读取、SSD1306 的地址识别；不包含完整测量或显示驱动 |
| 接线学习 `wiring` | 10 | 显示屏、点阵、NeoPixel 等的端点与供电示意；没有设备驱动、图像/颜色控制或总线地址响应 |

仅接线模块显示“供电已连接”，只代表教学供电检查通过。它不代表数据线、驱动或设备功能已经工作。完整条目与边界见 [COMPONENT_LIBRARY.md](docs/COMPONENT_LIBRARY.md)。

## 八个入门实验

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

每课接线、操作、观察与修改练习见 **[docs/LESSONS.md](docs/LESSONS.md)**。预计时长是体验建议，“学会”由学习者手动标记。

## 文档导航

| 文档 | 适合什么时候看 |
| --- | --- |
| [how_to_use.md](how_to_use.md) | 第一次安装运行、界面操作、保存、常见问题 |
| [docs/COMPONENT_LIBRARY.md](docs/COMPONENT_LIBRARY.md) | 查看 33 张卡片、23 种类型、分类、引脚与实际支持级别 |
| [docs/LESSONS.md](docs/LESSONS.md) | 按顺序学习八个实验、核对接线 |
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
    catalog.js
    extra-components.js
    part-icons.js
    simulator.js
    python.js
    lessons.js
  docs/
  tests/
    circuit.test.mjs
    python.test.mjs
    lessons.test.mjs
    catalog.test.mjs
```

`dist/` 目前直接存放可编辑的网页源码，同时是静态部署目录；没有额外的编译或打包步骤。

## 测试

自动化测试使用 Node.js 内置测试运行器，无 npm 第三方依赖。本次验证环境为 Node.js 24.24.0、Python 3.12.16。

```bash
npm run check
npm test
```

也可以直接执行：

```bash
node --test tests/*.test.mjs
```

本轮完整自动化验证 **81 项全部通过，0 失败**：36 项电路模型、25 项 Python 运行器、14 项课程联调、6 项元件目录集成。覆盖 NPN、新增元件、实际 Python 驱动与仅接线模块不产生假响应等行为。修改后的统计以当前测试输出为准。

本轮浏览器实测还验证了 NPN 导通与观察面板、电位器卡片拖到指定位置只添加一次、点脚生成两根导线后 W 显示 1.65V、Esc 取消、LCD 分类搜索及“驱动未实现”提示、元件移动与撤销。Node 自动化测试与这些浏览器交互验收分别记录；具体操作和结果见 [TESTING.md](docs/TESTING.md)。

## 使用前了解的边界

- `gpiozero`、`RPi.GPIO`、`smbus2` 在本应用中是已实现的教学接口，不表示浏览器加载了真实 Python 库。不能运行任意 Python 包或 `pip`。
- 蜂鸣器仅显示状态；OLED 仅支持接线 / 地址识别；BME280 课程用于芯片识别，未实现完整测量和补偿。
- RGB 为共阴极，三个通道各需独立限流电阻，可用三个 `LED` / `PWMLED` 控制；当前没有 `RGBLED` Python 类。电位器与 LDR 计算电阻和电压，Pi GPIO 仍只作数字判断，没有内建或外接 ADC 模型。
- 标为“接线学习”的屏幕、点阵和 NeoPixel 不显示程序图像、不解码协议，也不响应总线扫描。
- NPN 目前限定 E 接公共地的低侧数字开关；未实现 PNP、线性放大、高频响应或通用三极管器件模型。
- 不模拟 USB、摄像头、HDMI、完整 SPI / UART、操作系统与硬件驱动。
- 电流、亮度、舵机位置和 PWM 均为教学估算，不作为实物的功率、温升、电源能力或实时性能验证。
- 有限程序完成后保留最后 GPIO 状态供观察；点击“停止”复位。真实 Python 进程退出时，库的清理行为可能不同。
- 草稿保存在当前浏览器的当前站点，不会自动跨设备同步。导出 JSON 适合备份完整实验；下载 `.py` 只包含代码。

实物接线前请核对模块说明：Pi GPIO 为 3.3V 逻辑，不直接接入 5V；LED 需要串联限流电阻；舵机 / 电机等负载需要合适的电源与驱动。具体说明见 [HARDWARE.md](docs/HARDWARE.md)。

## 官方参考

资料核查日期：2026-12-21。官方硬件能力与本项目已实现的教学能力需要区分。

- [Raspberry Pi 4 Model B 官方规格](https://www.raspberrypi.com/products/raspberry-pi-4-model-b/)
- [Raspberry Pi GPIO 与硬件文档](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio)
- [GPIO Zero 基础示例](https://gpiozero.readthedocs.io/en/stable/recipes.html)
- [GPIO Zero SPI 与 ADC](https://gpiozero.readthedocs.io/en/stable/api_spi.html)
- [Bosch BME280 数据手册](https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme280-ds002.pdf)
- [Wokwi 支持硬件列表](https://docs.wokwi.com/getting-started/supported-hardware)
