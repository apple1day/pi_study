/**
 * Components for the custom hardware workbench.
 *
 * The three digital sensors are generic 3.3V logic teaching modules. PIR uses
 * a 5V supply; IR and Hall use a 3.3V supply. Supply is not output voltage. Their
 * trigger switches supply a digital output; no analogue sensing, warm-up,
 * debounce, optical range or magnetic field is simulated. Terminal positions
 * and supply choices are conventions, not universal physical module pinouts.
 * Protocol-only entries have no bus decoder, register data or measurements.
 */

const terminal = (id, label, x, y) => ({ id, label, x, y });
const power = (voltage = 3.3) => ({ positive: 'VCC', ground: 'GND', voltage });
const digitalTerminals = voltage => [
  terminal('VCC', voltage === 5 ? '5V' : '3V3', 0, 30),
  terminal('GND', 'GND', 0, 100),
  terminal('OUT', 'OUT', 170, 65),
];
const dataTerminals = () => [
  terminal('VCC', '3V3', 0, 30),
  terminal('GND', 'GND', 0, 100),
  terminal('DATA', 'DATA', 170, 65),
];
const i2cTerminals = () => [
  terminal('VCC', '3V3', 0, 30),
  terminal('GND', 'GND', 0, 100),
  terminal('SDA', 'SDA', 170, 30),
  terminal('SCL', 'SCL', 170, 100),
];

const digital = (label, color, triggerLabel, activeLow, description, supply = 3.3) => ({
  label, description, color, width: 170, height: 130,
  terminals: digitalTerminals(supply), defaults: { triggered: false, activeLow },
  capability: 'digital-input', power: power(supply), outputVoltage: 3.3,
  interaction: { kind: 'toggle', property: 'triggered', label: triggerLabel },
  triggerLabel,
});
const protocol = (label, color, protocolName, terminals, description) => ({
  label, description, color, width: 170, height: 130, terminals, defaults: {},
  capability: 'wiring', power: power(), protocol: protocolName,
  wiringNote: '仅接线与供电设计；未实现驱动、协议响应或传感器读数。',
});

export const DESIGN_COMPONENTS = Object.freeze({
  pir_sensor: digital(
    'PIR 人体感应（5V / 3.3V 输出）', '#d7b9ee', '模拟有人移动', false,
    '切换“有人移动”产生数字 OUT；默认触发为高电平。此模型 VCC 接 5V、GND 共地，OUT 为 3.3V 并接输入 GPIO；不模拟红外辐射、预热或保持延迟。实际 PIR 模块供电、电平与脚序按型号核对。',
    5,
  ),
  ir_sensor: digital(
    '红外障碍 / 循迹（数字教学模块）', '#9bbedc', '模拟检测到目标', true,
    '切换“检测到目标”产生数字 OUT；默认触发为低电平，可用于数字障碍或循迹输入练习。VCC 使用 3.3V 教学供电，不模拟距离、反射率或阈值比较器；实际模块电源、电平与检测极性需另查。',
  ),
  hall_sensor: digital(
    '霍尔感应（数字教学模块）', '#80c3ae', '模拟检测到磁场', true,
    '切换“检测到磁场”产生数字 OUT；默认触发为低电平。采用 3.3V 数字模块约定，不模拟磁场强度、极性、锁存或开漏级；实际霍尔芯片及模块的供电、输出形式与脚序按型号核对。',
  ),
  dht22: protocol(
    'DHT22 温湿度（接线示意）', '#95c8e4', 'dht', dataTerminals(),
    '认识 VCC/GND/DATA 功能端子；此处采用 3.3V 模块接线约定，DATA 上拉需按实物资料设计。未实现 DHT 单总线时序或温湿度读数，不能通过 DigitalInputDevice 获取温湿度。',
  ),
  ds18b20: protocol(
    'DS18B20 温度（接线示意）', '#b4c2ce', 'one-wire', dataTerminals(),
    '认识 VCC/GND/DATA（DQ）功能端子；仅展示 3.3V 外供电接线，不模拟寄生供电。DATA 上拉按实物资料设计；未实现 1-Wire 驱动、设备发现或温度读数。',
  ),
  bh1750: protocol(
    'BH1750 光照（I²C 接线示意）', '#dfcd84', 'i2c', i2cTerminals(),
    '认识兼容 3.3V 的光照模块供电与 SDA/SCL。仅供接线设计，未实现 I²C 地址应答、转换命令或 lux 读数；实际地址选择脚和模块供电范围需按资料核对。',
  ),
  vl53l0x: protocol(
    'VL53L0X 测距（I²C 接线示意）', '#b7a4d9', 'i2c', i2cTerminals(),
    '认识带电源适配、兼容 3.3V 的 ToF 模块供电与 SDA/SCL；不表示裸芯片可直接按此供电。未实现 I²C 应答、测距驱动、XSHUT 或中断；不能返回距离数据。',
  ),
});

export const DIGITAL_SENSOR_TYPES = Object.freeze(['pir_sensor', 'ir_sensor', 'hall_sensor']);
export const PROTOCOL_SENSOR_TYPES = Object.freeze(['dht22', 'ds18b20', 'bh1750', 'vl53l0x']);
