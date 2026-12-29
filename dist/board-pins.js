/**
 * Per-board pin tables for the teaching simulator.
 * PINS is a live binding: activateBoardPins(boardId) replaces it and rebuilds
 * the number -> pin index. Code always uses the board-native pin number
 * (BCM for Pi, digital pin for Arduino, GPIO for ESP32 / Pico, Arduino-core
 * numbers for STM32); wires use `pi:<physical>` endpoints on every board.
 */
const pin = (physical, num, label, kind, functions = [], extra = {}) => ({
  physical, num, label, kind, functions, ...extra,
});

const PI_PINS = [
  pin(1, null, '3.3V', 'power3'), pin(2, null, '5V', 'power5'),
  pin(3, 2, 'GPIO2', 'gpio', ['I²C1 SDA']), pin(4, null, '5V', 'power5'),
  pin(5, 3, 'GPIO3', 'gpio', ['I²C1 SCL']), pin(6, null, 'GND', 'gnd'),
  pin(7, 4, 'GPIO4', 'gpio', ['GPCLK0']), pin(8, 14, 'GPIO14', 'gpio', ['UART TXD']),
  pin(9, null, 'GND', 'gnd'), pin(10, 15, 'GPIO15', 'gpio', ['UART RXD']),
  pin(11, 17, 'GPIO17', 'gpio'), pin(12, 18, 'GPIO18', 'gpio', ['PWM0', 'PCM CLK']),
  pin(13, 27, 'GPIO27', 'gpio'), pin(14, null, 'GND', 'gnd'),
  pin(15, 22, 'GPIO22', 'gpio'), pin(16, 23, 'GPIO23', 'gpio'),
  pin(17, null, '3.3V', 'power3'), pin(18, 24, 'GPIO24', 'gpio'),
  pin(19, 10, 'GPIO10', 'gpio', ['SPI0 MOSI']), pin(20, null, 'GND', 'gnd'),
  pin(21, 9, 'GPIO9', 'gpio', ['SPI0 MISO']), pin(22, 25, 'GPIO25', 'gpio'),
  pin(23, 11, 'GPIO11', 'gpio', ['SPI0 SCLK']), pin(24, 8, 'GPIO8', 'gpio', ['SPI0 CE0']),
  pin(25, null, 'GND', 'gnd'), pin(26, 7, 'GPIO7', 'gpio', ['SPI0 CE1']),
  pin(27, 0, 'GPIO0', 'gpio', ['ID_SD · HAT EEPROM']), pin(28, 1, 'GPIO1', 'gpio', ['ID_SC · HAT EEPROM']),
  pin(29, 5, 'GPIO5', 'gpio'), pin(30, null, 'GND', 'gnd'),
  pin(31, 6, 'GPIO6', 'gpio'), pin(32, 12, 'GPIO12', 'gpio', ['PWM0']),
  pin(33, 13, 'GPIO13', 'gpio', ['PWM1']), pin(34, null, 'GND', 'gnd'),
  pin(35, 19, 'GPIO19', 'gpio', ['PWM1', 'PCM FS']), pin(36, 16, 'GPIO16', 'gpio'),
  pin(37, 26, 'GPIO26', 'gpio'), pin(38, 20, 'GPIO20', 'gpio', ['PCM DIN']),
  pin(39, null, 'GND', 'gnd'), pin(40, 21, 'GPIO21', 'gpio', ['PCM DOUT']),
];

// Arduino Uno R3. Left header = power + analog (physical 1–13), right = digital (14–29).
const UNO_PINS = [
  pin(1, null, 'IOREF', 'special'), pin(2, null, 'RESET', 'special'),
  pin(3, null, '3V3', 'power3'), pin(4, null, '5V', 'power5'),
  pin(5, null, 'GND', 'gnd'), pin(6, null, 'GND', 'gnd'), pin(7, null, 'VIN', 'special'),
  pin(8, 14, 'A0', 'adc', ['模拟输入 A0']), pin(9, 15, 'A1', 'adc', ['模拟输入 A1']),
  pin(10, 16, 'A2', 'adc', ['模拟输入 A2']), pin(11, 17, 'A3', 'adc', ['模拟输入 A3']),
  pin(12, 18, 'A4', 'adc', ['模拟输入 A4', 'I²C SDA 复用']), pin(13, 19, 'A5', 'adc', ['模拟输入 A5', 'I²C SCL 复用']),
  pin(14, null, 'AREF', 'special'),
  pin(15, null, 'GND', 'gnd'),
  pin(16, 13, 'D13', 'gpio', ['内置 LED · LED_BUILTIN']), pin(17, 12, 'D12', 'gpio'),
  pin(18, 11, 'D11', 'gpio', ['PWM', 'SPI MOSI']), pin(19, 10, 'D10', 'gpio', ['PWM', 'SPI SS']),
  pin(20, 9, 'D9', 'gpio', ['PWM']), pin(21, 8, 'D8', 'gpio'),
  pin(22, 7, 'D7', 'gpio'), pin(23, 6, 'D6', 'gpio', ['PWM']),
  pin(24, 5, 'D5', 'gpio', ['PWM']), pin(25, 4, 'D4', 'gpio'),
  pin(26, 3, 'D3', 'gpio', ['PWM']), pin(27, 2, 'D2', 'gpio'),
  pin(28, 1, 'D1', 'gpio', ['TX']), pin(29, 0, 'D0', 'gpio', ['RX']),
];

// ESP32 DevKit 30-pin. Left header 1–15, right header 16–30 (USB 朝下视角的教学布局).
const ESP32_PINS = [
  pin(1, null, '3V3', 'power3'), pin(2, null, 'EN', 'special', ['复位 / 使能']),
  pin(3, 36, 'VP', 'adc', ['GPIO36 · ADC1_CH0', '仅输入'], { inputOnly: true }),
  pin(4, 39, 'VN', 'adc', ['GPIO39 · ADC1_CH3', '仅输入'], { inputOnly: true }),
  pin(5, 34, 'GPIO34', 'adc', ['ADC1_CH6']), pin(6, 35, 'GPIO35', 'adc', ['ADC1_CH7']),
  pin(7, 32, 'GPIO32', 'gpio', ['ADC1_CH4']), pin(8, 33, 'GPIO33', 'gpio', ['ADC1_CH5']),
  pin(9, 25, 'GPIO25', 'gpio', ['DAC']), pin(10, 26, 'GPIO26', 'gpio', ['DAC']),
  pin(11, 27, 'GPIO27', 'gpio'), pin(12, 14, 'GPIO14', 'gpio', ['ADC2_CH6']),
  pin(13, 12, 'GPIO12', 'gpio', ['ADC2_CH5']), pin(14, null, 'GND', 'gnd'),
  pin(15, 13, 'GPIO13', 'gpio', ['ADC2_CH4']),
  pin(16, null, 'GND', 'gnd'), pin(17, null, 'VIN', 'special', ['5V 输入']),
  pin(18, 0, 'GPIO0', 'gpio', ['BOOT 按键']), pin(19, 2, 'GPIO2', 'gpio', ['内置 LED']),
  pin(20, 4, 'GPIO4', 'gpio', ['ADC2_CH0']), pin(21, 16, 'GPIO16', 'gpio'),
  pin(22, 17, 'GPIO17', 'gpio'), pin(23, 5, 'GPIO5', 'gpio'),
  pin(24, 18, 'GPIO18', 'gpio'), pin(25, 19, 'GPIO19', 'gpio'),
  pin(26, 21, 'GPIO21', 'gpio', ['I²C SDA']), pin(27, 3, 'GPIO3', 'gpio', ['RX0']),
  pin(28, 1, 'GPIO1', 'gpio', ['TX0']), pin(29, 22, 'GPIO22', 'gpio', ['I²C SCL']),
  pin(30, 23, 'GPIO23', 'gpio'),
];

// STM32F103C8T6 Blue Pill. Numbers follow the Arduino core (PA0=0 … PC15=34).
const STM32_PINS = [
  pin(1, null, 'VBAT', 'special', ['备份电池']), pin(2, 32, 'PC13', 'gpio', ['内置 LED（低电平点亮）']),
  pin(3, 33, 'PC14', 'gpio'), pin(4, 34, 'PC15', 'gpio'),
  pin(5, null, 'PD0', 'special'), pin(6, null, 'PD1', 'special'), pin(7, null, 'NRST', 'special', ['复位']),
  pin(8, null, 'VSSA', 'gnd'), pin(9, null, 'VDDA', 'power3'),
  pin(10, 0, 'PA0', 'gpio', ['ADC']), pin(11, 1, 'PA1', 'gpio', ['ADC']),
  pin(12, 2, 'PA2', 'gpio', ['ADC']), pin(13, 3, 'PA3', 'gpio', ['ADC']),
  pin(14, 4, 'PA4', 'gpio', ['ADC']), pin(15, 5, 'PA5', 'gpio', ['ADC']),
  pin(16, 6, 'PA6', 'gpio', ['ADC']), pin(17, 7, 'PA7', 'gpio', ['ADC']),
  pin(18, 16, 'PB0', 'gpio', ['ADC']), pin(19, 17, 'PB1', 'gpio', ['ADC']),
  pin(20, 18, 'PB2', 'gpio'),
  pin(21, null, '3V3', 'power3'), pin(22, null, '5V', 'power5'), pin(23, null, 'GND', 'gnd'),
  pin(24, 26, 'PB10', 'gpio', ['I²C2 SCL']), pin(25, 27, 'PB11', 'gpio', ['I²C2 SDA']),
  pin(26, 28, 'PB12', 'gpio'), pin(27, 29, 'PB13', 'gpio'),
  pin(28, 30, 'PB14', 'gpio'), pin(29, 31, 'PB15', 'gpio'),
  pin(30, 8, 'PA8', 'gpio'), pin(31, 9, 'PA9', 'gpio', ['TX1']),
  pin(32, 10, 'PA10', 'gpio', ['RX1']), pin(33, 11, 'PA11', 'gpio'),
  pin(34, 12, 'PA12', 'gpio'), pin(35, 15, 'PA15', 'gpio'),
  pin(36, 19, 'PB3', 'gpio'), pin(37, 20, 'PB4', 'gpio'),
  pin(38, 21, 'PB5', 'gpio'), pin(39, 22, 'PB6', 'gpio'), pin(40, 23, 'PB7', 'gpio'),
];

// Raspberry Pi Pico. Left header 1–20, right header 21–40 (USB 朝下的视角)。
const PICO_PINS = [
  pin(1, 0, 'GP0', 'gpio'), pin(2, 1, 'GP1', 'gpio'), pin(3, null, 'GND', 'gnd'),
  pin(4, 2, 'GP2', 'gpio'), pin(5, 3, 'GP3', 'gpio'),
  pin(6, 4, 'GP4', 'gpio'), pin(7, 5, 'GP5', 'gpio'), pin(8, null, 'GND', 'gnd'),
  pin(9, 6, 'GP6', 'gpio'), pin(10, 7, 'GP7', 'gpio'),
  pin(11, 8, 'GP8', 'gpio'), pin(12, 9, 'GP9', 'gpio'), pin(13, null, 'GND', 'gnd'),
  pin(14, 10, 'GP10', 'gpio'), pin(15, 11, 'GP11', 'gpio'),
  pin(16, 12, 'GP12', 'gpio'), pin(17, 13, 'GP13', 'gpio'), pin(18, null, 'GND', 'gnd'),
  pin(19, 14, 'GP14', 'gpio'), pin(20, 15, 'GP15', 'gpio'),
  pin(21, null, 'VBUS', 'power5'), pin(22, null, 'VSYS', 'special'),
  pin(23, null, 'GND', 'gnd'), pin(24, null, '3V3_EN', 'special', ['3V3 使能']),
  pin(25, null, '3V3', 'power3'), pin(26, null, 'ADC_VREF', 'special'),
  pin(27, 28, 'GP28', 'adc', ['ADC2']), pin(28, null, 'AGND', 'gnd'),
  pin(29, 27, 'GP27', 'adc', ['ADC1']), pin(30, 26, 'GP26', 'adc', ['ADC0']),
  pin(31, null, 'RUN', 'special', ['复位']),
  pin(32, 22, 'GP22', 'gpio'), pin(33, null, 'GND', 'gnd'),
  pin(34, 21, 'GP21', 'gpio'), pin(35, 20, 'GP20', 'gpio'),
  pin(36, 19, 'GP19', 'gpio'), pin(37, 18, 'GP18', 'gpio'), pin(38, null, 'GND', 'gnd'),
  pin(39, 17, 'GP17', 'gpio'), pin(40, 16, 'GP16', 'gpio'),
];

// Seeed Sense V1.51 U9, USB-C up. Beyond 14, numbers are drawing IDs only.
// The B2B connector is shown as grouped harnesses, never as extra header pins.
const sensePort = (n, label, net, description, kind='special') =>
  pin(n, null, label, kind, [description], {senseNet: net, internal: true});
const SENSE_PINS = [
  ...[1,2,3,4,5,6,43,44,7,8,9].map((num,i) =>
    pin(i+1,num,'D'+i+' / IO'+num,'gpio',
      [[],['快门 · 上拉'],['启动配置脚'],['前向指示灯'],['SDA'],['SCL'],['TX'],['RX'],['TF SCK'],['TF MISO'],['TF MOSI']][i])),
  pin(12,null,'3V3','power3'), pin(13,null,'GND','gnd'),
  pin(14,null,'5V · NC','special',['电池供电时无 5V 输出，保持悬空'],{senseNet:'VBUS_IN'}),
  sensePort(15,'BAT+','BAT','背面 BAT0 · 受保护单节锂电池正极'),
  sensePort(16,'BAT−','NEG','背面 GND0 · 电池负极','gnd'),
  sensePort(17,'D− / IO19','DN','USB-C D− · 内置 PHY'),
  sensePort(18,'D+ / IO20','DP','USB-C D+ · 内置 PHY'),
  sensePort(19,'B2B PWR','CAM','扩展座 VIN 和 3V3 → 扩展板稳压'),
  sensePort(20,'SCCB','SCCB','SDA 40 / SCL 39 · 仅配置'),
  sensePort(21,'DVP','DVP','XCLK 10 / PCLK 13 / VSYNC 38 / HREF 47 · Y2–9 = 15/17/18/16/14/12/11/48'),
  sensePort(22,'CS / IO21','CS','TF 片选，与板载 LED 共用'),
];
export const BOARD_PIN_SETS = Object.freeze({
  pi4b: PI_PINS, pi5: PI_PINS,
  uno: UNO_PINS,
  esp32: ESP32_PINS,
  stm32f103c8: STM32_PINS,
  pico: PICO_PINS, xiao_s3: SENSE_PINS,
});

export let PINS = PI_PINS;
let pinByNum = new Map(PINS.filter(p => p.num !== null).map(p => [p.num, p]));

export function activateBoardPins(boardId) {
  const set = BOARD_PIN_SETS[boardId];
  if (!set) throw new Error(`未知主板：${boardId}。`);
  PINS = set;
  pinByNum = new Map(PINS.filter(p => p.num !== null).map(p => [p.num, p]));
  return set;
}

export function pinByNumber(num) {
  return pinByNum.get(Number(num)) || null;
}

export function currentPinSet() { return PINS; }

/**
 * Pin visual positions on the circuit canvas (SVG 0 0 1100 650).
 * `side` tells the terminal label which side of the pin it should sit on.
 */
function columnLayout(count, x, yStart, pitch, side) {
  return Array.from({ length: count }, (_, i) => ({ physical: i + 1, x, y: yStart + i * pitch, side }));
}
const piLayout = Array.from({ length: 40 }, (_, i) => {
  const physical = i + 1;
  return { physical, x: 108 + Math.floor((physical - 1) / 2) * 19, y: physical % 2 ? 272 : 248, side: physical % 2 ? 'bottom' : 'top' };
});
export const PIN_LAYOUTS = Object.freeze({
  pi4b: piLayout, pi5: piLayout,
  xiao_s3: [
    ...columnLayout(7,228,248,25,'right'),
    ...columnLayout(7,484,380,-22,'left').map((v,i)=>({...v,physical:8+i})),
    ...[[228,456],[228,488],[484,496],[484,519],[484,404],[484,427],[484,450],[484,473]]
      .map(([x,y],i)=>({physical:15+i,x,y,side:x===228?'right':'left'})),
  ],
  uno: [
    ...columnLayout(13, 132, 252, 20, 'right').map((entry, i) => ({ ...entry, physical: i + 1 })),
    ...columnLayout(16, 466, 244, 17, 'left').map((entry, i) => ({ ...entry, physical: i + 14 })),
  ],
  esp32: [
    ...columnLayout(15, 132, 248, 19, 'right').map((entry, i) => ({ ...entry, physical: i + 1 })),
    ...columnLayout(15, 466, 248, 19, 'left').map((entry, i) => ({ ...entry, physical: i + 16 })),
  ],
  stm32f103c8: [
    ...columnLayout(20, 132, 244, 13.5, 'right').map((entry, i) => ({ ...entry, physical: i + 1 })),
    ...columnLayout(20, 466, 244, 13.5, 'left').map((entry, i) => ({ ...entry, physical: i + 21 })),
  ],
  pico: [
    ...columnLayout(20, 132, 244, 13.5, 'right').map((entry, i) => ({ ...entry, physical: i + 1 })),
    ...columnLayout(20, 466, 244, 13.5, 'left').map((entry, i) => ({ ...entry, physical: i + 21 })),
  ],
});

export function pinLayout(boardId) {
  return PIN_LAYOUTS[boardId] || PIN_LAYOUTS.pi4b;
}

/** Board-native numbering label used in UI copy (BCM 编号 / GPIO 编号 …). */
export function pinNumberLabel(boardId) {
  return boardId === 'uno' ? 'D0–D13 / A0–A5' : boardId === 'pico' ? 'GP 编号' : boardId === 'stm32f103c8' ? 'Arduino 核心引脚号（PA0=0 … PC15=34）' : ['esp32','xiao_s3'].includes(boardId) ? 'GPIO 编号' : 'BCM 编号';
}

export function isPiBoard(boardId) { return boardId === 'pi4b' || boardId === 'pi5'; }
