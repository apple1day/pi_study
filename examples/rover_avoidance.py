#!/usr/bin/env python3
"""Supervised, low-speed HC-SR04 avoidance reference for a real Pi 4.

Requires installed gpiozero and a suitable configured GPIO backend.
This is CPython code, separate from Pi Lab's restricted browser interpreter.

TB6612: VCC/PWMA/PWMB=3.3V; VM=separate motor supply; common GND.
AIN1/2=BCM17/18, BIN1/2=BCM22/23, STBY=BCM27.
HC-SR04: TRIG=BCM25; ECHO -> 330 ohm -> BCM24 -> 470 ohm -> GND.
HC-SR04 VCC=5V. Verify the actual boards and motor ratings first.

The front sensor does not cover side/rear obstacles. This reference does not
provide mapping, goal navigation, emergency-stop hardware or stale-data proof.
"""

from math import isfinite
from time import monotonic, sleep

from gpiozero import DigitalOutputDevice, DistanceSensor, Motor, Robot


RUN_SECONDS = 60.0
STOP_DISTANCE_M = 0.30
FORWARD_SPEED = 0.25
TURN_SPEED = 0.25
FORWARD_PULSE_S = 0.08
TURN_PULSE_S = 0.12


def main():
    standby = None
    left_motor = None
    right_motor = None
    robot = None
    sonar = None
    try:
        # Keep the bridge disabled while constructing the other devices.
        standby = DigitalOutputDevice(27, initial_value=False)
        left_motor = Motor(17, 18)
        right_motor = Motor(22, 23)
        robot = Robot(left=left_motor, right=right_motor)
        sonar = DistanceSensor(echo=24, trigger=25, max_distance=2)
        robot.stop()
        print("低速避障参考：最多运行 60 秒，Ctrl+C 停止。")
        print("先确认轮向、ECHO 分压和独立电机电源。")
        standby.on()
        deadline = monotonic() + RUN_SECONDS

        while monotonic() < deadline:
            # Stop before a distance read, so a delayed read does not preserve
            # the previous motion command indefinitely.
            robot.stop()
            distance = sonar.distance
            if not isfinite(distance) or distance <= 0:
                print("测距无效，保持停止。")
                sleep(0.2)
                continue

            if distance < STOP_DISTANCE_M:
                robot.left(TURN_SPEED)
                sleep(TURN_PULSE_S)
            else:
                robot.forward(FORWARD_SPEED)
                sleep(FORWARD_PULSE_S)
            robot.stop()
            sleep(0.04)

        print("达到运行时限，停止。")
    except KeyboardInterrupt:
        print("收到停止请求。")
    finally:
        # Disable the bridge even if a subsequent cleanup call fails.
        try:
            if standby is not None:
                standby.off()
        finally:
            try:
                if robot is not None:
                    robot.stop()
            finally:
                if sonar is not None:
                    sonar.close()
                if robot is not None:
                    robot.close()
                else:
                    if left_motor is not None:
                        left_motor.close()
                    if right_motor is not None:
                        right_motor.close()
                if standby is not None:
                    standby.close()


if __name__ == "__main__":
    main()
