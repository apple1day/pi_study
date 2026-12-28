"""Send one low-resolution frame at a time to a local Wokwi RFC2217 server."""
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = "rfc2217://127.0.0.1:4000"
PAGE = Path(__file__).with_name("index.html").read_bytes()
ACK = b"FRAME_DONE M"


def send_frame(port, frame, timeout=30):
    if port.write(frame) != len(frame):
        raise OSError("partial serial write")
    # Reads use a short timeout. Only accept a complete, channel-specific line.
    deadline = time.monotonic() + timeout
    line = bytearray()
    while time.monotonic() < deadline:
        c = port.read(1)
        if c == b"\n":
            if line.rstrip(b"\r") == ACK:
                return
            line.clear()
        elif len(line) <= 256:
            line.extend(c)
    raise TimeoutError("missing main frame acknowledgement")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # Do not log requests.

    def setup(self):
        super().setup()
        self.connection.settimeout(4)

    def respond(self, status, body=b""):
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy",
                         "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
                         "connect-src 'self'; media-src blob: mediastream:; img-src data:; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.headers.get("Host") != self.server.address or self.path != "/":
            return self.respond(404)
        self.respond(200, PAGE)

    def do_POST(self):
        if (self.path != "/frame" or self.headers.get("Host") != self.server.address or
                self.headers.get("Origin") != "http://" + self.server.address or
                self.headers.get("Content-Type") != "application/octet-stream"):
            return self.respond(403)
        if self.headers.get("Content-Length") != "97" or self.headers.get("Transfer-Encoding"):
            return self.respond(400)
        frame = self.rfile.read(97)
        if not re.fullmatch(rb"M[0-7]{96}", frame):
            return self.respond(400)
        if not self.server.lock.acquire(blocking=False):
            return self.respond(409)
        try:
            if self.server.failed:
                return self.respond(503)
            try:
                send_frame(self.server.port, frame)
            except OSError:
                # Do not miscount a late ACK as a new completion after timeout.
                self.server.failed = True
                return self.respond(504)
            self.respond(204)
        finally:
            self.server.lock.release()


def make_server(port, number=8765):
    server = ThreadingHTTPServer(("127.0.0.1", number), Handler)
    server.address = "127.0.0.1:" + str(server.server_port)
    server.port = port
    server.failed = False
    server.lock = threading.Lock()
    return server


if __name__ == "__main__":
    try:
        import serial
    except ImportError:
        raise SystemExit("请先运行 python3 -m pip install pyserial")
    try:
        with serial.serial_for_url(PORT, baudrate=9600, timeout=0.2) as port, make_server(port) as server:
            print("串口已连接。请打开 http://" + server.address + "/ ，按 Ctrl+C 关闭。")
            server.serve_forever()
    except KeyboardInterrupt:
        pass
    except OSError as exc:
        raise SystemExit(f"请检查 Wokwi 仿真和本机 4000、8765 端口。{exc}")
