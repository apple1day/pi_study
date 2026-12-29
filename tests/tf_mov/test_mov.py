"""Native muxer tests. No device, camera access, audio or private images."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
SRC = HERE.parents[1] / "examples" / "xiao_tf_camera" / "main"


class QuickTimeTests(unittest.TestCase):
    @classmethod
    def run_tool(cls, *cmd):
        return subprocess.check_output(cmd, cwd=cls.path)

    @classmethod
    def setUpClass(cls):
        workdir = tempfile.TemporaryDirectory()
        cls.addClassCleanup(workdir.cleanup)
        cls.path = Path(workdir.name)
        cls.run_tool(os.environ.get("CC", "cc"), "-std=c11", "-D_POSIX_C_SOURCE=200809L",
                     "-O2", "-Wall", "-Wextra", "-Werror", "-pedantic", "-I", SRC,
                     HERE / "fixture.c", SRC / "mov.c", "-o", "fixture")
        for source, frames, dest in [("testsrc2", 3, "%d.jpg"), ("color", 1, "black.jpg")]:
            # Generate camera-like complete JPEG frames, without a network or devices.
            pattern = f"{source}=size=640x480:rate=10"
            cls.run_tool("ffmpeg", "-v", "error", "-f", "lavfi", "-i", pattern,
                         "-frames:v", str(frames), "-an", "-threads", "1", "-c:v", "mjpeg", dest)
        cls.run_tool("./fixture")

    def probe(self, name, packets=False):
        meta = json.loads(self.run_tool(
            "ffprobe", "-v", "error", "-of", "json", "-show_streams", "-show_format",
            *(["-show_packets"] if packets else []), name))
        self.assertEqual(meta["format"]["tags"]["major_brand"], "qt  ")
        self.assertEqual(len(meta["streams"]), 1)
        stream = meta["streams"][0]
        self.assertEqual((stream["codec_type"], stream["codec_name"], stream["codec_tag_string"]),
                         ("video", "mjpeg", "jpeg"))
        self.assertEqual((stream["width"], stream["height"]), (640, 480))
        return meta

    def test_variable_rate_and_decoding(self):
        meta = self.probe("variable.mov", packets=True)
        self.assertEqual(meta["streams"][0]["time_base"], "1/1000")
        self.assertEqual(meta["streams"][0]["duration_ts"], 428)
        movie = (self.path / "variable.mov").read_bytes()
        self.assertEqual(len(meta["packets"]), 3)
        for i, (packet, pts, duration) in enumerate(zip(meta["packets"], (0, 100, 337), (100, 237, 91)), 1):
            self.assertEqual((packet["pts"], packet["duration"]), (pts, duration))
            self.assertIn("K", packet["flags"])
            pos, size = int(packet["pos"]), int(packet["size"])
            self.assertEqual(movie[pos:pos+size], (self.path / f"{i}.jpg").read_bytes())
        raw = self.run_tool("ffmpeg", "-v", "error", "-xerror", "-i", "variable.mov",
                            "-fps_mode", "passthrough", "-threads", "1", "-pix_fmt", "rgb24",
                            "-f", "rawvideo", "-")
        self.assertEqual(len(raw), 640 * 480 * 3 * 3)

    def test_one_frame_and_full_index(self):
        for name, count, ms in [("one.mov", 1, 1), ("limit.mov", 3000, 300000)]:
            stream = self.probe(name)["streams"][0]
            self.assertEqual(stream["time_base"], "1/1000")
            self.assertEqual((int(stream["nb_frames"]), stream["duration_ts"]), (count, ms))

    def test_interrupted_copy_contains_raw_jpegs(self):
        temp = (self.path / "power.tmp").read_bytes()
        self.assertEqual(temp[20:28], b"\0\0\0\0mdat")
        self.assertEqual(temp[28:], b"".join((self.path / f"{i}.jpg").read_bytes() for i in (1, 2, 3)))
        self.run_tool("ffmpeg", "-v", "error", "-f", "mjpeg", "-framerate", "10",
                      "-skip_initial_bytes", "28", "-i", "power.tmp", "-c:v", "copy",
                      "-tag:v", "jpeg", "recovered.mov")
        self.assertEqual(self.probe("recovered.mov")["streams"][0]["nb_frames"], "3")


if __name__ == "__main__":
    unittest.main()
