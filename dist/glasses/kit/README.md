# 双镜片元件仿真 · Arduino UNO

这是可编辑的 Wokwi 项目源文件。原理图有 17 个器件、50 根线。Arduino 程序读取开关和 ADC，向两块 ILI9341 写入像素。镜腿、电池和鼻梁相机由两种自定义芯片模拟。这里不使用实物 USB、操作系统桌面或摄像头。

## 在 Pi Lab 运行

从 Pi Lab 左侧“智能眼镜模拟器”进入，或打开配套离线实验台。它会自动读取并运行 sketch.ino。可修改程序、按引脚接线、拨开关、调电位器并在 SPI 面板查看命令和数据。导出工程带上当前代码和接线。导入时选 diagram.json 和 sketch.ino，可只导入其中一个。Pi Lab 的导入仅支持这套 17 个器件，支持改变连接和位置。自定义驱动或芯片源码的修改需要在 Wokwi 工程中验证。

## 在 Wokwi 使用源文件

1. 解压 ZIP，打开 https://wokwi.com/projects/new/arduino-uno 创建 UNO 项目。不要把 ZIP 作为固件烧录。
2. 在原理图编辑器通过 + 和 Custom Chip 分别创建名为 temple、bridgecam 的两种 C 芯片。将相应 .chip.c 和 .chip.json 文件替换为工程中的同名文件。temple 在 diagram.json 中实例化两次，无需创建另一份定义。
3. 添加 Display.h 和 Host.h，将 sketch.ino、libraries.txt 和 diagram.json 用相应文件覆盖。最后替换 diagram.json，避免创建芯片时自动插入额外实例。依赖也可在 Library Manager 中核对。
4. 开始仿真，等待两个屏幕初始化。按下面的顺序验证。串口设置为 9600，显示模块只写，D12 用于输入而没有连接屏幕 MISO。

## 实验顺序

| 动作 | 预期响应 |
| --- | --- |
| 全部开关拨左 | 两片绿字，显示提示和两侧电量条 |
| USB L 或 USB R 拨右 | 对应的 PRESENT_N 变低，若无视频则显示 CHARGING，只有插线侧电量增加 |
| VIDEO 拨右 | 供电且视频有效，镜像 M 帧，SRC 切换内置测试图 |
| EXT 拨右 | 两片改读扩展 E 帧，修改主屏不改变扩展屏 |
| 两根 USB 均断开 | 若电池有电，回到绿色单色信息 |
| 按住 S 或快门按钮 | 指示灯亮起，A3 触发相机。A4 依次采样，A5 提供 96 个像素时钟。在默认程序中松开即恢复原画面 |
| 调曝光 | A2 与相机 EXP 共同接收旋钮输出，重新取景会改变图像亮度 |
| 左右电池旋钮均归零且无 USB | 电量采样更新后两屏全黑。接外电恢复 |
| 断开 lcdR:CS 后重启 | 右屏不能接收写入，左屏正常。接回 D8，再次运行 |
| 修改绿色常量 0x07E0 为 0xF800 | 再次运行，单色界面由绿变红 |

## 接线与代码

| 端口 | 连接 |
| --- | --- |
| D2 / D3 | 左 / 右镜腿 PRESENT_N，低有效。USB_N 由独立拨动开关接地 |
| D4 / D5 / D12 | 视频有效 / 扩展屏 / 主屏测试图，INPUT_PULLUP |
| D6 / D7 | 快门对地 / 通过 330 Ω 电阻驱动拍摄指示灯 |
| D10 / D8 | 左 / 右 ILI9341 片选 CS |
| D9 / D11 / D13 | 两屏共用 D/C、MOSI、SCK |
| A0 / A1 | 左 / 右镜腿 SOC，0 到 1023 表示剩余电量 |
| A2 / A3 / A4 / A5 | 相机曝光 / 触发 / 模拟像素 / 移位时钟 |

在 Pi Lab 的“电脑传图”里选择主屏 M 或扩展屏 E，点选颜色绘制并发送。若通过 Wokwi 串口发送，待画面稳定后按每帧一行发送 M 或 E 加 96 个 0 到 7 的数字。每个数字编码 3 位 RGB，从左上到右下逐行排列。例子给主屏发三色竖条。

```text
M444422221111444422221111444422221111444422221111444422221111444422221111444422221111444422221111
```

收到串口帧后，该通道使用最近的帧，重启清空。镜像与扩展是两个独立的低分辨率测试帧缓冲区。Serial 收到的是像素数据，并无 DisplayPort 信号。

## 连续投屏

用配套的 Pi Lab 双屏实时镜像页可以选择本地窗口，测量两个模拟控制器每秒完成的帧数。默认直写使用 240 × 135 RGB565，跳过 UNO 限速。选择 UNO 串口模型可对照 12 × 8 的效果。

连续传图时，请先接通 USB 和 VIDEO，关闭 EXT 并松开快门。发送 M 加 96 个数字后，等待双屏绘制完成的 `FRAME_DONE M` 回执再发下一帧。扩展模式对应 E。固件只在切换模式时清全屏。回执只表明程序完成两路写入。Wokwi for VS Code 可使用[本机串口桥](https://github.com/apple1day/pi_study/tree/main/tools/wokwi-screen)。

## 模型限制与来源

- 显示器是 240 × 320 TFT 的模拟部件。每个传输像素放大为 17 × 17 个 RGB565 像素。没有透光波导、光机或真实显示接口。
- 镜腿芯片通过 SET 旋钮初始化电量，0.1 秒后第一次采样，再每秒采一次。旋钮偏移超过 2 格会重新设置电量，否则每秒接线侧加 12、断线侧减 3，范围为 0 到 1023。这个速率用于课堂演示。两片镜腿芯片的供电脚接模拟器参考电源，电量为 0 时由固件清屏，并非真实电源切断。
- BridgeCam 保存一幅 12 × 8 灰度测试图。曝光在触发沿锁存，每次读出都要依靠连线和时钟。它不访问真实相机。
- Pi Lab 运行 Arduino 教学语法和两类芯片的等价 JavaScript 模型，SPI 按字节传递。Wokwi 版使用 C 芯片代码和 Adafruit 驱动。两边不保证逐时钟一致。此工程不能作为实物接线或充电电路方案。
- 自编工程源码依 MIT 许可开放，参见 LICENSE。外部驱动由各自的开源许可覆盖，未包含其编译产物。

参考资料：[Wokwi 自定义芯片](https://docs.wokwi.com/chips-api/getting-started) · [GPIO](https://docs.wokwi.com/chips-api/gpio) · [模拟引脚](https://docs.wokwi.com/chips-api/analog) · [ILI9341](https://docs.wokwi.com/parts/wokwi-ili9341) · [Adafruit ILI9341](https://github.com/adafruit/Adafruit_ILI9341) · [Adafruit GFX](https://github.com/adafruit/Adafruit-GFX-Library)
