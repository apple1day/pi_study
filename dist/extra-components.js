/**
 * Modules for connector and power-wiring practice only.
 *
 * Pin names, drawing positions and supply choices are teaching conventions,
 * not universal physical pinouts. Verify the actual module's documentation.
 * These entries have no display buffer, bus decoder or address response.
 */

const terminal = (id, label, x, y) => ({ id, label, x, y });
const power = (voltage) => ({ positive: 'VCC', ground: 'GND', voltage });
const i2cTerminals = (width, height) => [
  terminal('VCC', 'VCC', 0, 28),
  terminal('GND', 'GND', 0, height - 28),
  terminal('SDA', 'SDA', width, 28),
  terminal('SCL', 'SCL', width, height - 28),
];
const parallelLcdTerminals = (height) => [
  ...['GND', 'VCC', 'VO', 'RS', 'RW', 'E', 'D0', 'D1']
    .map((id, index) => terminal(id, id, 20 + index * 40, 0)),
  ...['D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'A', 'K']
    .map((id, index) => terminal(id, id, 20 + index * 40, height)),
];
const pixelTerminals = (width, height) => [
  terminal('VCC', '5V', 0, 24),
  terminal('GND', 'GND', 0, height - 24),
  terminal('DIN', 'DIN', width, 24),
  terminal('DOUT', 'DOUT', width, height - 24),
];

export const WIRING_COMPONENTS = Object.freeze({
  sh1107_oled: {
    label: 'SH1107 OLED（I²C 示意）',
    description: '认识 OLED 模块的电源、SDA 与 SCL。只检查教学供电，不响应 I²C，不显示程序绘制内容；实物模块的接口与脚序需另查。',
    color: '#69c9ee', width: 172, height: 160,
    terminals: i2cTerminals(172, 160), defaults: {},
    capability: 'wiring', visual: 'oled', power: power(3.3),
    rows: 128, cols: 128,
  },
  lcd1602_parallel: {
    label: 'LCD1602（并口示意）',
    description: '认识 16×2 字符屏的并口控制、数据、对比度与背光端子。供电端使用教学名称 VCC/GND；未实现字符写入、时序或背光驱动。',
    color: '#8fc875', width: 320, height: 160,
    terminals: parallelLcdTerminals(160), defaults: {},
    capability: 'wiring', visual: 'lcd', power: power(5),
    rows: 2, cols: 16,
  },
  lcd1602_i2c: {
    label: 'LCD1602（I²C 转接示意）',
    description: '认识带 I²C 转接板的 16×2 字符屏连接。仅电源与端子示意，没有转接芯片、I²C 地址或字符显示实现。',
    color: '#8fc875', width: 240, height: 136,
    terminals: i2cTerminals(240, 136), defaults: {},
    capability: 'wiring', visual: 'lcd', power: power(5),
    rows: 2, cols: 16,
  },
  lcd2004_parallel: {
    label: 'LCD2004（并口示意）',
    description: '认识 20×4 字符屏的并口控制与数据线。只供接线学习，未实现字符、光标、指令或背光驱动；实际封装按模块资料核对。',
    color: '#8fc875', width: 320, height: 194,
    terminals: parallelLcdTerminals(194), defaults: {},
    capability: 'wiring', visual: 'lcd', power: power(5),
    rows: 4, cols: 20,
  },
  lcd2004_i2c: {
    label: 'LCD2004（I²C 转接示意）',
    description: '认识带 I²C 转接板的 20×4 字符屏四线接口。没有地址应答、转接芯片或字符驱动；上电状态不表示可以运行屏幕代码。',
    color: '#8fc875', width: 280, height: 178,
    terminals: i2cTerminals(280, 178), defaults: {},
    capability: 'wiring', visual: 'lcd', power: power(5),
    rows: 4, cols: 20,
  },
  ili9341_tft: {
    label: 'ILI9341 TFT（SPI 示意）',
    description: '认识 TFT 的 SPI 数据、时钟、片选、复位、命令/数据选择与背光端。采用教学接口排列，未实现 SPI 协议、触摸或图像显示。',
    color: '#6baadf', width: 218, height: 250,
    terminals: [
      terminal('VCC', 'VCC', 0, 30),
      terminal('GND', 'GND', 0, 75),
      terminal('CS', 'CS', 0, 120),
      terminal('RST', 'RST', 0, 165),
      terminal('DC', 'D/C', 0, 210),
      terminal('MOSI', 'MOSI', 218, 30),
      terminal('SCK', 'SCK', 218, 75),
      terminal('MISO', 'MISO', 218, 120),
      terminal('LED', 'LED', 218, 165),
    ],
    defaults: {}, capability: 'wiring', visual: 'tft', power: power(3.3),
    rows: 320, cols: 240,
  },
  max7219_matrix: {
    label: 'MAX7219 8×8 点阵（接线示意）',
    description: '认识点阵驱动模块的 DIN、CLK、LOAD/CS 与级联 DOUT。仅端子与供电示意，未实现串行寄存器、扫描或点阵图案。',
    color: '#e5a466', width: 192, height: 184,
    terminals: [
      terminal('VCC', '5V', 0, 28),
      terminal('GND', 'GND', 0, 78),
      terminal('DIN', 'DIN', 0, 128),
      terminal('CLK', 'CLK', 192, 28),
      terminal('CS', 'LOAD/CS', 192, 78),
      terminal('DOUT', 'DOUT', 192, 128),
    ],
    defaults: {}, capability: 'wiring', visual: 'matrix', power: power(5),
    rows: 8, cols: 8,
  },
  ws2812_pixel: {
    label: 'WS2812 单灯（接线示意）',
    description: '认识可寻址 LED 的供电、DIN 与 DOUT 方向。外形只表示一颗像素，未实现 WS2812 数据时序、颜色或亮度驱动。',
    color: '#d89dff', width: 128, height: 100,
    terminals: pixelTerminals(128, 100), defaults: {},
    capability: 'wiring', visual: 'neopixel', power: power(5), pixels: 1,
  },
  ws2812_ring: {
    label: 'WS2812 16 灯环（接线示意）',
    description: '认识灯环的供电和数据输入/输出。16 个位置仅用于图示，不会响应 NeoPixel 库或显示程序颜色，也不验证灯环电流。',
    color: '#d89dff', width: 192, height: 184,
    terminals: pixelTerminals(192, 184), defaults: {},
    capability: 'wiring', visual: 'neopixel', power: power(5), pixels: 16,
  },
  ws2812_strip: {
    label: 'WS2812 8 灯条（接线示意）',
    description: '认识灯条的数据方向与两端连接。8 颗灯仅用于接线图，不解码数据、不显示逐像素颜色，也不模拟供电压降。',
    color: '#d89dff', width: 288, height: 100,
    terminals: pixelTerminals(288, 100), defaults: {},
    capability: 'wiring', visual: 'strip', power: power(5), pixels: 8,
  },
});
