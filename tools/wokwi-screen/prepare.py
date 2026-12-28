"""Build a VS Code workspace with the same UNO sketch, wiring and custom chips."""
import json
from pathlib import Path
from shutil import copyfile, which
from subprocess import run

HERE = Path(__file__).resolve().parent
KIT = HERE.parents[1] / "dist/glasses/kit"


def stage(dest):
    sketch = dest / "glasses"
    sketch.mkdir(parents=True, exist_ok=True)
    copyfile(HERE / "wokwi.toml", dest / "wokwi.toml")
    copyfile(KIT / "sketch.ino", sketch / "glasses.ino")
    for name in ("Display.h", "Host.h"):
        copyfile(KIT / name, sketch / name)
    # Only change initial switch positions. Video input is on the main channel.
    diagram = json.loads((KIT / "diagram.json").read_text(encoding="utf-8"))
    for part in diagram["parts"]:
        if part["id"] in ("usbL", "video"):
            part["attrs"]["value"] = "1"
    (dest / "diagram.json").write_text(json.dumps(diagram, ensure_ascii=False, indent=2),
                                      encoding="utf-8")
    for name in ("temple", "bridgecam"):
        for suffix in (".chip.json", ".chip.c"):
            copyfile(KIT / (name + suffix), dest / (name + suffix))


if __name__ == "__main__":
    for tool in ("arduino-cli", "wokwi-cli"):
        if not which(tool):
            raise SystemExit("未找到 " + tool + "，请先查看 README.md 安装依赖。")
    dest = HERE / "sim"
    stage(dest)
    run(["arduino-cli", "compile", "--fqbn", "arduino:avr:uno", "--output-dir", "build",
         "glasses"], cwd=dest, check=True)
    for name in ("temple", "bridgecam"):
        run(["wokwi-cli", "chip", "compile", name + ".chip.c", "-o", name + ".chip.wasm"],
            cwd=dest, check=True)
    print("请在 VS Code 中打开", dest, "并执行 Wokwi: Start Simulator")
