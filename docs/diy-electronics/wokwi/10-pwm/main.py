from machine import Pin, PWM
from time import sleep
led = PWM(Pin(15))
led.freq(1000)
while True:
    for duty in (0, 16384, 32768, 65535):
        led.duty_u16(duty)
        print(duty)
        sleep(2)
