from machine import Pin
from time import sleep_ms
led = Pin(15, Pin.OUT, value=0)
button = Pin(14, Pin.IN, Pin.PULL_UP)
while True:
    led.value(not button.value())
    sleep_ms(20)
