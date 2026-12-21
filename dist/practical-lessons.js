/** Practical scenes reuse real GPIO, wire networks and the existing Python subset. */
const component = (id, type, x, y, props = {}) => ({ id, type, x, y, props });
const wire = (id, from, to, color = '#5aadd7') => ({ id, from, to, color });
const POWER = '#dc6d70', GROUND = '#64778a', DATA = '#ad88d8';
const code = lines => lines.join('\n') + '\n';
const controls = overrides => ({
  pin:18, secondPin:19, openAngle:120, closedAngle:30, targetAngle:90,
  secondAngle:90, moveSeconds:1, holdSeconds:.5, objectWidth:30,
  objectPresent:true, maxGap:70, ...overrides,
});

function servoProject(kind = 'gripper', overrides = {}) {
  return {
    components:[
      component('supply1','supply_5v',650,100,{voltage:5}),
      component('servo1','servo',850,200),
    ],
    wires:[
      wire('servo_signal','pi:12','servo1:SIG'),
      wire('servo_power','supply1:P','servo1:VCC',POWER),
      wire('servo_ground','supply1:N','servo1:GND',GROUND),
      wire('supply_ground','supply1:N','pi:6',GROUND),
    ],
    mechanism:{kind,servoId:'servo1',controls:controls(overrides)},
  };
}

function buttonGripperProject() {
  const project=servoProject();
  project.components.push(component('open_button','button',650,400,{pressed:false}),component('close_button','button',850,400,{pressed:false}));
  project.wires.push(
    wire('open_input','pi:11','open_button:A',DATA),wire('open_ground','open_button:B','pi:6',GROUND),
    wire('close_input','pi:13','close_button:A',DATA),wire('close_ground','close_button:B','pi:6',GROUND),
  );
  return project;
}

function gateProject() {
  const project=servoProject('gate',{closedAngle:0,openAngle:90,targetAngle:45,objectPresent:false});
  project.components.find(c=>c.id==='servo1').y=100;
  project.components.push(
    component('sonar1','hc_sr04',620,280,{distanceCm:100}),
    component('echo_series','resistor',820,300,{ohms:330}),
    component('echo_ground','resistor',820,460,{ohms:470}),
  );
  project.wires.push(
    wire('sonar_power','pi:2','sonar1:VCC',POWER),wire('sonar_ground','pi:6','sonar1:GND',GROUND),
    wire('sonar_trigger','pi:22','sonar1:TRIG'),
    wire('echo_upper','sonar1:ECHO','echo_series:A',DATA),
    wire('echo_input','echo_series:B','pi:18',DATA),
    wire('echo_lower','pi:18','echo_ground:A',DATA),
    wire('echo_ground','echo_ground:B','pi:6',GROUND),
  );
  return project;
}

function panTiltProject() {
  const project=servoProject('gimbal',{objectPresent:false});
  project.mechanism.secondServoId='servo2';
  project.components.push(component('servo2','servo',850,410));
  project.wires.push(
    wire('tilt_signal','pi:35','servo2:SIG'),
    wire('tilt_power','supply1:P','servo2:VCC',POWER),
    wire('tilt_ground','supply1:N','servo2:GND',GROUND),
  );
  return project;
}

const nightProject={
  components:[
    component('light_sensor','ldr',650,150,{light:.9}),
    component('light_divider','resistor',850,150,{ohms:10000}),
    component('lamp_resistor','resistor',650,390,{ohms:330}),
    component('lamp','led',850,390,{color:'#ffd479',vf:1.9}),
  ],
  wires:[
    wire('light_power','pi:1','light_sensor:A',POWER),
    wire('light_mid','light_sensor:B','light_divider:A',DATA),
    wire('light_input','light_sensor:B','pi:13',DATA),
    wire('light_ground','light_divider:B','pi:6',GROUND),
    wire('lamp_signal','pi:11','lamp_resistor:A'),
    wire('lamp_feed','lamp_resistor:B','lamp:A',POWER),
    wire('lamp_ground','lamp:K','pi:6',GROUND),
  ],
};

const doorProject={
  components:[
    component('door_switch','switch',680,160,{closed:true}),
    component('alarm_resistor','resistor',620,350,{ohms:330}),
    component('alarm_led','led',820,350,{color:'#ff5968',vf:1.9}),
    component('alarm_buzzer','buzzer',820,495),
  ],
  wires:[
    wire('door_input','pi:13','door_switch:A',DATA),
    wire('door_ground','door_switch:B','pi:6',GROUND),
    wire('alarm_signal','pi:11','alarm_resistor:A'),
    wire('alarm_feed','alarm_resistor:B','alarm_led:A',POWER),
    wire('alarm_ground','alarm_led:K','pi:6',GROUND),
    wire('buzzer_signal','pi:15','alarm_buzzer:P'),
    wire('buzzer_ground','alarm_buzzer:N','pi:6',GROUND),
  ],
};

const rgbProject={
  components:[
    component('red_resistor','resistor',630,140,{ohms:330}),
    component('green_resistor','resistor',630,300,{ohms:330}),
    component('blue_resistor','resistor',630,460,{ohms:330}),
    component('rgb1','rgb_led',850,290,{vfR:1.9,vfG:2.1,vfB:2.8}),
  ],
  wires:[
    wire('red_input','pi:11','red_resistor:A','#cf5a68'),
    wire('red_output','red_resistor:B','rgb1:R','#cf5a68'),
    wire('green_input','pi:13','green_resistor:A','#247f66'),
    wire('green_output','green_resistor:B','rgb1:G','#247f66'),
    wire('blue_input','pi:15','blue_resistor:A','#4b8bb7'),
    wire('blue_output','blue_resistor:B','rgb1:B','#4b8bb7'),
    wire('rgb_ground','rgb1:K','pi:6',GROUND),
  ],
};

const GRIPPER_CODE=code([
  'from gpiozero import Servo',
  'from time import sleep',
  '',
  '# GPIO18 = 物理12；舵机独立5V供电，并与树莓派共地',
  'OPEN_ANGLE = 120',
  'CLOSE_ANGLE = 30',
  'MOVE_SECONDS = 1',
  'HOLD_SECONDS = 0.5',
  'STEPS = 20',
  'claw = Servo(18, initial_value=CLOSE_ANGLE / 90 - 1)',
  '',
  'while True:',
  '    print("张开夹爪")',
  '    for step in range(1, STEPS + 1):',
  '        angle = CLOSE_ANGLE + (OPEN_ANGLE - CLOSE_ANGLE) * step / STEPS',
  '        claw.value = angle / 90 - 1',
  '        sleep(MOVE_SECONDS / STEPS)',
  '    sleep(HOLD_SECONDS)',
  '    print("闭合夹爪；物块接触只作几何示意")',
  '    for step in range(1, STEPS + 1):',
  '        angle = OPEN_ANGLE + (CLOSE_ANGLE - OPEN_ANGLE) * step / STEPS',
  '        claw.value = angle / 90 - 1',
  '        sleep(MOVE_SECONDS / STEPS)',
  '    sleep(HOLD_SECONDS)',
]);

const BUTTON_GRIPPER_CODE=code([
  'from gpiozero import Servo, Button',
  'from time import sleep',
  '',
  'OPEN_ANGLE = 120',
  'CLOSE_ANGLE = 30',
  'ANGLE_STEP = 2',
  'angle = 75',
  'claw = Servo(18, initial_value=angle / 90 - 1)',
  'open_button = Button(17, pull_up=True)',
  'close_button = Button(27, pull_up=True)',
  'print("按住开按钮增大角度，按住合按钮减小角度；松开或同时按下时保持")',
  '',
  'while True:',
  '    if open_button.is_pressed and not close_button.is_pressed:',
  '        angle = min(OPEN_ANGLE, angle + ANGLE_STEP)',
  '    elif close_button.is_pressed and not open_button.is_pressed:',
  '        angle = max(CLOSE_ANGLE, angle - ANGLE_STEP)',
  '    claw.value = angle / 90 - 1',
  '    sleep(0.02)',
]);

const GATE_CODE=code([
  'from gpiozero import Servo, DistanceSensor',
  'from time import sleep',
  '',
  '# 独立5V给舵机供电；HC-SR04的ECHO必须经过330Ω/470Ω分压',
  'gate = Servo(18, initial_value=-1)',
  'sonar = DistanceSensor(echo=24, trigger=25, max_distance=2)',
  'OPEN_DISTANCE = 0.30',
  'CLEAR_DISTANCE = 0.45',
  'OPEN_ANGLE = 90',
  'CLOSE_ANGLE = 0',
  'angle = CLOSE_ANGLE',
  'target = CLOSE_ANGLE',
  'print("距离小于30cm抬杆，大于45cm落杆；中间区间保持目标")',
  '',
  'while True:',
  '    distance = sonar.distance',
  '    if distance < OPEN_DISTANCE:',
  '        target = OPEN_ANGLE',
  '    elif distance > CLEAR_DISTANCE:',
  '        target = CLOSE_ANGLE',
  '    if angle < target:',
  '        angle = min(target, angle + 3)',
  '    elif angle > target:',
  '        angle = max(target, angle - 3)',
  '    gate.value = angle / 90 - 1',
  '    sleep(0.03)',
]);

const PAN_TILT_CODE=code([
  'from gpiozero import Servo',
  'from time import sleep',
  '',
  '# 两个舵机共享独立5V电源和公共地，各用一根GPIO信号线',
  'pan = Servo(18, initial_value=0)',
  'tilt = Servo(19, initial_value=0)',
  'pan_angle = 90',
  'tilt_angle = 90',
  'positions = [[45, 65], [135, 115], [90, 90]]',
  'print("双轴云台：水平与俯仰同步插值；没有摄像头图像或目标识别")',
  '',
  'while True:',
  '    for target in positions:',
  '        pan_start = pan_angle',
  '        tilt_start = tilt_angle',
  '        for step in range(1, 21):',
  '            pan_angle = pan_start + (target[0] - pan_start) * step / 20',
  '            tilt_angle = tilt_start + (target[1] - tilt_start) * step / 20',
  '            pan.value = pan_angle / 90 - 1',
  '            tilt.value = tilt_angle / 90 - 1',
  '            sleep(0.05)',
  '        sleep(0.5)',
]);

const NIGHT_CODE=code([
  'from gpiozero import LED',
  'import RPi.GPIO as GPIO',
  'from time import sleep',
  '',
  '# 3.3V → 光敏电阻 → 分压点(GPIO27) → 10kΩ → GND',
  '# 仅判断数字高低电平，不是ADC数值，也不是照度Lux',
  'GPIO.setmode(GPIO.BCM)',
  'GPIO.setup(27, GPIO.IN, pull_up_down=GPIO.PUD_OFF)',
  'lamp = LED(17)',
  'print("调节光敏电阻的光照：暗时分压低，夜灯亮")',
  '',
  'while True:',
  '    if GPIO.input(27) == GPIO.LOW:',
  '        lamp.on()',
  '    else:',
  '        lamp.off()',
  '    sleep(0.05)',
]);

const DOOR_CODE=code([
  'from gpiozero import Button, LED, Buzzer',
  'from time import sleep',
  '',
  '# 保持开关闭合表示门关好：GPIO27被接到GND',
  'door = Button(27, pull_up=True)',
  'warning = LED(17)',
  'buzzer = Buzzer(22)',
  'print("拨动门磁示意开关：断开=门打开；蜂鸣器以图形表示")',
  '',
  'while True:',
  '    if not door.is_pressed:',
  '        warning.on()',
  '        buzzer.on()',
  '    else:',
  '        warning.off()',
  '        buzzer.off()',
  '    sleep(0.05)',
]);

const RGB_CODE=code([
  'from gpiozero import PWMLED',
  'from time import sleep',
  '',
  '# 共阴RGB：每种颜色各自串330Ω，公共K接GND',
  'red = PWMLED(17)',
  'green = PWMLED(27)',
  'blue = PWMLED(22)',
  'RED_LEVEL = 0.8',
  'GREEN_LEVEL = 0.25',
  'BLUE_LEVEL = 0.05',
  'print("修改三个0到1的亮度参数并重新运行，观察教学混色")',
  '',
  'while True:',
  '    red.value = RED_LEVEL',
  '    green.value = GREEN_LEVEL',
  '    blue.value = BLUE_LEVEL',
  '    sleep(0.1)',
]);

export const PRACTICAL_LESSONS=[
  {
    id:'gripper', title:'机械夹爪：舵机开合', subtitle:'把舵机角度变成夹爪的张开与闭合',
    scene:{kind:'mechanism',inputs:[]},
    level:'综合', minutes:18, concept:'舵机控制 · 独立供电 · 机械映射',
    goals:['看懂舵机三线与独立5V电源的连接。','把Servo.value与角度、开口大小对应起来。','修改开合角度和动作时长，观察夹爪与物块接触示意。'],
    steps:['SIG接GPIO18／物理12；舵机VCC接独立5V正端，GND接负端并与Pi物理6共地。','打开机械场景运行，观察Python逐步改变舵机角度，夹爪随之开合。','在参数区修改开角、合角与移动时间并试动；查看生成代码，再写入编辑器继续改。','改变物块宽度或移走物块；最后断开舵机信号线，确认有代码也不会产生新的驱动。'],
    explanation:'Servo.value为−1到1；本教学模型用value=angle/90−1映射到0～180°。夹爪开口由开、合两个校准角度之间的比例得到。缓慢开合来自Python循环的角度插值，物块接触只是几何关系，不表示已经验证夹紧力或抓取成功。',
    realWorld:'实际夹爪需要按结构校准行程，避免机械顶死；舵机独立供电并与Pi共地。这里不模拟堵转电流、夹持力、摩擦或滑落，也不验证舵机额定负载。Servo的归一化值不保证对应实物的通用角度。',
    code:GRIPPER_CODE, project:servoProject(),
  },
  {
    id:'gripper_buttons', title:'双按钮夹爪：按住开合', subtitle:'把两个数字输入变成可保持位置的机械操作',
    scene:{kind:'mechanism',inputs:[{id:'open_button',label:'张开按钮'},{id:'close_button',label:'闭合按钮'}]},
    level:'综合', minutes:20, concept:'按钮输入 · 位置累加 · 行程限制',
    goals:['把两个上拉输入分别作为开、合命令。','观察松开按钮后角度保持，而非自动回零。','比较互斥输入与同时按下时的处理。'],
    steps:['开按钮接GPIO17／物理11与GND，合按钮接GPIO27／物理13与GND；舵机仍使用GPIO18。','运行后在电路台按住open_button，观察夹爪逐渐张开；松开后保持。','按住close_button观察闭合，修改ANGLE_STEP或sleep时间比较操作速度。','移除任一按钮输入导线再试按；按钮图形变化不应凭空传到程序。'],
    explanation:'程序每20ms读取两个按钮。只有一个按钮按下时，angle才增减；都松开或同时按下时保持当前值。min/max把角度限制在30～120°。输入是按钮的真实接地回路，舵机输出仍需要独立供电和公共地。',
    realWorld:'实物机械按钮存在抖动，舵机保持位置也会耗电。生产夹爪还需要合适的限位、供电能力和机械保护；本课不实现夹力闭环或自动识物。',
    code:BUTTON_GRIPPER_CODE, project:buttonGripperProject(),
  },
  {
    id:'servo_gate', title:'感应道闸：测距抬杆', subtitle:'接近时开启，离开后关闭，避免在阈值附近反复切换',
    scene:{kind:'mechanism',inputs:[{id:'sonar1',label:'前方距离'}]},
    level:'综合', minutes:22, concept:'超声波反馈 · 舵机控制 · 双阈值',
    goals:['组合测距输入与舵机输出。','理解30cm开启、45cm关闭的两个阈值。','比较正确分压、断线与有效反馈之间的关系。'],
    steps:['舵机接独立5V；HC-SR04接Pi5V，TRIG用GPIO25，ECHO经330Ω/470Ω分压接GPIO24。','运行后调节sonar1的模拟距离：20cm抬杆，60cm落杆。','先用20cm抬杆，再改为35cm；目标保持开启，体现双阈值区间。','修改OPEN_DISTANCE与CLEAR_DISTANCE并重新运行，或断开ECHO分压线查看错误。'],
    explanation:'DistanceSensor.distance使用米。距离低于0.30m时目标设为90°，高于0.45m时目标设为0°，中间区间沿用上一目标；舵机每次改变3°。模拟距离是可编辑教学输入，不代表真实物体识别或测距精度。',
    realWorld:'这只是感应开合教学，不是可直接用于车辆或人员通行的门禁控制器。真实自动门还需防夹、限位和故障处理等专用设计；本场景不模拟这些能力。HC-SR04的5V ECHO必须做合适的电平转换。',
    code:GATE_CODE, project:gateProject(),
  },
  {
    id:'pan_tilt', title:'双轴云台：协调两个舵机', subtitle:'分别控制水平和俯仰，把两个角度组成一组目标',
    scene:{kind:'mechanism',inputs:[]},
    level:'综合', minutes:20, concept:'多路输出 · 同步插值 · 公共电源',
    goals:['看懂一个电源供两只舵机、两路独立GPIO信号的连接。','分别改变水平和俯仰目标角度。','观察其中一路断线时，另一轴仍由自己的电路控制。'],
    steps:['servo1信号接GPIO18／物理12，servo2信号接GPIO19／物理35；两只舵机都接独立5V并共地。','运行程序，观察云台按positions列表改变两轴角度。','修改列表中的[水平角度,俯仰角度]，或在机械场景中设置两轴目标后试动。','断开servo2信号线，检查俯仰失去驱动时水平轴是否仍正常。'],
    explanation:'每个目标都保存为两个角度；同一个循环把两轴从各自起点插值到目标，因此它们可以同时变化。画面显示的是两个舵机的角度关系，没有摄像头图像、视觉跟踪或物体识别。',
    realWorld:'实物云台安装方向与中心位置需要分别校准。双舵机启动和负载电流不能按GPIO供电能力估计；应按具体舵机选独立电源，并注意公共地、线缆与机械行程。',
    code:PAN_TILT_CODE, project:panTiltProject(),
  },
  {
    id:'night_light', title:'智能夜灯：光暗自动开关', subtitle:'用光敏电阻分压学习数字输入的边界',
    scene:{kind:'night',inputId:'light_sensor',outputId:'lamp',inputs:[{id:'light_sensor',label:'环境光照'}]},
    level:'进阶', minutes:15, concept:'光敏分压 · 数字阈值 · 自动照明',
    goals:['搭出3.3V光敏电阻与10kΩ的分压电路。','观察光暗如何改变GPIO的数字读数。','理解数字判断与连续照度测量的区别。'],
    steps:['光敏电阻靠3.3V一侧，10kΩ电阻靠GND一侧，分压中点接GPIO27／物理13。','运行后把应用场景的环境光照调到0%，观察LED亮；调到100%，观察LED灭。元件light参数对应0与1。','点击GPIO27查看电压和输入模式，比较中间光照与两端情况。','调整10kΩ电阻可改变分压，但若需要连续亮度读数，应另接ADC；本课没有ADC接口。'],
    explanation:'光敏电阻暗时阻值增大，分压中点电压降低；亮时阻值减小，电压升高。程序只判断GPIO的高/低电平，不能得到Lux或准确的环境亮度。模型给出确定的数字阈值，真实门限附近可能抖动，需要进一步处理。',
    realWorld:'Pi GPIO没有通用模拟输入；连续采样应使用合适的外接ADC或数字光照传感器。分压必须限制在GPIO可接受的3.3V范围，不能把5V分压设计直接照搬。',
    code:NIGHT_CODE, project:nightProject,
  },
  {
    id:'door_alarm', title:'门磁报警：开门亮灯提示', subtitle:'用保持开关模拟门磁，组合输入、灯光和蜂鸣器',
    scene:{kind:'alarm',inputId:'door_switch',outputId:'alarm_led',buzzerId:'alarm_buzzer',inputs:[{id:'door_switch',label:'门已关闭'}]},
    level:'进阶', minutes:15, concept:'上拉输入 · 状态语义 · 多路输出',
    goals:['把开关闭合与门关闭建立清楚的对应。','通过一个输入同时控制LED和蜂鸣器。','理解断线也可能与门打开产生相同的输入状态。'],
    steps:['door_switch一端接GPIO27／物理13，另一端接GND；LED由GPIO17控制，蜂鸣器由GPIO22控制。','运行后点击保持开关使其断开，观察红灯与蜂鸣器状态同时开启。','让开关闭合，观察提示解除；本应用的蜂鸣器只显示图形，不播放声音。','断开门磁输入线再观察；上拉输入会把它看成开路，本电路无法区分门开与断线。'],
    explanation:'Button(27,pull_up=True)把接地闭合读为is_pressed=True。本课约定这表示门已关好，因此报警条件是not door.is_pressed。这个语义由程序定义，不能把“高电平”直接等同于“门已关闭”。',
    realWorld:'实际门磁接点类型和安装方式需要核对；本课不能区分开门与线缆被断开，也没有布防、延时、联网或报警系统可靠性保证。蜂鸣器实际电流较大时须增加合适驱动。',
    code:DOOR_CODE, project:doorProject,
  },
  {
    id:'rgb_mixer', title:'RGB 情景灯：三路亮度混色', subtitle:'用三路PWM设计自己的指示灯颜色',
    scene:{kind:'rgb',outputId:'rgb1',inputs:[]},
    level:'进阶', minutes:15, concept:'共阴RGB · 独立限流 · PWM混色',
    goals:['识别R、G、B三个阳极与公共阴极K。','分别调节三个0～1亮度参数。','观察单路断线只影响对应颜色。'],
    steps:['R、G、B分别经独立330Ω电阻接GPIO17、GPIO27、GPIO22；公共K接GND。','运行后修改RED_LEVEL、GREEN_LEVEL、BLUE_LEVEL并重新运行。','试试[1,0,0]、[0,1,0]、[0,0,1]与[0.5,0.5,0]；对照各路电流和教学颜色。','移除蓝色输入线，观察其他两路仍可工作；不要把三个限流电阻合并成一只公共电阻。'],
    explanation:'三个PWMLED对象分别控制RGB内部的三个发光结。每路都需要独立限流，共阴极提供回流路径。界面颜色是用于学习的混色近似，实际亮度还取决于各色压降、效率、器件配光与感知。',
    realWorld:'本课是四脚共阴RGB LED，不是WS2812/NeoPixel。实物共阳类型的接法和控制方向不同，应按型号确认；高功率灯带需要独立驱动与合适电源。',
    code:RGB_CODE, project:rgbProject,
  },
];
