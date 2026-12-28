import { PRACTICAL_LESSONS } from './practical-lessons.js?v=1.13.1';
// Pi Lab's original lessons. Pin endpoints always use physical header numbers.
// gpiozero constructor arguments use BCM numbers, as on a real Raspberry Pi.

const SIGNAL = '#55c9ff';
const GROUND = '#8392a7';
const POWER = '#ff7b81';
const DATA = '#ca9bff';

const component = (id, type, x, y, props = {}) => ({ id, type, x, y, props });
const wire = (id, from, to, color = SIGNAL) => ({ id, from, to, color });

function ledProject(physical = 11) {
  return {
    components: [
      component('r1', 'resistor', 650, 240, { ohms: 330 }),
      component('led1', 'led', 850, 240, { color: '#ff6478', vf: 1.9 }),
    ],
    wires: [
      wire('w1', `pi:${physical}`, 'r1:A'),
      wire('w2', 'r1:B', 'led1:A', '#ff9a70'),
      wire('w3', 'led1:K', 'pi:6', GROUND),
    ],
  };
}

const buttonProject = ledProject();
buttonProject.components.push(component('button1', 'button', 750, 420, { pressed: false }));
buttonProject.wires.push(
  wire('w4', 'pi:13', 'button1:A', DATA),
  wire('w5', 'button1:B', 'pi:9', GROUND),
);

const trafficProject = { components: [], wires: [] };
[
  { id: 'red', pin: 11, y: 140, color: '#ff6478', vf: 1.9 },
  { id: 'yellow', pin: 13, y: 280, color: '#ffd166', vf: 2.0 },
  { id: 'green', pin: 15, y: 420, color: '#6ee7b7', vf: 2.1 },
].forEach(({ id, pin, y, color, vf }) => {
  trafficProject.components.push(
    component(`r_${id}`, 'resistor', 650, y, { ohms: 330 }),
    component(id, 'led', 850, y, { color, vf }),
  );
  trafficProject.wires.push(
    wire(`${id}_1`, `pi:${pin}`, `r_${id}:A`, color),
    wire(`${id}_2`, `r_${id}:B`, `${id}:A`, color),
    wire(`${id}_3`, `${id}:K`, 'pi:6', GROUND),
  );
});

import { ROVER_LESSONS } from './rover-lessons.js?v=1.13.1';

const CORE_LESSONS = [
  {
    id: 'blink',
    title: '第一颗闪烁的 LED',
    subtitle: '让一行 Python 变成一次亮灯',
    level: '入门',
    minutes: 5,
    concept: 'GPIO 输出 · BCM 编号 · 限流电阻',
    goals: [
      '找到物理针脚 11，对应代码中的 GPIO17。',
      '认清图中 LED 左脚 A（＋阳极）和右脚 K（−阴极）。',
      '修改等待时间，观察闪烁节奏如何变化。',
    ],
    steps: [
      '先检查接线：GPIO17（物理 11）经 330Ω 电阻连接 LED 左脚 A（＋阳极），右脚 K（−阴极）回到 GND（物理 6）。',
      '点击运行，观察 LED 每隔半秒切换一次状态。',
      '将两个 sleep(0.5) 改成 sleep(1)，重新运行，比较节奏。',
      '暂停后删除 LED 到 GND 的连线，再运行，观察断路后的变化；完成后可重新载入示例。',
    ],
    explanation: 'LED(17) 使用 BCM 编号，表示 GPIO17，而不是第 17 根针脚。图中 LED 左脚 A 为阳极（＋），右脚 K 为阴极（−）；这是本实验台固定绘制方向，实物仍按器件标记确认。on() 将输出设为高电平，off() 设为低电平。电阻与 LED 串联，用来限制电流；只有完整回路且极性正确时，LED 才能亮。',
    realWorld: '真实树莓派的 GPIO 使用 3.3V 逻辑。接线前先断电，确认 LED 极性并保留合适的串联限流电阻。本例 330Ω 适合演示低电流指示灯；具体元件仍应查额定参数。',
    code: `from gpiozero import LED
from time import sleep

# GPIO17 = 物理针脚 11
led = LED(17)
print("GPIO17 闪烁实验开始")

while True:
    led.on()
    sleep(0.5)
    led.off()
    sleep(0.5)
`,
    languages: ['python', 'c', 'cpp'],
    cCode: `#include <wiringPi.h>

// wiringPiSetupGpio() 使用 BCM 编号：GPIO17 = 物理针脚 11
int main(void) {
    wiringPiSetupGpio();
    pinMode(17, OUTPUT);
    printf("GPIO17 闪烁实验开始\\n");
    while (1) {
        digitalWrite(17, HIGH);
        delay(500);
        digitalWrite(17, LOW);
        delay(500);
    }
    return 0;
}`,
    cppCode: `#include <iostream>
#include <wiringPi.h>

// wiringPiSetupGpio() 使用 BCM 编号：GPIO17 = 物理针脚 11
using namespace std;

int main() {
    wiringPiSetupGpio();
    pinMode(17, OUTPUT);
    printf("GPIO17 闪烁实验开始\\n");
    while (1) {
        digitalWrite(17, HIGH);
        delay(500);
        digitalWrite(17, LOW);
        delay(500);
    }
    return 0;
}`
,
    project: ledProject(),
  },
  {
    id: 'button',
    title: '按钮控制 LED',
    subtitle: '把外部动作读进程序',
    level: '入门',
    minutes: 8,
    concept: '数字输入 · 上拉电阻 · 条件判断',
    goals: [
      '学会“读输入”：让程序感知按钮，而不是只会控制输出。',
      '理解按钮接法：一端接 GPIO27、一端接 GND，按下时引脚从高电平变低电平。',
      '理解上拉电阻：没按下时让输入保持确定的高电平，而不是悬空乱跳。',
      '用 if / else 根据输入做决定——这是所有交互程序的起点。',
    ],
    steps: [
      '按钮一端连接 GPIO27（物理 13），另一端连接 GND（物理 9）；LED 沿用上一课。',
      '运行程序后，单击或按住电路图中的按钮（或左下属性面板的「按住按钮」）；单击相当于短按一下。',
      '观察按下时 LED 亮、松开时灭，并注意 GPIO27 的电平变化。',
      '交换 if 与 else 中的 on/off，再运行，观察灯变为“按下熄灭”。',
    ],
    explanation: '这一课的学习目标是「数字输入」：上一课的 LED 是程序对外“说”，按钮则是程序向内“听”。button = Button(27, pull_up=True) 把 GPIO27 配置为带上拉的输入：没按时，内部上拉电阻让引脚保持高电平，is_pressed 为假；按下时按钮把 A、B 接通，引脚经导线直接接地，电平变低，is_pressed 为真。while 循环每 0.02 秒读取一次按钮，再用 if / else 决定 LED 亮灭——键盘、开关、传感器都从同一种“读输入再判断”的模式开始。',
    realWorld: '这里把按钮当作理想开关；真实机械按键会抖动，实物程序可使用 gpiozero 的消抖设置。四脚轻触按钮常有同侧脚内部相通，接线要先确认其实际结构。',
    code: `from gpiozero import LED, Button
from time import sleep

led = LED(17)
button = Button(27, pull_up=True)
print("按下按钮，让 LED 点亮")

while True:
    if button.is_pressed:
        led.on()
    else:
        led.off()
    sleep(0.02)
`,
    languages: ['python', 'c', 'cpp'],
    cCode: `#include <wiringPi.h>

int main(void) {
    wiringPiSetupGpio();
    pinMode(17, OUTPUT);
    pinMode(27, INPUT);
    pullUpDnControl(27, PUD_UP);      // 内部上拉：松开时读到高电平
    printf("按下按钮，让 LED 点亮\\n");
    while (1) {
        if (digitalRead(27) == LOW) { // 按下接地，读到低电平
            digitalWrite(17, HIGH);
        } else {
            digitalWrite(17, LOW);
        }
    }
    return 0;
}`,
    cppCode: `#include <iostream>
#include <wiringPi.h>

using namespace std;

int main() {
    wiringPiSetupGpio();
    pinMode(17, OUTPUT);
    pinMode(27, INPUT);
    pullUpDnControl(27, PUD_UP);      // 内部上拉：松开时读到高电平
    printf("按下按钮，让 LED 点亮\\n");
    while (1) {
        if (digitalRead(27) == LOW) { // 按下接地，读到低电平
            digitalWrite(17, HIGH);
        } else {
            digitalWrite(17, LOW);
        }
    }
    return 0;
}`
,
    project: buttonProject,
  },
  {
    id: 'pwm',
    title: 'PWM 呼吸灯',
    subtitle: '从开关控制走向亮度控制',
    level: '进阶',
    minutes: 8,
    concept: 'PWM 占空比 · 循环 · 数值映射',
    goals: [
      '使用 PWMLED 的 0～1 数值控制亮度。',
      '理解占空比是高电平所占的时间比例。',
      '修改步长和等待时间，设计自己的渐变节奏。',
    ],
    steps: [
      '本课 LED 改接 GPIO18（物理 12），仍串联 330Ω 电阻。',
      '运行后观察灯逐渐变亮、变暗。',
      '把 sleep(0.1) 改为 sleep(0.2)，比较呼吸速度。',
      '把渐变循环替换为 led.value = 0.25 并保持等待，观察固定亮度。',
    ],
    explanation: 'PWM 在高、低电平之间快速切换；占空比越高，LED 的平均亮度通常越高。此实验台显示占空比对应的平均效果，波形和平均电压只是教学表示，不意味着 GPIO 产生了平滑的模拟电压。',
    realWorld: 'Pi 4 的 GPIO 是数字接口。PWM 可用于 LED 亮度和某些驱动器控制；读取电位器等模拟电压需要外接 ADC，例如通过 SPI 连接的 MCP3008。',
    code: `from gpiozero import PWMLED
from time import sleep

# GPIO18 = 物理针脚 12
led = PWMLED(18)
print("PWM 呼吸灯开始")

while True:
    for step in range(11):
        led.value = step / 10
        sleep(0.1)
    for step in range(11):
        led.value = 1 - step / 10
        sleep(0.1)
`,
    languages: ['python', 'c', 'cpp'],
    cCode: `#include <wiringPi.h>

// GPIO18 = 物理针脚 12；softPwm 输出 0–100 的占空比
int main(void) {
    wiringPiSetupGpio();
    softPwmCreate(18, 0, 100);
    printf("PWM 呼吸灯开始\\n");
    while (1) {
        for (int step = 0; step <= 10; step++) {
            softPwmWrite(18, step * 10);
            delay(100);
        }
        for (int step = 10; step >= 0; step--) {
            softPwmWrite(18, step * 10);
            delay(100);
        }
    }
    return 0;
}`,
    cppCode: `#include <iostream>
#include <wiringPi.h>

// GPIO18 = 物理针脚 12；softPwm 输出 0–100 的占空比
using namespace std;

int main() {
    wiringPiSetupGpio();
    softPwmCreate(18, 0, 100);
    printf("PWM 呼吸灯开始\\n");
    while (1) {
        for (int step = 0; step <= 10; step++) {
            softPwmWrite(18, step * 10);
            delay(100);
        }
        for (int step = 10; step >= 0; step--) {
            softPwmWrite(18, step * 10);
            delay(100);
        }
    }
    return 0;
}`
,
    project: ledProject(12),
  },
  {
    id: 'traffic',
    title: '三色交通灯',
    subtitle: '协调多个输出与时间顺序',
    level: '进阶',
    minutes: 10,
    concept: '多路输出 · 状态顺序 · 时序设计',
    goals: [
      '区分三个 GPIO 与三条独立的 LED 支路。',
      '让红、绿、黄灯按照明确的顺序运行。',
      '通过程序顺序避免不期望的同时点亮。',
    ],
    steps: [
      '红灯接 GPIO17（物理 11），黄灯接 GPIO27（物理 13），绿灯接 GPIO22（物理 15）。',
      '检查每颗 LED 都有各自的 330Ω 电阻，阴极接公共地。',
      '运行程序，对照控制台中的阶段提示观察灯色。',
      '把绿灯持续时间改成 5 秒，再试着添加一段黄灯闪烁。',
    ],
    explanation: '每条 LED 支路由独立 GPIO 控制，但它们共用地作为电压参考。程序先关闭上一盏灯，再打开下一盏灯。这个基础结构可以继续发展成包含行人按钮和等待时间的状态机。',
    realWorld: '该示例用于学习低电压指示灯和控制时序，不是道路信号控制系统。真实多路负载需要按每路和总负载核对电流，较大灯具应由驱动电路供电。',
    code: `from gpiozero import LED
from time import sleep

red = LED(17)
yellow = LED(27)
green = LED(22)

while True:
    print("红灯：等待")
    red.on()
    sleep(3)
    red.off()

    print("绿灯：通行")
    green.on()
    sleep(3)
    green.off()

    print("黄灯：准备停止")
    yellow.on()
    sleep(1)
    yellow.off()
`,
    languages: ['python', 'c', 'cpp'],
    cCode: `#include <wiringPi.h>

int main(void) {
    wiringPiSetupGpio();
    pinMode(17, OUTPUT);  // 红灯 GPIO17（物理 11）
    pinMode(27, OUTPUT);  // 黄灯 GPIO27（物理 13）
    pinMode(22, OUTPUT);  // 绿灯 GPIO22（物理 15）
    while (1) {
        printf("红灯：等待\\n");
        digitalWrite(17, HIGH);
        delay(3000);
        digitalWrite(17, LOW);

        printf("绿灯：通行\\n");
        digitalWrite(22, HIGH);
        delay(3000);
        digitalWrite(22, LOW);

        printf("黄灯：准备停止\\n");
        digitalWrite(27, HIGH);
        delay(1000);
        digitalWrite(27, LOW);
    }
    return 0;
}`,
    cppCode: `#include <iostream>
#include <wiringPi.h>

using namespace std;

int main() {
    wiringPiSetupGpio();
    pinMode(17, OUTPUT);  // 红灯 GPIO17（物理 11）
    pinMode(27, OUTPUT);  // 黄灯 GPIO27（物理 13）
    pinMode(22, OUTPUT);  // 绿灯 GPIO22（物理 15）
    while (1) {
        printf("红灯：等待\\n");
        digitalWrite(17, HIGH);
        delay(3000);
        digitalWrite(17, LOW);

        printf("绿灯：通行\\n");
        digitalWrite(22, HIGH);
        delay(3000);
        digitalWrite(22, LOW);

        printf("黄灯：准备停止\\n");
        digitalWrite(27, HIGH);
        delay(1000);
        digitalWrite(27, LOW);
    }
    return 0;
}`
,
    project: trafficProject,
  },
  {
    id: 'servo',
    title: '舵机的位置控制',
    subtitle: '用控制信号指定一个位置',
    level: '进阶',
    minutes: 10,
    concept: '信号与供电 · 脉冲控制 · 共地',
    goals: [
      '分清舵机的 VCC、GND、SIG 三条连接。',
      '调用 min、mid、max 观察不同目标位置。',
      '理解 GPIO 提供控制信号，电机从电源取电。',
    ],
    steps: [
      '模拟接线为 SIG 到 GPIO18（物理 12）、VCC 到 5V（物理 2）、GND 到物理 6。',
      '运行程序，观察舵机在最小、中间和最大位置之间切换。',
      '把 servo.mid() 改成 servo.value = 0.5，观察新的位置。',
      '删除信号线或地线，再运行，对照连接状态查找原因。',
    ],
    explanation: 'Servo.value 的范围是 -1～1，分别代表最小位置到最大位置。本模型把这个范围显示为 0～180° 的示意角度。真实舵机的位置由控制脉冲宽度决定，具体角度范围需要按舵机规格校准。',
    realWorld: '这里简化了电源和舵机负载。做实物时优先使用容量合适的独立舵机电源，并把电源地与树莓派 GND 连接；不要用 GPIO 引脚给电机供电。本模型不能验证堵转电流、启动压降或供电稳定性。',
    code: `from gpiozero import Servo
from time import sleep

servo = Servo(18)

while True:
    print("最小位置")
    servo.min()
    sleep(1)
    print("中间位置")
    servo.mid()
    sleep(1)
    print("最大位置")
    servo.max()
    sleep(1)
`,
    languages: ['python', 'c', 'cpp'],
    cCode: `#include <wiringPi.h>

// 教学模型把 softPwm 的 0–100 映射为舵机 0–180°
int main(void) {
    wiringPiSetupGpio();
    softPwmCreate(18, 0, 100);   // SIG 接 GPIO18（物理 12）
    while (1) {
        printf("最小位置\\n");
        softPwmWrite(18, 0);
        delay(1000);
        printf("中间位置\\n");
        softPwmWrite(18, 50);
        delay(1000);
        printf("最大位置\\n");
        softPwmWrite(18, 100);
        delay(1000);
    }
    return 0;
}`,
    cppCode: `#include <iostream>
#include <wiringPi.h>

// 教学模型把 softPwm 的 0–100 映射为舵机 0–180°
using namespace std;

int main() {
    wiringPiSetupGpio();
    softPwmCreate(18, 0, 100);   // SIG 接 GPIO18（物理 12）
    while (1) {
        printf("最小位置\\n");
        softPwmWrite(18, 0);
        delay(1000);
        printf("中间位置\\n");
        softPwmWrite(18, 50);
        delay(1000);
        printf("最大位置\\n");
        softPwmWrite(18, 100);
        delay(1000);
    }
    return 0;
}`
,
    project: {
      components: [component('servo1', 'servo', 750, 260, {})],
      wires: [
        wire('w1', 'pi:12', 'servo1:SIG', SIGNAL),
        wire('w2', 'pi:2', 'servo1:VCC', POWER),
        wire('w3', 'pi:6', 'servo1:GND', GROUND),
      ],
    },
  },
  {
    id: 'i2c',
    title: 'I²C 识别传感器',
    subtitle: '给芯片发出第一次读取请求',
    level: '进阶',
    minutes: 12,
    concept: 'I²C 总线 · 设备地址 · 寄存器',
    goals: [
      '连接 SDA、SCL、3.3V 和 GND 四条线。',
      '区分 I²C 设备地址 0x76 与寄存器地址 0xD0。',
      '读取 BME280 的芯片标识 0x60，即十进制 96。',
    ],
    steps: [
      '把 VCC 接物理 1 的 3.3V，GND 接物理 6；SDA 接物理 3，SCL 接物理 5。',
      '运行程序，观察控制台持续打印芯片 ID 96。',
      '点选 SDA 或 SCL 的连线并删除，重新运行，观察通信失败。',
      '恢复接线后，把程序里的设备地址改成 0x77，再运行并理解“地址不匹配”。',
    ],
    explanation: 'SMBus(1) 选择用户常用的 I²C 总线。0x76 是本例中 BME280 的总线地址；0xD0 是芯片内部保存身份信息的位置，读取结果为 0x60。真实 BME280 的温湿度读数还需要初始化和校准补偿，本课只验证设备识别。',
    realWorld: '真实 Pi 4 需要在系统配置中启用 I²C，并安装相应 Python 库。模块地址可能是 0x76 或 0x77，取决于地址脚配置。确认模块电平兼容 3.3V；传感器界面中的环境值是模拟输入，不是所在房间的测量结果。',
    code: `from smbus2 import SMBus
from time import sleep

bus = SMBus(1)
print("检查地址 0x76 的 BME280")

while True:
    chip_id = bus.read_byte_data(0x76, 0xD0)
    print("芯片 ID（十进制）：", chip_id)
    sleep(1)
`,
    languages: ['python', 'c', 'cpp'],
    cCode: `#include <wiringPiI2C.h>

int main(void) {
    int fd = wiringPiI2CSetup(0x76);   // BME280 的总线地址
    printf("检查地址 0x76 的 BME280\\n");
    while (1) {
        int chip_id = wiringPiI2CReadReg8(fd, 0xD0);
        printf("芯片 ID（十进制）：%d\\n", chip_id);
        delay(1000);
    }
    return 0;
}`,
    cppCode: `#include <iostream>
#include <wiringPiI2C.h>

using namespace std;

int main() {
    int fd = wiringPiI2CSetup(0x76);   // BME280 的总线地址
    printf("检查地址 0x76 的 BME280\\n");
    while (1) {
        int chip_id = wiringPiI2CReadReg8(fd, 0xD0);
        cout << "芯片 ID（十进制）：%d\\n" << chip_id) << endl;
        delay(1000);
    }
    return 0;
}`
,
    project: {
      components: [component('bme1', 'bme280', 760, 250, { temperature: 24, humidity: 48, pressure: 1013.25, address: 0x76 })],
      wires: [
        wire('w1', 'pi:1', 'bme1:VCC', POWER),
        wire('w2', 'pi:6', 'bme1:GND', GROUND),
        wire('w3', 'pi:3', 'bme1:SDA', DATA),
        wire('w4', 'pi:5', 'bme1:SCL', SIGNAL),
      ],
    },
  },
  {
    id: 'buzzer',
    title: '蜂鸣器提示节奏',
    subtitle: '让程序输出一个有节奏的提示',
    level: '入门',
    minutes: 6,
    concept: '数字输出 · 时间间隔 · 执行器',
    goals: [
      '识别蜂鸣器的 P（正）和 N（负）端。',
      '用 on/off 设计短提示与长间隔。',
      '理解有源蜂鸣器与音符合成的区别。',
    ],
    steps: [
      '蜂鸣器 P 连接 GPIO23（物理 16），N 接 GND（物理 14）。',
      '运行程序，观察蜂鸣器的工作状态与控制台提示。',
      '修改两处等待时间，设计你自己的提醒节奏。',
      '加入连续两次短提示，再保留一次较长的静默间隔。',
    ],
    explanation: '此课程把蜂鸣器作为可开关的有源提示器来学习。Buzzer.on() 打开输出，off() 关闭输出，sleep 决定提示和静默的时长；播放指定音高的音乐属于另一种波形控制任务。',
    realWorld: '真实蜂鸣器可能是有源、无源或带驱动的模块。先确认类型、工作电压和电流；需要较大电流时使用晶体管或合适的驱动模块。本模型的工作指示不能用于判断实际负载是否可直接接 GPIO。',
    code: `from gpiozero import Buzzer
from time import sleep

buzzer = Buzzer(23)

while True:
    print("短提示")
    buzzer.on()
    sleep(0.15)
    buzzer.off()
    sleep(1)
`,
    languages: ['python', 'c', 'cpp'],
    cCode: `#include <wiringPi.h>

int main(void) {
    wiringPiSetupGpio();
    pinMode(23, OUTPUT);   // GPIO23 = 物理针脚 16
    while (1) {
        printf("短提示\\n");
        digitalWrite(23, HIGH);
        delay(150);
        digitalWrite(23, LOW);
        delay(1000);
    }
    return 0;
}`,
    cppCode: `#include <iostream>
#include <wiringPi.h>

using namespace std;

int main() {
    wiringPiSetupGpio();
    pinMode(23, OUTPUT);   // GPIO23 = 物理针脚 16
    while (1) {
        printf("短提示\\n");
        digitalWrite(23, HIGH);
        delay(150);
        digitalWrite(23, LOW);
        delay(1000);
    }
    return 0;
}`
,
    project: {
      components: [component('buzzer1', 'buzzer', 750, 260, {})],
      wires: [
        wire('w1', 'pi:16', 'buzzer1:P', SIGNAL),
        wire('w2', 'buzzer1:N', 'pi:14', GROUND),
      ],
    },
  },
  {
    id: 'transistor',
    title: 'NPN 三极管开关',
    subtitle: '分清 E、B、C，让 GPIO 控制负载回路',
    level: '进阶',
    minutes: 12,
    concept: '基极驱动 · 低侧开关 · 两条电流路径',
    goals: [
      '认识 E 发射极、B 基极、C 集电极各自的作用。',
      '区分 GPIO 基极驱动路径和 LED 负载路径。',
      '观察 GPIO 高低电平如何通过三极管控制 LED。',
    ],
    steps: [
      '检查控制路径：GPIO17（物理 11）经 rb 的 1kΩ 电阻接 B，E 接物理 6 的 GND。',
      '检查负载路径：物理 1 的 3.3V 经 r1 的 330Ω 电阻接 LED 左脚 A（＋阳极）；右脚 K（−阴极）接 C。',
      '运行程序，观察 GPIO17 高电平时三极管导通、LED 亮；低电平时截止、LED 灭，每段持续 1 秒。',
      '删除 rb 到 B 的控制线，观察 GPIO17 仍可变高，但 LED 不再点亮；恢复连线后重新运行。',
    ],
    explanation: 'B 是控制端，C 接负载的低电位一侧，E 在本课接地。基极经限流电阻得到驱动后，模型允许负载电流从 C 流向 E；撤去驱动时负载回路断开。代码中的 LED(17) 在这里仅作为 GPIO 数字输出接口，变量 base_drive 控制三极管基极，并不表示基极是一颗 LED。E/B/C 是三种功能端子，不是三个正负极。',
    realWorld: '本模型从左到右绘制 E、B、C，仅用于教学布局；实际三极管的引脚顺序取决于具体型号、封装和观察方向，应查对应厂商数据手册。基极电阻和 LED 限流电阻都要保留。当前为低侧开关模型，不验证放大区增益、功耗、温升或真实开关速度；驱动其他负载需要另行核对器件和保护电路。',
    code: `from gpiozero import LED
from time import sleep

# 借用 LED 的数字输出接口，GPIO17 经 1kΩ 电阻驱动 B
# GPIO17 = 物理针脚 11；负载从 3.3V 电源取电
base_drive = LED(17)

while True:
    base_drive.on()
    print("GPIO17 = HIGH")
    sleep(1)
    base_drive.off()
    print("GPIO17 = LOW")
    sleep(1)
`,
    languages: ['python', 'c', 'cpp'],
    cCode: `#include <wiringPi.h>

// GPIO17 经 1kΩ 电阻驱动三极管 B 极；负载从 3.3V 电源取电
int main(void) {
    wiringPiSetupGpio();
    pinMode(17, OUTPUT);
    while (1) {
        digitalWrite(17, HIGH);
        printf("GPIO17 = HIGH\\n");
        delay(1000);
        digitalWrite(17, LOW);
        printf("GPIO17 = LOW\\n");
        delay(1000);
    }
    return 0;
}`,
    cppCode: `#include <iostream>
#include <wiringPi.h>

// GPIO17 经 1kΩ 电阻驱动三极管 B 极；负载从 3.3V 电源取电
using namespace std;

int main() {
    wiringPiSetupGpio();
    pinMode(17, OUTPUT);
    while (1) {
        digitalWrite(17, HIGH);
        printf("GPIO17 = HIGH\\n");
        delay(1000);
        digitalWrite(17, LOW);
        printf("GPIO17 = LOW\\n");
        delay(1000);
    }
    return 0;
}`
,
    project: {
      components: [
        component('r1', 'resistor', 650, 150, { ohms: 330 }),
        component('led1', 'led', 850, 150, { color: '#ff6478', vf: 1.9 }),
        component('q1', 'npn', 840, 330, {}),
        component('rb', 'resistor', 760, 520, { ohms: 1000 }),
      ],
      wires: [
        wire('w1', 'pi:11', 'rb:A', SIGNAL),
        wire('w2', 'rb:B', 'q1:B', DATA),
        wire('w3', 'q1:E', 'pi:6', GROUND),
        wire('w4', 'pi:1', 'r1:A', POWER),
        wire('w5', 'r1:B', 'led1:A', '#ff9a70'),
        wire('w6', 'led1:K', 'q1:C', '#e8b268'),
      ],
    },
  },
];

// Board-first lessons: start from the board's own built-in LED, no external parts.
const ARDUINO_BLINK_CPP = `// 板载 LED：Uno 是 D13，ESP32 是 GPIO2，Blue Pill 是 PC13（低电平点亮）
void setup() {
    pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
    digitalWrite(LED_BUILTIN, HIGH);
    delay(500);
    digitalWrite(LED_BUILTIN, LOW);
    delay(500);
}
`;
const STM32_BLINK_CPP = `// Blue Pill 的板载 LED 接在 PC13 上，低电平点亮
void setup() {
    pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
    digitalWrite(LED_BUILTIN, LOW);   // 低电平 → 点亮
    delay(500);
    digitalWrite(LED_BUILTIN, HIGH);  // 高电平 → 熄灭
    delay(500);
}
`;
const ESP32_BLINK_PY = `from machine import Pin
from time import sleep

# ESP32 DevKit 的板载 LED 接在 GPIO2
led = Pin(2, Pin.OUT)
print("GPIO2 板载 LED 闪烁实验开始")

while True:
    led.on()
    sleep(0.5)
    led.off()
    sleep(0.5)
`;
const PICO_BLINK_PY = `from machine import Pin
from time import sleep

# Raspberry Pi Pico 的板载 LED 接在 GP25
led = Pin(25, Pin.OUT)
print("GP25 板载 LED 闪烁实验开始")

while True:
    led.on()
    sleep(0.5)
    led.off()
    sleep(0.5)
`;
const BOARD_LESSONS = [
  {
    id: 'uno-blink',
    board: 'uno',
    title: 'Arduino UNO · 板载 LED',
    subtitle: '用 D13 点亮第一盏灯，认识 Uno 排针',
    level: '入门',
    minutes: 6,
    concept: '新板入门 · 板载 LED · D 编号',
    goals: [
      '认识 Arduino UNO 的排针：数字 D0–D13 与模拟 A0–A5。',
      '找到板载 LED，它直接连在 D13 上，不需要外部接线。',
      '运行 setup() + loop() 程序，观察闪烁节奏。',
    ],
    steps: [
      '在顶部「主板版本」选择 Arduino UNO，本课会自动载入。',
      '点击运行，观察板载 LED 每隔半秒切换一次状态。',
      '把两个 delay(500) 改成 delay(100)，重新运行，比较节奏。',
      '打开「40 针引脚图」查看 D13 的位置，再点击主板上的板载 LED 认识它。',
    ],
    explanation: 'Uno 使用 Arduino 风格程序：setup() 在开始时运行一次，loop() 反复运行。LED_BUILTIN 指向当前主板的板载 LED（Uno 上是 D13）。板载 LED 已经焊在板上，不需要元件和导线就能完成本课；主板上方绿色的小圆点就是它。',
    realWorld: '真实 Uno 通过 USB 供电，板载 LED 由 D13 驱动。给 Arduino 编程通常使用 Arduino IDE：写入代码、编译后上传到主板。教学平台只解释 GPIO 思路，不生成真实固件。',
    code: '# 本课使用 C++（Arduino 风格）\n',
    languages: ['cpp'],
    cCode: ARDUINO_BLINK_CPP,
    cppCode: ARDUINO_BLINK_CPP,
    project: { components: [], wires: [] },
  },
  {
    id: 'esp32-blink',
    board: 'esp32',
    title: 'ESP32 · 板载 LED',
    subtitle: '用 GPIO2 点亮板载灯，初识 MicroPython',
    level: '入门',
    minutes: 6,
    concept: '新板入门 · 板载 LED · GPIO 编号',
    goals: [
      '认识 ESP32 DevKit 的排针与 GPIO 编号。',
      '找到板载 LED，它直接连在 GPIO2 上。',
      '用 MicroPython 的 machine.Pin 控制 LED。',
    ],
    steps: [
      '在顶部「主板版本」选择 ESP32，本课会自动载入。',
      '点击运行，观察板载 LED 闪烁。',
      '把两个 sleep(0.5) 改成 sleep(0.1)，重新运行，比较节奏。',
      '在代码区右上角切换到 C++，用 Arduino 风格重写同样的闪烁。',
    ],
    explanation: 'ESP32 常用 MicroPython（machine 模块）或 Arduino C++ 编程，代码使用 GPIO 编号。GPIO2 上已经接好板载 LED，不需要外部接线。machine.Pin(2, Pin.OUT) 把 GPIO2 设为输出，on() 输出高电平、off() 输出低电平。',
    realWorld: '真实 ESP32 DevKit 通过 micro-USB 供电和烧录。MicroPython 需要先烧录固件，Arduino 程序在 Arduino IDE 中编译上传。教学平台不模拟 Wi-Fi / 蓝牙，也不生成固件。',
    code: ESP32_BLINK_PY,
    languages: ['python', 'cpp'],
    cCode: ARDUINO_BLINK_CPP,
    cppCode: ARDUINO_BLINK_CPP,
    project: { components: [], wires: [] },
  },
  {
    id: 'stm32-blink',
    board: 'stm32f103c8',
    title: 'STM32 Blue Pill · 板载 LED',
    subtitle: 'PC13 低电平点亮，认识 Blue Pill',
    level: '入门',
    minutes: 6,
    concept: '新板入门 · 板载 LED · 低电平有效',
    goals: [
      '认识 STM32F103C8T6 Blue Pill 的排针。',
      '找到板载 LED：接在 PC13 上，低电平点亮。',
      '理解「低电平有效」与普通 LED 的差别。',
    ],
    steps: [
      '在顶部「主板版本」选择 STM32 Blue Pill，本课会自动载入。',
      '点击运行，观察板载 LED 每隔半秒切换一次。',
      '把 digitalWrite(LED_BUILTIN, LOW) 改成 HIGH，观察灯是亮还是灭。',
      '打开「40 针引脚图」查看 PC13 的位置与编号说明。',
    ],
    explanation: 'Blue Pill 的板载 LED 接在 PC13 上，这一路是低电平点亮：输出 LOW 时亮，输出 HIGH 时灭。LED_BUILTIN 自动指向 PC13。本课使用 Arduino 核心的引脚编号（PA0=0 … PC13=32），代码里直接写 LED_BUILTIN 即可，也可以写数字 32。',
    realWorld: '真实 Blue Pill 通常用 STM32CubeIDE、PlatformIO 或 Arduino 核心编程，经 SWD 或串口下载。教学平台只解释 GPIO 思路，不模拟调试接口与固件烧录。',
    code: '# 本课使用 C++（Arduino 风格）\n',
    languages: ['cpp'],
    cCode: STM32_BLINK_CPP,
    cppCode: STM32_BLINK_CPP,
    project: { components: [], wires: [] },
  },
  {
    id: 'pico-blink',
    board: 'pico',
    title: 'Raspberry Pi Pico · 板载 LED',
    subtitle: '用 GP25 点亮板载灯，初识 MicroPython',
    level: '入门',
    minutes: 6,
    concept: '新板入门 · 板载 LED · GP 编号',
    goals: [
      '认识 Raspberry Pi Pico 的排针与 GP 编号。',
      '找到板载 LED，它直接连在 GP25 上。',
      '用 MicroPython 的 machine.Pin 控制 LED。',
    ],
    steps: [
      '在顶部「主板版本」选择 Raspberry Pi Pico，本课会自动载入。',
      '点击运行，观察板载 LED 闪烁。',
      '把两个 sleep(0.5) 改成 sleep(0.1)，重新运行，比较节奏。',
      '打开「40 针引脚图」对比 Pico 与树莓派 4B 的排针差异。',
    ],
    explanation: 'Pico 是微控制器开发板，通常用 MicroPython 编程，代码使用 GP 编号。板载 LED 接在 GP25 上，不需要外部接线。machine.Pin(25, Pin.OUT) 把 GP25 设为输出；它与树莓派 4B 的 40 针排针同为 2×20，但引脚功能完全不同，切换主板时要重新核对。',
    realWorld: '真实 Pico 按住 BOOTSEL 插入 USB 进入 UF2 下载模式，烧录 MicroPython 固件后用 Thonny 等工具写代码。教学平台不模拟文件系统与固件烧录。',
    code: PICO_BLINK_PY,
    languages: ['python'],
    cCode: ARDUINO_BLINK_CPP,
    cppCode: ARDUINO_BLINK_CPP,
    project: { components: [], wires: [] },
  },
];

function glassesProject(storage = 'sd') {
  // ESP32 眼镜相机接线：锂电池给摄像头独立供电 3.7V，存储用开发板 3V3；
  // storage='sd' 用 TF 卡（CLK/CMD/D0），'usb' 用 U 盘（D+/D−），两者互为可替换方案。
  // 拍摄键接 GPIO0（低电平按下），状态指示灯接 GPIO5。
  const storeId = storage === 'usb' ? 'usb1' : 'sd1';
  const storeType = storage === 'usb' ? 'usb_drive' : 'sd_card';
  const storeWires = storage === 'usb'
    ? [wire('g8', 'usb1:DP', 'pi:24', SIGNAL), wire('g9', 'usb1:DN', 'pi:25', SIGNAL)]
    : [wire('g8', 'sd1:CLK', 'pi:24', SIGNAL), wire('g9', 'sd1:CMD', 'pi:30', SIGNAL), wire('g10', 'sd1:D0', 'pi:25', SIGNAL)];
  return {
    components: [
      component('cam1', 'cam_module', 640, 120),
      component(storeId, storeType, 640, 360),
      component('lipo1', 'lipo_battery', 360, 120, { level: 100 }),
      component('button1', 'button', 330, 380),
      component('r1', 'resistor', 300, 560, { ohms: 330 }),
      component('led1', 'led', 470, 560, { color: '#ff6478', vf: 1.9 }),
    ],
    wires: [
      wire('g1', 'lipo1:P', 'cam1:VCC', POWER),
      wire('g2', 'lipo1:N', 'pi:16', GROUND),
      wire('g3', 'cam1:GND', 'pi:16', GROUND),
      wire('g4', 'cam1:SDA', 'pi:26', DATA),
      wire('g5', 'cam1:SCL', 'pi:29', DATA),
      wire('g6', `${storeId}:VCC`, 'pi:1', POWER),
      wire('g7', `${storeId}:GND`, 'pi:16', GROUND),
      ...storeWires,
      wire('g11', 'pi:18', 'button1:A', DATA),
      wire('g12', 'button1:B', 'pi:16', GROUND),
      wire('g13', 'pi:23', 'r1:A', SIGNAL),
      wire('g14', 'r1:B', 'led1:A', SIGNAL),
      wire('g15', 'led1:K', 'pi:16', GROUND),
    ],
  };
}

const GLASSES_PHOTO_PY = `from machine import Pin
import time
import pi_lab

# ESP32 眼镜相机：GPIO0 接拍摄键（低电平按下），GPIO5 接状态指示灯
button = Pin(0, Pin.IN, Pin.PULL_UP)
led = Pin(5, Pin.OUT)
last = 1
print('眼镜相机已就绪：单击按键拍照')

while True:
    now = button.value()
    if last == 1 and now == 0:      # 检测到按下瞬间（下降沿）
        name = pi_lab.glasses.take_photo()
        print('已保存照片', name, '· TF 卡剩余', pi_lab.glasses.storage_free_mb(), 'MB')
        led.on()                    # 指示灯闪一下 = 正在拍照
        time.sleep(0.15)
        led.off()
    last = now
    time.sleep(0.02)`;

const GLASSES_VIDEO_PY = `from machine import Pin
import time
import pi_lab

# 眼镜相机状态机：长按 2 秒开始录像，录像中单击停止
button = Pin(0, Pin.IN, Pin.PULL_UP)   # 拍摄键（低电平按下）
led = Pin(5, Pin.OUT)                  # 指示灯：常亮 = 录像中
recording = False
armed = True                           # 录像中松开后，允许下一次单击停止
pressed_at = 0
print('长按 2 秒开始录像；录像中单击停止')

while True:
    if button.value() == 0:            # 按键被按住
        if pressed_at == 0:
            pressed_at = time.time()
        if recording:
            if armed and time.time() - pressed_at >= 0.3:   # 单击确认
                seconds = pi_lab.glasses.stop_recording()
                recording = False
                led.off()
                print('已保存录像', seconds, '秒 · 电池', pi_lab.glasses.battery_level(), '%')
        else:
            if time.time() - pressed_at >= 2:               # 长按 2 秒
                pi_lab.glasses.start_recording()
                recording = True
                armed = False
                led.on()
                print('开始录像（指示灯常亮，默认不录音）')
    else:                              # 按键松开
        pressed_at = 0
        if recording:
            armed = True
    time.sleep(0.05)`;

export const GLASSES_LESSONS = [
  {
    id: 'glasses-photo',
    board: 'esp32',
    title: '眼镜相机 · 单击拍照',
    subtitle: '按下拍摄键，第一张照片存进 TF 卡',
    level: '入门',
    minutes: 8,
    concept: '可穿戴 · 按键检测 · 相机模组 · 存储',
    goals: [
      '按「第一视角拍照眼镜」方案搭出相机电路：电池、摄像头、TF 卡、按键、指示灯。',
      '检测按键下降沿，完成一次单击拍照。',
      '理解指示灯闪烁 = 正在拍照，照片保存到 TF 卡。',
    ],
    steps: [
      '本课自动载入 ESP32 与整套眼镜相机接线，先看右上角「元件库」认识三个新模组。',
      '点击运行，用鼠标按住画布上的 button1 再松开，观察取景窗闪光与照片计数。',
      '按住不松超过 2 秒，看看长按会不会重复拍照。',
      '把 time.sleep(0.02) 改大，观察轮询间隔对按键响应的影响；还可以删除 TF 卡，从元件库换成「USB U 盘存储」重新接线。',
    ],
    explanation: '代码用轮询检测按键下降沿：上一次读数是 1（松开），这一次是 0（按下），就是一次有效的单击。拍摄动作由 pi_lab.glasses.take_photo() 完成——教学接口要求摄像头模组（OV5640）与存储介质都接线就绪，成功后照片写进 TF 卡（本课）或 USB U 盘（第 25 课），指示灯闪一下表示「正在拍照」。',
    realWorld: '真实方案使用 XIAO ESP32-S3 Sense（约 21×17.8mm，集成摄像头、TF 卡槽、Type-C 与充电管理），配合 300–500mAh 电池装在镜腿里。模拟器只演示按键、指示灯与拍摄状态机，不替代真实摄像头的成像、功耗与散热测试。',
    code: GLASSES_PHOTO_PY,
    languages: ['python'],
    project: glassesProject('sd'),
  },
  {
    id: 'glasses-video',
    board: 'esp32',
    title: '眼镜相机 · 长按录像',
    subtitle: '长按 2 秒开录，指示灯常亮，单击停止',
    level: '进阶',
    minutes: 10,
    concept: '状态机 · 长按识别 · 录像状态',
    goals: [
      '实现「长按 2 秒开始录像、录像中单击停止」的拍摄状态机。',
      '区分短按（忽略）与长按（开始录像）两种按键动作。',
      '理解指示灯常亮 = 录像中，录像默认不录音。',
    ],
    steps: [
      '点击运行，按住 button1 约 3 秒再松开，观察开始录像与指示灯常亮。',
      '录像中再单击一次 button1，观察停止录像与保存时长。',
      '把阈值 2（长按秒数）改成 1，重新运行对比手感。',
      '录像时看摄像头取景窗上的 REC 标记，并留意 U 盘剩余容量与电池电量。',
    ],
    explanation: '这是典型的按键状态机：待机→按住计时→满 2 秒进入录像状态（指示灯常亮）→松开后武装「停止」分支→再次单击停止并保存。armed 标志防止「开始录像时按键还没松开」被误判成停止。本课把第 24 课的 TF 卡换成了 Type-C / USB 接口的 U 盘：供电相同，数据线换成 D+ / D−，程序完全不用改——存储介质可替换。录像时长由 pi_lab.glasses.stop_recording() 返回，教学模型按约 0.45MB/秒占用存储空间并消耗电池。',
    realWorld: '真实固件中长按计时用毫秒级定时器而不是轮询延时；录像由摄像头连续输出 JPEG 帧再合成 MJPEG AVI 文件（Seeed 官方示例），默认关闭麦克风。第一版目标 640×480 约 10–20FPS，模拟器不生成真实视频文件。',
    code: GLASSES_VIDEO_PY,
    languages: ['python'],
    project: glassesProject('usb'),
  },
];

export const LESSONS = [...CORE_LESSONS, ...ROVER_LESSONS, ...PRACTICAL_LESSONS, ...BOARD_LESSONS, ...GLASSES_LESSONS];

export const SOURCES = [
  { title: 'GPIO Zero 舵机、Servo.value 与 RGB LED', url: 'https://gpiozero.readthedocs.io/en/stable/api_output.html#servo' },
  { title: 'Adafruit 双轴云台与两只舵机', url: 'https://learn.adafruit.com/mini-pan-tilt-kit-assembly' },
  { title: 'GPIO Zero Motor / Robot 电机控制', url: 'https://gpiozero.readthedocs.io/en/stable/api_boards.html#robot' },
  { title: 'GPIO Zero 超声波测距与 ECHO 分压', url: 'https://gpiozero.readthedocs.io/en/stable/api_input.html#distancesensor' },
  { title: 'Raspberry Pi 4 Model B 官方规格', url: 'https://www.raspberrypi.com/products/raspberry-pi-4-model-b/' },
  { title: 'Raspberry Pi 官方 GPIO 与电气说明', url: 'https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio' },
  { title: 'GPIO Zero 基础示例与 BCM 编号', url: 'https://gpiozero.readthedocs.io/en/stable/recipes.html' },
  { title: 'GPIO Zero 外接 SPI ADC', url: 'https://gpiozero.readthedocs.io/en/stable/api_spi.html' },
  { title: 'Bosch BME280 数据手册', url: 'https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme280-ds002.pdf' },
  { title: 'onsemi 2N3904 数据手册（实物型号参考）', url: 'https://www.onsemi.com/pdf/datasheet/2n3904-d.pdf' },
  { title: 'Wokwi 支持的硬件', url: 'https://docs.wokwi.com/getting-started/supported-hardware' },
];
