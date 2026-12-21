/** Hardware symbols for the restricted rover teaching model, not package pinouts. */
const terminal = (id, label, x, y) => ({ id, label, x, y });

export const ROVER_COMPONENTS = Object.freeze({
  battery: {
    label: '6V 外置电池', color: '#d7b66c', width: 112, height: 90,
    description: '小车课程的独立 6V 电源。P 接驱动器 VM，N 与 Pi/驱动器共地；不可并接 Pi 的 3.3V/5V 电源针。',
    terminals: [terminal('P', '＋ 6V', 112, 26), terminal('N', '− GND', 112, 64)],
    defaults: { voltage: 6 },
  },
  tb6612: {
    label: 'TB6612 双路电机驱动', color: '#76bdd0', width: 220, height: 220,
    description: '双 H 桥数字教学模型：VCC 接 3.3V，VM 接外置 6V，GND 共地。STBY 高时由 IN1/IN2 和 PWM 控制方向/速度；不模拟电流、堵转或热保护。图上端子不是模块实物脚序。',
    terminals: [
      terminal('VCC', 'VCC 3V3', 20, 0), terminal('VM', 'VM 6V', 80, 0), terminal('GND', 'GND', 140, 0), terminal('STBY', 'STBY', 200, 0),
      terminal('AIN1', 'AIN1', 0, 60), terminal('AIN2', 'AIN2', 0, 100), terminal('PWMA', 'PWMA', 0, 140),
      terminal('BIN1', 'BIN1', 220, 60), terminal('BIN2', 'BIN2', 220, 100), terminal('PWMB', 'PWMB', 220, 140),
      terminal('AO1', 'AO1', 20, 220), terminal('AO2', 'AO2', 80, 220), terminal('BO1', 'BO1', 140, 220), terminal('BO2', 'BO2', 200, 220),
    ], defaults: {},
  },
  dc_motor: {
    label: '直流减速电机', color: '#b9a7d5', width: 112, height: 96,
    description: '接双路驱动器同一通道的两个输出；M1→O1、M2→O2 为正向约定。速度为归一化教学结果，不计算实际转速/功耗或电机额定值。',
    terminals: [terminal('M1', 'M1', 0, 30), terminal('M2', 'M2', 0, 70)], defaults: {},
  },
  hc_sr04: {
    label: 'HC-SR04 超声波测距', color: '#8ab3c8', width: 164, height: 90,
    description: 'VCC 接 5V、共地；TRIG 接输出 GPIO。ECHO 为 5V，课程用 330Ω/470Ω 分压后接输入 GPIO；距离由小车世界提供，范围限制在 2m。',
    terminals: [terminal('VCC', '5V', 16, 90), terminal('TRIG', 'TRIG', 60, 90), terminal('ECHO', 'ECHO 5V', 104, 90), terminal('GND', 'GND', 148, 90)],
    defaults: { distanceCm: 100 },
  },
});
