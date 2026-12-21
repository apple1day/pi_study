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
6. 有限程序结束后保留最后的模拟引脚状态；点击“停止”复位 GPIO。

运行器没有终端 Shell、文件系统、网络请求、`pip` 或任意模块导入能力。使用受支持的代码并不等于验证了真实树莓派的操作系统配置或驱动。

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
| 列表 | `[1, 2, 3]`、正负索引、索引赋值、`append()`、连接 | 无切片、列表推导式及完整列表方法集 |
| 成员判断 | `in`、`not in` | 右侧为列表、字符串或 `range` |
| 分支 | `if / elif / else` | 冒号后换行并缩进，无单行分支 |
| 循环 | `while 条件:`、`for x in range(...):`；也可遍历列表或字符串 | 无循环 `else`、迭代器协议和生成器表达式 |
| 循环控制 | `break`、`continue`、`pass` | `break/continue` 只能在循环内 |
| 调用 | 位置参数、关键字参数、方法调用 | 无 `*args`、`**kwargs` 展开 |
| 导入 | `import time`、`import RPi.GPIO as GPIO`、`from gpiozero import LED, Button`、导入别名 | 模块仅限本文列出的白名单；无 `import *` |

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
| 17 | 11 | LED、NPN 基极控制 |
| 27 | 13 | 按钮、交通灯 |
| 22 | 15 | 交通灯 |
| 18 | 12 | PWM LED、舵机信号 |
| 23 | 16 | 蜂鸣器 |
| 2 | 3 | I²C1 SDA |
| 3 | 5 | I²C1 SCL |

运行器也识别 `"GPIO17"`、`"BCM17"` 和 `"BOARD11"` 这样的引脚名称。为保持课程与实机写法清晰，优先使用整数 BCM 编号。使用 `RPi.GPIO` 的 BOARD 模式时也使用整数，不依赖字符串的隐式模式转换。

GPIO0/1 虽然存在于映射中，但界面将它们标为 HAT EEPROM 用途；普通实验优先使用其他 GPIO。5V、3.3V 和 GND 针脚不能配置成普通 GPIO。

## 4. `gpiozero` 教学接口

可导入：`LED`、`PWMLED`、`Button`、`Buzzer`、`Servo`。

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

`PWMLED` 接受 `frequency` 参数，但当前模型没有按频率生成脉冲波形；只使用 `value` 驱动平均亮度。`blink()`、`pulse()`、`close()`、背景线程和自动资源管理没有实现，使用循环与 `sleep()` 完成相应课程。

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

电位器和光敏电阻由电路模型计算电阻及节点电压，没有对应的新 Python 设备类。Raspberry Pi 4 的标准 GPIO 没有内建通用 ADC，本运行器也没有 `analogRead()` 一类模拟量读取接口。把滑动端或分压中点接到 GPIO 后，`GPIO.input()` / `Button` 一类接口只能得到模型阈值判断后的数字状态，不能返回连续的电压或光照测量值。需要模拟量采样的实物方案应另接 ADC；当前模型没有实现外接 ADC 的转换协议和读取接口。

元件库中标为“仅接线”的显示屏、NeoPixel 等模块用于认识引脚和连接，未提供显示驱动、像素写入或相应总线响应。添加它们不会自动启用 `neopixel`、显示库、`spidev` 或其他 Python 包；现有导入白名单及不支持 API 的报错规则保持不变。支持的 I²C 地址识别仍以 BME280/SSD1306 等已实现模型为准，不能靠导线完整就推断一个仅接线模块会响应扫描。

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

电路模型要求舵机 VCC 有 5V、GND 共地、SIG 连接到已配置为输出的 GPIO。没有供电或缺少地线时不会按正常连接显示。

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

## 5. `RPi.GPIO` 教学接口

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

## 8. 错误与行号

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
| 电路 callback 拒绝未实现寄存器等操作 | 普通 JavaScript Error 会被包装成带当前行号的 `RuntimeError` |
| 电路短路或 GPIO 误接 5V | 由电路诊断处理；界面发现 `result.fault` 后暂停程序，与 Python 语法错误分开显示 |

错误修复后重新运行。程序运行结束或报错都不会由运行器自行清理所有外部电路状态；界面“停止/重新运行/切换课程”会调用电路复位。

## 9. 长度与规模限制

| 项目 | 实现中的限制 |
| --- | --- |
| Python 源码 | `source.length <= 64000`，按 JavaScript 字符串长度计数，不是精确 UTF-8 文件字节数 |
| 表达式嵌套 | 100 层 |
| 代码块嵌套 | 50 层 |
| 单个列表字面量 | 最多 1000 项 |
| 列表 append / 连接 | 最多 10000 项 |
| 字符串连接 / 重复 | 结果最长 100000 个 JavaScript 字符串单元 |
| 运行器每 tick | 1500 步与约 6ms 双重预算 |
| 界面日志 | 保留最近 220 条，每条显示文本最多 3000 个字符串单元 |

项目导入对代码使用 100000 字符的较宽校验；超过运行器的 64000 限制时，项目能导入，但开始执行会报错。实际教学程序建议远小于这些限制。

## 10. 迁移到实机与维护参考

将代码导出为 `.py` 只得到当前源码，不包含接线、系统设置或驱动安装。迁移时需要重新检查库版本、I²C 是否启用、器件引脚和供电，并为完整 Python 环境补上适当的生命周期管理。模型中的平均 PWM、位置映射和占位 I²C 数据不能用于证明真实时序、功耗或测量准确性。

相关仓库文件：

- [运行器实现](../dist/python.js)：语法、适配 API、错误和调度。
- [电路模型](../dist/simulator.js)：GPIO、电路求值与寄存器范围。
- [运行器测试](../tests/python.test.mjs)：时序、编号、错误及预算行为。
- [课程联调测试](../tests/lessons.test.mjs)：Python 回调与真实接线模型共同工作。
- [架构与扩展指南](ARCHITECTURE.md)：模块接口、项目格式和扩展步骤。
