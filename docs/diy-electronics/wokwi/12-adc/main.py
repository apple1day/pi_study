from machine import ADC, Pin
from time import sleep_ms
adc = ADC(Pin(26))
while True:
    raw = adc.read_u16()
    print(raw, round(raw * 3.3 / 65535, 3))
    sleep_ms(250)
