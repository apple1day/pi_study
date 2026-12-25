# C / C++ 教学子集（Pi Lab 内置解释器）

Pi Lab 内置一个 C / C++ **教学解释器**（`dist/c-runner.js`），与 Python 运行器共用同一套电路模型、引脚回调和 tick 循环。代码区右上角的语言选择器可以在 Python / C / C++ 之间切换；核心 GPIO 课程（第 1–5、7、8 课与 I²C 第 6 课）以及自由实验提供三种语言的示例代码，小车、机械与应用场景课程依赖 `pi_lab` 教学接口，暂只提供 Python。

## 使用约定

- 引脚一律使用 **BCM 编号**：`digitalWrite(17, HIGH)` 中的 17 就是 GPIO17 = 物理针脚 11。
- 程序从一个 `main()` 函数开始；`return 0;` 或执行到函数末尾即程序结束。
- `wiringPiSetupGpio()` / `wiringPiSetup()` 在本模拟器中只做初始化标记，不影响引脚编号。
- 错误分两类：**编译错误**（语法、子集边界，如不支持数组）在点击运行时报告；**运行时错误**（引脚越界、除零、未定义函数）在执行到该行时报告。两类都带行号。

## 支持的语法

| 类别 | 内容 |
| --- | --- |
| 预处理 | 仅 `#include <wiringPi.h>`、`#include <wiringPiI2C.h>`、`#include <iostream>` |
| 类型 | `int` / `long` / `short` / `unsigned` / `float` / `double` / `char` / `bool`，支持 `const` |
| 语句 | 复合语句 `{ }`、`if / else`、`while`、`for(;;)`、`return`、`break`、`continue`、声明、表达式语句、空语句 |
| 表达式 | `+ - * / %`、比较 `== != < <= > >=`、逻辑 `&& || !`、赋值 `= += -= *= /=`、自增自减 `++ --`、函数调用、括号、`true / false`、十六进制 `0x76`、字符 `'A'`、字符串 `"..."` |
| 输出 | `printf("...")`；C++ 另支持 `cout << 变量 << "文字" << endl;`（配合 `using namespace std;`） |

## 内置 GPIO 函数（wiringPi 风格）

| 函数 | 说明 |
| --- | --- |
| `wiringPiSetup()` / `wiringPiSetupGpio()` | 初始化标记（编号始终为 BCM） |
| `pinMode(pin, INPUT / OUTPUT / PWM_OUTPUT)` | 配置引脚方向 |
| `digitalWrite(pin, HIGH / LOW)` | 输出高 / 低电平（HIGH=1，LOW=0） |
| `digitalRead(pin)` | 读入 0 / 1 |
| `pullUpDnControl(pin, PUD_UP / PUD_DOWN / PUD_OFF)` | 输入上拉 / 下拉 / 浮空 |
| `softPwmCreate(pin, 初始值, 范围)` | 软件 PWM 初始化（教学示例用范围 100） |
| `softPwmWrite(pin, 0–100)` | 输出占空比 0–1；舵机教学模型把 0–100 映射为 0–180° |
| `pwmWrite(pin, 0–1024)` | 硬件 PWM 风格写入，按 1024 归一化 |
| `delay(毫秒)` / `delayMicroseconds(微秒)` | 程序等待（`delay(500)` 即 0.5 秒） |
| `millis()` / `micros()` | 程序已运行时间 |
| `wiringPiI2CSetup(地址)` | 打开 I²C 设备，返回文件描述符 fd |
| `wiringPiI2CReadReg8(fd, 寄存器)` | 读 8 位寄存器（如 BME280 0x76 的 0xD0 读回 96） |

## printf 与 cout

`printf` 支持 `%d` `%i` `%u` `%f` `%g` `%c` `%s` `%%`（`%f` 默认保留两位小数）。C++ 课程示例统一用 `cout << "…" << 变量 << endl;` 输出，两种写法都可运行。`endl` 只在 `cout` 语句中有意义。

## 不支持（会给出带行号的明确报错）

- 指针（`*`）、数组（`[]`）、结构体、枚举、宏定义（`#define` 等除 `#include` 外的预处理指令）。
- `main()` 以外的函数定义；全局变量声明请写进 `main()`。
- 类型转换（如 `(int)`）、三元运算 `?:`、`switch`、`do-while`、函数指针、完整标准库。
- `scanf` 等交互输入：本实验台通过元件（按钮、开关、电位器）与程序交互，用 `digitalRead` 读取。

## 课程示例对照

第 1–5、7、8 课与 I²C 第 6 课的 C 版本使用 `wiringPi` 调用，C++ 版本在此基础上改用 `cout` 输出；接线与 Python 版本完全相同（同一 `project` 快照）。自由实验的初始 C / C++ 模板是空 `main()` 加 `pinMode` 注释提示。

## 与真实环境的差异

真实树莓派上需要安装 wiringPi / pigpio 等库并编译，本模拟器直接解释执行教学子集；`wiringPiSetup()` 在实机上使用 wPi 编号，本模拟器固定为 BCM 编号以与 Python 课程一致。软 PWM 的教学占空比模型、舵机角度映射都是简化表示，不代表真实信号时序。实物接线前请按元件手册核对引脚、电压与电流。
