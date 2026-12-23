"""No GPIO, I2C, electrical equipment, or external Python packages are used."""
import contextlib
import importlib.util
import io
import math
from pathlib import Path
import sys
import tempfile
import threading
import types
import unittest

MODULE = Path(__file__).resolve().parents[1] / "examples" / "encoder_navigation_hw.py"
spec = importlib.util.spec_from_file_location("encoder_navigation_hw", MODULE)
hw = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = hw
spec.loader.exec_module(hw)


class GeometryTests(unittest.TestCase):
    def test_straight_reverse_and_clockwise_spin(self):
        odo = hw.Odometry(diameter=10 / math.pi, steps_per_rev=100, wheelbase=10)
        odo.update(20, 20, 0.1)
        self.assertAlmostEqual(odo.pose.x, 2)
        odo.update(-20, -20, 0.1)
        self.assertAlmostEqual(odo.pose.x, 0)
        odo.update(10, -10, 0.1)
        self.assertAlmostEqual(odo.pose.heading, 0.2)
        self.assertAlmostEqual(odo.pose.y, 0)

    def test_arc_uses_exact_constant_twist_and_gyro_is_optional(self):
        odo = hw.Odometry(diameter=10 / math.pi, steps_per_rev=100, wheelbase=10)
        odo.update(20, 0, 0.1)
        self.assertAlmostEqual(odo.pose.x, 5 * math.sin(0.2))
        self.assertAlmostEqual(odo.pose.y, 5 * (1 - math.cos(0.2)))
        mixed = hw.Odometry(diameter=10 / math.pi, steps_per_rev=100, wheelbase=10)
        mixed.update(20, 0, 0.1, gyro=1)
        self.assertAlmostEqual(mixed.pose.heading, 0.12)

    def test_bad_frames_do_not_mutate_pose(self):
        for args in ((0, 0, 0), (0, 0, 0.31), (float("nan"), 0, 0.1), (100000, 0, 0.1)):
            odo = hw.Odometry()
            with self.assertRaises((ValueError, hw.StopFault)):
                odo.update(*args)
            self.assertEqual(odo.pose, hw.Pose())

    def test_pi_saturation_release_and_stop_reset(self):
        pi = hw.WheelPI(kp=0.05, ki=0.2, limit=0.35)
        for _ in range(200):
            self.assertLessEqual(pi.update(20, 0, 0.04), 0.35)
        self.assertEqual(pi.integral, 0)
        self.assertEqual(pi.update(0, 0, 0.04), 0)
        self.assertLess(pi.update(-4, 0, 0.04), 0)
        self.assertEqual(pi.update(-4, -30, 0.04), 0, "braking cannot command reverse wheel direction")

    def test_astar_detours_when_robot_map_changes_and_stops_when_cut(self):
        grid = [[0] * 5 for _ in range(5)]
        first = hw.astar(grid, (2, 0), (2, 4))
        self.assertIn((2, 2), first)
        grid[2][2] = 1
        detour = hw.astar(grid, (2, 0), (2, 4))
        self.assertNotIn((2, 2), detour)
        self.assertGreater(len(detour), len(first))
        for row in grid:
            row[2] = 1
        self.assertEqual(hw.astar(grid, (2, 0), (2, 4)), [])

    def test_navigator_marks_observation_from_estimate(self):
        nav = hw.Navigator([[0] * 5 for _ in range(5)], 40, (2, 0), (2, 4))
        nav.pose.x = 25  # front offset 8 + echo 10 + margin 2 projects to col 1
        self.assertEqual(nav.targets(10), (0, 0))
        self.assertEqual(nav.grid[2][1], 1)
        self.assertEqual(nav.replans, 1)
        self.assertNotIn((2, 1), nav.path)

    def test_mission_validation(self):
        doc = {"map": ["000", "010", "000"], "cellSize": 40,
               "start": {"row": 2, "col": 0}, "goal": {"row": 0, "col": 2}}
        self.assertEqual(hw.mission_from_document({"project": {"rover": doc}})[2:4], ((2, 0), (0, 2)))
        doc["goal"] = {"row": 1, "col": 1}
        with self.assertRaises(ValueError):
            hw.mission_from_document(doc)


class ChipTests(unittest.TestCase):
    def fixture(self, root, labels):
        sysfs, dev = root / "sys", root / "dev"
        sysfs.mkdir()
        dev.mkdir()
        for number, label in labels.items():
            chip = sysfs / f"gpiochip{number}"
            chip.mkdir()
            (chip / "label").write_text(label)
            (dev / chip.name).touch()
        return sysfs, dev

    def test_pi4_and_pi5_actual_label_not_fixed_number(self):
        for labels, expected in (({0: "pinctrl-bcm2711"}, 0),
                                 ({0: "gpio-brcmstb", 15: "pinctrl-rp1"}, 15)):
            with tempfile.TemporaryDirectory() as tmp:
                self.assertEqual(hw.discover_gpiochip(*self.fixture(Path(tmp), labels)), expected)

    def test_missing_or_ambiguous_header_rejected(self):
        for labels in ({0: "pinctrl-bcm2712"}, {0: "pinctrl-rp1", 4: "pinctrl-rp1"}):
            with tempfile.TemporaryDirectory() as tmp:
                with self.assertRaises(hw.StopFault):
                    hw.discover_gpiochip(*self.fixture(Path(tmp), labels))


class FakeOutput:
    def __init__(self, fail_off=False):
        self.events = []
        self.fail_off = fail_off
        self.value = (0, 0)

    def on(self):
        self.events.append("on")

    def off(self):
        self.events.append("off")
        if self.fail_off:
            raise OSError("failed off")

    def stop(self):
        self.events.append("stop")
        self.value = (0, 0)


class DriveTests(unittest.TestCase):
    def test_both_shutdown_paths_are_attempted_even_if_first_fails(self):
        standby, robot = FakeOutput(True), FakeOutput()
        self.assertEqual(len(hw.halt_outputs(standby, robot)), 1)
        self.assertIn("stop", robot.events)

    def test_expired_lease_latches_stopped_and_cannot_rearm(self):
        now = [0.0]
        standby, robot = FakeOutput(), FakeOutput()
        drive = hw.LeasedDrive(standby, robot, types.SimpleNamespace(is_active=True), clock=lambda: now[0])
        drive.command(0.2, 0.2)
        self.assertEqual(robot.value, (0.2, 0.2))
        now[0] = 0.16
        drive.check_lease()
        self.assertEqual(robot.value, (0, 0))
        self.assertIn("lease", drive.fault)
        with self.assertRaises(hw.StopFault):
            drive.command(0.1, 0.1)

    def test_interlock_open_stops_and_failing_initial_shutdown_blocks_drive(self):
        for interlock, fail_off in ((False, False), (True, True)):
            drive = hw.LeasedDrive(FakeOutput(fail_off), FakeOutput(), types.SimpleNamespace(is_active=interlock))
            with self.assertRaises(hw.StopFault):
                drive.command(0.1, 0.1)
            self.assertEqual(drive.robot.value, (0, 0))

    def test_sample_exception_always_stops(self):
        stopped = []
        fake = types.SimpleNamespace(drive=types.SimpleNamespace(stop=lambda: stopped.append(True)))
        def fail():
            raise OSError("encoder backend failed")
        fake.sample = fail
        args = hw.parse_args([])
        with self.assertRaises(OSError):
            hw.run_session(fake, args)
        self.assertTrue(stopped)

    def test_missing_requested_imu_stops_before_motion(self):
        stopped = []
        now = [0.0]
        def sample():
            now[0] += 0.05
            return (now[0], 0, 0, None, 100)
        fake = types.SimpleNamespace(sample=sample, drive=types.SimpleNamespace(stop=lambda: stopped.append(True)))
        args = hw.parse_args(["--imu"])
        with self.assertRaisesRegex(hw.StopFault, "IMU sample is missing"):
            hw.run_session(fake, args, clock=lambda: now[0])
        self.assertTrue(stopped)

    def test_sensor_only_mode_never_commands_a_motor(self):
        now = [0.0]
        stopped = []
        def sample():
            now[0] += 0.05
            return (now[0], int(now[0] * 10), 0, None, 100)
        def forbidden(*_):
            self.fail("sensor-only mode issued a motor command")
        fake = types.SimpleNamespace(sample=sample, drive=types.SimpleNamespace(
            stop=lambda: stopped.append(True), command=forbidden))
        args = hw.parse_args(["--mode", "sensors", "--seconds", "0.2"])
        with contextlib.redirect_stdout(io.StringIO()):
            hw.run_session(fake, args, clock=lambda: now[0], sleep=lambda _: None)
        self.assertTrue(stopped)

    def test_wrong_encoder_direction_stops_next_frame(self):
        now = [0.0]
        samples = [0]
        stopped = []
        def sample():
            now[0] += 0.05
            samples[0] += 1
            left = 0 if samples[0] < 3 else -2
            return (now[0], left, 0, None, 100)
        fake = types.SimpleNamespace(sample=sample, drive=types.SimpleNamespace(
            stop=lambda: stopped.append(True), command=lambda *_: None))
        args = hw.parse_args([])
        with self.assertRaisesRegex(hw.StopFault, "direction disagrees"):
            hw.run_session(fake, args, clock=lambda: now[0], sleep=lambda _: None)
        self.assertTrue(stopped)


class SensorTests(unittest.TestCase):
    def test_missing_echo_fails_within_bounded_deadline(self):
        now = [0.0]
        def clock():
            now[0] += 0.002
            return now[0]
        sonar = hw.FreshSonar(FakeOutput(), types.SimpleNamespace(value=0), clock, lambda _: None)
        with self.assertRaisesRegex(hw.StopFault, "fresh rising edge"):
            sonar.read()
        self.assertLess(now[0], 0.1)
        self.assertIn("off", sonar.trigger.events)

    def test_mpu_identity_dataready_signed_units(self):
        class Bus:
            ready = True
            def read_byte_data(self, _addr, reg):
                return 0x68 if reg == 0x75 else int(self.ready)
            def write_byte_data(self, *_):
                pass
            def read_i2c_block_data(self, *_):
                return [0x05, 0x1E]  # 1310 = +10 degrees/sec Z
        bus = Bus()
        gyro = hw.MPU6050Gyro(bus, sleep=lambda _: None)
        self.assertAlmostEqual(gyro.read(), -math.radians(10))
        bus.ready = False
        with self.assertRaisesRegex(hw.StopFault, "fresh"):
            gyro.read()

    def test_continuous_gyro_integration_spans_drive_pulse(self):
        sampler = hw.GyroSampler.__new__(hw.GyroSampler)
        sampler.lock = threading.Lock()
        sampler.stamp = None
        sampler.rate = sampler.angle = 0.0
        sampler.fault = None
        sampler.accept(0, 1.0)
        sampler.accept(1, 1.02)
        sampler.accept(1, 1.04)
        sampler.accept(0, 1.06)
        self.assertAlmostEqual(sampler.snapshot(1.06), 0.04)
        with self.assertRaisesRegex(hw.StopFault, "stale"):
            sampler.snapshot(1.2)


class CLITests(unittest.TestCase):
    def test_default_never_enables_hardware(self):
        self.assertFalse(hw.parse_args([]).run)
        self.assertFalse(hw.parse_args(["--dry-run"]).run)
        with contextlib.redirect_stdout(io.StringIO()):
            result = hw.dry_run()
        self.assertAlmostEqual(result["wheel_speeds_cm_s"][0], 4, places=2)
        self.assertAlmostEqual(result["wheel_speeds_cm_s"][1], 4, places=2)

    def test_explicit_hardware_flags_and_finite_limits_required(self):
        for argv in (["--run"], ["--run", "--confirm-supervised"],
                     ["--run", "--confirm-supervised", "--mode", "navigate"],
                     ["--seconds", "nan"], ["--steps-per-rev", "0"]):
            with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                hw.parse_args(argv)
        args = hw.parse_args(["--run", "--confirm-supervised", "--wheels-lifted"])
        self.assertTrue(args.run)


if __name__ == "__main__":
    unittest.main()
