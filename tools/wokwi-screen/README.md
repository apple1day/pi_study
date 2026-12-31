# 向 Wokwi for VS Code 的双屏电路投屏

这个工具在你的电脑上运行。浏览器将你选定的共享源缩成 12 × 8 的八色图，每次只向本机串口桥发送 97 字节。桥接程序连接 VS Code 扩展提供的 RFC2217 串口。请使用此仓库带 `FRAME_DONE M` 回执的固件，原来网页上的串口监视器无法直接连接这个工具。

## 准备本地工作区

需要 Python 3.9+、[Arduino CLI](https://arduino.github.io/arduino-cli/)、[Wokwi CLI](https://github.com/wokwi/wokwi-cli/releases) 0.20+ 和已激活许可的 [Wokwi for VS Code](https://docs.wokwi.com/vscode/getting-started)。下载依赖和首次编译需要联网。以下命令从仓库根目录运行，适用于 macOS 和 Linux。

```sh
cd tools/wokwi-screen
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install pyserial==3.5
arduino-cli core update-index
arduino-cli core install arduino:avr
arduino-cli lib update-index
arduino-cli lib install "Adafruit BusIO@1.17.4" "Adafruit GFX Library@2.0.1" "Adafruit ILI9341@1.7.1"
python3 prepare.py
```

`prepare.py` 将 [原工程](../../dist/glasses/kit) 复制到生成目录 `sim/`，只将左侧 USB 和 VIDEO 的初始位置设为开。它编译 UNO 固件及两种自定义芯片，重新运行会更新生成目录中的工程文件。如需修改，请编辑原工程后重新构建。

1. 在 VS Code 里打开 **tools/wokwi-screen/sim** 文件夹。按 F1，执行 **Wokwi: Start Simulator**，直至两块镜片显示 PC MIRROR。保持仿真标签页可见，关闭其他串口客户端。
2. 在刚才的终端运行 `python3 bridge.py`。浏览器打开 [http://127.0.0.1:8765/](http://127.0.0.1:8765/)，与 VS Code 并排。
3. 先点“测试图”检查回执。停止后点“选择共享窗口”，选择播放动态内容的窗口。浏览器会要求你亲自授权，Mac 也可能要求在系统设置中允许该浏览器录屏。建议连续测试 30 秒以上，并记录测试时 Wokwi 显示的仿真速度。
4. 点“停止”结束采样，再退出仿真以清除双屏上停留的最后一帧。终端按 Ctrl+C 关闭串口桥。

## 读数与限制

- **双屏 FPS** 为收到的 `FRAME_DONE M` 行数除以本机实际经过的秒数。一次回执代表程序完成左右两块显示控制器的写入。它不检测物理面板是否连接，也不保证浏览器已把每帧呈现在屏幕上。最近往返时间包括采样、传输、仿真执行和回执。
- 传输格式为 M 加 96 个 RGB111 数字，无换行，9600 波特。等待当前主屏回执后才取下一帧，跳过中间图像。此分辨率只适合验证大色块和动态轮廓。静止画面可能不产生新采样。
- 在 EXT 关闭、至少一路 USB 及 VIDEO 接通、快门松开时测试。若 30 秒内没有完整匹配的回执，桥接会停止接受新帧，避免迟到的回执被误计。检查仿真是否暂停、接口及版本是否正确，再重启仿真与桥接。
- 工具不采集音频、不存图。网页仅向本机地址发送缩小后的像素。不要把 4000 或 8765 转发到公网。
- 只运行本地模拟串口回归测试可用 `python3 -m unittest -v test_bridge.py`，无需安装上述依赖。

[串口转发](https://docs.wokwi.com/vscode/project-config#serial-port-forwarding) · [自定义芯片构建](https://docs.wokwi.com/guides/custom-chips-to-wasm) · [浏览器屏幕共享](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia)
