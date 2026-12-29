# Pi Lab 24–25 · XIAO ESP32-S3 Sense 相机

**第 25 课是 USB Host 台架方案。** 有线转接、升压和 U 盘都占空间。若优先把电路装进镜腿，先做第 24 课的 TF 版。以下依据 Seeed 主板 V1.51 第 4 页及扩展板 V1.2。不同批次可能更换传感器、稳压或充电芯片。先核对板号、丝印和连接器方向。此设计尚未实机验证。

![主板与 U 盘的电源分路和数据线](../dist/sense-wiring.svg)

## 怎么接

1. 断电。先将 Sense 原装扩展板与主板的板对板连接器对正扣合。按对应排线座方向安装原配摄像头。不要对裸传感器直接接 3.3 V 或锂电池。
2. 先用限流台式电源模拟单节电池，核对 BAT± 极性，测试时拔掉电脑。勿将电源和电池并联。供电正极分两路，一路到主板 BAT+，另一路到升压模块输入。电池负极、BAT−、升压地、限流开关地、转接板地和 USB-A 4 脚共地。
3. D0 / GPIO1 开内部上拉，常开按键另一端接地。D1 / GPIO2 串 330 Ω 到外露红灯阳极，阴极接地。以红灯正向压降 1.9 V 估算，电流约 4.2 mA。先实测亮度与极性，摄像头工作时灯必须清楚可见。固件只能控制引脚，无法检测灯损坏。麦克风保持关闭，拍摄前征得相关人员同意。
4. TF 版插入 FAT32 microSD 卡即可。USB 版按下表制作专用测试转接板，先核对不通电时的通断，再空载、带假负载和真盘分阶段测试。

| USB-A 母座 | 对端 | 检查 |
| --- | --- | --- |
| 1 VBUS | 升压 5 V 经独立限流和反向电压保护开关的 OUT | 只送下游。与板端 USB-C VBUS、XIAO 的 5V 焊盘、BAT+、3V3 隔离 |
| 2 D− | 专用 USB-C 公头 D−，经主板 R3 到 GPIO19 | 禁止交换、短接或分接普通 GPIO |
| 3 D+ | 专用 USB-C 公头 D+，经主板 R4 到 GPIO20 | 板上已有 22 Ω 串阻，不重复串接 |
| 4 GND | USB-C 公头 GND 及公共参考地 | 保留连续、低阻的回流路径 |

**转接板只用于这套固定台架。** 板载 USB-C 两个 CC 均有 5.1 kΩ 下拉，电池供电时 5V 脚无输出。使用只有数据对和 GND 连通的专用公头夹具，板侧 VBUS、CC、SBU 均不接。由固件固定 Host 角色，完全绕开 Type-C 供电协商。不可使用会把 VBUS 直通的普通 OTG 转接头、Y 线或并接电脑。这套夹具不具备通用 Type-C 主机口的兼容性或认证。量产需独立评审角色检测、电源路径、过流关断和 ESD。

D± 通过短 PCB 差分对并行等长布线，目标 90 Ω ±10%，连接器附近放低电容 USB ESD 保护。不要用长杜邦线或面包板走 USB，也不要同时从背面测试点另引一对线。实物按连接器图纸中的脚号接，留意焊接面镜像。USB Host 和 USB Serial/JTAG 共享片内 PHY。烧录前先卸载 U 盘、关闭下游电源并拆下夹具。

### 扩展板内部网络

模拟器 1–14 按 XIAO 原理图 U9 编号，15–22 只是展开后的网络图号。BAT± 为背面焊盘。SCCB、DVP 和 PWR 每一条都代表一组板内网络，实物由连接器一次接好，无需逐根焊线。

| 功能 | GPIO / 供电 |
| --- | --- |
| PWR 与 GND | 通过板对板接口的 VIN、3V3 和地，由扩展板稳压。V1.2 图示相机电源包含 2.8 V、1.3 V |
| SCCB 配置 | SDA 40，SCL 39 |
| 图像时钟和同步 | XCLK 10，PCLK 13，VSYNC 38，HREF 47 |
| DVP 数据 Y2 至 Y9，驱动 d0 至 d7 | 15、17、18、16、14、12、11、48 |
| TF SPI | SCK 7，MISO 8，MOSI 9，CS 21。板载用户灯与 CS 共脚，拍摄指示独立使用 GPIO2 |
| PDM 麦克风 | CLK 42，DATA 41，示例不初始化 |

## 元件与电源预算

| 数量 | 元件 | 选型和接法 |
| --- | --- | --- |
| 1 套 | XIAO ESP32-S3 Sense、配套摄像头、原装扩展板 | 官方整套参考外形约 21 × 17.8 × 15 mm。按实际镜头高度留空间 |
| 各 1 | 常开按键、前向红灯、330 Ω、总开关 | 总开关按电池侧峰值电流选型，接在保护输出和分支之间 |
| 1 | 有保护板的 1S 锂电池包 | 3.7 V 标称，4.2 V 充满。具备过充、过放、过流、短路保护，核对允许充放电电流和温度范围 |
| 1 | TF 版使用 FAT32 microSD，USB 版使用兼容全速、BOT 和透明 SCSI 的 USB-A U 盘 | 先用空白测试介质，优先选低峰值电流型号 |
| 各 1 | USB 版增加 1S 升压模块、USB 配电开关、定制转接 PCB、USB-C 公头、USB-A 母座和低电容 ESD 阵列 | 升压模块含欠压停机，按电池最低工作电压核算，示例选能稳供 5 V / 1 A 的模块。其额定值不代表允许 U 盘取 1 A |
| 1 组 | 配电开关外围 | 参考 TPS2553DBV，43.2 kΩ 1%、10 kΩ 两只、EN 拨动开关、输入去耦、输出储能电容。具体按所选模块及数据手册布局 |

**配电开关参考。** TPS2553DBV 1 脚 IN 接升压 5 V，靠近引脚加至少 0.1 µF 对地去耦。2 脚接地。3 脚 EN 用 10 kΩ 下拉，手动开关接通至 IN 使能，默认关闭。4 脚 /FAULT 开漏，经 10 kΩ 上拉至 3V3 并留测试点。5 脚 ILIM 经 43.2 kΩ 1% 到地，按数据表对应限流区间约 544–673 mA。6 脚 OUT 在母座旁配置有效值至少 120 µF 的对地储能电容。核对启动浪涌和稳定性。仅用配置后不超过 500 mA 且枚举前符合 USB 取电限制的设备。若故障输出拉低，立即断开 EN 并排查，避免反复热重试。示例未自动读取 /FAULT，模拟器把过流简化成直接关断。

**电池验算示例。** 假设下游 5 V × 0.5 A、电池 3.3 V、效率 85%，仅升压一路就约需 0.89 A。再加主板、摄像头、启动峰值和裕量。不能只看 mAh 选小电芯。V1.51 图纸充电设定约 110 mA，先确认电芯允许值。板载充电芯片不能替代电芯保护。关闭升压并拆下转接板后再按官方方式充电。禁止在佩戴时充电或做故障实验。固定并绝缘焊点，避免镜腿挤压电芯，完成温升评估前只在台架测试。

## 三种存储如何取舍

| 介质 | 额外体积 | 供电 | 录像速度与限制 | 实现 |
| --- | --- | --- | --- | --- |
| TF | 扩展板已有卡槽，只多一张卡 | 板内 3V3，需评估写入峰值 | 例如 SPI 20 MHz 的裸线速上限 2.5 MB/s。测实际写入停顿与同步耗时 | 优先用于微型录像。需 SPI、卡驱动、FAT |
| USB-A U 盘 | 多出母座、U 盘、转接板、升压和保护 | 额外 5 V VBUS，插入浪涌和电池放电要求高 | S3 全速 12 Mbit/s，原始上限 1.5 MB/s。扣除协议、文件系统和同步开销后更低 | 最高。需 Host 枚举、MSC、FAT、卸载和掉盘恢复 |
| 板载 Flash | 无外接介质 | 板内供电，须计擦写电流 | V1.51 共 8 MB，还要留固件、分区表等。假设仅分配 2 MB，按 0.45 MB/s 约 4.4 秒，未扣开销。擦除会停顿且有寿命限制 | 适合少量照片或缓存。需专用数据分区、磨损均衡和容量管理 |

以 45 kB/帧、10 帧/秒估算，约 0.45 MB/s，1 分钟约 27 MB。画面纹理、曝光和 JPEG 质量会改变帧大小。上述速率都是预算或物理上限。实测应记录总字节数、帧数、采集时长、最长写入和同步延迟。以峰值帧大小及最长阻塞时间估算缓冲空间。本示例单帧缓冲，慢盘会降低帧率。

## 模拟器与台架验收

- 第 24 课运行后按一下 button1。第 25 课短按松手拍照，按满 2 秒开录，松手后再按停止。红灯覆盖拍摄，全程无音频。
- 点击 usb1 检查插入、Host、枚举、MSC、FAT 和可写状态。课程预置成功条件，元件库新拖入的盘默认未启动驱动。取消任意一项，确认不再模拟挂载。点击 boost1 测试过流或关闭隔离。将容量设为 1 MB，录像约 2 秒应因空间不足停止。已写入的模拟容量不会回滚。
- `npm run check` 和 `npm test` 用于本地检查。浏览器没有真实 USB 堆栈、摄像头或存储设备，无法验证端口兼容性、信号质量、热设计和实测帧率。
- 实物先断电测极性、隔离及电源与地之间是否短路。验证电源在假负载和插盘瞬间的下游电压、纹波、限流及主板 3V3 波形。下游端口按 4.75–5.25 V 设计，不能靠万用表平均值排除瞬态跌落。不要在实物上复现错接或短路。
- 用可丢弃的 FAT32 测试盘依次验证枚举、单张 JPEG、长按录像、停止封口、正常卸载、重新读取和长时间温升。存储故障先用模拟器注入。固件的错误路径、真实吞吐和掉电恢复尚待台架验证。

### ESP-IDF 参考固件

[源代码](../examples/xiao_usb_camera/main/main.c) 只覆盖第 25 课的单盘方案。使用 ESP-IDF 5.5.2，组件版本见工程清单。首次构建需可访问组件仓库。先断开夹具和升压支路，再用数据线烧录。

```sh
cd examples/xiao_usb_camera
idf.py set-target esp32s3
idf.py build
idf.py -p /dev/your-port flash
```

断开电脑的主板 USB 线后再接台架。串口日志使用 3.3 V USB-UART 的 RX 接 D6 / GPIO43，GND 共地，115200 波特，不接串口模块的供电脚。看到 `Host ready` 再手动打开配电开关，插入测试盘，看到 `ready` 后操作。待机按 BOOT 安全卸载，确认 `unmounted` 后再断开 EN 和拔盘。再次使用需复位。

VGA、无声、裸 MJPEG（.MJP），单段约 5 分钟封顶，每 10 帧同步一次，逐帧检查余量并预留 128 KiB。短写、掉盘或空间不足会停止并尽量保留 .TMP。突然断电仍可能损坏 FAT。不会自动格式化或尝试恢复文件。相机、写入和同步均完成后才报告成功。播放命令按 10 fps 解释原始帧，文件不含时间戳，实际帧率请用串口帧数除以记录秒数。

```sh
ffplay -f mjpeg -framerate 10 FILE.MJP
```

## 官方依据

- Seeed [引脚、尺寸和电池供电](https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/) · [主板 V1.51，第 4 页](https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32S3/new-res/202003753_XIAO%20ESP32S3%20Sense_V1.51_SCH_260611.pdf) · [扩展板 V1.2](https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32S3/res/XIAO_ESP32S3_Exp_Board_v1.2_SCH_PDF_260810.pdf) · [相机示例](https://wiki.seeedstudio.com/xiao_esp32s3_camera_usage/)
- Espressif [原理图检查](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html) · [PCB 布局](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/pcb-layout-design.html) · [USB Host 及 PHY](https://docs.espressif.com/projects/esp-usb/en/latest/esp32s3/usb_host.html) · [USB 全速带宽](https://docs.espressif.com/projects/esp-iot-solution/en/latest/usb/usb_overview/usb_otg.html)
- Espressif [MSC](https://components.espressif.com/components/espressif/usb_host_msc) · [相机驱动](https://components.espressif.com/components/espressif/esp32-camera) · [磨损均衡](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/storage/wear-levelling.html)
- TI [TPS2553 数据手册，第 4、21、23 页](https://www.ti.com/lit/ds/symlink/tps2553.pdf) · [1S 保护功能举例](https://www.ti.com/product/BQ2970)
