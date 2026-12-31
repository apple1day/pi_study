# Pico MicroPython 扩展程序

使用原版 RP2040 Pico，代码 GP 编号非物理脚。以下程序未在 Wokwi 或实机运行；接线前核对相应课和 [安全规范](SAFETY.md)。

## 数码管

参见 DIY 08，默认共阴，位顺序 a–g，COM 共地；共阳时设置 COMMON_ANODE=True 并改 COM 接 3V3。每段独立 330Ω，先确认总电流预算。

```python
from machine import Pin
from time import sleep
COMMON_ANODE = False
pins = [Pin(i, Pin.OUT, value=int(COMMON_ANODE)) for i in range(2, 9)]
digits = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f]
while True:
    for mask in digits:
        for i, pin in enumerate(pins):
            pin.value(((mask >> i) & 1) ^ int(COMMON_ANODE))
        sleep(1)
```

## 移位寄存器

参见 DIY 09，先移入低有效值，最后锁存；QH 先接收最早的位。

```python
from machine import Pin
from time import sleep_ms
data, clock, latch = [Pin(i, Pin.OUT, value=0) for i in (2, 3, 4)]
def shift(mask):
    latch.off()
    for i in range(7, -1, -1):
        clock.off()
        data.value((mask >> i) & 1)
        clock.on()
    clock.off()
    latch.on()
    latch.off()
while True:
    for value in (0x01, 0x80, 0x55, 0):
        shift(value)
        sleep_ms(500)
```

## UART 回环

```python
from machine import UART, Pin
from time import sleep_ms
uart = UART(0, baudrate=9600, tx=Pin(0), rx=Pin(1))
while True:
    uart.write(b'hello\n')
    sleep_ms(100)
    print(uart.read())
    sleep_ms(900)
```
