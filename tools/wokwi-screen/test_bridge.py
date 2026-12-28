"""Local tests with a fake serial device. No Wokwi, camera or PySerial required."""
from http.client import HTTPConnection
from io import BytesIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import unittest

import bridge
import prepare

FRAME = b"M" + b"01234567" * 12


class FakePort:
    def __init__(self, reply):
        self.reply = BytesIO(reply)
        self.written = []

    def write(self, data):
        self.written.append(data)
        return len(data)

    def read(self, size):
        return self.reply.read(size)


class TestBridge(unittest.TestCase):
    def test_channel_and_complete_ack(self):
        for reply in (b"FRAME_DONE E\n", b"FRAME_DONE M", b"MODE=3\n"):
            with self.assertRaises(TimeoutError):
                bridge.send_frame(FakePort(reply), FRAME, timeout=0.005)

    def test_local_only(self):
        port = FakePort(b"MODE=3\r\nFRAME_DONE E\r\nFRAME_DONE M\r\n")
        with bridge.make_server(port, 0) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            def post(data=FRAME, address=server.address, origin="http://" + server.address):
                http = HTTPConnection(*server.server_address, timeout=3)
                try:
                    http.request("POST", "/frame", data, {"Content-Type": "application/octet-stream",
                                                         "Host": address, "Origin": origin})
                    return http.getresponse().status
                finally:
                    http.close()
            try:
                self.assertEqual(post(origin="https://example.org"), 403)
                self.assertEqual(post(address="example.org"), 403)
                for invalid in (FRAME + b"\n", b"M" + b"8"*96, b"E" + FRAME[1:]):
                    self.assertEqual(post(invalid), 400)
                with server.lock:
                    self.assertEqual(post(), 409)
                self.assertEqual(port.written, [])
                self.assertEqual(post(), 204)
                self.assertEqual(port.written, [FRAME])
                server.failed = True
                self.assertEqual(post(), 503)
            finally:
                server.shutdown()
                thread.join()

    def test_project(self):
        with TemporaryDirectory() as folder:
            dest = Path(folder)
            prepare.stage(dest)
            diagram = json.loads((dest / "diagram.json").read_text(encoding="utf8"))
            controls = {p["id"] for p in diagram["parts"] if p["attrs"].get("value") == "1"}
            self.assertEqual(controls, {"usbL", "video"})
            self.assertEqual(len(diagram["connections"]), 50)
            self.assertEqual((dest / "glasses/glasses.ino").read_bytes(), (prepare.KIT / "sketch.ino").read_bytes())


if __name__ == "__main__":
    unittest.main()
