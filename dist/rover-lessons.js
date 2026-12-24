/** Three differential-drive lessons. All movement is driven by the Python source. */

const component = (id, type, x, y, props = {}) => ({ id, type, x, y, props });
const wire = (id, from, to, color) => ({ id, from, to, color });
const POWER = '#dc6d70', GROUND = '#64778a', SIGNAL = '#5aadd7', DATA = '#ad88d8';

const DRIVE_MAP = [
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
];
const AVOID_MAP = [
  '000000000000',
  '000000001100',
  '000000001100',
  '000110000000',
  '000110000000',
  '000000010000',
  '000000010000',
  '000000000000',
];
const PATH_MAP = [
  '000001000000',
  '000001000000',
  '000001000000',
  '000001111100',
  '000001000000',
  '000001000000',
  '000001000000',
  '000000000000',
];
const LINE_MAP = [
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
  '000000000000',
];
// Gentle S track in world centimetres; the rover starts at (37.5, 162.5) heading 0.
const LINE_TRACK = [
  [12.5, 162.5], [87.5, 162.5], [137.5, 152.5], [187.5, 152.5], [237.5, 162.5], [287.5, 162.5],
];
const LINE_QR = [{ x: 262.5, y: 162.5, text: 'FINISH' }];

function roverProject(scenario, map, extra = {}) {
  return {
    components: [
      component('driver1', 'tb6612', 650, 255),
      component('battery1', 'battery', 785, 85, { voltage: 6 }),
      component('motor_left', 'dc_motor', 945, 260),
      component('motor_right', 'dc_motor', 945, 445),
      component('sonar1', 'hc_sr04', 560, 70, { distanceCm: 100 }),
      component('echo_series', 'resistor', 580, 535, { ohms: 330 }),
      component('echo_ground', 'resistor', 745, 535, { ohms: 470 }),
    ],
    wires: [
      wire('w1', 'pi:1', 'driver1:VCC', POWER),
      wire('w2', 'pi:6', 'driver1:GND', GROUND),
      wire('w3', 'battery1:P', 'driver1:VM', POWER),
      wire('w4', 'battery1:N', 'driver1:GND', GROUND),
      wire('w5', 'pi:1', 'driver1:PWMA', POWER),
      wire('w6', 'pi:1', 'driver1:PWMB', POWER),
      wire('w7', 'pi:13', 'driver1:STBY', DATA),
      wire('w8', 'pi:11', 'driver1:AIN1', SIGNAL),
      wire('w9', 'pi:12', 'driver1:AIN2', '#7ac6b3'),
      wire('w10', 'pi:15', 'driver1:BIN1', SIGNAL),
      wire('w11', 'pi:16', 'driver1:BIN2', '#7ac6b3'),
      wire('w12', 'driver1:AO1', 'motor_left:M1', '#dfaa65'),
      wire('w13', 'driver1:AO2', 'motor_left:M2', '#b9875a'),
      wire('w14', 'driver1:BO1', 'motor_right:M1', '#dfaa65'),
      wire('w15', 'driver1:BO2', 'motor_right:M2', '#b9875a'),
      wire('w16', 'pi:2', 'sonar1:VCC', POWER),
      wire('w17', 'pi:6', 'sonar1:GND', GROUND),
      wire('w18', 'pi:22', 'sonar1:TRIG', SIGNAL),
      wire('w19', 'sonar1:ECHO', 'echo_series:A', DATA),
      wire('w20', 'echo_series:B', 'pi:18', DATA),
      wire('w21', 'pi:18', 'echo_ground:A', DATA),
      wire('w22', 'echo_ground:B', 'pi:6', GROUND),
    ],
    rover: {
      scenario,
      leftMotorId: 'motor_left', rightMotorId: 'motor_right', sensorId: 'sonar1',
      map: [...map],
      start: { row: 6, col: 1, heading: 0 },
      goal: { row: 1, col: 10 },
      cellSize: 25, maxSpeed: 30, wheelBase: 16, radius: 8,
      ...extra,
    },
  };
}

const DRIVE_CODE = `from gpiozero import DigitalOutputDevice, Motor, Robot
from time import sleep

# Motor 的 PWM 作用在方向输入；PWMA/PWMB 在本课固定接 3.3V
standby = DigitalOutputDevice(27)
left_motor = Motor(17, 18)
right_motor = Motor(22, 23)
robot = Robot(left=left_motor, right=right_motor)
standby.on()

print("两轮同向：前进")
robot.forward(0.4)
sleep(1.5)
robot.stop()
sleep(0.4)

print("左轮反转、右轮正转：原地左转")
robot.left(0.35)
sleep(0.9)
robot.forward(0.35)
sleep(1.2)

print("左轮正转、右轮反转：原地右转")
robot.right(0.35)
sleep(0.9)
robot.backward(0.3)
sleep(0.8)

robot.stop()
standby.off()
print("差速演示结束，电机已停止")
`;

const AVOID_CODE = `from gpiozero import DigitalOutputDevice, Motor, Robot, DistanceSensor
from time import sleep

standby = DigitalOutputDevice(27)
robot = Robot(left=Motor(17, 18), right=Motor(22, 23))
sonar = DistanceSensor(echo=24, trigger=25, max_distance=2)
standby.on()

# 这是反应式避障：有障碍就停车并转一点，再重新测量。
# 它没有地图，也不保证能到达场地中的终点。
print("前方小于 30cm 时左转避障")
while True:
    distance = sonar.distance
    if distance < 0.30:
        robot.stop()
        sleep(0.1)
        robot.left(0.3)
        sleep(0.25)
    else:
        robot.forward(0.38)
    sleep(0.05)
`;

const PATH_CODE = `from gpiozero import DigitalOutputDevice, Motor, Robot, DistanceSensor
from time import sleep
from math import atan2, pi, sqrt
from pi_lab import arena, show_path, status

# pi_lab 提供模拟场地的已知地图与理想位姿，不是实机定位库。
standby = DigitalOutputDevice(27)
robot = Robot(left=Motor(17, 18), right=Motor(22, 23))
sonar = DistanceSensor(echo=24, trigger=25, max_distance=2)
standby.on()

grid = arena.grid
rows = arena.rows
cols = arena.cols
start = arena.row * cols + arena.col
goal = arena.goal_row * cols + arena.goal_col

# 每格编号 = 行 * 列数 + 列。用列表保存 A* 的 g、父节点和关闭状态。
g_score = []
parent = []
closed = []
index = 0
while index < rows * cols:
    g_score.append(1000000)
    parent.append(-1)
    closed.append(False)
    index += 1
    if index % 32 == 0:
        sleep(0.001)
g_score[start] = 0
open_nodes = [start]
dr = [-1, 1, 0, 0]
dc = [0, 0, -1, 1]
found = False
expanded = 0
status("A* 正在已知栅格地图中搜索")

while len(open_nodes) > 0 and not found:
    # 从开放列表中找 f = g + 曼哈顿距离 最小的格子。
    best_index = 0
    best_score = 1000000
    index = 0
    while index < len(open_nodes):
        node = open_nodes[index]
        row = node // cols
        col = node % cols
        estimate = g_score[node] + abs(row - arena.goal_row) + abs(col - arena.goal_col)
        if estimate < best_score:
            best_score = estimate
            best_index = index
        index += 1
        if index % 16 == 0:
            sleep(0.001)
    current = open_nodes.pop(best_index)
    expanded += 1
    if current == goal:
        found = True
    else:
        closed[current] = True
        row = current // cols
        col = current % cols
        for direction in range(4):
            nr = row + dr[direction]
            nc = col + dc[direction]
            if nr >= 0 and nr < rows and nc >= 0 and nc < cols:
                neighbor = nr * cols + nc
                if grid[nr][nc] == 0 and not closed[neighbor]:
                    new_cost = g_score[current] + 1
                    if new_cost < g_score[neighbor]:
                        g_score[neighbor] = new_cost
                        parent[neighbor] = current
                        if neighbor not in open_nodes:
                            open_nodes.append(neighbor)
    # 协作让出，保持界面响应；搜索仍由上面的 Python 完成。
    sleep(0.001)

if not found:
    robot.stop()
    standby.off()
    status("没有可达路径，已保持停止")
    print("A* 无路可达；已扩展格子数", expanded)
else:
    # 沿父节点回溯，然后反转为起点到终点的路径。
    path = []
    node = goal
    while node != -1:
        path.append([node // cols, node % cols])
        node = parent[node]
        if len(path) % 32 == 0:
            sleep(0.001)
    path.reverse()
    show_path(path)
    print("A* 路径格数", len(path), "扩展格数", expanded)

    point = 1
    blocked = False
    ticks = 0
    while point < len(path) and not blocked and ticks < 5000:
        target_x = (path[point][1] + 0.5) * arena.cell_size
        target_y = (path[point][0] + 0.5) * arena.cell_size
        dx = target_x - arena.x
        dy = target_y - arena.y
        distance = sqrt(dx * dx + dy * dy)
        error = atan2(dy, dx) - arena.heading
        while error > pi:
            error -= 2 * pi
        while error < -pi:
            error += 2 * pi

        if distance < 2.5:
            robot.stop()
            point += 1
            status("已通过路径点 " + str(point) + "/" + str(len(path)))
        elif abs(error) > 0.12:
            # 先原地转向，保持车身在格子中心附近。
            turn = min(0.45, max(0.13, abs(error) * 0.5))
            if error > 0:
                robot.right(turn)
            else:
                robot.left(turn)
        elif sonar.distance < 0.04 and distance > 7:
            # 理想静态地图中的近距离保护；不把 18cm 阈值用于狭窄拐角。
            robot.stop()
            blocked = True
            status("前方过近，停止跟踪；请检查地图与接线")
        else:
            speed = min(0.38, max(0.12, distance / 40))
            correction = error * 0.4
            robot.value = [speed + correction, speed - correction]
        ticks += 1
        sleep(0.04)

    robot.stop()
    standby.off()
    if point >= len(path):
        status("已到达终点：A* 规划与 GPIO 差速跟踪完成")
        print("到达终点，两个电机已停止")
    elif not blocked:
        status("跟踪超时，已停止；检查电机方向与接线")
        print("跟踪超时")
`;

const LINE_CODE = `from gpiozero import DigitalOutputDevice, Motor, Robot
from time import sleep
from pi_lab import camera

# 车载虚拟相机朝小车前方拍摄。
# camera.line_center() 返回画面里黑线的水平位置：0 最左、1 最右。
standby = DigitalOutputDevice(27)
robot = Robot(left=Motor(17, 18), right=Motor(22, 23))
standby.on()

print("开始视觉巡线：读取相机画面，修正左右轮速")
lost = 0
while True:
    code = camera.qr_text()
    if code == "FINISH":
        robot.stop()
        print("识别到终点二维码 FINISH，停车")
        break
    cx = camera.line_center()
    if cx == None:
        lost += 1
        robot.stop()
        if lost >= 3:
            print("连续 3 次看不到黑线，停车")
            break
    else:
        lost = 0
        err = cx - 0.5
        left = 0.5 + err
        right = 0.5 - err
        if left > 0.6:
            left = 0.6
        if left < 0.15:
            left = 0.15
        if right > 0.6:
            right = 0.6
        if right < 0.15:
            right = 0.15
        robot.value = [left, right]
    sleep(0.04)

robot.stop()
standby.off()
print("巡线结束，电机已停止")
`;

export const ROVER_LESSONS = [
  {
    id: 'rover_drive', title: '差速小车：从电机到运动',
    subtitle: '左右轮、电机驱动与独立供电', concept: '双 H 桥 · 差速运动 · GPIO 控制', level: '综合', minutes: 18,
    goals: ['区分驱动逻辑电源 VCC 与电机电源 VM。', '观察左右轮速度符号如何决定前进、后退和原地转向。', '确认 GPIO、驱动器、电机接线共同决定场地中的运动。'],
    steps: [
      '检查 TB6612：VCC 与 PWMA/PWMB 接 3.3V；6V 电池接 VM；Pi、驱动器与电池共地。',
      '运行代码，在小车场地观察前进、左转、右转和后退；对照左右轮的速度状态。',
      '修改 forward、left 或 right 的速度与 sleep 时间，重新运行并比较轨迹。',
      '停止后断开 STBY 或一根电机线，再运行，观察为什么代码不能独自驱动小车。',
    ],
    explanation: '两轮同向产生平移，两轮反向产生原地转动。Python 的 Motor 控制驱动器方向输入，Robot 组合左右电机；场地根据实际电机输出积分位置。驱动器逻辑使用 3.3V，电机由独立 6V 教学电源供电。',
    realWorld: '真实电机不能直接由 GPIO 驱动。独立电机电源应匹配电机额定电压，堵转电流、驱动板持续能力、散热和去耦需单独核对。左右电机机械安装可能使其中一侧需要交换线序；模型不验证转矩、摩擦、电池容量或热效应。',
    code: DRIVE_CODE, project: roverProject('drive', DRIVE_MAP),
  },
  {
    id: 'rover_avoid', title: '超声波小车：自动避障',
    subtitle: '测量前方距离，停车并转向', concept: '距离反馈 · 分压保护 · 反应式控制', level: '综合', minutes: 20,
    goals: ['理解 HC-SR04 的 TRIG 与 ECHO，以及 ECHO 分压的作用。', '让 Python 根据模拟距离决定前进或转向。', '区分反应式避障和保证到达目标的路径规划。'],
    steps: [
      '检查超声波供电为 5V；ECHO 经 330Ω 到 GPIO24，GPIO24 再经 470Ω 接地；TRIG 接 GPIO25。',
      '运行程序，观察前方距离降到 30cm 以下时停车、左转一小段，再重新判断。',
      '修改 0.30 阈值、0.38 前进速度或 0.25 转动时间，比较绕障轨迹。',
      '注意它可能重复经过同一区域：此课没有读取终点或地图，也没有全局寻路保证。',
    ],
    explanation: 'DistanceSensor.distance 使用米；程序把小于 0.30m 作为避障条件。场地几何生成教学测距，传感器的供电、触发线和安全回波连接仍必须成立。这是“看到近障碍就转向”的闭环规则，不能替代建图和定位。',
    realWorld: '普通 HC-SR04 的 ECHO 为 5V，不能直接接 Pi GPIO。课程的 330Ω/470Ω 分压在 5V 时约为 2.94V。真实超声波有盲区、声束、反射失败和计时误差；单个前向传感器不能看见所有侧后方障碍，也不能保证脱离死角。',
    code: AVOID_CODE, project: roverProject('avoid', AVOID_MAP),
  },
  {
    id: 'rover_path', title: 'A* 小车：已知地图目标寻路',
    subtitle: '在 Python 中规划路径，再控制车轮跟踪', concept: 'A* 搜索 · 航点控制 · 导航边界', level: '挑战', minutes: 35,
    goals: ['阅读并修改真实执行的 A* 列表搜索代码。', '将栅格路径转换为格子中心的航点，通过左右电机跟踪。', '理解已知地图与理想位姿的来源，明确它与 SLAM 的区别。'],
    steps: [
      '先检查小车接线，再运行；观察 Python 输出扩展格数、绘制路径，然后实际驱动电机跟踪。',
      '阅读开放列表、g_score、parent 与曼哈顿距离；路径并非预先写好的转弯序列。',
      '降低跟踪速度或改变转向阈值，重新运行，观察同一路径上的运动差异。',
      '导出项目后修改 rover.map 中的 0/1，再导入；如果切断所有通路，程序应报告无路可达并停止。',
    ],
    explanation: 'A* 在已知的 8×12 栅格中搜索四邻接路径；每步成本为 1，启发项是到目标的曼哈顿距离。控制器从 arena 读取模拟真值位置和朝向，将路径格子中心变为航点，再通过 Robot 设置左右电机速度。地图与位姿是教学环境提供的条件，不是超声波自动测出来的。',
    realWorld: 'from pi_lab import arena 是浏览器教学接口，不能直接搬到实机当定位系统。真实目标导航还需编码器或其他里程计、航向估计、地图定位、轮速闭环和失效处理。SLAM 需要根据观测同时估计位置与地图，本课没有实现 ROS、SLAM、激光扫描或视觉定位。',
    code: PATH_CODE, project: roverProject('path', PATH_MAP),
  },
  {
    id: 'rover_line', title: '视觉巡线小车：车载摄像头',
    subtitle: '读取画面中的黑线位置，修正左右轮速', concept: '虚拟摄像头 · 视觉反馈 · 差速修正', level: '综合', minutes: 20,
    goals: ['理解 pi_lab.camera 的虚拟画面与黑线位置读数。', '用误差修正把左右轮速变成循线动作。', '识别终点二维码，体会视觉识别与运动控制的闭环。'],
    steps: [
      '检查小车接线（与第 9 课相同），运行后观察取景器画面与黑线位置。',
      '把 err = cx - 0.5 之后的修正系数改大或改小，比较过弯时的摆动幅度。',
      '导出项目后修改 rover.track 的坐标点，再导入，观察新赛道上的表现。',
      '把 "FINISH" 改成别的文字，观察识别不到终点时小车如何靠丢线判断停车。',
    ],
    explanation: 'pi_lab.camera 把小车前方的场景渲染成虚拟画面。camera.line_center() 返回画面中黑线的水平位置（0 最左、1 最右），看不到线时返回 None。程序把 0.5 当作画面中心，用误差修正左右轮速：线在左边就左转，线在右边就右转。camera.qr_text() 读取进入画面的二维码文本，本课以 FINISH 作为终点信号。画面与识别来自教学虚拟相机，不是真实图像传感器。',
    realWorld: '真实巡线需要摄像头加图像处理。把 camera.line_center() 换成实机的灰度阈值与质心计算（例如 OpenCV 的 cv2.inRange 与按行求质心），左右电机控制逻辑可以保持不变。实车还要处理光照、阴影、轮胎打滑、编码器闭环和摄像头安装角度；pi_lab.camera 是浏览器教学接口，不能直接导入实机。',
    code: LINE_CODE, project: roverProject('line', LINE_MAP, { track: LINE_TRACK, qr: LINE_QR }),
  },
];
