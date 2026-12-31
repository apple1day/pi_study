/**
 * Searchable presets for the component picker.
 *
 * `id` identifies a catalogue card; `type` identifies a Circuit component.
 * Create an instance with a fresh id and a copy of defaults + card.props.
 * Multiple cards may deliberately share one simulated component type.
 */

import { WIRING_COMPONENTS } from './extra-components.js?v=1.16.0';
import { DESIGN_COMPONENTS } from './design-components.js?v=1.16.0';
import { CAMERA_COMPONENTS } from './camera-design.js?v=1.16.0';

export const PART_CATEGORIES = Object.freeze([
  { id: 'basic', label: '基础元件' },
  { id: 'lighting', label: 'LED 与灯光' },
  { id: 'sensors', label: '传感与输入' },
  { id: 'displays', label: '显示模块' },
  { id: 'actuators', label: '执行器' },
  { id: 'cameras', label: '摄像头与接口' },
]);

const part = (id, type, name, category, description, keywords, props = {}, capability = 'simulation') => ({
  id, type, name, category, description, keywords, props, capability,
});

const wiringCards = [
  ['sh1107_oled', 'displays', ['OLED', 'SH1107', 'I2C', 'I²C', '屏幕', '显示器', 'SDA', 'SCL']],
  ['lcd1602_parallel', 'displays', ['LCD', '1602', '16x2', '字符屏', '并口', 'RS', 'RW', 'HD44780']],
  ['lcd1602_i2c', 'displays', ['LCD', '1602', '16x2', '字符屏', 'I2C', 'I²C', '转接板']],
  ['lcd2004_parallel', 'displays', ['LCD', '2004', '20x4', '字符屏', '并口', 'RS', 'RW', 'HD44780']],
  ['lcd2004_i2c', 'displays', ['LCD', '2004', '20x4', '字符屏', 'I2C', 'I²C', '转接板']],
  ['ili9341_tft', 'displays', ['ILI9341', 'TFT', 'SPI', '彩屏', 'MOSI', 'MISO', 'SCK', '片选']],
  ['max7219_matrix', 'displays', ['MAX7219', 'LED', 'matrix', '8x8', '点阵', 'DIN', 'CLK']],
  ['ws2812_pixel', 'lighting', ['WS2812', 'WS2812B', 'NeoPixel', 'RGB', '可寻址', '单灯', 'DIN', 'DOUT']],
  ['ws2812_ring', 'lighting', ['WS2812', 'WS2812B', 'NeoPixel', 'RGB', '可寻址', '灯环', '16', 'ring']],
  ['ws2812_strip', 'lighting', ['WS2812', 'WS2812B', 'NeoPixel', 'RGB', '可寻址', '灯条', '8', 'strip']],
].map(([type, category, keywords]) => {
  const meta = WIRING_COMPONENTS[type];
  return part(type, type, meta.label, category, meta.description, keywords, {}, 'wiring');
});

const designSensorCards = [
  ['pir_sensor', ['PIR', '人体', '感应', '移动', 'motion', '5V', '3.3V', 'DigitalInputDevice', 'OUT']],
  ['ir_sensor', ['IR', '红外', '障碍', '循迹', '避障', 'line', 'obstacle', 'DigitalInputDevice', 'OUT']],
  ['hall_sensor', ['Hall', '霍尔', '磁场', '磁感应', 'magnetic', 'DigitalInputDevice', 'OUT']],
  ['dht22', ['DHT22', 'AM2302', '温度', '湿度', '单总线', 'DATA', '接线']],
  ['ds18b20', ['DS18B20', '温度', '1-Wire', '单总线', 'DQ', 'DATA', '接线']],
  ['bh1750', ['BH1750', '光照', '照度', 'lux', 'I2C', 'I²C', 'SDA', 'SCL', '接线']],
  ['vl53l0x', ['VL53L0X', 'ToF', '测距', '距离', 'I2C', 'I²C', 'SDA', 'SCL', '接线']],
].map(([type, keywords]) => {
  const meta = DESIGN_COMPONENTS[type];
  return part(type, type, meta.label, 'sensors', meta.description, keywords, { ...meta.defaults }, meta.capability === 'wiring' ? 'wiring' : 'simulation');
});

const cameraCards = [
  ['csi_camera', ['CSI', 'camera', '摄像头', '相机', '排线', '15针', '22针', 'CAM', 'MIPI', '接口设计']],
  ['usb_camera', ['USB', 'camera', 'webcam', '摄像头', '相机', 'USB-A', '接口设计']],
].map(([type, keywords]) => {
  const meta = CAMERA_COMPONENTS[type];
  return part(type, type, meta.label, 'cameras', meta.description, keywords, { ...meta.defaults }, 'interface');
});

export const PART_CATALOG = Object.freeze([
  part('led_red', 'led', '红色 LED', 'lighting',
    'A 为阳极、K 为阴极；串联限流电阻后观察数字开关与 PWM 亮度。预设压降 1.9V 是教学参数。',
    ['LED', 'red', '红灯', '发光二极管', '阳极', '阴极', 'PWM'], { color: '#ff5968', vf: 1.9 }),
  part('led_yellow', 'led', '黄色 LED', 'lighting',
    '用于指示灯或交通灯练习。与红色 LED 使用同一模型，颜色和教学压降预设不同。',
    ['LED', 'yellow', '黄灯', '发光二极管', '交通灯'], { color: '#ffc857', vf: 2.0 }),
  part('led_green', 'led', '绿色 LED', 'lighting',
    '可通过独立 GPIO 控制或组成交通灯；保留串联限流电阻。教学压降为 2.1V。',
    ['LED', 'green', '绿灯', '发光二极管', '交通灯'], { color: '#63df9a', vf: 2.1 }),
  part('led_blue', 'led', '蓝色 LED', 'lighting',
    '用于比较不同教学正向压降下的电流与亮度。预设 2.8V，不代表所有真实蓝色 LED。',
    ['LED', 'blue', '蓝灯', '发光二极管', 'PWM'], { color: '#69b9ff', vf: 2.8 }),
  part('led_white', 'led', '白色 LED', 'lighting',
    '白色指示灯预设，支持 GPIO 开关与平均 PWM 亮度；教学压降 2.8V。',
    ['LED', 'white', '白灯', '发光二极管', 'PWM'], { color: '#f2f5ff', vf: 2.8 }),
  part('rgb_common_cathode', 'rgb_led', 'RGB LED（共阴极）', 'lighting',
    'R、G、B 是三个阳极，K 是公共阴极。三色必须各串联一只限流电阻，可用三个 GPIO 分别控制。',
    ['RGB', 'LED', '三色', '共阴', '混色', 'PWM'], { vfR: 1.9, vfG: 2.1, vfB: 2.8 }),

  ...[
    ['100', '100Ω', 100],
    ['220', '220Ω', 220],
    ['330', '330Ω', 330],
    ['1k', '1kΩ', 1000],
    ['4k7', '4.7kΩ', 4700],
    ['10k', '10kΩ', 10000],
    ['47k', '47kΩ', 47000],
  ].map(([suffix, label, ohms]) => part(`resistor_${suffix}`, 'resistor', `${label} 电阻`, 'basic',
    `无极性的电阻预设，初始阻值为 ${label}。接入实际串联或分压路径后参与教学直流计算；可在属性中改值。`,
    ['电阻', 'resistor', label, String(ohms), suffix, '限流', '分压'], { ohms })),
  part('diode_silicon', 'diode', '硅二极管（教学模型）', 'basic',
    'A 阳极、K 阴极，学习正向导通与反向截止。使用固定约 0.7V 压降，不模拟反向击穿或高频特性。',
    ['二极管', 'diode', '硅', '整流', '阳极', '阴极'], {}),
  part('npn_switch', 'npn', 'NPN 三极管', 'basic',
    'E 接地、B 经基极电阻接 GPIO、C 接负载。支持低侧数字开关，E/B/C 的图上顺序不是实物通用脚序。',
    ['NPN', '三极管', '晶体管', 'transistor', 'E', 'B', 'C', '基极', '低侧开关'], {}),

  part('button_6mm', 'button', '6mm 轻触按钮', 'sensors',
    '教学图简化成 A、B 两个逻辑端，按住接通、松开断开。6mm 表示目录外形类别；实际按钮脚位按器件核对。',
    ['按钮', 'button', '6mm', '轻触', '按键', '输入', '上拉'], { pressed: false }),
  part('ov5640_cam','cam_module','Sense 摄像头扩展板','sensors',
    '原装扩展座供电，SCCB 配置，DVP 含图像数据、时钟和同步。配套摄像头型号以到货为准。',
    ['摄像头','OV2640','OV3660','OV5640','camera','拍照','录像','眼镜','ESP32-S3','DVP','SCCB'],{}),
  part('tf_card_32g','sd_card','Sense TF 卡槽','sensors',
    '扩展板上的 3V3 microSD 卡槽，SPI 的 SCK/MISO/MOSI/CS 对应 GPIO7/8/9/21。',
    ['TF卡','SD卡','MicroSD','存储','保存','SPI','FAT32'],{freeMb:32768}),
  part('usb_drive_32g','usb_drive','USB-A U 盘','sensors',
    '受保护的 5V VBUS，D− 接 GPIO19、D+ 接 GPIO20。请在属性中设置 Host、枚举、MSC 和 FAT 状态。',
    ['U盘','USB','Type-C','存储','保存','Host','MSC','D+','D-'],{freeMb:32768}),
  part('usb_power_5v','usb_power','USB 升压与保护','basic',
    '由受保护的 1S 电池升压，串接限流及防反灌开关。只给 USB-A VBUS 供电。',
    ['USB','升压','VBUS','5V','限流','供电'],{}),
  part('lipo_400mah','lipo_battery','受保护 1S 锂电池','basic',
    '额定 3.7V，正负接 BAT±，禁止直供摄像头或 U 盘。按峰值电流核对电池规格。',
    ['锂电池','3.7V','lipo','电池','充电','眼镜','供电'],{level:100}),
  part('slide_switch', 'switch', '拨动开关（两端）', 'sensors',
    'A、B 两端保持闭合或断开，可用来学习持续输入；当前不是三端单刀双掷模型。',
    ['开关', 'switch', 'slide', '拨动', '保持', '输入'], { closed: false }),
  part('door_contact', 'switch', '门磁开关（教学预设）', 'sensors',
    '用保持型开关表示门磁的接通与断开。搭配 GPIO 上拉、LED 或蜂鸣器学习开门报警；不模拟磁场距离。',
    ['门磁', '门禁', '磁簧', 'reed', 'door', '报警', '保持开关'], { closed: true }),
  part('potentiometer_10k', 'potentiometer', '10kΩ 电位器', 'sensors',
    'A、B 为电阻两端，W 为滑动端。调节位置改变两段电阻与分压；Pi GPIO 只作数字判断，不具备 ADC 读数。',
    ['电位器', 'potentiometer', '10k', '10000', '旋钮', '分压', '模拟'], { ohms: 10000, position: 0.5 }),
  part('ldr_light', 'ldr', '光敏电阻', 'sensors',
    '改变教学光照参数，观察 A、B 间的电阻变化。无极性，需搭配电阻形成分压；不是实际照度测量。',
    ['LDR', '光敏', '光照', '电阻', 'photoresistor', '分压'], { light: 0.5 }),
  part('bme280_i2c', 'bme280', 'BME280（I²C 识别）', 'sensors',
    '支持接线、0x76 地址探测及芯片 ID 读取；未实现真实温湿度测量、初始化和补偿流程。',
    ['BME280', 'I2C', 'I²C', '传感器', '温度', '湿度', '气压', '0x76', '芯片ID'], { address: 0x76 }, 'identification'),

  part('ssd1306_oled', 'oled', 'SSD1306 OLED（地址识别）', 'displays',
    '接入 3.3V、GND、SDA、SCL 后可探测默认地址 0x3C；当前没有屏幕绘图、字体或帧缓冲驱动。',
    ['SSD1306', 'OLED', 'I2C', 'I²C', '屏幕', '显示器', '0x3C'], { address: 0x3c }, 'identification'),
  part('active_buzzer', 'buzzer', '有源蜂鸣器模块', 'actuators',
    'P 正端、N 负端，学习 GPIO 开关与节奏。界面显示响/静音状态，不播放音频或验证真实驱动电流。',
    ['蜂鸣器', 'buzzer', '有源', '声音', '报警'], {}),
  part('servo_standard', 'servo', '舵机', 'actuators',
    'VCC、GND、SIG 三端，按程序目标值显示教学角度；真实负载、电流、供电容量和机械限位未模拟。',
    ['舵机', 'servo', '角度', 'PWM', '电机', '执行器'], {}),
  part('servo_gripper', 'servo', '机械夹爪舵机', 'actuators',
    '采用普通舵机电路模型。夹爪课程把真实舵机输出映射为开合几何；拖入空白实验只添加舵机，不自动创建机构或模拟夹紧力。',
    ['机械夹爪', '夹子', '机械手', 'gripper', 'servo', '开合', '抓取'], {}),

  part('power_5v', 'supply_5v', '独立 5V 舵机电源', 'basic',
    'P 为 +5V、N 为 GND，给舵机 VCC 独立供电并与 Pi 共地。外接正极不连接 Pi 电源针；不计算电流容量与电压跌落。',
    ['电源', 'power', 'supply', '5V', '独立供电', '舵机', '夹爪', '共地'], {voltage:5}),

  part('battery_6v', 'battery', '6V 电机电池组', 'basic',
    'P 为正极、N 为负极；给 TB6612 的 VM 独立供电，与树莓派共地。当前模型固定为 6V 教学组合。',
    ['电池', 'battery', '6V', '独立供电', '小车', '电源'], {voltage:6}),
  part('tb6612_driver', 'tb6612', 'TB6612 双电机驱动', 'actuators',
    'VCC 接 3.3V、VM 接独立 6V、GND 共地；STBY 高电平后，方向输入与 PWM 控制两路电机。',
    ['TB6612', 'TB6612FNG', 'H桥', '电机驱动', '小车', 'STBY', 'PWMA', 'PWMB']),
  part('dc_motor', 'dc_motor', '直流减速电机', 'actuators',
    'M1、M2 接驱动器的一对输出。正反转取决于极性；在小车课中，左右轮速共同决定行驶轨迹。',
    ['直流', 'DC', 'motor', '电机', '减速', '差速', '车轮']),
  part('hc_sr04', 'hc_sr04', 'HC-SR04 超声波', 'sensors',
    'VCC 接 5V；TRIG 发送触发，ECHO 经 330Ω/470Ω 分压到 GPIO。小车课从场景读取距离。',
    ['HC-SR04', 'ultrasonic', '超声波', '测距', '避障', 'TRIG', 'ECHO'], {distanceCm:100}),

  part('wheel_encoder','wheel_encoder','A/B 双相轮编码器','sensors',
    '3.3V 兼容轮轴计数模型。编码器导航实验中生成反馈；自由实验可学习 A/B 相与公共地接线。',
    ['编码器','encoder','A/B','反馈','轮速','里程计']),
  part('imu_gyro','imu_gyro','I²C 陀螺仪（教学）','sensors',
    '导航实验提供 Z 轴角速度与可调零偏，辅助相对航向估计；不提供真实坐标或绝对航向。',
    ['IMU','陀螺仪','I2C','SDA','SCL','角速度','定位']),
  ...designSensorCards,
  ...cameraCards,
  ...wiringCards,
]);
