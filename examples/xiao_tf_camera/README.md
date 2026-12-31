# 第 24 课 · 用 XIAO ESP32-S3 Sense 的 TF 卡拍照和录像

[接线图](../../dist/sense-tf.svg) · [镜架与电路](../../docs/XIAO_CAMERA.md) · [固件入口](main/main.c) · [USB 台架版](../xiao_usb_camera/)

**先用台架拍摄测试图。** 涉及他人时先征得同意。镜头旁安装朝前、清晰可见的红灯，确认亮度和极性后才能使用。程序在启动相机前点灯，完成关机和文件处理后熄灯。软件无法检测灯珠损坏或被遮挡。固件不初始化麦克风，MOV 只有一个视频轨道。

## 1. 接板与烧录

断电安装原配 Sense 扩展板和摄像头。使用已备份、预先准备好的 [FAT32 microSD 测试卡，建议不超过 32 GB](https://wiki.seeedstudio.com/xiao_esp32s3_sense_filesystem/)。卡槽 J3 保持默认连通。**不会自动格式化、删除或修复卡上文件。**

| 功能 | 连接 |
| --- | --- |
| 快门 | D1 / GPIO2 内部上拉，常开按键另一端接 GND |
| 前向红灯 | D3 / GPIO4 → 470 Ω → 红灯阳极，阴极接 GND |
| 扩展板内置 SPI | SCK 7、MISO 8、MOSI 9、CS 21。不要用共用 GPIO21 的板载灯指示拍摄 |
| 烧录与日志 | 不装 USB Host 夹具、升压支路或 U 盘。台架烧录先断开电池与外部电源，再用 USB-C 数据线连接 Mac |

用完整仓库构建，保留同级的 [sense_common](../sense_common/) 目录。在已激活 ESP-IDF **5.5.2** 的终端，从仓库根目录执行。首次构建需要联网获取 esp32-camera 2.2.0。默认配置针对 8 MB Flash 和 8 MB 八线 PSRAM 的 Sense，烧录前核对板型、端口并备份原固件。

```sh
cd examples/xiao_tf_camera
idf.py set-target esp32s3
idf.py build
ls /dev/cu.*
# 替换成接板后出现的实际串口
PORT=/dev/cu.usbmodemXXXX
idf.py -p "$PORT" flash monitor
```

TF 版使用板载 USB Serial/JTAG 输出日志。若前一个固件占用了 USB PHY，按住 BOOT，点按 RESET 后松开 BOOT，重新查看端口再烧录。用 Ctrl+] 退出监视器。

也可从对应提交的 GitHub Actions 下载 **xiao-tf-camera-esp32s3**。在相同 IDF 环境中进入解压后的 `build/`，检查 `flash_args` 指向本包的引导程序、分区表和 TF 应用，使用已核对的 `PORT` 执行 `python -m esptool --chip esp32s3 -p "$PORT" write_flash "@flash_args"`。保留包内相对路径，不要把单个应用文件写到地址 0。

## 2. 第一次拍摄

1. 等待串口显示 `ready` 和总量、可用字节数。首次统计可用簇可能较慢。上电时按住快门不会开拍，先松手。
2. **单击松开**拍一张 VGA JPEG。红灯至少亮约 200 ms。看到 `saved /tf/XXXXXXXX.JPG` 才表示保存成功。
3. **按满 2 秒**开录，松手继续。再按一次快门停止，等待 `saved /tf/XXXXXXXX.MOV`。独立按键任务在存储阻塞时也会记录停录请求，当前 I/O 仍需完成。开始后尚无首帧就停止会取消本段。
4. 待机按 BOOT，等到 `unmounted` 和 `offline` 再取卡。用读卡器复制卡根目录的文件到 Mac，先用预览打开 JPG，再用 QuickTime Player 打开 MOV 并拖动进度条。换卡后重新按下并松开 BOOT 即可重试。不要在写入期间拔卡、断电或复位。

录像直接封装相机的 640 × 480 JPEG，使用 QuickTime Photo-JPEG（`jpeg`）和逐帧毫秒时间戳。单帧 PSRAM 缓冲设为 128 KiB，最多分配 3,000 个索引项（24,000 字节）。目标约 10 帧/秒，曝光、编码和写卡可能降低帧率。达到 5 分钟、3,000 帧或接近有符号 32 位文件偏移上限时停止并尝试封口，不会自动开始下一段。

## 3. 文件保护与故障恢复

- 每帧先确认格式、首尾标记和剩余空间。写完当前帧仍需留出 256 KiB 用于索引、缓冲和簇对齐。低空间时不写下一帧，若已有完整帧则尝试封口并卸载。无可用帧时不发布文件。
- 文件名使用 8 位十六进制编号。排他创建 `.TMP`，遇到重名换号，保留旧文件。每 10 帧执行 `fflush` 和 `fsync`。停止后写 MOV 索引、回填长度，再同步、关闭并核对文件大小，通过后才改名。JPG 也执行最终同步和校验。
- 无卡或挂载失败时保持离线。短写、掉卡、取帧或同步失败时停止，尽可能保留 `.TMP`，不报告保存成功。看到 `offline` 后检查卡和接线，换用已检查的卡，再按 BOOT 重挂载。相机关闭、卸载或总线清理失败时停止服务，断电排查。卡槽没有独立检测脚，异常可能到下一次访问才会被发现。
- 突然断电仍可能损坏 FAT，周期同步不保证恢复。**先备份整卡，只在电脑上处理副本**。可先用 `ffprobe` 检查。已封口的 MOV 或完整 JPEG 可在副本上改扩展名验证。若确认是本固件的未封口录像，前 28 字节为文件和媒体头，之后是连续 JPEG，可尝试下列命令。指定新输出名，`-n` 防止覆盖。按 10 fps 估算时长，原始时间戳及不完整尾帧可能丢失。

```sh
ffmpeg -n -f mjpeg -framerate 10 -skip_initial_bytes 28 -i COPY.TMP -an -c:v copy -tag:v jpeg RECOVERED.MOV
```

## 4. 验收与性能记录

| 层次 | 运行方法和通过条件 |
| --- | --- |
| 交叉编译 | 在独立工程运行上述 IDF 命令，检查 `build/xiao_tf_camera.bin`。CI 同时编译 USB 工程，验证共用快门和相机引脚配置 |
| 主机回归 | 在仓库根目录运行 `bash tests/test-sense.sh`，需要 C11 编译器、Python 3、FFmpeg 和 ffprobe。模拟按键、阻塞取帧、掉卡和写入故障，用合成图验证 MOV 时间戳、解码与中断副本恢复 |
| Mac 原生解码 | 在安装 Xcode 命令行工具的 Mac 上运行 `bash tests/tf_mac/run.sh`。AVFoundation 应解码合成的 3 帧 VGA 画面，时间为 0、100、250 ms，总长 400 ms，无音轨 |
| 实机验收 | 依次测试无卡启动、插卡重试、连续拍 10 张、录 10 秒和 60 秒、再次按键停录、待机卸载与重挂载。确认红灯覆盖拍摄、长按松手不多拍、旧文件不变，并在 Mac 上回放实拍文件。再用余量有限的测试卡验证低空间停录，检查供电和温升 |

**性能只取实机日志。** 对同一张卡、相同光照及不同纹理的场景分别记录，注明板号、相机型号、卡型和固件提交。用 `ffprobe -v error -show_streams -show_format FILE.MOV` 对照帧数、时长、轨道及文件大小。合成片解码速度、网页模拟容量和编译输出均不能代表实机性能。

| 串口字段 | 如何读 |
| --- | --- |
| `frames`、`duration_ms`、`average_fps` | 从首帧到停录的时长，录像平均帧率按帧数 × 1000 / 毫秒计算。按下停录后等待 I/O 和封口的时间不计入播放时长 |
| `bytes`、`peak_frame_B` | 已核对的文件总字节数和最大单帧字节数 |
| `write_us`、`max_write_us` | 累计及最慢单帧写入调用耗时，首帧含建文件，受 stdio 缓冲影响 |
| `syncs`、`sync_us`、`max_sync_us`、`seal_us` | 同步次数、累计和最长同步耗时、MOV 封口耗时，单位为微秒 |
| `sampled_peak_used_B`、`min_free_B` | 内部 RAM 和 PSRAM 在拍摄期间采样到的最大新增占用和最低余量。按可用堆差值估算，可能漏掉瞬态峰值 |

参考 [ESP-IDF FAT 文件系统](https://docs.espressif.com/projects/esp-idf/en/v5.5.2/esp32s3/api-reference/storage/fatfs.html)、[相机驱动](https://github.com/espressif/esp32-camera/tree/v2.2.0)和 [QuickTime 文件格式](https://developer.apple.com/documentation/quicktime-file-format)。
