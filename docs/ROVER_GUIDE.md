# 自动小车：差速控制、超声波避障、A* 与编码器导航

本组案例把 GPIO 接线、Python 程序、双电机驱动和二维场地连起来。小车的位置由**实际模拟电机输出**推进，路径由课内 Python 计算；改变引脚号、断开驱动器供电或交换电机线序，会改变运动结果。

第 9–12 课源码与默认项目见 [rover-lessons.js](../dist/rover-lessons.js)，新增第 25 课见 [navigation-lesson.js](../dist/navigation-lesson.js) 与 [编码器导航指南](ENCODER_NAVIGATION.md)。浏览器中的 Python 是项目实现的教学子集，完整语法范围见 [PYTHON_API.md](PYTHON_API.md)。

本组课程可在顶部切换 4B / Pi 5，TB6612、左右电机与 HC-SR04 的 BCM / 物理针分配保持相同，切换不会重接线或改写代码。换板会停止输出，重新运行后仍由当前电路决定运动。实机 Pi 5 需选支持 RP1 的 GPIO 后端，供电和 UART 等差异见 [BOARD_COMPARISON.md](BOARD_COMPARISON.md)。

## 1. 五课分别解决什么问题

| 课程 | ID | 问题 | 当前做法 |
| --- | --- | --- | --- |
| 差速小车：从电机到运动 | `rover_drive` | 怎样让车前进、倒退和转弯？ | Python 控制左右 Motor，场地按左右轮速度推进位置 |
| 超声波小车：自动避障 | `rover_avoid` | 前方有近障碍时怎样改变行为？ | 读取前向距离，停车、左转一小段，再重新测量 |
| A* 小车：已知地图目标寻路 | `rover_path` | 已知地图、当前位置和终点时怎样找到路线？ | Python 执行 A*，以理想位姿跟踪路径航点 |
| 视觉巡线小车：车载摄像头 | `rover_line` | 如何根据路面图像调整行驶方向？ | 从虚拟相机读出黑线偏差，调整左右轮速度，到达终点标记后停车 |
| 编码器小车：反馈定位与自主导航 | `rover_navigation` | 没有实时真值位置时，怎样估计位置并调整运动？ | 计数里程计、轮速 PI、可选 IMU、测距驱动的重规划及停车 |

这些任务有不同的前提：

- **反应式避障**只依据附近观测改变动作，没有全局路线，可能绕圈或被死角困住。
- **已知地图寻路**拥有地图与位置条件；A* 负责规划路径，后续控制器负责让车沿路径移动。
- **编码器导航**需要已知初始位置与标定参数，运行中从传感器增量积分；估计会漂移，动态障碍只按有限测距更新。
- **SLAM**根据连续观测同时估计地图与位置，还要处理误差和数据关联。本案例没有实现这一过程。

Nav2 官方文档也分别介绍规划器、地图表示和定位/建图组件：NavFn 可使用 A* 或 Dijkstra，定位与 SLAM 是另外的系统能力。[NavFn 规划器](https://docs.nav2.org/rolling/configuration_and_development/configuration_guide/planners_plugins/configuring_navfn/)；[Nav2 地图与定位](https://docs.nav2.org/rolling/configuration_and_development/first_time_robot_setup_guide/sensors/mapping_localization/)。

## 2. 硬件组成与教学模型

| 模拟元件 | 实例 ID | 本案例的作用 | 主要边界 |
| --- | --- | --- | --- |
| TB6612FNG 双 H 桥 | `driver1` | 根据方向、使能、待机和供电连接控制两个电机输出 | 逻辑/平均驱动模型，不验证真实电流、散热或开关波形 |
| 独立 6V 电池 | `battery1` | 为电机 VM 提供教学电源 | 不模拟电池内阻、容量、电压衰减或短路电流 |
| 左直流电机 | `motor_left` | 驱动左轮 | 不模拟转矩、机械负载、惯量、齿轮间隙；第 25 课可另加比例打滑参数 |
| 右直流电机 | `motor_right` | 驱动右轮 | 同上 |
| HC-SR04 超声波 | `sonar1` | 提供前方几何距离供程序判断 | 不完整模拟声束、回波波形、盲区或目标材料 |
| 330Ω 电阻 | `echo_series` | ECHO 到 GPIO24 的串联分压上臂 | 理想电阻模型 |
| 470Ω 电阻 | `echo_ground` | GPIO24 到 GND 的分压下臂 | 理想电阻模型 |

真实小车通常还需要车架、左右车轮、支撑轮、可靠的电池与开关，以及与电机和驱动板匹配的布线。电池标称电压不够用来判断兼容性，还应核对电机的启动/堵转电流、驱动板持续能力和散热条件。

## 3. 精确接线表

Python 中的整数引脚号为 **BCM 编号**；画布中的 `pi:数字` 为**物理针脚号**。GPIO17 和物理 17 是不同的端点。Pi 的针脚、电平及朝向请以 [Raspberry Pi 官方 GPIO 文档](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio) 为准。

### 3.1 驱动逻辑、电机电源与公共地

| 起点 | 终点 | 说明 |
| --- | --- | --- |
| Pi 3.3V／物理 1 | `driver1:VCC` | TB6612 逻辑电源 |
| Pi GND／物理 6 | `driver1:GND` | 逻辑和电机驱动的公共参考 |
| `battery1:P`／6V 正端 | `driver1:VM` | 独立电机电源 |
| `battery1:N`／负端 | `driver1:GND` | 电池负端与 Pi 共地 |
| Pi 3.3V／物理 1 | `driver1:PWMA` | A 通道使能保持高 |
| Pi 3.3V／物理 1 | `driver1:PWMB` | B 通道使能保持高 |
| GPIO27／物理 13 | `driver1:STBY` | 程序控制待机；高电平启用驱动 |

**VCC 与 VM 分工不同。**VCC 为逻辑供电，VM 为电机提供功率。原厂 TB6612FNG 数据手册给出的 VCC 工作范围是 2.7～5.5V，VM 是 2.5～13.5V；逻辑高电平要求至少约 `0.7 × VCC`。因此本案例把 VCC 设为 3.3V；若把 VCC 设为 5V，3.3V GPIO 并不能保证达到 3.5V 的高电平要求。STBY 低时驱动器进入待机，输出为高阻。[Toshiba TB6612FNG 数据手册](https://toshiba-semicon-storage.com/info/TB6612FNG_datasheet_en_20141001.pdf?did=10660&prodName=TB6612FNG)。

本案例的 6V 是教学配置，实际应按电机额定电压和驱动板资料选择 VM。不要把电机电源正端直接并接到 Pi 的 3.3V 或 5V 电源轨；Pi 自身使用合适的供电方式，电机由相应的独立电源支路供电，两侧按需要共地。载板上的稳压、保护和去耦是否存在，应查具体板卡，不能只根据芯片型号推断。[Pololu TB6612FNG 载板说明](https://www.pololu.com/product/713)。

### 3.2 方向输入与左右电机

| Pi 控制引脚 | TB6612 端子 | 电机输出 |
| --- | --- | --- |
| GPIO17／物理 11 | AIN1 | AO1 → `motor_left:M1` |
| GPIO18／物理 12 | AIN2 | AO2 → `motor_left:M2` |
| GPIO22／物理 15 | BIN1 | BO1 → `motor_right:M1` |
| GPIO23／物理 16 | BIN2 | BO2 → `motor_right:M2` |

模型约定 M1 接通道 O1、M2 接 O2，且 IN1 的有效驱动大于 IN2 时，电机速度为正。交换某侧电机的 M1/M2 会反转该侧。真实左右电机常以镜像方向安装，需要架空车轮、低速确认两侧“正转”是否都使车辆前进，再确定线序或程序方向。

GPIO Zero 的 `Motor` 通过 `forward` 和 `backward` 两个输入控制方向和 PWM 速度。可选 `enable` 是数字使能，不是该类默认的 PWM 调速输出。本案例将 PWMA/PWMB 固定为高，让 GPIO17/18 和 GPIO22/23 按 `Motor` 的语义工作。[Motor API](https://gpiozero.readthedocs.io/en/stable/api_output.html#motor)；[官方 Motor 实现](https://gpiozero.readthedocs.io/en/stable/_modules/gpiozero/output_devices.html#Motor)。

### 3.3 超声波与 ECHO 分压

| 起点 | 终点 | 说明 |
| --- | --- | --- |
| Pi 5V／物理 2 | `sonar1:VCC` | 普通 HC-SR04 教学供电 |
| Pi GND／物理 6 | `sonar1:GND` | 传感器共地 |
| GPIO25／物理 22 | `sonar1:TRIG` | 触发信号 |
| `sonar1:ECHO` | `echo_series:A` | 回波先进入 330Ω 电阻 |
| `echo_series:B` | GPIO24／物理 18 | 分压中点接 GPIO 输入 |
| GPIO24／物理 18 | `echo_ground:A` | 分压中点接 470Ω 下臂 |
| `echo_ground:B` | Pi GND／物理 6 | 分压下臂接地 |

普通 HC-SR04 的 ECHO 为 5V 信号，不能直接连接 Pi GPIO。这里沿用 GPIO Zero 官方示例的 330Ω/470Ω 分压：`5 × 470 / (330 + 470) ≈ 2.94V`。330Ω 应放在 ECHO 与 GPIO 中间，470Ω 从 GPIO 接地，不能互换成两只并联或只保留一只串联电阻。[DistanceSensor 与官方接线](https://gpiozero.readthedocs.io/en/stable/api_input.html#distancesensor)。

### 3.4 在界面里读图和改线

小车场景内的“接线详图”把上面的连接按“电源与使能”“左电机”“右电机”“测距与分压”分组展示。Pi 端同时显示 BCM 与物理针号，中间显示 TB6612 的控制端和输出端，电机端显示 M1/M2。需要理解一侧电机时先选“左电机”或“右电机”，可避免把供电、传感器和全部导线一起阅读。

连通状态根据**当前项目的导线网络**计算。断开线后会出现缺失提示；通过中间端点连通的导线也按真实网络查找。图中的建议端点与代码说明依据试车 GPIO 配置，原课程或自行编辑的程序仍应核对代码里实际使用的编号。详图不解析任意 Python，也不自动替换导线。

点击端子可以切到电路实验台，从所点端子开始一根新接线，再在电路台点击目标端子完成；旧的待接端子不会沿用。选中相关导线后可删除、重接，再回详图检查。若只改程序参数却未同步改线，图示连通情况与实际轮速会帮助定位问题。颜色便于识别分组，不改变电气意义；连通检查也不等于电压、功率或器件驱动正确，仍需查看“接线检查”。

建议做一次完整练习：把左轮 AIN1 从 GPIO17／物理 11 改接到 GPIO5／物理 29，再把试车配置或 `Motor` 的第一个参数改成 5。只改其中一处时比较结果，最后让接线与程序匹配。随后交换左电机 M1/M2 两线，观察前进命令如何变成两轮反向，并用撤销恢复。

## 4. 第九课：理解差速控制

基础对象创建方式为：

```python
from gpiozero import DigitalOutputDevice, Motor, Robot

standby = DigitalOutputDevice(27)
robot = Robot(left=Motor(17, 18), right=Motor(22, 23))
standby.on()
```

| 调用 | 左轮 | 右轮 | 教学运动 |
| --- | --- | --- | --- |
| `robot.forward(0.4)` | 正向 0.4 | 正向 0.4 | 前进 |
| `robot.backward(0.3)` | 反向 0.3 | 反向 0.3 | 后退 |
| `robot.left(0.35)` | 反向 0.35 | 正向 0.35 | 原地左转 |
| `robot.right(0.35)` | 正向 0.35 | 反向 0.35 | 原地右转 |
| `robot.stop()` | 0 | 0 | 停止 |

这些速度是归一化控制量，不是实物米每秒。GPIO Zero 的 `Robot` 组合左右 `Motor`，`value` 表示左右电机的速度对。浏览器教学子集使用两元素列表，例如 `robot.value = [0.3, 0.2]`。[Robot API](https://gpiozero.readthedocs.io/en/stable/api_boards.html#robot)。

可以先改变速度或 `sleep` 时间，再试着断开 STBY 或一根电机线。观察程序输出、元件状态和场地运动是否一致：程序调用 `forward()` 并不等于驱动器已经有供电，也不等于电机回路已经完整。

### 用试车控制理解代码

“试车控制”可设置统一速度（0–100%）、每次动作时长（0.1–10 秒仿真时间）以及左右轮的独立速度（−100–100%）。前进、后退、左转、右转采用上表的方向组合；独立轮速适合比较弧线转弯，例如左 40%、右 20%。负值表示对应电机命令反向，并不直接给车体指定坐标。

每次方向操作会生成一段完整可读的 Python 短程序，由现有 `PythonRunner` 执行 `DigitalOutputDevice`、`Motor` 和 `Robot` 调用。以默认 GPIO、40% 前进 1 秒为例，核心步骤是：

```python
standby.on()
robot.forward(0.4)
sleep(1)
robot.stop()
standby.off()
```

界面预览包含所需导入和对象初始化。试车保持当前位置，到时停止；新动作会停止上一段控制。主程序与手动试车共享一个运行器，不能同时争用 GPIO。点击右侧“运行”会执行编辑器源码并回到地图起点，暂停后的继续则保持原位置。

试车不会覆盖右侧原课程。需要把动作扩展成自己的程序时，展开“查看对应 Python 操作”阅读预览，再点击“写入编辑器”；“撤回原代码”恢复最近一次写入前的文本，备份在刷新或切换课程后清空。它与项目接线/参数的撤销历史分开。“GPIO 接线设置”中的五个引脚只影响生成程序，默认依次为左正/反 `17/18`、右正/反 `22/23` 和待机 `27`，要求 0–27 内各不相同的整数。修改参数会停止当前动作并保持位置；仍需同步实际导线，原课程代码中的编号也不会自动跟着改变。

展开“车体与场景参数”，可以单独设置满速、轮距、半径和 −180–180° 的起始朝向，再点击“应用并复位”。满速是归一化驱动 1.0 对应的 cm/s，轮距影响相同轮速差产生的转速，半径参与碰撞。它们是模型参数，没有模拟电机负载、轮胎或 PWM 的真实标定。详细范围与持久化行为见 [使用指南](../how_to_use.md#64-修改车体参数)。

## 5. 第十课：反应式超声波避障

```python
sonar = DistanceSensor(echo=24, trigger=25, max_distance=2)
distance = sonar.distance
```

`distance` 单位是**米**，`0.30` 表示 30cm；`.value` 则是相对 `max_distance` 的 0～1 归一化值。GPIO Zero 的这个类对应 HC-SR04 超声波接口，并不是所有测距传感器的通用驱动。[DistanceSensor API](https://gpiozero.readthedocs.io/en/stable/api_input.html#distancesensor)。

课程在前方小于 30cm 时停车，原地左转一小段，然后重新测量；前方较空时继续前进。场地距离来自当前车身位置和障碍几何，程序没有读取目标点或地图。

可尝试的修改：

1. 将阈值从 0.30 改为 0.40，比较提前转向的效果。
2. 降低前进速度，观察同样控制周期下的运动变化。
3. 把左转改为右转，比较在同一障碍布局中的轨迹。
4. 断开超声波电源、TRIG 或分压连接，观察接线错误如何影响读取。

单个前向传感器无法直接看到完整侧后方环境。即使每次都避开眼前障碍，也可能在同一区域循环。这个现象说明局部反应规则与全局规划的目标不同，并不意味着程序已经实现了地图寻路。

## 6. 第十一课：Python 中真正执行的 A*

### 地图与位姿的来源

`from pi_lab import arena, show_path, status` 是本模拟器的教学接口，不是需要安装到真实 Pi 上的硬件库。

| 数据 | 单位或形式 | 来源 |
| --- | --- | --- |
| `arena.grid` | 二维 0/1 列表；0 可通行，1 障碍 | 已配置的场地地图 |
| `arena.rows` / `cols` | 行数、列数 | 地图尺寸 |
| `arena.goal_row` / `goal_col` | 目标格子索引 | 已配置目标 |
| `arena.x` / `y` | cm | 模拟器积分得到的理想位置 |
| `arena.heading` | 弧度，0 朝东，正值顺时针 | 模拟器理想朝向 |
| `arena.row` / `col` | 当前格子索引 | 由理想位置计算 |
| `arena.cell_size` | cm | 格子边长 |
| `show_path(path)` | `[[row, col], ...]` | 只把 Python 算出的路径画在场地中 |
| `status(text)` | 文本 | 更新场地学习状态 |

默认场地为 8 行 × 12 列，每格 25cm，对应 300cm × 200cm。小车教学半径为 8cm，轮距为 16cm，归一化速度 1 对应模型中的 30cm/s。车体参数可在试车面板修改并应用；它们是场景设置，不是某款真实小车的实测标定值。改完参数后应重新观察原有航点跟踪策略，界面不会自动调好控制器。

### 搜索过程

课内代码完整实现以下步骤，没有调用宿主提供的自动寻路函数：

1. 用 `row × cols + col` 给每个格子编号。
2. 用 `g_score` 记录起点到各格子的已知代价，`parent` 记录回溯路径，`closed` 记录已处理节点。
3. 从 `open_nodes` 中选择 `g + h` 最小的节点；`h` 是到终点的曼哈顿距离。
4. 扩展上、下、左、右四个邻居，跳过越界和障碍，并在找到更短路径时更新记录。
5. 找到终点后沿父节点回溯、反转列表，再调用 `show_path` 绘图。
6. 开放列表耗尽仍没有到达终点时，报告无路可达，停止电机并关闭 STBY。

每步代价为 1，只有四邻接移动，默认地图是静态的。这里讨论的最短路径是该栅格图上的路径，不是考虑动力学、速度限制、轮胎打滑等约束后的最优实车轨迹。

搜索代码在初始化、开放列表扫描和节点扩展之间加入很短的 `sleep(0.001)`，主动把执行机会交回界面。这样较大的地图可以分段计算，用户仍能看到搜索状态并暂停；这些等待不改变 A* 的代价或路径规则。

### 路径跟踪

每个格子的中心变成一个航点。控制器用 `atan2` 算出目标方向，并把朝向误差折回 `[-π, π]`。误差较大时先原地旋转，误差较小时向前行驶并给左右轮添加方向修正。接近航点时减速，再切换到下一点。

规划与运动是两个阶段：显示出一条路径，不会直接移动小车；后续 `Robot` 调用仍要经过 GPIO、驱动器和电机接线才能产生运动。

A* 课中的距离保护仅用于理想场景：前向距离小于 4cm、且距离当前航点仍较远时停止。它没有照搬避障课的 30cm 阈值，因为靠近狭窄通道和拐角时，较大的阈值会把可达路线提前截断。**4cm 不是实车通用安全距离**；真实停车条件需要考虑速度、传感器盲区、制动距离和采样延迟。

界面中点击“编辑障碍”可切换墙格，点击“设置终点”可更换目标，之后重新运行。也可以导出项目，修改 `project.rover.map` 的 0/1 字符串后导入比较。地图须为 3–40 行、3–40 列的矩形，起点与终点须位于空闲格子；初学建议保留默认 8×12。若让全部通路断开，应看到“无路可达”；只改变可走通道时，Python 应重新计算路径。当前课例不包含行驶中的地图更新或动态障碍重规划。

## 7. 如何理解实际运动模型

场地使用二维差速运动：左右轮同向的平均速度决定平移，速度差决定转动。在画面 y 向下的坐标系里，左轮更快时朝向向右增加，右轮更快时朝向向左减小。

模型包含障碍与场地边界碰撞检查，但没有实际车轮接触、惯性、制动距离、转矩或电源动态。测距也属于几何教学结果；没有在浏览器里重现完整的超声波发射、空气传播、声学反射和回波计时电路。

因此本案例适合验证：接线是否影响控制、程序是否依据测距作决定、A* 是否搜索了可通行地图、导航是否能把电机控制与路径联系起来。它不能作为车辆安全、驱动板热设计、定位精度或声学测量的认证。

## 7.1 第 25 课：编码器反馈、漂移与重规划

第 25 课保留第 9–12 课的电机和超声波电路，增加左右编码器和可选 IMU。左 A/B 接 GPIO5/6，右 A/B 接 GPIO16/26；IMU SDA/SCL 接 GPIO2/3，供电和信号需兼容3.3V。接线详图会核对实际网络并显示对应物理针号。

程序读取静态任务与 `navigation.read()` 的计数/角速度，独立积分位姿，再执行轮速闭环和路径修正。默认右轮速度比例90%；修改比例可观察控制补偿，修改编码器偏差、地面打滑和陀螺仪零偏则可观察定位漂移。两条轨迹与误差面板分别呈现真值和估计，程序无法读取真值误差。

定时或手动加入的动态障碍不会同步进机器人的初始地图；它需要从前向测距发现变化，停车更新本地格网并重新规划。反馈冻结、过期时间戳、传感器断线、无路和异常运动会触发停止。具体操作和模型局限见 [ENCODER_NAVIGATION.md](ENCODER_NAVIGATION.md)。

## 8. 迁移到真实小车

### 先迁移避障，再增加目标导航

[rover_avoidance.py](../examples/rover_avoidance.py) 是使用真实 CPython 与 GPIO Zero 的独立参考。它与课程采用相同 BCM 分配，包含 `try/finally` 停止和资源清理，并把每次运动限制为短脉冲，避免在读取距离前保持上一条持续运动指令。

它不是直接运行 `pi_lab` 的文件。运行前应完成以下实物检查：

1. 按具体载板核对 TB6612 端子、电机额定电压、启动/堵转电流、供电能力与去耦。
2. 先架空车轮，低速确认左右方向、停止和 STBY 行为；再在清理过的平坦区域短距离测试。
3. 确认普通 HC-SR04 的 ECHO 分压和公共地，检查电机运行时测距与 Pi 电源是否稳定。
4. 按安装的系统配置 GPIO Zero 及合适的引脚后端。Pi 5 优先采用新版 GPIO Zero + lgpio；可在实机终端使用 `GPIOZERO_PIN_FACTORY=lgpio python3 examples/rover_avoidance.py`，前提是已按 [主板指南](BOARD_COMPARISON.md) 安装库并完成接线检查。软件退出清理不能代替可以切断电机电源的物理控制。

实机时间、PWM、回波采样和电机响应会受系统及硬件影响，不能把浏览器中的速度常数或转弯时间当作标定结果。

### VL53L0X 是另一种可选传感器方案

如果使用带稳压和电平转换、并明确支持 3.3V 主机的 VL53L0X 载板，可以使用 I²C 测距。以 Pololu 2490 载板为例，SDA/SCL 的高电平跟随 VIN，连接 Pi 时应选 VIN=3.3V；SDA 接 GPIO2／物理 3，SCL 接 GPIO3／物理 5，GND 共地。其默认 7 位 I²C 地址是 `0x29`。载板的 XSHUT/GPIO1 并没有与 SDA/SCL 相同的电平转换，不能泛称所有引脚耐受 5V。[该载板官方说明](https://www.pololu.com/product/2490)。

VL53L0X 需要对应的 I²C 初始化和测距驱动，不能直接替换 `gpiozero.DistanceSensor(echo=..., trigger=...)`。当前小车案例实现 HC-SR04 教学模型，没有新增 VL53L0X 模型或驱动；裸传感器和不同载板的电气条件也不能混为一谈。

### 从理想位姿升级到定位与 SLAM

第 25 课已在教学仿真中实现下表前三项的简化版本，并增加测距驱动的路线修正。[实机参考](../examples/encoder_navigation_hw.py) 提供 GPIO Zero / lgpio 与可选 MPU6050 的迁移起点，默认 dry-run；浏览器模型与模拟设备测试不证明真实 Pi 4B / Pi 5 已完成硬件验收。

| 升级阶段 | 增加的能力 | 需要解决的问题 |
| --- | --- | --- |
| 轮速闭环 | 左右编码器、速度控制 | 两侧电机不一致、负载变化、启动死区 |
| 里程计 | 轮径、轮距标定与编码器积分 | 误差积累、打滑，不能长期当作绝对位置 |
| 航向估计 | IMU 等传感器及融合 | 偏置、漂移、坐标系与时间同步 |
| 已知地图定位 | 依据环境观测估计地图中的位置 | 地图与实物对应关系、定位置信度 |
| SLAM 与导航系统 | 激光、视觉或深度等适当观测，建图与定位算法、规划和控制 | 数据关联、地图误差、闭环修正、动态环境与失效处理 |

不必把 SLAM 等同于某一种传感器。Nav2 的常见教程使用激光扫描，也允许视觉或深度定位方案；关键是提供一致的地图、里程计、车体和传感器坐标关系。[Nav2 状态估计说明](https://docs.nav2.org/jazzy/getting_started/navigation_concepts/state_estimation/)。4B / Pi 5 的 4GB 教学配置不会改变这些 GPIO 接线或自动提供定位，具体算法负载仍需在目标系统上测量。

## 9. 常见排错

| 现象 | 优先检查 |
| --- | --- |
| 代码执行但两个电机都不动 | VCC、VM、公共地、STBY、PWMA/PWMB 和驱动输入是否完整 |
| 只有一侧转动 | 对应通道 IN1/IN2、使能和两根电机线 |
| 前进变成原地转圈 | 左右实例绑定与某侧 M1/M2 方向是否反了 |
| 改试车引脚后轮子不转 | 参数仅修改生成代码；实际控制线是否已接到相同 BCM 对应的物理针 |
| 原课程仍按旧速度运行 | 试车参数与原编辑器程序独立；修改程序常量，或显式写入预览后再运行 |
| 超声波报错或无法读取 | 5V 供电、TRIG=GPIO25、分压后的 ECHO=GPIO24、公共地 |
| GPIO 出现 5V 接线诊断 | ECHO 是否绕过分压，或把 VM/5V 错接到 GPIO |
| 避障课没有去终点 | 该课只用距离规则，没有读取目标点 |
| A* 报无路可达 | 地图是否有连续空闲通路，起点/目标是否在正确位置 |
| 有路径但跟踪失败 | 电机方向、STBY、车体半径与通道宽度、跟踪参数 |
| 下载 A* 代码后实机无法导入 pi_lab | 它是模拟环境接口；实机需要独立实现地图和定位来源 |

## 官方参考

- [Raspberry Pi 官方 GPIO 文档](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio)
- [Toshiba TB6612FNG 数据手册](https://toshiba-semicon-storage.com/info/TB6612FNG_datasheet_en_20141001.pdf?did=10660&prodName=TB6612FNG)
- [Pololu TB6612FNG 载板](https://www.pololu.com/product/713)
- [GPIO Zero Motor](https://gpiozero.readthedocs.io/en/stable/api_output.html#motor)
- [GPIO Zero Robot](https://gpiozero.readthedocs.io/en/stable/api_boards.html#robot)
- [GPIO Zero DistanceSensor 与 HC-SR04 接线](https://gpiozero.readthedocs.io/en/stable/api_input.html#distancesensor)
- [Pololu VL53L0X 载板电源与逻辑电平说明](https://www.pololu.com/product/2490)
- [Nav2 NavFn 规划器](https://docs.nav2.org/rolling/configuration_and_development/configuration_guide/planners_plugins/configuring_navfn/)
- [Nav2 地图与定位](https://docs.nav2.org/rolling/configuration_and_development/first_time_robot_setup_guide/sensors/mapping_localization/)
- [Nav2 状态估计](https://docs.nav2.org/jazzy/getting_started/navigation_concepts/state_estimation/)

资料核查日期：2026-12-21。具体模块版本、操作系统与库版本仍应按实际安装情况核对。
