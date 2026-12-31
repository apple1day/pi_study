# 视觉感知实验 · v1.16.0

从顶部的 **视觉感知** 视图进入，也可以选择第 26–28 课：颜色目标、画面运动、黑线循迹。原有课程、自定义接线和草稿继续使用。

这三个实验用图像像素进行计算。网页在当前浏览器内完成分析，不调用云端模型；选择的图片不会上传服务器，也不会进入项目 JSON。方向结果只供实验观察，不驱动实物电机或小车模拟。

## 1. 先取得图像

| 输入 | 适合怎样使用 | 范围 |
| --- | --- | --- |
| 内置演示 | 没有摄像头时熟悉检测、调节参数、观察目标丢失 | 演示像素经过与其他输入相同的检测算法 |
| 本地图片 | 导入自己拍摄的目标、桌面或黑线照片，反复调参 | 单张图片可以做颜色与循迹；运动检测需要连续画面 |
| 本机摄像头 | 点击开启并允许权限，移动实物观察结果 | 读取打开本页的设备上、浏览器可访问的摄像头 |

**本机摄像头和接线图中的树莓派摄像头是两个概念。** 在电脑上打开本页，通常读取的是电脑或接到电脑的 USB 摄像头。设计图里分配 CSI / USB 接口不会自动把另一台树莓派的图像传来，也不表示实物已被检测到。

开启摄像头需要 HTTPS 或浏览器认可的本地安全上下文，例如 `http://localhost:8000`。如果在电脑上访问树莓派的 `http://192.168.x.x:8000`，它不是电脑的 localhost，浏览器可能无法提供摄像头 API。可在已发布的 HTTPS 站点使用电脑摄像头，或把树莓派拍下的照片复制到电脑后选择“本地图片”。CSI 摄像头能否出现在树莓派浏览器的设备列表中取决于系统和浏览器的设备支持；Python 采集可直接使用 Picamera2。[浏览器权限说明](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

本地图片支持 JPG、PNG、WebP，最大 15 MB、2000 万像素；保持比例缩小分析，透明区域铺白。点击 **保存标注图片** 可下载带检测标记的当前画面；**导出分析记录** 下载来源、参数、状态、坐标和占比等 JSON 记录，记录中不含图像或视频。暂停摄像头、切换视图或页面隐藏时会释放摄像头；再次使用需点击开启。

## 2. 第 26 课：颜色目标

1. 打开颜色目标实验，先看演示画面，再换成一张颜色明显的实拍图片。
2. 选择目标颜色或调整色相容差，观察匹配区域、目标框和中心点。
3. 把目标移向画面左、右，比较位置与横向偏差。
4. 改变光照，或放入第二个同色目标，观察结果何时不稳定。

算法将像素变成 HSV 表示，按色相及饱和度、亮度条件筛选，并定位有效区域。色相容差越大，能接纳的颜色范围越宽，也更容易把背景算进去。红色色相跨越色环两端，需要环形判断。中心点是选中像素区域的几何位置，不代表物体的真实三维中心。[HSV 区间分割](https://docs.opencv.org/4.x/da/d97/tutorial_threshold_inRange.html) · [面积、中心与边框](https://docs.opencv.org/4.x/dc/dcf/tutorial_js_contour_features.html)

**目标像素占比不是置信度或准确率。** 它描述有效区域占图像的多少。很小的噪点不应变成有效目标；没有检测到目标时，上一帧的位置也不应继续充当当前结果。

## 3. 第 27 课：画面运动

1. 使用动态演示或摄像头，让画面先保持静止，等待建立第一帧基线。
2. 移动物体，观察差分区域及变化像素占比。
3. 调整变化阈值：降低阈值更敏感，也更容易检测出噪声。
4. 再移动摄像头或改变光照，比较它们产生的变化。

这里比较相邻有效帧的亮度差。第一帧没有可比较对象，单张图片也不能证明发生了运动。**“画面发生变化”不能直接推断为“某物体在移动”**：镜头抖动、自动曝光、灯光变化都可能使许多像素改变。静止目标仍会出现在画面中，但帧间差分可能不再突出它。[OpenCV 像素绝对差](https://docs.opencv.org/4.x/d2/de8/group__core__array.html)

## 4. 第 28 课：黑线循迹

1. 把黑色胶带或黑线放在浅色背景上，选择合适的下部观察区域（ROI）。
2. 调整灰度阈值，让黑线进入掩膜，尽量排除阴影和背景。
3. 比较黑线在画面左、中、右时的中心偏差和方向建议。
4. 故意让线路离开画面，或加入第二条线，观察无法判断的状态。

ROI 是本次参与计算的图像区域；它的位置改变，结果也会改变。图像坐标原点在左上角，x 向右、y 向下；归一化横向偏差通常左负右正，居中约为 0。方向建议描述图像中的相对位置，并不提供真实距离、车辆位姿或避障能力。

灰度阈值更高，会把更多暗色像素纳入黑线候选。整片阴影、全黑图、多个区域和分叉都可能让结果失去意义；应先调整光照、相机角度和 ROI，再决定是否继续。没有有效线路时应显示丢失或无法判断，而不是沿用旧方向。

## 5. 接上真实树莓派摄像头

以官方 Camera Module 3 为例，关机并断电后再插拔排线：

| 板型 | 主板端口 | 排线 |
| --- | --- | --- |
| Raspberry Pi 4B | CAMERA，15 针 CSI | 相机 15 针 → 主板 15 针 |
| Raspberry Pi 5 | CAM/DISP0 或 CAM/DISP1，22 针 | 相机 15 针 → 主板 22 针 |
| USB 摄像头 | 可用 USB 端口 | 对应 USB 线；实际支持取决于摄像头和系统驱动 |

CSI 不是 40 针 GPIO 接口。Pi Lab 的接口设计用于核对接口分配及排线，不替代实物驱动检测。[官方接线与快速入门](https://www.raspberrypi.com/quickstart/raspberry-pi-camera-module-3/)

在 Raspberry Pi OS 终端检查并拍照：

```bash
rpicam-hello --list-cameras
rpicam-still -o test.jpg
```

把生成的图片复制到打开 Pi Lab 的设备，在视觉感知中选择“本地图片”。这是实拍图片分析路线，不会启动远程视频流。多相机的索引以设备枚举结果为准，不要直接把索引 `0` 当成主板标注的 CAM/DISP0。[相机软件说明](https://www.raspberrypi.com/documentation/accessories/camera-software.html)

## 6. 本地 Python 参考脚本

文件：[vision_capture.py](../dist/examples/vision_capture.py)。已部署站点可从 `/examples/vision_capture.py` 下载。该脚本在真实设备上运行，和网页的 Python 教学子集是不同执行环境；脚本输出不会自动送入网页。

在 Raspberry Pi OS 使用系统 Python 安装依赖：

```bash
sudo apt update
sudo apt install python3-picamera2 python3-opencv python3-numpy
```

Picamera2 推荐通过 apt 安装，避免与系统 libcamera 版本不匹配。如需虚拟环境，可使用 `python3 -m venv --system-site-packages .venv` 继承系统安装的相机库。USB 路线仅在打开 CSI 时才导入 Picamera2，因此 USB 采集不依赖该模块。[Picamera2 官方仓库](https://github.com/raspberrypi/picamera2) · [官方手册](https://pip-assets.raspberrypi.com/categories/652-raspberry-pi-camera-module-2/documents/RP-008156-DS-8-picamera2-manual.pdf)

以下命令在项目根目录执行；如果只下载了脚本，把路径换成实际保存位置：

```bash
# 查看参数，不需要摄像头或图像库。
python3 dist/examples/vision_capture.py --help

# CSI：定位红色目标，处理 60 帧，另存第一帧。
python3 dist/examples/vision_capture.py --source csi --camera-index 0 --mode color --color red --frames 60 --save first-frame.jpg

# USB：比较连续画面；每行 JSON 可以保存为实验记录。
python3 dist/examples/vision_capture.py --source usb --camera-index 0 --mode motion --motion-threshold 25 --frames 100 > motion.jsonl

# CSI：分析画面下部黑线；可按现场亮度修改阈值和 ROI。
python3 dist/examples/vision_capture.py --source csi --mode line --line-threshold 90 --roi-top 0.6 --frames 100

# 有本地桌面的机器可加 --show；q / Esc 或 Ctrl+C 退出。
python3 dist/examples/vision_capture.py --source usb --mode color --color blue --frames 120 --show
```

默认最多分析 120 帧，目标分析速率为 10 帧/秒；实际速度受相机及处理性能限制。脚本默认不打开窗口，适合终端或 SSH。`--save` 仅保存第一张原始分析图像，需使用不存在的 `.jpg` / `.jpeg` / `.png` 文件名及已存在的目录。脚本会在正常退出、错误或 Ctrl+C 后释放相机资源。

| JSON 字段 | 含义 |
| --- | --- |
| `source` / `mode` / `frame_index` | 当前采集设备类型、实验与帧序号 |
| `image_size` | 实际分析图像的宽、高；USB 驱动可能忽略请求尺寸，因此以此值为准 |
| `found` / `status` | 当前是否存在有效区域；`baseline` 是首帧基线，`ambiguous_line` 是线路不明确 |
| `centroid_px` / `bbox_xywh` | 相对分析图像左上角的中心与边框，单位像素 |
| `offset_x` | 横向偏差，左负右正，中心约 0 |
| `target_pixel_fraction` | 最大有效区域像素数 / 分析区域像素数；颜色和运动用全图，循迹用 ROI |
| `changed_pixel_fraction` | 运动模式下亮度变化像素占全图的比例；首帧为 `null` |
| `roi_xywh` / `dark_pixel_fraction` | 循迹观察区域与其中暗色像素比例 |
| `suggestion` | 观察或仿真方向提示；没有连接任何电机或 GPIO |
| `analysis_ms` | 该帧算法计算耗时，不含相机读取时间 |

脚本的颜色模式按最大连通区域定位；循迹遇到过大的暗区或多个有效区域时返回不明确。其参数是可调的教学起点，不能当作各种环境下通用的标定值。不同分辨率、光照和采集时序也可能使 Python 与网页的数值不同。

**像素格式提醒：** Picamera2 的 `RGB888` 数组实际按 B、G、R 排列，可直接交给 OpenCV 的 `COLOR_BGR2HSV`；它的 `BGR888` 才按 R、G、B 排列。此脚本为 CSI 显式选择 `RGB888`。Pi 4 与 Pi 5 的低分辨率流支持存在差异，因此这里使用 main 流的小尺寸画面。[Picamera2 像素格式说明](https://pip-assets.raspberrypi.com/categories/652-raspberry-pi-camera-module-2/documents/RP-008156-DS-8-picamera2-manual.pdf#page=21)

## 7. 排错与验证范围

| 观察到的问题 | 先检查什么 |
| --- | --- |
| 网页无法打开摄像头 | 是否 HTTPS / localhost、是否允许权限、是否有其他应用占用；也可切换到演示或图片 |
| 图像存在但找不到颜色 | 目标颜色、色相范围、光照与背景；过暗或过灰的像素可能被排除 |
| 不动也出现运动 | 灯光闪烁、自动曝光、镜头震动与阈值过低 |
| 黑线偏差跳动 | 阴影、观察区域、多个黑色物体、阈值是否把背景选入 |
| `No cameras available` 或 CSI 初始化失败 | 断电检查排线、`rpicam-hello --list-cameras`、当前相机索引与系统包 |
| USB 无图像 | 相机索引、设备占用及 OpenCV 驱动支持；索引不是永久固定值 |
| `--show` 报错 | 当前是否有图形桌面；在 SSH / 无桌面环境去掉 `--show` 使用 JSON 输出 |

Python 参考脚本的交付检查包括语法编译和参数帮助；本次没有在真实树莓派、CSI 摄像头或 USB 摄像头上运行验证。网页的摄像头能力也需在实际设备、浏览器权限和站点环境中确认。
