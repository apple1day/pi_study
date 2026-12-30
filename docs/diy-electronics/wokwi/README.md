# Wokwi Pico MicroPython 仿真示例

访问 [Wokwi](https://wokwi.com/)，创建 Raspberry Pi Pico MicroPython 项目（非 Arduino C++ 模板）。将各文件夹的 main.py、diagram.json 内容复制到同名文件中，然后启动模拟。用户可自行保存在线项目链接。本目录未发布托管 Wokwi 项目，也未实际运行 Wokwi。

| 工程 | 启动后操作/观察 | 实机接线 |
| --- | --- | --- |
| [01-led](01-led/) | 1秒亮/1秒灭 | GP15(20)→330Ω→LED A；K→GND(18) |
| [07-button](07-button/) | 按下亮、松开灭 | 增加 GP14(19)→按钮→GND(18) |
| [10-pwm](10-pwm/) | 每2秒改变占空比 0/25/50/100% | 同 LED |
| [12-adc](12-adc/) | 转动电位器，串口约0–65535、0–3.3V | GP26(31) 接滑动端，3V3(36)、AGND(33) |

Wokwi [Pico](https://docs.wokwi.com/parts/wokwi-pi-pico)、[按钮](https://docs.wokwi.com/parts/wokwi-pushbutton)、[diagram.json](https://docs.wokwi.com/diagram-format) 文档。模拟的 GND.4 是物理18，GND.7 是物理33。真实器件引脚、GPIO 电流、ADC 误差、接触抖动和供电不能由仿真保证。

补充：DIY 08、09、15 的 [程序](../PROGRAMS.md) 可用同样方法创建工程并按照各课手工接线；外部传感器/显示屏以 Wokwi 当前支持型号为准。Wokwi 不代表真实电源、热设计和锂电池安全验证。
