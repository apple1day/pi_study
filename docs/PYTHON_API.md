# Python 教学运行器 API

本文描述仓库当前实际实现的 Python 教学子集。实现依据为 [`dist/python.js`](../dist/python.js)，元件和寄存器行为依据为 [`dist/simulator.js`](../dist/simulator.js)，界面运行方式依据为 [`dist/app.js`](../dist/app.js)。

## 1. 运行方式与适用范围

Pi Lab 在浏览器中使用 JavaScript 词法分析器、语法分析器和解释器执行受支持的 Python 写法。它没有加载 CPython、Pyodide、真实的 `gpiozero`、`RPi.GPIO` 或 `smbus2` 安装包，也没有启动 Linux。

这些库名在应用内对应明确列出的教学适配接口：代码设置 GPIO，电路模型再根据实际接线求值。改变代码中的引脚号、删除回路线或交换 LED 极性，都会改变结果。

在界面中使用时：

1. 打开相应课程，或在自由实验中搭好电路。
2. 编辑 `main.py`，点击“运行”。
3. “暂停”和“继续”保留当前变量、执行位置和仿真时间。
4. 运行中修改源码后，按钮变为“重新运行”；点击它会复位并从修改后的第一行重新执行。当前文本不同于已启动源码时，界面不显示旧程序的行号高亮。
5. “步进”推进约 0.1 秒仿真时间，然后暂停；它不是单条语句调试器。
6. 普通电路场景的有限程序结束后保留最后的模拟引脚状态供观察；小车场景在程序完成、错误或停止时由界面复位 GPIO 并清零轮速。点击“停止”会复位当前电路。

运行器没有终端 Shell、文件系统、网络请求、`pip` 或任意模块导入能力。使用受支持的代码并不等于验证了真实树莓派的操作系统配置或驱动。

### 4B / Pi 5 选择与 Python 的关系

两种主板使用相同的教学 API 和 BCM / BOARD 映射，切换不重写 `main.py`。它会停止当前程序、清除 GPIO 输出；重新运行仍按当前源码与导线求值。GPIO Zero 的真实后端、Linux 设备树和 RP1 时序不在这个运行器中执行。

因此，在 Pi 5 模式执行教学版 `import RPi.GPIO as GPIO`，不能用来证明原版 RPi.GPIO 支持真实 Pi 5。实机优先考虑 GPIO Zero + `lgpio`；保留旧 `RPi.GPIO` 写法时另行评估 `rpi-lgpio` 兼容层，避免与原库同环境混装。[后端支持表](https://gpiozero.readthedocs.io/en/stable/api_pins.html) · [兼容层安装说明](https://rpi-lgpio.readthedocs.io/en/latest/install.html)

“主板与实机”提供直接导入语句的迁移提示和说明下载，不自动改写代码，也不把 `lgpio`、`gpiozero.Device` 或 `LGPIOFactory` 加入浏览器支持的模块 / 类清单。实机可在终端用 `GPIOZERO_PIN_FACTORY=lgpio python3 main.py` 选择后端；详细步骤见 [BOARD_COMPARISON.md](BOARD_COMPARISON.md)。

## 2. Python 语法支持表

推荐每层使用 4 个空格缩进，一行写一条语句。标识符使用英文字母、数字和下划线；中文可用于字符串与注释。

| 类别 | 已实现写法 | 边界 |
| --- | --- | --- |
| 基本值 | 整数、浮点数、十六进制 `0x76`、二进制 `0b1010`、科学计数法、`True`、`False`、`None` | 数值底层使用 JavaScript Number，非 Python 任意精度整数 |
| 字符串 | 单引号、双引号；常用 `\n`、`\r`、`\t`、引号和反斜杠转义；`\xNN` | 无三引号、多行字符串、f-string、原始字符串或 bytes |
| 注释 | `# 注释` | 字符串中的 `#` 保留为文字 |
| 变量赋值 | `x = 1`、`x += 1`、`x -= 1`、`x *= 2`、`x /= 2`、`x %= 2` | 无解包赋值、链式赋值、类型注解 |
| 属性赋值 | `led.value = 0.5`、`servo.value = -1` | 只有适配器明确允许的输出设备 `value` 属性可写 |
| 算术 | `+ - * / // % **`、一元 `+ -`、括号 | 除零与非有限结果会报错 |
| 比较 | `== != < <= > >=`；支持 `0 < x < 10` | 未实现 `is` / `is not` |
| 逻辑 | `and or not`；`and/or` 短路求值 | 返回操作数的方式适合常见 Python 条件写法 |
| 位运算 | `& \| ^ ~ << >>` | 按 JavaScript 32 位整数语义；左右移位数限 0–31，不能用来验证任意精度位运算 |
| 列表 | `[1, 2, 3]`、正负索引、索引赋值、`append()`、`pop(index=-1)`、`reverse()`、连接 | 无切片、列表乘法、列表推导式及完整列表方法集；场景网格只读 |
| 成员判断 | `in`、`not in` | 右侧为列表、字符串或 `range` |
| 分支 | `if / elif / else` | 冒号后换行并缩进，无单行分支 |
| 循环 | `while 条件:`、`for x in range(...):`；也可遍历列表或字符串 | 无循环 `else`、迭代器协议和生成器表达式 |
| 循环控制 | `break`、`continue`、`pass` | `break/continue` 只能在循环内 |
| 调用 | 位置参数、关键字参数、方法调用 | 无 `*args`、`**kwargs` 展开 |
| 导入 | `import time`、`import RPi.GPIO as GPIO`、`from gpiozero import Motor, Robot`、`from math import atan2`、`from pi_lab import arena`、`from pi_lab import camera`、导入别名 | 模块仅限本文列出的白名单；无 `import *` |

带逗号的括号表达式会被当前解析器表示成列表，不构成独立、不可变的 Python tuple 类型；课程代码统一使用列表。

以下语法和功能没有实现：`def`、`class`、`lambda`、`try/except/finally`、`with`、`async/await`、`return`、`raise`、`assert`、`yield`、`global/nonlocal`、字典、集合、推导式、切片、多行续行及任意对象属性访问。遇到未实现语法时应查看错误和支持列表，不应直接把完整硬件库源码粘贴进编辑器。

### 内置函数

| 函数 | 当前实现 |
| --- | --- |
| `print(*values, sep=" ", end="\n")` | 转成文字后发送到界面日志。每次调用仍是一条日志记录；`end=""` 不会把多条调用变成真正的终端输出流 |
| `range(stop)` / `range(start, stop, step)` | 1–3 个整数位置参数，右边界不包含，步长不能为 0；迭代时逐项产生数值 |
| `str(value)` / `bool(value)` | 基本值和运行器对象的教学转换 |
| `int(value, base=10)` / `float(value)` | 使用 JavaScript 数值转换，参数边界行为不保证与 CPython 一致 |
| `len(value)` | 列表、字符串和 `range` |
| `hex(number)` | 整数转为带 `0x` 前缀的字符串 |
| `abs(number)` | 数值绝对值 |
| `round(number, ndigits=0)` | `ndigits` 限 -12 到 12；使用浮点近似和局部舍入规则 |
| `min(...)` / `max(...)` | 多个数值参数，或一个非空数值列表；无 `key` / `default` |

数值与文字处理只服务于小型课程。例如当前 `int("12x")` 可得到 `12`，`float("")` 可得到 `0`，这些不是 CPython 的严格转换行为。需要严格输入校验、精确舍入、大整数或完整 Unicode 字符串语义时，应转到真实 Python 环境验证。

### 列表修改方法

| 方法 | 当前行为 |
| --- | --- |
| `items.append(value)` | 在末尾加入一项，返回 `None`；长度上限 10000 |
| `items.pop()` | 删除并返回最后一项；空列表报 `IndexError` |
| `items.pop(index)` | 删除并返回指定项，支持负索引；越界报错 |
| `items.reverse()` | 原地反转列表，返回 `None` |

这些操作支持 A* 的开放列表与路径回溯。`arena.grid` 及其中各行不可修改；保存代价、父节点和访问标记时应另建列表。`sort`、`sorted`、`insert`、`remove` 和完整 Python 容器接口尚未提供。

## 3. 引脚编号

`gpiozero` 构造函数中的整数参数使用 **BCM GPIO 编号**。例如：

```python
from gpiozero import LED

led = LED(17)   # BCM GPIO17，对应主板物理针脚 11
led.on()
```

电路 JSON 中的 `pi:11` 表示**物理针脚 11**，不是 GPIO11。常用映射：

| BCM GPIO | 物理针脚 | 课程用途 |
| --- | --- | --- |
| 17 | 11 | LED、NPN 基极控制、小车 AIN1 |
| 27 | 13 | 按钮、交通灯、小车 STBY |
| 22 | 15 | 交通灯、小车 BIN1 |
| 18 | 12 | PWM LED、舵机信号、小车 AIN2 |
| 23 | 16 | 蜂鸣器、小车 BIN2 |
| 24 | 18 | 小车 ECHO 分压后的输入 |
| 25 | 22 | 小车超声波 TRIG |
| 2 | 3 | I²C1 SDA |
| 3 | 5 | I²C1 SCL |

运行器也识别 `"GPIO17"`、`"BCM17"` 和 `"BOARD11"` 这样的引脚名称。为保持课程与实机写法清晰，优先使用整数 BCM 编号。使用 `RPi.GPIO` 的 BOARD 模式时也使用整数，不依赖字符串的隐式模式转换。

GPIO0/1 虽然存在于映射中，但界面将它们标为 HAT EEPROM 用途；普通实验优先使用其他 GPIO。5V、3.3V 和 GND 针脚不能配置成普通 GPIO。

## 4. `gpiozero` 教学接口

可导入：`LED`、`PWMLED`、`Button`、`Buzzer`、`Servo`、`DigitalOutputDevice`、`DigitalInputDevice`、`Motor`、`Robot`、`DistanceSensor`。这些是明确实现的教学适配器，不是完整 GPIO Zero 包。

### 4.1 LED、PWMLED 和 Buzzer

```python
from gpiozero import LED, PWMLED, Buzzer

led = LED(17)
pwm_led = PWMLED(18, initial_value=0.25)
buzzer = Buzzer(23)
```

| 接口 | LED / Buzzer | PWMLED |
| --- | --- | --- |
| `on()` | 输出激活值 1 | 占空比 1 |
| `off()` | 输出激活值 0 | 占空比 0 |
| `toggle()` | 在 0 与 1 之间切换 | 当前非零则置 0，否则置 1；不是渐变动画 |
| `value` 读写 | 0 或 1，也接受布尔值 | 0–1 的有限数值 |
| `is_active` | 当前逻辑 `value` 是否非零 | 当前逻辑 `value` 是否非零 |
| `active_high` | 默认 `True`；为 `False` 时反转实际 GPIO 输出 | 同左 |
| `initial_value` | 默认 0 | 默认 0 |

`PWMLED` 接受 `frequency` 参数，但当前模型没有按频率生成脉冲波形；只使用 `value` 驱动平均亮度。本节的 LED/PWMLED/Buzzer 没有实现 `blink()`、`pulse()`、`close()`、背景线程和自动资源管理，使用循环与 `sleep()` 完成相应课程。后文新增的 DigitalOutputDevice/Motor/Robot/DistanceSensor 分别提供自己的 `close()`。

蜂鸣器在界面中显示“响/静音”的逻辑状态，不调用浏览器音频设备。LED 是否亮还取决于接线、极性和电阻，读取 `led.value == 1` 只说明程序请求了激活，不证明电路闭合。

画布中的 LED 采用固定教学方向：**左端 A＋是阳极，右端 K−是阴极**。这些标记对应端点 `led1:A` / `led1:K`，拖动元件不会交换它们。这里的左右属于网页图示约定；实物 LED 的左右取决于摆放方向，不能把图中的左右位置直接当作任意实物的引脚顺序。

**可运行示例：闪烁 LED。**使用“第一颗闪烁的 LED”课程接线：物理 11 经 330Ω 电阻连接 LED 的 A，K 接物理 6 GND。

```python
from gpiozero import LED
from time import sleep

led = LED(17)

while True:
    led.on()
    sleep(0.5)
    led.off()
    sleep(0.5)
```

**可运行示例：PWM 渐亮。**LED 回路改接 GPIO18，即物理 12；也可直接打开 PWM 课程。

```python
from gpiozero import PWMLED
from time import sleep

led = PWMLED(18)

for step in range(11):
    led.value = step / 10
    print("占空比", led.value)
    sleep(0.1)
```

#### 用已有 GPIO 接口控制 NPN 三极管

NPN 元件属于电路模型，**没有新增 Python 的 `NPN` 或 `Transistor` 类**。在三极管课程中，GPIO17 经 1kΩ 基极电阻连接 B，程序仍然只输出数字高低电平。`LED(17)` 在这里用作已实现的数字 GPIO 输出适配器；变量名 `base` 表示这个 GPIO 接到了三极管基极，并不表示 GPIO 直接给负载 LED 供电。

使用第八课三极管的预接线，以下代码可以直接运行：

```python
from gpiozero import LED
from time import sleep

base = LED(17)  # GPIO17（物理11）经1kΩ电阻连接NPN的B

while True:
    base.on()
    sleep(1)
    base.off()
    sleep(1)
```

也可以使用 `RPi.GPIO` 的 `GPIO.output(17, GPIO.HIGH)` 和 `GPIO.output(17, GPIO.LOW)` 实现同样的基极控制。亮灯结果仍取决于 B、C、E 的接线和负载回路，读取 `base.value` 只表示 GPIO 的控制值。当前三极管模型限定为低侧数字开关；基极使用中间 PWM 值会报 `NPN_PWM_UNSUPPORTED` 并关断。不要用它验证模拟放大、增益、PWM 开关速度或实际负载驱动能力。具体连接和诊断见 [模拟范围](SIMULATION_LIMITS.md)。

#### 共阴 RGB LED：分别控制三个通道

RGB 元件把 R、G、B 三个 LED 通道的阴极合并到 K。将 K 接 GND，R/G/B 各自串联一只限流电阻，再连接对应 GPIO；不要用一只公共电阻代替三个通道的限流。以下示例使用 BCM17/27/22，即物理 11/13/15：

```python
from gpiozero import PWMLED
from time import sleep

red = PWMLED(17)
green = PWMLED(27)
blue = PWMLED(22)

while True:
    red.value = 1
    green.value = 0
    blue.value = 0
    sleep(1)

    red.value = 0
    green.value = 0.5
    blue.value = 1
    sleep(1)
```

这仍是三个已实现的 `PWMLED` 对象。只需开关颜色时，也可以使用三个 `LED` 对象的 `on()`/`off()`。当前运行器没有 `RGBLED` 类，也没有自动把三个 Python 变量绑定到一颗 RGB 元件；通道是否发光取决于真实的模拟接线与电流。画面的混色与 PWM 平均亮度是教学效果，不是色度、频谱或光功率测量。

#### 电位器、光敏电阻与仅接线模块

电位器和光敏电阻由电路模型计算电阻及节点电压，没有对应的新 Python 设备类。Raspberry Pi 4B / Pi 5 的标准 GPIO 没有内建通用 ADC，本运行器也没有 `analogRead()` 一类模拟量读取接口。把滑动端或分压中点接到 GPIO 后，`GPIO.input()` / `Button` 一类接口只能得到模型阈值判断后的数字状态，不能返回连续的电压或光照测量值。需要模拟量采样的实物方案应另接 ADC；当前模型没有实现外接 ADC 的转换协议和读取接口。

元件库中标为“仅接线”的显示屏、NeoPixel 和 DHT22 / DS18B20 / BH1750 / VL53L0X 等模块用于认识引脚和连接，未提供显示驱动、像素写入、测量读数或相应总线响应。添加它们不会自动启用 `neopixel`、显示库、`spidev` 或其他 Python 包；现有导入白名单及不支持 API 的报错规则保持不变。支持的 I²C 地址识别仍以 BME280/SSD1306 等已实现模型为准，不能靠导线完整就推断一个仅接线模块会响应扫描。

CSI / USB 摄像头是接口设计元件，没有 GPIO 端子；选择摄像头不会启用 `picamera2`、`cv2`、`libcamera` 或任何视频 API。专用连接不参与 Python 输入读取，也不向小车导航提供位置。

### 4.2 Button

```python
button = Button(27, pull_up=True)
```

| 接口 / 参数 | 当前行为 |
| --- | --- |
| `pull_up=True` | 输入上拉，默认把低电平解释为按下 |
| `pull_up=False` | 输入下拉，默认把高电平解释为按下 |
| `pull_up=None` | 不启用内部拉电阻，必须同时提供 `active_state` |
| `active_state` | 指定哪种逻辑电平代表按下；建议传布尔值 |
| `is_pressed` / `is_active` | 根据当前接线求得的输入电平，返回是否按下 |
| `value` | 只读，按下为 1，释放为 0 |
| `wait_for_press(timeout=None)` | 协作等待按下；超时后继续执行 |
| `wait_for_release(timeout=None)` | 协作等待释放；超时后继续执行 |

`bounce_time`、`hold_time`、`hold_repeat` 当前可以被构造函数接收，但不参与模型。按钮是理想开关，没有消抖、长按状态机或 `when_pressed/when_released` 回调。两个等待方法完成或超时都返回 `None`；如需判断是否超时，继续读取 `is_pressed`。

**可运行示例：按钮控制 LED。**使用按钮课程接线：GPIO27（物理 13）经按钮接 GND，LED 仍接 GPIO17。

```python
from gpiozero import LED, Button
from time import sleep

led = LED(17)
button = Button(27, pull_up=True)

while True:
    if button.is_pressed:
        led.on()
    else:
        led.off()
    sleep(0.05)
```

### 4.2.1 DigitalInputDevice

通用数字输入适配器 `DigitalInputDevice`，用于 PIR、红外、霍尔的教学 OUT，也可读取已有数字接线。它读取当前 `Circuit` 求得的引脚电平，不直接读取元件的 `triggered` 属性。

```python
sensor = DigitalInputDevice(17, pull_up=False)
```

| 接口 / 参数 | 当前行为 |
| --- | --- |
| `pin` | BCM GPIO 编号；配置为输入 |
| `pull_up=False` | 默认值；内部下拉，高电平解释为有效 |
| `pull_up=True` | 内部上拉，低电平解释为有效 |
| `pull_up=None` | 不启用内部拉电阻，必须同时指定布尔 `active_state` |
| `active_state` | 只在 `pull_up=None` 时显式设为 `True` / `False`；启用内部拉电阻时由 `pull_up` 决定 |
| `.value` | 只读逻辑状态：有效为 1，无效为 0；不返回模拟电压 |
| `.is_active` | 只读布尔状态，与 `.value` 的逻辑含义相同 |
| `.wait_for_active(timeout=None)` | 协作等待有效电平；超时后继续执行 |
| `.wait_for_inactive(timeout=None)` | 协作等待无效电平；超时后继续执行 |
| `.close()` / `.closed` | 关闭时将该 GPIO 设为无上拉 / 下拉的输入；可以重复关闭；`.closed` 返回关闭状态 |

等待使用仿真时间，`timeout` 为非负秒数或 `None`；等待成功和超时都返回 `None`，如需区分，应再读 `.is_active`。关闭后读取 `.value`、`.is_active` 或调用等待方法会报错，`.closed` 和重复 `.close()` 仍可使用。

`bounce_time` 只允许省略或设为 `None`，其他值明确报不支持；没有去抖、平滑采样、`when_activated` / `when_deactivated` 回调、线程、`hold_time` 或触发范围模型。`MotionSensor`、`LineSensor` 等完整 GPIO Zero 类没有加入浏览器导入清单。

**可运行示例：PIR 感应灯。**使用“人体感应灯”模板：PIR VCC 接 5V、GND 共地、3.3V OUT 接 GPIO17；LED 经 330Ω 串联电阻接 GPIO27。

```python
from gpiozero import DigitalInputDevice, LED
from time import sleep

sensor = DigitalInputDevice(17, pull_up=False)
led = LED(27)

while True:
    led.value = sensor.value
    sleep(0.05)
```

红外 / 霍尔模型默认低电平有效，应使用 `pull_up=True`，使触发对应 `.value == 1`。更改元件的“低电平有效”后，需要同步调整代码。断电后的 OUT 为高阻，引脚读数可能由上拉 / 下拉决定；读到某个值并不证明传感器已供电。输出短接或与另一个输出冲突时，界面的电气检查会阻止继续把输入当作有效反馈。接线与模型约定见 [CUSTOM_DESIGN.md](CUSTOM_DESIGN.md)。

### 4.3 Servo

```python
servo = Servo(18, initial_value=0)
```

| 接口 | 教学映射 |
| --- | --- |
| `value = -1` 或 `min()` | 归一化输出 0，示意角度 0° |
| `value = 0` 或 `mid()` | 归一化输出 0.5，示意角度 90° |
| `value = 1` 或 `max()` | 归一化输出 1，示意角度 180° |
| `value = x` | 要求 -1 ≤ x ≤ 1，映射为 `(x + 1) / 2` |

`min_pulse_width`、`max_pulse_width` 和 `frame_width` 可以被接收，但没有用于生成 PWM 时序或校准角度。`value=None`、`detach()`、`AngularServo` 没有实现。虽然对象有通用 `is_active` 属性，它只是 `value` 的布尔结果，不适合判断舵机是否接线或供电；在中位 `value=0` 时会是 `False`。

电路模型要求舵机 VCC 供电在 4.5–5.5V、GND 与 Pi 共地、SIG 网络恰有一个已配置为输出的 GPIO，并且没有全局电气故障；课程默认使用 5V。没有供电、缺少地线、未配置输出或供电错误时不按正常驱动显示。这个范围是模型约定，实物按其规格确认。

**可运行示例：三个位置。**使用舵机课程接线：VCC 接物理 2，GND 接物理 6，SIG 接物理 12。

```python
from gpiozero import Servo
from time import sleep

servo = Servo(18)
servo.min()
sleep(1)
servo.mid()
sleep(1)
servo.max()
```

这只是位置教学映射，不模拟机械负载、堵转、供电电流和真实脉宽抖动。

第 13–16 课沿用相同 `Servo` 接口，用独立 5V 电源供电，机械场景读取电路角度。教学角度可转换为 `servo.value = angle / 90 - 1`；夹爪默认 30° 闭合、120° 打开，道闸默认 0° / 90°，云台第二轴为 `Servo(19)`。缓慢动作由 Python 插值与 `sleep` 组成，不是新增的真实速度 API。

机械试动参数生成普通可读 Python，再通过原运行器和电路执行；不会给 `Servo` 增加夹力、抓取成功或摄像头能力。正常完成有限程序会保留末次输出，点击页面停止则清除 GPIO。场景保留最后姿态并标记未驱动只是显示约定，不能推断实物断电后的姿态。操作与具体接线见 [MECHANISMS_AND_SCENARIOS.md](MECHANISMS_AND_SCENARIOS.md)。

### 4.4 DigitalOutputDevice

```python
from gpiozero import DigitalOutputDevice

standby = DigitalOutputDevice(27, active_high=True, initial_value=False)
standby.on()
```

| 接口 | 当前行为 |
| --- | --- |
| `on()` / `off()` / `toggle()` | 激活、关闭或切换数字输出 |
| `value` | 可读写的逻辑 0/1，也接受布尔值 |
| `is_active` | 当前逻辑输出是否非零，不验证外部负载 |
| `active_high` 构造参数 | 默认 `True`；为 `False` 时反转物理输出 |
| `initial_value` 构造参数 | 默认 0 |
| `close()` | 先设置逻辑关闭，再把引脚配置成无上下拉输入；可重复关闭 |
| `closed` | 只读关闭状态；关闭后不能继续控制该对象 |

小车课用它控制 TB6612 的 STBY。它也可用于其他数字使能端，但不会绕过器件供电、地线与接线模型。

### 4.5 Motor

```python
from gpiozero import Motor

left_motor = Motor(forward=17, backward=18, pwm=True)
left_motor.forward(0.4)
```

构造函数提供 `forward`、`backward`、`enable=None`、`pwm=True`。引脚必须互不相同，方向输出初始为 0；设置 `enable` 时，那个引脚初始为数字高电平。

| 接口 | 当前行为 |
| --- | --- |
| `forward(speed=1)` | 正向，速度范围 0～1 |
| `backward(speed=1)` | 反向，速度范围 0～1 |
| `value` | 读写 -1～1；负值反转，0 停止 |
| `reverse()` | 对当前速度取负；停止时仍为 0 |
| `stop()` | 两个方向输出归零；普通停止不会关闭可选 enable |
| `is_active` | 当前请求速度是否非零 |
| `close()` | 停止方向输出、关闭可选 enable、释放为无上下拉输入 |
| `closed` | 只读关闭状态 |

`pwm=False` 时只能使用 -1/0/1 的 `value`，或 0/1 的方法速度。当前不提供 `initial_value`、频率参数、`pin_factory` 或完整真实设备对象成员。

**PWM 位于 forward/backward 两个方向引脚，enable 是数字使能。**这是此 `Motor` 适配器与 GPIO Zero 官方语义的对应关系。小车课把 TB6612 的 PWMA/PWMB 固定接 3.3V，没有把它们误当作 `Motor` 的独立 PWM 调速输出。[官方 Motor 实现](https://gpiozero.readthedocs.io/en/stable/_modules/gpiozero/output_devices.html#Motor)。

`Motor.value` 表示程序请求的方向和速度，不保证实际模拟电机已连接。可见电机速度仍受 TB6612 供电、STBY、使能、输出线和电机极性影响。

### 4.6 Robot

```python
from gpiozero import Motor, Robot

robot = Robot(left=Motor(17, 18), right=Motor(22, 23))
robot.forward(0.4)
robot.value = [0.3, 0.2]
robot.stop()
```

左右参数必须是两个已打开、GPIO 互不重叠的 `Motor` 实例，不能用旧式引脚元组代替。Robot 不会自动控制独立的 STBY 引脚。

| 接口 | 左轮、右轮控制值 |
| --- | --- |
| `forward(speed=1)` | `[speed, speed]` |
| `backward(speed=1)` | `[-speed, -speed]` |
| `left(speed=1)` | `[-speed, speed]`，原地左转 |
| `right(speed=1)` | `[speed, -speed]`，原地右转 |
| `stop()` | `[0, 0]` |
| `value = [left, right]` | 独立设置两侧 -1～1 控制值 |
| `left_motor` / `right_motor` | 取得对应 Motor 实例 |
| `is_active` | 任一电机请求速度非零 |
| `close()` / `closed` | 关闭两个 Motor，并记录关闭状态 |

方法的 `speed` 范围为 0～1，仍受各侧 Motor 的 `pwm` 配置约束。当前没有 `curve_left`、`curve_right`、Robot 的 `reverse()`、`source` 或后台驾驶线程；不同轮速可直接写入 `value`。

读取 `robot.value` 得到一个两元素列表副本。应使用 `robot.value = [0.3, 0.2]` 更新输出；修改读出副本的某一项不会重新驱动电机。

### 4.7 DistanceSensor

```python
from gpiozero import DistanceSensor

sonar = DistanceSensor(echo=24, trigger=25, max_distance=2, threshold_distance=0.3)
print(sonar.distance)
```

`echo` 与 `trigger` 必须不同。构造函数把 ECHO 配成下拉输入，把 TRIG 配成初始为低的输出；读取通过电路的测距回调完成，不在解释器内生成真实超声波触发或回波时序。

| 接口 | 当前行为 |
| --- | --- |
| `distance` | 当前距离，单位米，限制在 0～max_distance |
| `value` | `distance / max_distance`，范围 0～1 |
| `in_range` | 距离小于或等于 threshold_distance 时为 True |
| `is_active` | 距离大于 threshold_distance 时为 True，勿与 in_range 混用 |
| `max_distance` | 只读；构造默认 1m，必须为正数 |
| `threshold_distance` | 只读；默认 0.3m，必须大于 0 且小于 max_distance |
| `close()` / `closed` | 释放 TRIG/ECHO 为无上下拉输入；关闭后不能读取距离 |

没有实现 `queue_len`、`partial`、平均采样队列、等待事件、`when_in_range` 等回调，相关额外参数会报错。它只适配本项目 HC-SR04 模型，不自动支持 VL53L0X 等 I²C 测距模块。

模型回调必须给出有效的非负米制距离。缺少测距模型、供电错误、TRIG/ECHO 接线错误或不安全的分压都会导致明确的 `OSError`，不会拿固定假距离继续驾驶。小车场景由场地几何提供距离；普通电路场景下 HC-SR04 使用手动教学距离参数。

第九至十一课的精确接线、独立电源与 ECHO 分压见 [ROVER_GUIDE.md](ROVER_GUIDE.md)。第 14 课道闸复用 `DistanceSensor`，独立传感器的距离来自可调 `props.distanceCm`；默认 30cm / 45cm 双阈值分别对应 `0.30` / `0.45` 米。它没有读取真实车辆或物体。

## 5. `RPi.GPIO` 教学接口

本节描述浏览器适配器，两种板型共用；原版 RPi.GPIO 不支持真实 Pi 5。`rpi-lgpio` 兼容层虽保留同名导入，但消抖、GPIO 占用等行为并不完全相同，详见 [实机迁移](BOARD_COMPARISON.md)。

```python
import RPi.GPIO as GPIO
```

### 编号、配置与数字输入输出

| API | 当前行为 |
| --- | --- |
| `GPIO.setmode(GPIO.BCM)` | 整数参数按 BCM 编号解析 |
| `GPIO.setmode(GPIO.BOARD)` | 整数参数按物理编号解析 |
| `GPIO.getmode()` | 返回当前模式常量；未设置或完整 cleanup 后为 `None` |
| `GPIO.setup(channel, GPIO.OUT, initial=0)` | 配置输出，默认初始为低 |
| `GPIO.setup(channel, GPIO.IN, pull_up_down=GPIO.PUD_UP)` | 配置输入与内部上拉；也可用 `PUD_DOWN`、`PUD_OFF` |
| `GPIO.output(channel, state)` | 将值转换为数字高/低；`0.5` 也会按非零转换成高，不能用它调占空比 |
| `GPIO.input(channel)` | 读取电路求得的逻辑 0/1；要求先 setup |
| `GPIO.cleanup()` | 释放已配置引脚并清除编号模式 |
| `GPIO.cleanup(channel)` | 释放指定引脚，保留编号模式 |
| `GPIO.setwarnings(flag)` | 接受调用，不改变电路诊断或建立真实库警告系统 |

`setup` 与 `output` 可接受通道列表；`output` 的状态也可以是等长列表。没有实现边沿事件、硬件中断、`gpio_function`、`wait_for_edge`、`add_event_detect` 等接口。

模式常量为 `BCM=11`、`BOARD=10`、`OUT=0`、`IN=1`、`HIGH=1`、`LOW=0`、`PUD_OFF=20`、`PUD_DOWN=21`、`PUD_UP=22`。代码中优先引用常量名称，不硬编码这些常量值。

**可运行示例：使用物理编号控制 LED。**仍使用第一课 LED 回路。

```python
import RPi.GPIO as GPIO
from time import sleep

GPIO.setmode(GPIO.BOARD)
GPIO.setup(11, GPIO.OUT)
GPIO.output(11, GPIO.HIGH)
sleep(1)
GPIO.output(11, GPIO.LOW)
GPIO.cleanup()
```

### PWM

```python
import RPi.GPIO as GPIO
from time import sleep

GPIO.setmode(GPIO.BCM)
GPIO.setup(18, GPIO.OUT)
pwm = GPIO.PWM(18, 100)
pwm.start(25)
sleep(1)
pwm.ChangeDutyCycle(75)
sleep(1)
pwm.stop()
GPIO.cleanup()
```

- 构造时通道必须已配置为输出，频率须为正数。
- `start(duty_cycle)` 和 `ChangeDutyCycle(duty_cycle)` 使用 **0–100**，与 `PWMLED.value` 的 **0–1** 不同。
- `ChangeDutyCycle` 要求先调用 `start`。
- `ChangeFrequency(frequency)` 验证并保存频率，但电路模型不生成频率对应的边沿。
- `stop()` 将对应输出置 0。

适配器没有实现真实库的引脚占用管理、后台 PWM 线程或所有生命周期行为。单个入门脚本优先选用一种 GPIO 接口，避免混合 `gpiozero` 与 `RPi.GPIO` 的资源管理假设。

## 6. 时间与调度

```python
import time
from time import sleep
```

| API | 当前含义 |
| --- | --- |
| `sleep(seconds)` / `time.sleep(seconds)` | 按仿真时间协作等待，秒数必须非负 |
| `time.monotonic()` | 从当前程序启动开始的仿真秒数 |
| `time.time()` | 同样返回仿真秒数，**不是 Unix 时间戳或真实日期** |

`sleep(0)` 也会让出当前执行，内部最小等待为 `0.000001` 秒。浏览器下一次 `tick` 才会继续，不能把这个数理解为微秒级调度精度。

当前调度策略：

- 每次 `tick(dtSeconds)` 先推进仿真时间；传入增量限制在 0–60 秒。
- 界面通过 `requestAnimationFrame` 调用 tick，将每帧墙钟增量上限设为 0.08 秒，再乘以速度选择值。
- 每次 tick 最多执行 **1500 个协作步骤**，并有默认 **约 6ms 墙钟预算**；达到任一预算会保留进度，交给后续帧继续。
- 时间预算使用 `performance.now()`，不可用时回退 `Date.now()`。
- 预算在解释器的协作边界检查，至少允许推进一步；它不能中断正在执行的单个原生 callback，因此不是硬实时保证。
- 暂停时不推进仿真时间；后台标签页节流也可能影响墙钟运行速度。

这能使常见的无 `sleep` 循环保持可停止，但课程仍建议在持续轮询中加入等待。仿真时间、浏览器运行时间与 Raspberry Pi CPU 的指令周期没有对应关系。

## 7. `smbus2` / `smbus` 教学接口

两个模块名都只提供这里的 `SMBus` 适配器：

```python
from smbus2 import SMBus

bus = SMBus(1)
```

当前只提供总线 1，SDA 对应 GPIO2 / 物理 3，SCL 对应 GPIO3 / 物理 5。设备需要正确供电和共地，SDA/SCL 不能接反或短接，GPIO2/3 不应被配置为普通数字输出。

| API | 当前实现 |
| --- | --- |
| `read_byte(i2c_addr)` | 检查地址是否在线，成功后返回占位值 `0`；仅用于连接探测，不是传感器测量数据 |
| `write_quick(i2c_addr)` | 检查地址是否在线，成功后返回 `None` |
| `read_byte_data(i2c_addr, register)` | 读取元件模型已实现的单字节寄存器 |
| `read_i2c_block_data(i2c_addr, register, length)` | 把请求交给元件模型；接口接受长度 1–32，不代表所有长度都有元件实现 |
| `close()` | 关闭此总线对象，后续访问报错 |

接口地址范围为 `0x03…0x77`，寄存器范围为 `0…255`。没有 `with SMBus(...)`、批量消息、写寄存器、PEC 或真实 I²C 总线时序。

### 已实现的设备行为

| 设备 | 默认地址 | 可用行为 |
| --- | --- | --- |
| BME280 | `0x76` | `0xD0` 读取 1 字节返回 `[0x60]`；`0xF3` 读取 1 字节返回 `[0]` |
| SSD1306 OLED | `0x3C` | 连接与地址探测；没有显示命令与画面缓冲区写入 |

BME280 项目结构虽然包含 `temperature`、`humidity`、`pressure` 参数，但尚未将它们转换成原始测量寄存器，也没有实现厂家校准系数和补偿流程。读取其他测量寄存器会明确失败。OLED 显示的连接文字属于界面状态，不是 Python 绘图输出。

**可运行示例：读取 BME280 芯片标识。**使用 I²C 课程的四线接法。

```python
from smbus2 import SMBus
from time import sleep

bus = SMBus(1)

while True:
    chip_id = bus.read_byte_data(0x76, 0xD0)
    print("BME280 芯片 ID:", hex(chip_id))
    sleep(1)
```

当前没有 `try/except`，因此不要直接使用网上“遍历全部地址并捕获 OSError”的扫描程序。可在界面的 I²C 设备列表查看已连通地址，或对已知地址调用探测方法。地址缺失会终止当前程序；两个在线设备地址相同会产生诊断，寄存器读取会报地址冲突。

## 8. `math` 教学接口

```python
from math import atan2, pi, sqrt

dx = 10
dy = 5
distance = sqrt(dx * dx + dy * dy)
heading = atan2(dy, dx)
```

| 名称 | 当前实现 |
| --- | --- |
| `pi`、`tau`、`e` | 只读数值常量 |
| `sin(x)`、`cos(x)`、`tan(x)` | 弧度制三角函数 |
| `atan2(y, x)` | 根据 y、x 分量求角度；注意参数顺序 |
| `sqrt(x)` | 非负实数平方根 |
| `hypot(x, y)` | 两个分量的长度；当前仅接受两个参数 |
| `floor(x)`、`ceil(x)` | 向下、向上取整 |
| `radians(x)`、`degrees(x)` | 角度与弧度转换 |

参数及结果必须是有限数值；负数平方根等定义域错误不会伪装成有效输出。完整 `math` 模块、复数、NumPy 和其他数值库没有被加载。A* 路径跟踪使用这些受限函数完成距离与方向计算。

## 9. `pi_lab` 场地与眼镜相机接口

```python
from pi_lab import arena, show_path, status

grid = arena.grid
print(arena.x, arena.y, arena.heading)
status("正在读取已知地图")
show_path([[arena.row, arena.col]])
```

上述 `arena` 接口用于第9–11课，提供小车场景的**已知地图与理想位姿**，不代表传感器自动建图或定位。没有加载有效小车场景时，读取场地属性或调用显示方法会报错。`pi_lab` 不是可直接安装到真实 Pi 的导航库。

### 动态只读状态

| 属性 | 含义 |
| --- | --- |
| `grid` | 二维 0/1 列表；0 可通行，1 障碍 |
| `rows`、`cols` | 地图行数、列数 |
| `goal_row`、`goal_col` | 目标格子索引，从 0 开始 |
| `x`、`y` | 当前位置，单位 cm；x 向右，y 向下 |
| `heading` | 弧度；0 朝东，正方向在画面中为顺时针 |
| `row`、`col` | 当前所在格子索引 |
| `cell_size` | 每格边长，单位 cm |

每次读取 `arena.x` 等属性都会向场地取得当前状态。`saved_x = arena.x` 只是保存那一刻的数值，并不会自动更新变量；持续控制应在循环中重新读取。

每次读取 `arena.grid` 会得到隔离的只读副本，网格本身和内部各行都受保护。对它进行下标赋值、`append`、`pop`、`reverse` 会报错；`g_score`、`parent`、`closed` 等算法状态应另建列表。`arena.x = ...` 一类赋值也不允许，程序不能通过修改位置属性让小车瞬移。

### 路径与状态显示

| 调用 | 当前行为 |
| --- | --- |
| `show_path(path)` / `arena.show_path(path)` | 显示 Python 提供的 `[[row, col], ...]` 路径副本 |
| `status(text)` / `arena.status(text)` | 更新场地的学习状态文字 |

`show_path` 接受最多 10000 个位置，每个位置必须是两个有效整数且在网格内；空列表可以清空路径。它不计算最短路、不保证路径经过的格子可通行，也不产生任何电机输出。`status` 需要字符串，运行器接受最多 1000 个字符，当前场景显示会截取前 180 个字符。

真正的 A* 在 [rover-lessons.js](../dist/rover-lessons.js) 的 Python 源码里使用列表执行。搜索完成后，代码通过 `Robot` 控制 GPIO；场景根据连接后的电机输出更新位置。路径显示、传感器读取和电机控制是分别实现的接口。

编辑障碍或目标会先停止当前程序，随后重新运行时再次取得地图与起点。第11课没有实现行驶中的动态建图、定位估计或地图更新后自动重规划。第 25 课使用下面独立的传感器接口；两者都没有实现 SLAM。

### 第 25 课：`pi_lab.navigation` 传感器接口

```python
from pi_lab import navigation
frame = navigation.read()
# [仿真时间秒, 左累计有效计数, 右累计有效计数, 顺时针角速度 rad/s]
```

新课禁止使用 `arena` 真值接口；`navigation.x`、`navigation.y`、`navigation.heading` 等属性也不可用。初始条件与运行中的反馈明确分开：

| 属性 / 调用 | 契约 |
| --- | --- |
| `grid` | 初始已知地图的可修改副本；改动不会改变环境，新障碍不会自动同步进来 |
| `rows`、`cols`、`goal_row`、`goal_col` | 静态地图尺寸与目标，索引从0开始 |
| `start_x`、`start_y`、`start_heading` | 人工给定的初始摆放位置（cm）与朝向（rad），不是实时位置 |
| `cell_size`、`wheel_base`、`sensor_offset`、`cm_per_tick`、`max_speed` | 格长、轮距、前向测距原点偏移、每计数距离、标定满速；长度单位cm，速度cm/s |
| `use_imu` | 本次任务是否启用可选陀螺仪；配置后重新运行生效 |
| `read()` | 返回新的四元素传感器帧；验证接线与输入模式，IMU未启用时角速度为0 |
| `pose(x,y,heading,left_speed,right_speed)` | 仅将 Python 计算的估算位姿与测量轮速交给显示层，不改变真实模拟位置 |
| `path([[row,col],...])` | 显示本地规划路线；不会驾驶小车 |
| `status(text)` | 显示阶段或停车原因 |

编码器按输出车轮每圈360个有效 x4 计数建模，真实硬件的 `RotaryEncoder.steps` 计数倍率需另行标定。传感器帧的时间戳用于计算控制周期；重复/过期帧、异常计数和接线错误都不能当作新鲜有效读数。Python 从计数增量计算里程计、从角速度积分相对航向，再通过现有 `Motor/Robot` 输出。默认控制回路、误差注入和硬件迁移见 [ENCODER_NAVIGATION.md](ENCODER_NAVIGATION.md)。

### 车载虚拟相机

```python
from pi_lab import camera

cx = camera.line_center()          # 黑线在画面中的水平位置：0 最左、1 最右；看不到线时为 None
color = camera.average_color(0.0, 0.0, 1.0, 1.0)   # 区域平均 [r, g, b]，每通道 0–255 整数
blob = camera.blob_center(255, 0, 0, 60)           # 红色色块质心 [x, y]，0–1；找不到为 None
text = camera.qr_text()            # 画面内二维码文本；没有可见二维码时为 None
bright = camera.luminance()        # 画面整体亮度，0 全黑、1 全白
```

| 成员 | 含义 |
| --- | --- |
| `width`、`height` | 虚拟画面分辨率，当前为 96 × 72 |
| `luminance()` | 全画面平均亮度，0–1 |
| `average_color(x1, y1, x2, y2)` | 归一化区域（0–1）内的平均颜色，返回 `[r, g, b]` 0–255 整数；要求 `x1 < x2` 且 `y1 < y2` |
| `line_center()` | 画面下方区域里深色黑线的水平位置，0–1；找不到返回 `None` |
| `blob_center(r, g, b, tolerance)` | 与给定颜色（0–255）在容差内的像素质心 `[x, y]`，0–1；像素过少返回 `None` |
| `qr_text()` | 完全进入画面的第一个二维码标记的文本，否则 `None` |

`pi_lab.camera` 是第 12 课视觉巡线场景专用的教学接口：小车前方的地面、轨道黑线、障碍格与二维码标记按理想几何投影渲染成画面，再给出上述简化读数。它不启动摄像头、不做真实光学成像或解码，也不能在真实树莓派上导入。没有加载小车场景或场景不含相机模型时，任何读取都会报错；二维码只有在场景配置了标记（`rover.qr`）时才有意义。实机对应物是摄像头采集加图像处理（如 OpenCV 的 `cv2.inRange` 与质心计算），左右轮速的修正逻辑可以原样迁移。

### 第 24 课的单键眼镜相机

用 `import pi_lab` 后调用 `pi_lab.glasses`。本课通过 `machine.Pin` 读取 D1 / GPIO2 上拉输入，通过 D3 / GPIO4 控制前向红灯。使用 [Sense 预设](XIAO_CAMERA.md) 时，快门按下读到 0，松开读到 1。短按和长按的判断由课程程序完成。

| 调用 | 返回值与行为 |
| --- | --- |
| `pi_lab.glasses.take_photo()` | 模拟写入一张照片，返回 JPG 文件名字符串。录像中不能另拍 |
| `pi_lab.glasses.start_recording()` | 开始静音录像，返回初始时长 0。录制中不能重复启动 |
| `pi_lab.glasses.stop_recording()` | 再次检查写入条件，正常结束时返回时长，单位秒，四舍五入到 0.1 秒 |
| `pi_lab.glasses.photo_count()` | 当前模拟照片计数 |
| `pi_lab.glasses.recording()` | 是否正在录像，返回布尔值 |
| `pi_lab.glasses.storage_free_mb()` | 模拟存储剩余 MB 数，向下取整 |
| `pi_lab.glasses.battery_level()` | 模拟电量百分比，四舍五入取整 |

拍照或开录前须点亮前向红灯，保证相机就绪，且只有一个已挂载的拍摄目标。正常停录时先调用 `stop_recording()`，再关闭红灯。关闭指示灯后才尝试停录会触发检查错误。模拟文件名和时长供教学使用，不会生成媒体文件。USB 台架需使用[独立的 ESP-IDF 工程](../examples/xiao_usb_camera/)。

## 10. 错误与行号

错误对象导出为 `PythonError`，包含：

```javascript
{
  name: 'SyntaxError',      // 或运行时错误类别
  message: '具体原因',
  line: 3,                 // 从 1 开始，包含原始空行与注释
  lineNumber: 3
}
```

| 情况 | 处理路径 |
| --- | --- |
| 缩进、括号、缺少冒号、未支持语法 | `start(source)` 抛出 `PythonError`，并保存到 `lastError` / `error` |
| 未定义名称、不支持模块或属性、非法值、除零 | `tick()` 捕获错误，保存错误、写一次日志、触发 `onStop('error')` |
| I²C 地址缺失或总线对象已关闭 | 运行器产生 `OSError` |
| 超声波测距回调缺失、接线不符或返回无效距离 | 运行器产生带当前行号的 `OSError` |
| 修改 arena 只读网格、访问未实现的属性或关闭后的电机 | 运行器给出对应的类型、属性或运行时错误 |
| 电路 callback 拒绝未实现寄存器等操作 | 普通 JavaScript Error 会被包装成带当前行号的 `RuntimeError` |
| 电路短路或 GPIO 误接 5V | 由电路诊断处理；界面发现 `result.fault` 后暂停程序，与 Python 语法错误分开显示 |

错误修复后重新运行。运行器通过 `onStop(reason)` 通知宿主，单独嵌入解释器时应由宿主处理外部状态。当前界面在小车场景的完成、错误和停止回调中会复位电路并把左右轮速设为 0；普通电路场景的有限程序完成后可以保留末状态供观察。界面的“停止/重新运行/切换课程”会调用电路复位，重新运行小车还会恢复配置的起始位置。

## 11. 长度与规模限制

| 项目 | 实现中的限制 |
| --- | --- |
| Python 源码 | `source.length <= 64000`，按 JavaScript 字符串长度计数，不是精确 UTF-8 文件字节数 |
| 表达式嵌套 | 100 层 |
| 代码块嵌套 | 50 层 |
| 单个列表字面量 | 最多 1000 项 |
| 列表 append / 连接 | 最多 10000 项 |
| arena 网格适配接口 | 最多 10000 格；实际界面项目格式另有限制 |
| show_path | 最多 10000 个二维格子位置 |
| status | 运行器最多 1000 字符；当前场景保存前 180 字符 |
| 字符串连接 / 重复 | 结果最长 100000 个 JavaScript 字符串单元 |
| 运行器每 tick | 1500 步与约 6ms 双重预算 |
| 界面日志 | 保留最近 220 条，每条显示文本最多 3000 个字符串单元 |

项目导入对代码使用 100000 字符的较宽校验；超过运行器的 64000 限制时，项目能导入，但开始执行会报错。实际教学程序建议远小于这些限制。

## 12. 迁移到实机与维护参考

将代码导出为 `.py` 只得到当前源码，不包含接线、系统设置或驱动安装。迁移时需要重新检查库版本、I²C 是否启用、器件引脚和供电，并为完整 Python 环境补上适当的生命周期管理。模型中的平均 PWM、位置映射和占位 I²C 数据不能用于证明真实时序、功耗或测量准确性。

可在“主板与实机”按当前 4B / Pi 5 生成接线与操作说明。Pi 5 应检查支持 RP1 的后端以及当前系统实际的 GPIO chip 枚举，不固定假设 `gpiochip4`。UART 需区分 Pi 5 独立调试口与 40 针排针；硬件 PWM 通道复用与 `PWMLED` / `Motor` / `Servo` 的高层调用不是同一层配置。详见 [BOARD_COMPARISON.md](BOARD_COMPARISON.md)。

小车代码中的 `Motor`、`Robot`、`DistanceSensor` 名称参考 GPIO Zero，但这里只提供前文列出的子集。`pi_lab` 的地图与位姿需要在实机上替换为实际地图和定位来源；不能直接将模拟真值接口视为编码器或 SLAM。真实 CPython 的避障参考与供电说明见 [ROVER_GUIDE.md](ROVER_GUIDE.md) 和 [rover_avoidance.py](../examples/rover_avoidance.py)，该参考使用 `try/finally`，不属于浏览器支持语法。

相关仓库文件：

- [运行器实现](../dist/python.js)：语法、适配 API、错误和调度。
- [电路模型](../dist/simulator.js)：GPIO、电路求值与寄存器范围。
- [运行器测试](../tests/python.test.mjs)：时序、编号、错误及预算行为。
- [课程联调测试](../tests/lessons.test.mjs)：Python 回调与真实接线模型共同工作。
- [小车课程源码](../dist/rover-lessons.js)：差速、避障和 A* 的完整可编辑 Python。
- [小车场景模型](../dist/rover-world.js)：地图、运动与理想状态来源。
- [架构与扩展指南](ARCHITECTURE.md)：模块接口、项目格式和扩展步骤。
