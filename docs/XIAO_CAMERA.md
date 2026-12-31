# 第 24 课 · XIAO ESP32-S3 Sense 眼镜相机

[返回首页](../README.md) · [启动和操作](../how_to_use.md#sense-camera) · [进入本地实验](http://localhost:8000/?lesson=glasses-photo)

**镜腿样机先选 TF 卡，USB Host 留在台架上测试。** 模拟器共用一份教学程序。实机按介质分别烧录，两套工程共用快门状态机和相机配置。单击松手拍照，按满 2 秒开始静音录像，松手继续录，再按一次停止并保存。程序工具栏的「停止」会中断当前录像。

| 对照项 | 第 24 课「模拟拍摄」 | ESP-IDF 参考固件 |
| --- | --- | --- |
| 存储目标 | TF 卡和 U 盘二选一 | [板载 TF 卡](../examples/xiao_tf_camera/README.md)或 [USB-A 单盘台架](../examples/xiao_usb_camera/)，后者需转接和供电 |
| 拍摄结果 | 「拍摄记录」显示模拟 JPG / AVI 条目，不产生媒体文件 | 均拍 JPG，TF 录静音 MOV，U 盘录裸 MJPEG（.MJP） |
| 验证范围 | 检查接线、按键、指示灯、容量和故障处理 | 尚待实机验证，需测写入速度、掉电恢复和温升 |

## 供电与续航

打开[第 24 课](http://localhost:8000/?lesson=glasses-photo)，进入「模拟拍摄」，选「TF 卡」和「供电与续航」。以下操作仅在模拟器中进行。

| 实验 | 操作 | 应看到的结果 |
| --- | --- | --- |
| 比较容量 | 断开 USB-C，电量设为 50%，录像电流设为 200 mA。将容量从 200 改为 400 mAh | 扣除 20% 预留电量，剩余录像时间约从 18 增至 36 分钟 |
| 检查充电倍率 | 设 0.5C、USB 预算 500 mA，接入 USB-C。对比上述两块电池 | 200 mAh 只允许 100 mA，模拟器暂停充电。400 mAh 允许 200 mA，进入约 109 mA 恒流充电 |
| 复现单面供电 | 保持 CC2 为 5.1 kΩ，将 CC1 设为开路。先选 CC1，再翻转到 CC2 | CC1 方向改用电池，CC2 方向恢复 USB。两路短接会使两个方向都失败，试完恢复独立下拉 |
| 验证低电量收尾 | 拔掉 USB-C，设 200 mAh、25%、录像 200 mA、60×，长按快门 2 秒后松开 | 约 3 秒后达到 20%，自动停录并保存一条约 3 分钟的模拟记录，随后转入待机 |
| 对比故障关断 | 恢复 50% 和 1×，重新录像并注入过流故障 | 立即中断，本段不新增文件。清除故障后重试，切勿在实机上制造短路或过充 |

相机面板可见时自动计算待机耗电，暂停程序可冻结计时。1×、10×、60×、600× 同步改变充放电、录像时长和存储消耗，长按快门始终按真实 2 秒判断。U 盘模式占用 USB Host，模型禁用板端 USB-C 输入。

**仿真假设。** [电源模型](../dist/camera-power.js)默认使用电池侧待机 3 mA、拍照 180 mA × 2 秒、录像 200 mA。剩余录像分钟数 = 容量（mAh）× max(当前电量比例 − 0.20, 0) × 60 ÷ 录像电流（mA）。USB 侧估算电流为 3.7 × 负载电流 ÷ (5 × 0.90) 加充电电流。电池电流正值为放电，负值为充电。模型按电量低于 5% 预充、5% 至 80% 恒流、80% 起恒压减流、100% 停充。电量分段、电压示值和 20% 自动保存仅用于教学，需另行验证实机低压收尾。

**实机边界。** [Sense V1.51 原理图第 4 页](https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32S3/new-res/202003753_XIAO%20ESP32S3%20Sense_V1.51_SCH_260611.pdf#page=4)显示 CC1、CC2 已各经 5.1 kΩ 接地，无需再并电阻。板端使用 5 V，不支持 PD 升压。可用电流取决于供电端及 [USB-C 取电规则](https://www.usb.org/sites/default/files/USB%20Type-C%20Spec%20R2.0%20-%20August%202019.pdf#page=193)。按 [SGM40567 手册第 3–4 页](https://www.sg-micro.com/rect/assets/e95e555a-a8a2-4761-b86a-6554dff2d8ed/SGM40567.pdf#page=3)，R10 为 220 kΩ 时恒流设定约 24000 ÷ 220 = 109 mA。网页禁充仅作风险提示，实板不会按输入的容量自动限流。

[Seeed 系列规格书表 4-2、4-6](https://files.seeedstudio.com/wiki/XIAO/Seeed_Studio_XIAO_ESP32-S3_Series_Datasheet-26.11.3.pdf#page=43)给出的 BAT 推荐范围为 3.3–4.2 V。Sense 深睡 2.28 mA 来自 OV3660 扩展板在 25 ℃、3.7 V、禁用麦克风及 SD 通信时的测试。现用镜头、TF 卡与固件需在 BAT 支路重测待机、录像平均值和写入峰值。BAT 焊盘无反接保护，接入前先核对极性及电池包充放电额定值。

## 镜头和镜腿怎么放

按佩戴者的左右方向看「镜架布局」。图中位置用于安排走线，开孔和装配以实物复测为准。

![默认 TF 方案，左镜腿电池、鼻梁镜头和右镜腿主控](../dist/camera-frame.svg)

| 位置 | 元件与走线 | 打样时先检查 |
| --- | --- | --- |
| 鼻梁中央 | 镜头朝前，旁边放外露红色指示灯，两者之间设遮光隔断 | 模拟人头上检查镜框遮挡、近距离反光和镜头温升 |
| 右上框至右镜腿前端 | 相机软排线接 Sense 扩展板。主控与存储靠前，快门朝上 | 先做不折叠样架。量光心到排线座的真实走线路径，预留插入、弯折和固定余量 |
| 左镜腿后段 | 带保护的单节电池包，正负线沿上框成对走向主板 | 给保护板、绝缘和线束留位，避免铰链夹线和螺丝挤压电芯 |
| 镜架外的台架 | USB 升压、限流与隔离电路、转接板及 U 盘 | 先验证下游 VBUS 不会反送主板，再接测试盘 |

Sense 整套约 21 × 17.8 × 15 mm。先用外夹壳验证交互，窄镜腿需另评估定制板。现行套装的 OV5640 定焦头约 8 × 8 × 4.5 mm，旧批次可能是 OV3660。另售长排线 OV5640 自动对焦款（114993115）的[工程图第 3 页](https://files.seeedstudio.com/wiki/OV5640_for_ESP32S3_sense/OV5640_Datasheet.pdf#page=3)标出 **70.5 ± 0.2 mm 全长**，包含镜头和尾端。若长度不足，先把排线座移到右上框外缘，不能拉紧排线跨过活动铰链。全长和裸头高度都不能直接用作外壳尺寸。

## 接线步骤

电路参考 Seeed 主板 V1.51 第 4 页及扩展板 V1.2。不同批次可能更换传感器、稳压或充电芯片，先核对板号、丝印和连接器方向。

![Sense 默认 TF 版接线，含常开快门、前向指示灯、原装扩展座和电池](../dist/sense-tf.svg)

1. 断电。先将 Sense 原装扩展板与主板的板对板连接器对正扣合。按对应排线座方向安装原配摄像头。不要对裸传感器直接接 3.3 V 或锂电池。
2. 先用限流台式电源模拟单节电池，核对 BAT± 极性，测试时拔掉电脑。勿将电源和电池并联。TF 方案只需要主板供电。USB 方案将供电正极分两路，一路到主板 BAT+，另一路到升压模块输入。电池负极、BAT−、升压地、限流开关地、转接板地和 USB-A 4 脚共地。
3. D1 / GPIO2 开内部上拉，常开快门另一端接地。D3 / GPIO4 经 470 Ω 电阻接外露红灯阳极 A，阴极 K 接地。按 3.3 V 输出和红灯正向压降 1.9 V 估算，电流约 3.0 mA。先实测亮度与极性，摄像头工作时灯必须清楚可见。固件只能控制引脚，无法检测灯损坏。麦克风保持关闭，拍摄前征得相关人员同意。
4. TF 版使用扩展板自带卡槽，先选 [32 GB 以内、FAT32 格式的 microSD 卡](https://wiki.seeedstudio.com/xiao_esp32s3_sense_filesystem/)。USB 版按下表制作专用测试转接板，先核对不通电时的通断，再空载、带假负载和真盘分阶段测试。

从元件面看、USB-C 朝上，左排从上到下第 2 个焊盘是 D1，第 4 个是 D3，右排从上到下第 2 个是 GND。教学代码使用 `Pin(2, Pin.IN, Pin.PULL_UP)` 和 `Pin(4, Pin.OUT)`。从旧实验迁移时应同时更新快门、灯的引脚和限流电阻。

### 仅 USB Host 方案需要的连接

![主板与 U 盘的电源分路和数据线](../dist/sense-wiring.svg)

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
| TF SPI | SCK 7，MISO 8，MOSI 9，CS 21。板载用户灯与 CS 共脚，拍摄指示独立使用 GPIO4 |
| PDM 麦克风 | CLK 42，DATA 41，示例不初始化 |

## 元件与电源预算

| 数量 | 元件 | 选型和接法 |
| --- | --- | --- |
| 1 套 | XIAO ESP32-S3 Sense、配套摄像头、原装扩展板 | 官方整套参考外形约 21 × 17.8 × 15 mm。按实际镜头高度留空间 |
| 各 1 | 常开快门、前向红灯、470 Ω 电阻、总开关 | 总开关按电池侧峰值电流选型，接在保护输出和分支之间 |
| 1 | 有保护板的 1S 锂电池包 | 3.7 V 标称，4.2 V 充满。具备过充、过放、过流、短路保护，核对允许充放电电流和温度范围 |
| 1 | TF 版使用 FAT32 microSD，USB 版使用兼容全速、BOT 和透明 SCSI 的 USB-A U 盘 | 先用空白测试介质，优先选低峰值电流型号 |
| 各 1 | USB 版增加 1S 升压模块、USB 配电开关、定制转接 PCB、USB-C 公头、USB-A 母座和低电容 ESD 阵列 | 升压模块含欠压停机，按电池最低工作电压核算，示例选能稳供 5 V / 1 A 的模块。其额定值不代表允许 U 盘取 1 A |
| 1 组 | 配电开关外围 | 参考 TPS2553DBV，43.2 kΩ 1%、10 kΩ 两只、EN 拨动开关、输入去耦、输出储能电容。具体按所选模块及数据手册布局 |

**配电开关参考。** TPS2553DBV 1 脚 IN 接升压 5 V，靠近引脚加至少 0.1 µF 对地去耦。2 脚接地。3 脚 EN 用 10 kΩ 下拉，手动开关接通至 IN 使能，默认关闭。4 脚 /FAULT 开漏，经 10 kΩ 上拉至 3V3 并留测试点。5 脚 ILIM 经 43.2 kΩ 1% 到地，按数据表对应限流区间约 544–673 mA。6 脚 OUT 在母座旁配置有效值至少 120 µF 的对地储能电容。核对启动浪涌和稳定性。仅用配置后不超过 500 mA 且枚举前符合 USB 取电限制的设备。若故障输出拉低，立即断开 EN 并排查，避免反复热重试。示例未自动读取 /FAULT，模拟器把过流简化成直接关断。

**电池验算示例。** 假设下游 5 V × 0.5 A、电池 3.3 V、效率 85%，仅升压一路就约需 0.89 A。再加主板、摄像头、启动峰值和裕量。不能只看 mAh 选小电芯。V1.51 图纸充电设定约 110 mA，系列规格书表 4-3 给出约 100 mA 的估计值。先核对实物版本和电芯允许值，再测实际充电电流。板载充电芯片不能替代电芯保护。关闭升压并拆下转接板后再按官方方式充电。禁止在佩戴时充电或做故障实验。固定并绝缘焊点，避免镜腿挤压电芯，完成温升评估前只在台架测试。

## 三种存储如何取舍

| 介质 | 额外体积 | 供电 | 录像速度与限制 | 实现 |
| --- | --- | --- | --- | --- |
| TF | 扩展板已有卡槽，只多一张卡 | 板内 3V3，需评估写入峰值 | 例如 SPI 20 MHz 的裸线速上限 2.5 MB/s。测实际写入停顿与同步耗时 | [TF 工程](../examples/xiao_tf_camera/)使用 SDSPI、FAT 和 Photo-JPEG MOV |
| USB-A U 盘 | 多出母座、U 盘、转接板、升压和保护 | 额外 5 V VBUS，插入浪涌和电池放电要求高 | S3 全速 12 Mbit/s，原始上限 1.5 MB/s。扣除协议、文件系统和同步开销后更低 | 最高。需 Host 枚举、MSC、FAT、卸载和掉盘恢复 |
| 板载 Flash | 无外接介质 | 板内供电，须计擦写电流 | V1.51 共 8 MB，还要留固件、分区表等。假设仅分配 2 MB，按 0.45 MB/s 约 4.4 秒，未扣开销。擦除会停顿且有寿命限制 | 适合少量照片或缓存。需专用数据分区、磨损均衡和容量管理 |

以 45 kB/帧、10 帧/秒估算，约 0.45 MB/s，1 分钟约 27 MB。画面纹理、曝光和 JPEG 质量会改变帧大小。上述速率都是预算或物理上限。实测应记录总字节数、帧数、采集时长、最长写入和同步延迟。以峰值帧大小及最长阻塞时间估算缓冲空间。本示例单帧缓冲，慢盘会降低帧率。

## 模拟器与台架验收

- 先在同一课的「TF 卡」和「U 盘」两种预设中各完成一次单击、长按 2 秒、松手和再次按下。各应得到一张照片和一段录像的模拟记录，长按释放时不能多拍照片。红灯覆盖拍摄，全程无音频。
- 点击 usb1 检查插入、Host、枚举、MSC、FAT 和可写状态。课程预置成功条件，元件库新拖入的盘默认未启动驱动。取消任意一项，确认不再模拟挂载。点击 boost1 测试过流或关闭隔离。将容量设为 1 MB，录像约 2 秒应因空间不足停止。已写入的模拟容量不会回滚。
- `npm run check` 和 `npm test` 用于本地检查。[电脑实拍](../how_to_use.md#local-camera)可验证本机摄像头、浏览器编码与 U 盘文件写入，无法验证 Sense 的端口兼容性、信号质量、热设计和实测帧率。
- 实物先断电测极性、隔离及电源与地之间是否短路。验证电源在假负载和插盘瞬间的下游电压、纹波、限流及主板 3V3 波形。下游端口按 4.75–5.25 V 设计，不能靠万用表平均值排除瞬态跌落。不要在实物上复现错接或短路。
- 用可丢弃的 FAT32 测试盘依次验证枚举、单张 JPEG、长按录像、停止封口、正常卸载、重新读取和长时间温升。存储故障先用模拟器注入。固件的错误路径、真实吞吐和掉电恢复尚待台架验证。

### ESP-IDF 参考固件

使用 ESP-IDF 5.5.2，首次构建需访问组件仓库。两个工程均依赖同级的 [sense_common](../examples/sense_common/) 目录。按接线选择工程，网页切换存储不会修改已经烧录的固件。

#### 眼镜样机 · TF 卡

按[烧录、实测和故障恢复步骤](../examples/xiao_tf_camera/README.md)操作。TF 工程直接使用板载卡槽和 USB Serial/JTAG 日志，不接 USB Host 夹具。在仓库根目录执行以下命令。

```sh
cd examples/xiao_tf_camera
idf.py set-target esp32s3
idf.py build
idf.py -p /dev/your-port flash monitor
```

等待 `ready`。单击拍照，长按满 2 秒开始静音 MOV，松开继续，再按一次封口。每 10 帧和结束时同步，预留 256 KiB。只在看到 `saved` 后确认成功。待机按 BOOT，等 `unmounted` 和 `offline` 后再取卡。挂载失败不格式化，排查后再按 BOOT 重试。日志提供实际帧率、文件大小、写入与同步耗时、内存采样值。实拍视频仍需用目标 Mac 回放验收。

#### USB Host 台架 · U 盘

[USB 工程](../examples/xiao_usb_camera/main/main.c) 仅用于单盘台架。从仓库根目录开始，先断开夹具和升压支路，再用数据线烧录。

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

- Seeed [XIAO ESP32-S3 系列规格书，表 2-3、4-3、4-6](https://files.seeedstudio.com/wiki/XIAO/Seeed_Studio_XIAO_ESP32-S3_Series_Datasheet-26.11.3.pdf#page=23) · [单售自动对焦模组与配套散热片](https://www.seeedstudio.com/OV5640-Camera-for-XIAO-ESP32S3-Sense-With-Heat-Sink-p-5739.html)
- Seeed [引脚、尺寸和电池供电](https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/) · [主板 V1.51，第 4 页](https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32S3/new-res/202003753_XIAO%20ESP32S3%20Sense_V1.51_SCH_260611.pdf) · [扩展板 V1.2](https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32S3/res/XIAO_ESP32S3_Exp_Board_v1.2_SCH_PDF_260810.pdf) · [相机示例](https://wiki.seeedstudio.com/xiao_esp32s3_camera_usage/)
- Espressif [原理图检查](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html) · [PCB 布局](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/pcb-layout-design.html) · [USB Host 及 PHY](https://docs.espressif.com/projects/esp-usb/en/latest/esp32s3/usb_host.html) · [USB 全速带宽](https://docs.espressif.com/projects/esp-iot-solution/en/latest/usb/usb_overview/usb_otg.html)
- Espressif [MSC](https://components.espressif.com/components/espressif/usb_host_msc) · [相机驱动](https://components.espressif.com/components/espressif/esp32-camera) · [磨损均衡](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/storage/wear-levelling.html)
- TI [TPS2553 数据手册，第 4、21、23 页](https://www.ti.com/lit/ds/symlink/tps2553.pdf) · [1S 保护功能举例](https://www.ti.com/product/BQ2970)
