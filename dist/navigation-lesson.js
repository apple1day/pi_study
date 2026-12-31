import { ROVER_LESSONS } from './rover-lessons.js?v=1.16.0';

/** This source is interpreted by PythonRunner. There is no native autopilot. */
export const NAVIGATION_CODE = `from gpiozero import DigitalOutputDevice, Motor, Robot, DistanceSensor
from time import sleep
from math import atan2, sin, cos, sqrt, floor, pi
from pi_lab import navigation

# mission 是预先给定的起点、目标、静态地图和标定，不是运行中的真实位姿。
# read() = [采样时间, 左累计计数, 右累计计数, 陀螺仪角速度 rad/s]。
# 编码器为车轮轴每圈 360 个有效计数（含正交解码倍率）。
standby = DigitalOutputDevice(27)
robot = Robot(left=Motor(17, 18), right=Motor(22, 23))
sonar = DistanceSensor(echo=24, trigger=25, max_distance=2)
robot.stop()
standby.off()
grid = navigation.grid
rows = navigation.rows
cols = navigation.cols
size = navigation.cell_size
wheelbase = navigation.wheel_base
cm_per_tick = navigation.cm_per_tick
max_speed = navigation.max_speed
sensor_offset = navigation.sensor_offset
use_imu = navigation.use_imu
x = navigation.start_x
y = navigation.start_y
heading = navigation.start_heading
goal = navigation.goal_row * cols + navigation.goal_col
sample = navigation.read()
last_time = sample[0]
left_count = sample[1]
right_count = sample[2]
started = last_time
integrals = [0, 0]
previous_targets = [0, 0]
stalls = [0, 0]
wrong_way = [0, 0]
need_plan = True
arrived = False
failure = ""
replans = 0
navigation.pose(x, y, heading, 0, 0)

while not arrived and failure == "":
    if need_plan:
        # 搜索时先停车；规划只读本地 grid 与估算 x/y。
        robot.stop()
        standby.off()
        integrals = [0, 0]
        previous_targets = [0, 0]
        stalls = [0, 0]
        wrong_way = [0, 0]
        start_row = floor(y / size)
        start_col = floor(x / size)
        if start_row < 0 or start_row >= rows or start_col < 0 or start_col >= cols:
            failure = "定位已越出已知地图，停车检查标定"
            break
        if grid[start_row][start_col] != 0:
            failure = "估算位置与障碍地图冲突，停车重新定位"
            break
        start = start_row * cols + start_col
        scores = []
        parent = []
        closed = []
        for node in range(rows * cols):
            scores.append(1000000)
            parent.append(-1)
            closed.append(False)
            if node % 32 == 0:
                sleep(0.001)
        scores[start] = 0
        open_nodes = [start]
        dr = [-1, 1, 0, 0]
        dc = [0, 0, -1, 1]
        found = False
        navigation.status("根据估算位置进行 A* 规划")
        while len(open_nodes) > 0 and not found:
            best = 0
            best_score = 1000000
            for index in range(len(open_nodes)):
                node = open_nodes[index]
                estimate = scores[node] + abs(node // cols - navigation.goal_row) + abs(node % cols - navigation.goal_col)
                if estimate < best_score:
                    best_score = estimate
                    best = index
                if index % 16 == 0:
                    sleep(0.001)
            current = open_nodes.pop(best)
            if current == goal:
                found = True
            else:
                closed[current] = True
                for direction in range(4):
                    nr = current // cols + dr[direction]
                    nc = current % cols + dc[direction]
                    if nr >= 0 and nr < rows and nc >= 0 and nc < cols:
                        neighbor = nr * cols + nc
                        if grid[nr][nc] == 0 and not closed[neighbor]:
                            cost = scores[current] + 1
                            if cost < scores[neighbor]:
                                scores[neighbor] = cost
                                parent[neighbor] = current
                                if neighbor not in open_nodes:
                                    open_nodes.append(neighbor)
            sleep(0.001)
        if not found:
            failure = "没有可达路径，已停车"
            break
        path = []
        node = goal
        while node != -1:
            path.append([node // cols, node % cols])
            node = parent[node]
        path.reverse()
        navigation.path(path)
        # 每次重规划先返回当前格中心，避免从格边直接斜切障碍角。
        point = 0
        need_plan = False
        # 停车搜索期间经过的时间不作为控制周期；计数仍保留以免丢里程。
        sample = navigation.read()
        last_time = sample[0]
        navigation.status("编码器闭环跟踪；重规划次数 " + str(replans))
        standby.on()
        sleep(0.04)

    sample = navigation.read()
    dt = sample[0] - last_time
    if dt <= 0 or dt > 0.5:
        failure = "传感器时间戳失效或控制周期超时，已停车"
        break
    dl = (sample[1] - left_count) * cm_per_tick
    dright = (sample[2] - right_count) * cm_per_tick
    if abs(dl) > max_speed * 1.6 * dt + 0.25 or abs(dright) > max_speed * 1.6 * dt + 0.25:
        failure = "编码器计数跳变，已停车"
        break
    left_count = sample[1]
    right_count = sample[2]
    last_time = sample[0]
    if last_time - started > 300:
        failure = "导航超时，已停车检查路线与标定"
        break

    # 轮速和里程只来自实际计数；屏幕坐标的顺时针航向为正。
    measured = [dl / dt, dright / dt]
    ds = (dl + dright) / 2
    yaw = (dl - dright) / wheelbase
    if use_imu:
        # 这是增量角速度融合；陀螺仪零偏仍会累积，无法提供绝对航向。
        yaw = 0.2 * yaw + 0.8 * sample[3] * dt
    scale = 1
    if abs(yaw) > 0.000000001:
        scale = sin(yaw / 2) / (yaw / 2)
    x += ds * scale * cos(heading + yaw / 2)
    y += ds * scale * sin(heading + yaw / 2)
    heading = atan2(sin(heading + yaw), cos(heading + yaw))
    navigation.pose(x, y, heading, measured[0], measured[1])

    targets = [0, 0]
    tx = (path[point][1] + 0.5) * size
    ty = (path[point][0] + 0.5) * size
    dx = tx - x
    dy = ty - y
    distance = sqrt(dx * dx + dy * dy)
    error = atan2(sin(atan2(dy, dx) - heading), cos(atan2(dy, dx) - heading))
    range_cm = sonar.distance * 100
    if range_cm < 3:
        failure = "前方距离过近，紧急停车"
        break
    if distance < 1.8:
        robot.stop()
        point += 1
        if point >= len(path):
            arrived = True
            break
    elif abs(error) > 0.10:
        turn = min(6, max(1.5, abs(error) * 5))
        if error < 0:
            turn = -turn
        targets = [turn, -turn]
    else:
        # 只在朝向航点时投影近障碍；地图更新属于保守教学近似。
        if range_cm < 18 and range_cm < distance + 4:
            hit_x = x + cos(heading) * (range_cm + sensor_offset + 2)
            hit_y = y + sin(heading) * (range_cm + sensor_offset + 2)
            hr = floor(hit_y / size)
            hc = floor(hit_x / size)
            cr = floor(y / size)
            cc = floor(x / size)
            if hr >= 0 and hr < rows and hc >= 0 and hc < cols and (hr != cr or hc != cc) and grid[hr][hc] == 0:
                grid[hr][hc] = 1
                replans += 1
                robot.stop()
                standby.off()
                navigation.status("测距发现新障碍，已停车更新本地地图")
                need_plan = True
                if replans > 12:
                    failure = "反复重规划仍未脱困，已停车"
                continue
            else:
                failure = "近障碍无法可靠投影，已停车检查定位"
                break
        speed = min(10, max(2.0, distance * 0.6))
        correction = max(-1.5, min(1.5, error * 7))
        targets = [speed + correction, speed - correction]

    # 速度前馈 + PI；误差除以标定满速，增益不随速度单位改变。
    # 限制输出，积分抗饱和，停车或反向时清零积分。
    outputs = [0, 0]
    for side in range(2):
        target = targets[side]
        if target == 0 or target * previous_targets[side] < 0:
            integrals[side] = 0
        previous_targets[side] = target
        if target != 0:
            speed_error = (target - measured[side]) / max_speed
            candidate = integrals[side] + speed_error * dt
            raw = target / max_speed + 0.35 * speed_error + 1.0 * candidate
            if abs(raw) <= 0.7 or raw * speed_error < 0:
                integrals[side] = candidate
            outputs[side] = max(-0.7, min(0.7, raw))
        if abs(target) > 1 and abs(measured[side]) < 0.8:
            stalls[side] += dt
        else:
            stalls[side] = 0
        if target * measured[side] < -1:
            wrong_way[side] += dt
        else:
            wrong_way[side] = 0
        if stalls[side] > 0.8 or wrong_way[side] > 0.5:
            failure = "车轮无反馈或转向异常，已停车检查编码器与电机"
    if failure != "":
        robot.stop()
        standby.off()
        break
    robot.value = outputs
    sleep(0.04)

robot.stop()
standby.off()
if arrived:
    navigation.status("估算已到达终点，电机已停止；请对照真实模拟轨迹")
    print("估算到达；重规划次数", replans)
else:
    navigation.status(failure)
    print(failure)
`;

const project = JSON.parse(JSON.stringify(ROVER_LESSONS.find(lesson=>lesson.id==='rover_path').project));
project.rover = {
  ...project.rover, scenario:'navigation', cellSize:40,
  map:['000001000000','000001000000','000000000000','000000000000','000001110000','000001000000','000001000000','000001000000'],
  navigation:{leftGain:1,rightGain:.9,encoderBias:0,slip:0,useImu:false,imuBias:0,obstacleAt:0,obstacleRow:2,obstacleCol:4},
};
project.components.push(
  {id:'encoder_left',type:'wheel_encoder',x:70,y:60,props:{}},
  {id:'encoder_right',type:'wheel_encoder',x:285,y:60,props:{}},
  {id:'imu1',type:'imu_gyro',x:500,y:60,props:{}},
);
// Put feedback sensors above the board; every component remains inside the editable canvas.
const positions = {driver1:[600,250],battery1:[925,60],motor_left:[910,240],motor_right:[910,390],sonar1:[715,60],echo_series:[600,510],echo_ground:[770,510]};
for(const part of project.components) if(positions[part.id]) [part.x,part.y] = positions[part.id];
for(const [id,connections] of [
  ['encoder_left',[['VCC','pi:1'],['GND','pi:6'],['A','pi:29'],['B','pi:31']]],
  ['encoder_right',[['VCC','pi:1'],['GND','pi:6'],['A','pi:36'],['B','pi:37']]],
  ['imu1',[['VCC','pi:1'],['GND','pi:6'],['SDA','pi:3'],['SCL','pi:5']]],
]) for(const [terminal,to] of connections) project.wires.push({id:`nav_${id}_${terminal}`,from:`${id}:${terminal}`,to,color:terminal==='GND'?'#64778a':terminal==='VCC'?'#dc6d70':'#ad88d8'});

export const NAVIGATION_LESSON = {
  id:'rover_navigation', title:'编码器小车：反馈定位与自主导航',
  subtitle:'用传感器估算位置，对照真实模拟轨迹', concept:'轮速 PI · 编码器里程计 · 陀螺仪增量融合 · A* 重规划',level:'挑战',minutes:45,
  goals:[
    '通过左右轮累计计数推导轮速、行驶距离和航向变化。',
    '用 PI 调节 GPIO 输出，观察左右轮速度误差被闭环补偿。',
    '比较真实模拟轨迹和机器人估算轨迹，解释标定偏差、打滑与陀螺仪零偏。',
    '只根据估算位姿和前向测距修正路线，遇到无路或反馈异常时停车。',
  ],
  steps:[
    '在接线详图中检查两侧 A/B 编码器、电源和公共地；可选 IMU 通过 GPIO2/3 接 I²C。',
    '运行程序：给定静态地图与初始摆放位置后，小车只能读取计数、角速度和测距。观察真实与估算两条轨迹。',
    '调整左右轮速度比例，再运行；读取左右轮测量速度，观察 PI 如何改变 PWM。',
    '增大编码器标定偏差或打滑，比较估算与真实位置；再启用 IMU，注意它只能部分改善航向，不能消除位置漂移。',
    '设置延时出现的新障碍或运行时编辑障碍；程序从测距中发现它，停车更新本地地图并重新搜索。',
    '冻结编码器反馈或切断传感器连线，验证异常停车；恢复故障后重新运行。',
  ],
  explanation:'已知起点是实验前的摆放约定。运行后，Python 用轮轴计数增量积分自己的 x、y 和 heading，PI 用测量轮速调整 Motor 输出。IMU 模型仅提供带零偏的角速度，不提供真值航向。A* 使用初始地图副本，动态障碍通过前向测距投影加入本地地图；展示层分别绘制物理世界与程序上报的位置。',
  realWorld:'这是已知地图下的教学导航，不是 SLAM 或安全认证控制器。编码器不能直接观察打滑，陀螺仪会随零偏漂移，单个前向超声波无法覆盖侧后方障碍。实机需要标定每圈有效计数、轮径和轮距，测量停止距离，并使用独立急停、驱动使能下拉和硬件看门狗。Pi 4B/Pi 5 的 BCM 分配相同；本地示例使用兼容的 GPIO 后端，尚未经过实车验证。',
  code:NAVIGATION_CODE, project,
};
