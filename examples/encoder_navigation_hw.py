#!/usr/bin/env python3
"""Pi Lab lesson 19: supervised Raspberry Pi 4B / Pi 5 migration reference.

No GPIO is imported or driven by default. See docs/ENCODER_NAVIGATION.md.
Units: centimetres, seconds, radians; heading is clockwise in a screen map.
RotaryEncoder.steps counts full quadrature cycles, not the simulator's x4 edges.
This file has NOT been tested on physical hardware.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
import heapq
import json
import math
from pathlib import Path
import re
import signal
import statistics
import threading
import time


class StopFault(RuntimeError):
    """A fault that requires a new, supervised start, never an automatic retry."""


def finite(value, label):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError(f"{label} must be a finite number")
    return float(value)


def wrap(angle):
    return math.atan2(math.sin(angle), math.cos(angle))


@dataclass
class Pose:
    x: float = 0.0
    y: float = 0.0
    heading: float = 0.0


class Odometry:
    def __init__(self, diameter=6.5, steps_per_rev=90, wheelbase=16, pose=None):
        for name, value in (("diameter", diameter), ("steps_per_rev", steps_per_rev), ("wheelbase", wheelbase)):
            if finite(value, name) <= 0:
                raise ValueError(f"{name} must be positive")
        self.cm_per_step = math.pi * diameter / steps_per_rev
        self.wheelbase = wheelbase
        self.pose = pose or Pose()
        for name in ("x", "y", "heading"):
            finite(getattr(self.pose, name), name)

    def update(self, left_delta, right_delta, dt, gyro=None):
        if not 0 < finite(dt, "dt") <= 0.3:
            raise StopFault("encoder frame timing is invalid or stale")
        l = finite(left_delta, "left encoder") * self.cm_per_step
        r = finite(right_delta, "right encoder") * self.cm_per_step
        # A count jump cannot silently become a large position change.
        if max(abs(l), abs(r)) > 60 * dt + 2 * self.cm_per_step:
            raise StopFault("encoder count jump / implausible wheel speed")
        delta_heading = (l - r) / self.wheelbase
        if gyro is not None:
            rate = finite(gyro, "gyro")
            if abs(rate) > math.radians(249):
                raise StopFault("gyro range exceeded")
            # Rate fusion only: a gyro is not an absolute yaw measurement.
            delta_heading = 0.2 * delta_heading + 0.8 * rate * dt
        distance = (l + r) / 2
        half = delta_heading / 2
        scale = 1 if abs(half) < 1e-9 else math.sin(half) / half
        self.pose.x += distance * scale * math.cos(self.pose.heading + half)
        self.pose.y += distance * scale * math.sin(self.pose.heading + half)
        self.pose.heading = wrap(self.pose.heading + delta_heading)
        return (l / dt, r / dt)


class WheelPI:
    def __init__(self, kp=0.025, ki=0.06, max_speed=30, limit=0.35):
        for name, value in (("kp", kp), ("ki", ki), ("max_speed", max_speed), ("limit", limit)):
            finite(value, name)
        if kp < 0 or ki < 0 or max_speed <= 0 or not 0 < limit <= 1:
            raise ValueError("invalid PI settings")
        self.kp, self.ki, self.max_speed, self.limit = kp, ki, max_speed, limit
        self.integral = 0.0
        self.previous_target = 0.0

    def reset(self):
        self.integral = 0.0
        self.previous_target = 0.0

    def update(self, target, measured, dt):
        for name, value in (("target", target), ("measured", measured), ("dt", dt)):
            finite(value, name)
        if not 0 < dt <= 0.3:
            self.reset()
            raise StopFault("wheel controller timing exceeded")
        if target == 0:
            self.reset()
            return 0.0
        if target * self.previous_target < 0:
            self.integral = 0.0
        self.previous_target = target
        error = target - measured
        candidate = self.integral + error * dt
        feedforward = target / self.max_speed
        raw = feedforward + self.kp * error + self.ki * candidate
        if abs(raw) <= self.limit or raw * error < 0:
            self.integral = candidate
        output = max(-self.limit, min(self.limit, feedforward + self.kp * error + self.ki * self.integral))
        # A speed target never turns a wheel in the opposite direction to brake.
        return max(0.0, output) if target > 0 else min(0.0, output)


def astar(grid, start, goal):
    rows, cols = len(grid), len(grid[0])
    if any(not (0 <= p[0] < rows and 0 <= p[1] < cols) or grid[p[0]][p[1]] for p in (start, goal)):
        return []
    distance = {start: 0}
    parent = {start: None}
    heap = [(abs(start[0] - goal[0]) + abs(start[1] - goal[1]), 0, start)]
    while heap:
        _, cost, cell = heapq.heappop(heap)
        if cost != distance[cell]:
            continue
        if cell == goal:
            path = []
            while cell is not None:
                path.append(cell)
                cell = parent[cell]
            return path[::-1]
        for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nxt = (cell[0] + dr, cell[1] + dc)
            if not (0 <= nxt[0] < rows and 0 <= nxt[1] < cols) or grid[nxt[0]][nxt[1]]:
                continue
            new_cost = cost + 1
            if new_cost < distance.get(nxt, math.inf):
                distance[nxt], parent[nxt] = new_cost, cell
                heuristic = abs(nxt[0] - goal[0]) + abs(nxt[1] - goal[1])
                heapq.heappush(heap, (new_cost + heuristic, new_cost, nxt))
    return []


def mission_from_document(document):
    """Accept a minimal mission or a Pi Lab exported project; never a live pose."""
    if not isinstance(document, dict):
        raise ValueError("mission document must be an object")
    raw = document.get("project", {}).get("rover", document)
    if not isinstance(raw, dict):
        raise ValueError("mission rover must be an object")
    grid = raw.get("map", raw.get("grid"))
    if not isinstance(grid, list) or not 3 <= len(grid) <= 40:
        raise ValueError("mission needs 3..40 map rows")
    if not all(isinstance(row, (str, list)) and 3 <= len(row) <= 40 for row in grid):
        raise ValueError("mission rows must have 3..40 cells")
    cols = len(grid[0])
    if any(len(row) != cols or any(cell not in (0, 1, "0", "1") for cell in row) for row in grid):
        raise ValueError("mission map must be rectangular with 0/1 cells")
    result = [[int(cell) for cell in row] for row in grid]
    size = finite(raw.get("cellSize", raw.get("cell_size", 40)), "cell size")
    if not 30 <= size <= 100:
        raise ValueError("hardware reference requires 30..100 cm cells")
    points = []
    for name in ("start", "goal"):
        value = raw.get(name, {})
        row, col = value.get("row"), value.get("col")
        if type(row) is not int or type(col) is not int or not (0 <= row < len(result) and 0 <= col < cols) or result[row][col]:
            raise ValueError(f"mission {name} must be a free map cell")
        points.append((row, col))
    heading = finite(raw["start"].get("heading", 0), "initial heading")
    return result, size, points[0], points[1], wrap(heading)


class Navigator:
    def __init__(self, grid, cell_size, start, goal, heading=0, speed=4):
        self.grid = [list(row) for row in grid]
        self.cell_size, self.goal, self.speed = cell_size, goal, speed
        self.pose = Pose((start[1] + 0.5) * cell_size, (start[0] + 0.5) * cell_size, heading)
        self.path = []
        self.point = 0
        self.replans = 0
        self.done = False
        self.replan()

    def cell(self):
        return (math.floor(self.pose.y / self.cell_size), math.floor(self.pose.x / self.cell_size))

    def replan(self):
        self.path = astar(self.grid, self.cell(), self.goal)
        if not self.path:
            raise StopFault("no reachable path in the robot's map")
        self.point = 1 if len(self.path) > 1 else 0

    def targets(self, distance_cm):
        distance_cm = finite(distance_cm, "front range")
        if distance_cm < 6:
            raise StopFault("front clearance below 6 cm")
        if not (0 <= self.cell()[0] < len(self.grid) and 0 <= self.cell()[1] < len(self.grid[0])):
            raise StopFault("estimated pose left the known map")
        while self.point < len(self.path):
            row, col = self.path[self.point]
            dx = (col + 0.5) * self.cell_size - self.pose.x
            dy = (row + 0.5) * self.cell_size - self.pose.y
            remaining = math.hypot(dx, dy)
            if remaining >= 2.5:
                break
            self.point += 1
        if self.point >= len(self.path):
            self.done = True
            return (0.0, 0.0)
        error = wrap(math.atan2(dy, dx) - self.pose.heading)
        if abs(error) > 0.12:
            turn = min(4.0, max(0.8, abs(error) * 3))
            return (turn, -turn) if error > 0 else (-turn, turn)
        if distance_cm < 18:
            # Project a conservative front observation using the ESTIMATED pose.
            # The front transducer is assumed 8 cm ahead of axle midpoint.
            hit_distance = 8 + distance_cm + 2
            col = math.floor((self.pose.x + math.cos(self.pose.heading) * hit_distance) / self.cell_size)
            row = math.floor((self.pose.y + math.sin(self.pose.heading) * hit_distance) / self.cell_size)
            if not (0 <= row < len(self.grid) and 0 <= col < len(self.grid[0])) or (row, col) == self.cell():
                raise StopFault("obstacle cannot be safely associated with a different map cell")
            if self.grid[row][col] or self.replans >= 8:
                raise StopFault("blocked known route / replan limit; inspect clearance and localization")
            self.grid[row][col] = 1
            self.replans += 1
            self.replan()
            return (0.0, 0.0)
        speed = min(self.speed, max(1.0, remaining * 0.5))
        correction = max(-1.5, min(1.5, error * 4))
        return (speed + correction, speed - correction)


def discover_gpiochip(sysfs=Path("/sys/bus/gpio/devices"), devroot=Path("/dev")):
    """Find the header controller by label, not an assumed Pi 5 chip number."""
    candidates = []
    for entry in Path(sysfs).glob("gpiochip*"):
        match = re.fullmatch(r"gpiochip(\d+)", entry.name)
        if not match:
            continue
        try:
            label = (entry / "label").read_text().strip()
        except OSError:
            continue
        index = int(match.group(1))
        if label in ("pinctrl-rp1", "pinctrl-bcm2711", "pinctrl-bcm2835") and (Path(devroot) / entry.name).exists():
            candidates.append((label, index))
    preferred = [item for item in candidates if item[0] == "pinctrl-rp1"] or candidates
    if len(preferred) != 1:
        raise StopFault("cannot uniquely identify the header GPIO chip; inspect gpioinfo and use --gpiochip")
    return preferred[0][1]


def halt_outputs(standby, robot):
    """Attempt both independent shutdown paths even if one driver call fails."""
    errors = []
    for device, method in ((standby, "off"), (robot, "stop")):
        if device is not None:
            try:
                getattr(device, method)()
            except Exception as exc:
                errors.append(exc)
    return errors


class LeasedDrive:
    """Best-effort software watchdog; physical VM isolation remains necessary."""
    def __init__(self, standby, robot, interlock, *, clock=time.monotonic):
        self.standby, self.robot, self.interlock = standby, robot, interlock
        self.clock = clock
        self.lock = threading.RLock()
        self.quit = threading.Event()
        self.deadline = None
        self.fault = None
        self.thread = None
        if halt_outputs(standby, robot):
            self.fault = "initial output shutdown failed"

    def start_watchdog(self):
        self.thread = threading.Thread(target=self._watch, daemon=True)
        self.thread.start()

    def _watch(self):
        while not self.quit.wait(0.02):
            self.check_lease()

    def check_lease(self):
        with self.lock:
            try:
                if not self.interlock.is_active:
                    self.fault = "emergency-stop auxiliary contact opened"
                elif self.deadline is not None and self.clock() > self.deadline:
                    self.fault = "drive command lease expired"
            except Exception:
                self.fault = "emergency-stop contact could not be read"
            if self.fault:
                halt_outputs(self.standby, self.robot)
                self.deadline = None

    def command(self, left, right):
        with self.lock:
            self.check_lease()
            if self.fault:
                raise StopFault(self.fault)
            if any(not math.isfinite(v) or abs(v) > 0.35 for v in (left, right)):
                self.stop()
                raise StopFault("invalid / excessive motor command")
            if left == 0 and right == 0:
                self.stop()
                return
            self.deadline = self.clock() + 0.15
            try:
                self.robot.value = (left, right)
                self.standby.on()
            except Exception:
                self.stop()
                raise

    def stop(self):
        with self.lock:
            self.deadline = None
            errors = halt_outputs(self.standby, self.robot)
            if errors:
                self.fault = "output shutdown reported an error; use physical stop"
            return errors

    def close(self):
        self.quit.set()
        self.stop()
        if self.thread is not None and self.thread.is_alive():
            self.thread.join(timeout=0.1)


class FreshSonar:
    """Bounded single-ping reader. Call only while STBY is off.

    Python userspace edge timing is educational and must be characterized on
    the actual OS/hardware. No echo is a fault, never interpreted as free space.
    """
    def __init__(self, trigger, echo, clock=time.monotonic, sleep=time.sleep):
        self.trigger, self.echo, self.clock, self.sleep = trigger, echo, clock, sleep
        self.last_ping = -math.inf

    def read(self):
        self.sleep(max(0, 0.065 - (self.clock() - self.last_ping)))
        if self.echo.value:
            raise StopFault("sonar ECHO stuck high before trigger")
        self.last_ping = self.clock()
        self.trigger.on()
        try:
            self.sleep(0.00001)
        finally:
            self.trigger.off()
        deadline = self.clock() + 0.025
        while not self.echo.value:
            if self.clock() >= deadline:
                raise StopFault("sonar did not produce a fresh rising edge")
        rise = self.clock()
        while self.echo.value:
            if self.clock() >= deadline:
                raise StopFault("sonar ECHO did not fall within the sample deadline")
        finish = self.clock()
        cm = (finish - rise) * 34300 / 2
        if not 2 <= cm <= 200:
            raise StopFault("sonar echo outside the 2..200 cm reference range")
        return finish, cm


class MPU6050Gyro:
    """Optional Z-rate example, mounting +Z up; clockwise map rate = -Z rate."""
    def __init__(self, bus, address=0x68, sign=-1, sleep=time.sleep):
        self.bus, self.address, self.sign = bus, address, sign
        self.bias = 0.0
        if bus.read_byte_data(address, 0x75) != 0x68:
            raise StopFault("MPU6050 WHO_AM_I mismatch")
        bus.write_byte_data(address, 0x6B, 0x01)  # Wake, PLL clock.
        bus.write_byte_data(address, 0x1B, 0x00)  # +/-250 degrees/sec.
        bus.write_byte_data(address, 0x1A, 0x03)  # DLPF.
        bus.write_byte_data(address, 0x19, 0x09)  # 100 Hz with DLPF enabled.
        bus.write_byte_data(address, 0x38, 0x01)  # Data-ready status; INT wire unused.
        sleep(0.1)

    def raw_rate(self):
        if not self.bus.read_byte_data(self.address, 0x3A) & 0x01:
            raise StopFault("IMU has no fresh data-ready sample")
        values = self.bus.read_i2c_block_data(self.address, 0x47, 2)
        if len(values) != 2 or any(type(v) is not int or not 0 <= v <= 255 for v in values):
            raise StopFault("invalid IMU register response")
        value = (values[0] << 8) | values[1]
        if value >= 32768:
            value -= 65536
        if abs(value) >= 32600:
            raise StopFault("IMU near full-scale saturation")
        return self.sign * math.radians(value / 131.0)

    def calibrate_stationary(self, samples=50, sleep=time.sleep):
        rates = []
        for _ in range(samples):
            sleep(0.015)
            rates.append(self.raw_rate())
        if statistics.pstdev(rates) > 0.05 or abs(statistics.mean(rates)) > 0.35:
            raise StopFault("IMU stationary calibration failed; keep chassis still and inspect sensor")
        self.bias = statistics.mean(rates)

    def read(self):
        return self.raw_rate() - self.bias


class GyroSampler:
    """Integrate continuously, including while the drive pulse is active.

    A single rate read after stopping would miss the turn during the pulse.
    Snapshot extrapolation is limited to 80 ms, with no silent encoder fallback.
    """
    def __init__(self, sensor, *, clock=time.monotonic):
        self.sensor, self.clock = sensor, clock
        self.lock = threading.Lock()
        self.quit = threading.Event()
        self.stamp = None
        self.angle = 0.0
        self.rate = 0.0
        self.fault = None
        self.thread = threading.Thread(target=self._run, daemon=True)
        self.thread.start()

    def _run(self):
        while not self.quit.wait(0.015):
            try:
                rate = finite(self.sensor.read(), "IMU rate")
                stamp = self.clock()
                self.accept(rate, stamp)
            except Exception as exc:
                with self.lock:
                    self.fault = str(exc)
                return

    def accept(self, rate, stamp):
        with self.lock:
            if self.stamp is not None:
                dt = stamp - self.stamp
                if not 0 < dt <= 0.08:
                    raise StopFault("IMU sample timing exceeded")
                self.angle += (self.rate + rate) * 0.5 * dt
            self.rate, self.stamp = rate, stamp

    def snapshot(self, now):
        with self.lock:
            if self.fault or self.stamp is None or not 0 <= now - self.stamp <= 0.08:
                raise StopFault(self.fault or "IMU sample missing or stale")
            return self.angle + self.rate * (now - self.stamp)

    def close(self):
        self.quit.set()
        self.thread.join(timeout=0.2)


class Hardware:
    def __init__(self, args):
        # Lazy imports ensure --dry-run/tests never allocate GPIO resources.
        from gpiozero import DigitalInputDevice, DigitalOutputDevice, Motor, Robot, RotaryEncoder
        from gpiozero.pins.lgpio import LGPIOFactory

        self.resources = []
        self.drive = None
        self.standby = self.robot = None
        self.gyro = None
        self.previous_gyro = None
        self.args = args
        try:
            chip = args.gpiochip if args.gpiochip is not None else discover_gpiochip()
            self.factory = self.keep(LGPIOFactory(chip=chip))
            self.standby = self.keep(DigitalOutputDevice(27, initial_value=False, pin_factory=self.factory))
            left = self.keep(Motor(17, 18, pin_factory=self.factory))
            right = self.keep(Motor(22, 23, pin_factory=self.factory))
            self.robot = self.keep(Robot(left=left, right=right, pin_factory=self.factory))
            self.interlock = self.keep(DigitalInputDevice(4, pull_up=True, pin_factory=self.factory))
            if not self.interlock.is_active:
                raise StopFault("close the normally-closed emergency-stop auxiliary contact to GND")
            self.left = self.keep(RotaryEncoder(5, 6, max_steps=0, bounce_time=None, pin_factory=self.factory))
            self.right = self.keep(RotaryEncoder(16, 26, max_steps=0, bounce_time=None, pin_factory=self.factory))
            trigger = self.keep(DigitalOutputDevice(25, initial_value=False, pin_factory=self.factory))
            echo = self.keep(DigitalInputDevice(24, pull_up=False, pin_factory=self.factory))
            self.sonar = FreshSonar(trigger, echo)
            if args.imu:
                from smbus2 import SMBus
                bus = self.keep(SMBus(1))
                sensor = MPU6050Gyro(bus, args.imu_address, args.gyro_sign)
                sensor.calibrate_stationary()
                self.gyro = self.keep(GyroSampler(sensor))
            self.drive = LeasedDrive(self.standby, self.robot, self.interlock)
            self.drive.start_watchdog()
            print(f"LGPIO header chip={chip}; outputs remain off until first bounded command")
        except BaseException:
            self.close()
            raise

    def keep(self, device):
        self.resources.append(device)
        return device

    def sample(self):
        self.drive.stop()  # No potentially blocking sensor I/O while commanded on.
        self.drive.check_lease()
        if self.drive.fault:
            raise StopFault(self.drive.fault)
        _, distance = self.sonar.read()
        stamp = time.monotonic()
        left, right = self.args.left_sign * self.left.steps, self.args.right_sign * self.right.steps
        gyro = None
        if self.gyro is not None:
            angle = self.gyro.snapshot(stamp)
            gyro = 0.0 if self.previous_gyro is None else (angle - self.previous_gyro[1]) / (stamp - self.previous_gyro[0])
            self.previous_gyro = (stamp, angle)
        return (stamp, left, right, gyro, distance)

    def close(self):
        if self.drive is not None:
            self.drive.close()
        errors = halt_outputs(self.standby, self.robot)
        for device in reversed(self.resources):
            try:
                device.close()
            except Exception as exc:
                errors.append(exc)
        self.resources.clear()
        if errors:
            print("Cleanup reported errors; keep physical motor power off:", errors)


def run_session(hardware, args, navigator=None, *, clock=time.monotonic, sleep=time.sleep):
    """Finite pulse-based reference; all exits attempt STBY off and motor stop."""
    left_pi = WheelPI(max_speed=args.max_speed)
    right_pi = WheelPI(max_speed=args.max_speed)
    odometry = Odometry(args.wheel_diameter, args.steps_per_rev, args.wheelbase,
                        navigator.pose if navigator else Pose())
    start = clock()
    last_motion = [start, start]
    previous_pwm = [0.0, 0.0]
    try:
        previous = hardware.sample()
        while clock() - start < args.seconds:
            frame = hardware.sample()
            if not 0 <= clock() - frame[0] <= 0.1:
                raise StopFault("sensor sample timestamp is stale or in the future")
            dt = frame[0] - previous[0]
            if args.imu and frame[3] is None:
                raise StopFault("requested IMU sample is missing")
            if args.mode == "sensors":
                print(f"left_steps={frame[1]} right_steps={frame[2]} "
                      f"gyro_rad_s={frame[3]} sonar_cm={frame[4]:.1f}")
                previous = frame
                continue  # No drive.command call is reachable in this mode.
            measured = odometry.update(frame[1] - previous[1], frame[2] - previous[2], dt, frame[3])
            for side in range(2):
                if abs(previous_pwm[side]) >= 0.12 and previous_pwm[side] * measured[side] < -0.2:
                    raise StopFault("encoder direction disagrees with the previous wheel command")
                if frame[side + 1] != previous[side + 1] or abs(previous_pwm[side]) < 0.12:
                    last_motion[side] = frame[0]
                elif frame[0] - last_motion[side] > 0.8:
                    raise StopFault("wheel stopped reporting encoder motion / stall")
            previous = frame
            if not math.isfinite(frame[4]) or frame[4] < 6 or frame[4] > 200:
                raise StopFault("invalid or dangerously close front reading")
            target = navigator.targets(frame[4]) if navigator else (args.speed, args.speed)
            if navigator is not None and navigator.done:
                print("Estimated goal reached. Confirm physical position independently.")
                return
            pwm = (left_pi.update(target[0], measured[0], dt), right_pi.update(target[1], measured[1], dt))
            hardware.drive.command(*pwm)
            previous_pwm[:] = pwm
            sleep(0.04)
            hardware.drive.stop()
        print("Run time limit reached; outputs stopped.")
    finally:
        hardware.drive.stop()


def dry_run():
    """Deterministic numeric exercise; does not predict real motors or sensors."""
    left_pi, right_pi = WheelPI(limit=1), WheelPI(limit=1)
    odometry = Odometry()
    left = right = left_total = right_total = 0.0
    previous_l = previous_r = 0
    for _ in range(200):
        dt = 0.05
        left = 30 * left_pi.update(4, left, dt)
        right = 30 * 0.88 * right_pi.update(4, right, dt)
        left_total += left * dt / odometry.cm_per_step
        right_total += right * dt / odometry.cm_per_step
        l, r = round(left_total), round(right_total)
        odometry.update(l - previous_l, r - previous_r, dt)
        previous_l, previous_r = l, r
    path = astar([[0, 0, 0], [0, 1, 0], [0, 0, 0]], (2, 0), (0, 2))
    result = {"mode": "numeric dry-run; no GPIO / no hardware validation",
              "wheel_speeds_cm_s": [round(left, 3), round(right, 3)],
              "estimated_pose_cm_rad": vars(odometry.pose), "sample_path": path}
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return result


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--run", action="store_true", help="explicitly enable physical hardware mode")
    mode.add_argument("--dry-run", action="store_true", help="numeric checks only (default)")
    parser.add_argument("--mode", choices=("sensors", "bench", "navigate"), default="bench")
    parser.add_argument("--confirm-supervised", action="store_true")
    parser.add_argument("--wheels-lifted", action="store_true", help="required for the bench mode")
    parser.add_argument("--mission", type=Path)
    parser.add_argument("--seconds", type=float, default=3)
    parser.add_argument("--speed", type=float, default=4, help="target cm/s, range 1..5")
    parser.add_argument("--wheel-diameter", type=float, default=6.5)
    parser.add_argument("--wheelbase", type=float, default=16)
    parser.add_argument("--steps-per-rev", type=float, default=90, help="CALIBRATED RotaryEncoder full steps per OUTPUT WHEEL revolution")
    parser.add_argument("--max-speed", type=float, default=30, help="calibrated cm/s at PWM=1; feedforward assumption")
    parser.add_argument("--left-sign", type=int, choices=(-1, 1), default=1)
    parser.add_argument("--right-sign", type=int, choices=(-1, 1), default=1)
    parser.add_argument("--gpiochip", type=int, help="only override after checking header controller label")
    parser.add_argument("--imu", action="store_true", help="require an MPU6050; missing/failing reads stop motion")
    parser.add_argument("--imu-address", type=lambda x: int(x, 0), choices=(0x68, 0x69), default=0x68)
    parser.add_argument("--gyro-sign", type=int, choices=(-1, 1), default=-1)
    args = parser.parse_args(argv)
    ranges = {"seconds": (0.2, 120), "speed": (1, 5), "wheel_diameter": (2, 20), "wheelbase": (8, 50),
              "steps_per_rev": (1, 100000), "max_speed": (5, 60)}
    for name, (lo, hi) in ranges.items():
        if not math.isfinite(getattr(args, name)) or not lo <= getattr(args, name) <= hi:
            parser.error(f"--{name.replace('_', '-')} must be within {lo}..{hi}")
    if args.gpiochip is not None and args.gpiochip < 0:
        parser.error("--gpiochip must be nonnegative")
    if args.run:
        if not args.confirm_supervised:
            parser.error("hardware mode needs --confirm-supervised and a working physical emergency stop")
        if args.mode == "bench" and not args.wheels_lifted:
            parser.error("bench mode needs --wheels-lifted")
        if args.mode == "bench" and args.seconds > 5:
            parser.error("bench mode is limited to 5 seconds")
        if args.mode == "navigate" and args.mission is None:
            parser.error("navigate mode needs an explicitly surveyed --mission JSON")
    return args


def main(argv=None):
    args = parse_args(argv)
    if not args.run:
        dry_run()
        return 0
    navigator = None
    if args.mode == "navigate":
        document = json.loads(args.mission.read_text(encoding="utf-8"))
        grid, size, start, goal, heading = mission_from_document(document)
        navigator = Navigator(grid, size, start, goal, heading, args.speed)
    hardware = None
    previous_handlers = {}

    def request_stop(signum, _frame):
        raise KeyboardInterrupt(f"signal {signum}")

    try:
        for sig in (signal.SIGINT, signal.SIGTERM):
            previous_handlers[sig] = signal.signal(sig, request_stop)
        hardware = Hardware(args)
        run_session(hardware, args, navigator)
        return 0
    except (KeyboardInterrupt, StopFault, OSError, ValueError) as exc:
        print(f"Stopped: {exc}")
        return 1
    finally:
        if hardware is not None:
            hardware.close()
        for sig, handler in previous_handlers.items():
            signal.signal(sig, handler)


if __name__ == "__main__":
    raise SystemExit(main())
