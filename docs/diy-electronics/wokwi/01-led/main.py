from machine import Pin
from time import sleep
led = Pin(15, Pin.OUT, value=0)
while True:
    led.toggle()
    sleep(1)
