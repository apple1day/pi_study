/** Validated controls and inspectable Python for a short, GPIO-driven rover action. */
export const DEFAULT_ROVER_CONTROLS = Object.freeze({
  leftForward: 17, leftBackward: 18, rightForward: 22, rightBackward: 23, standby: 27,
  speed: 40, duration: 1, leftSpeed: 40, rightSpeed: 40,
});

const PIN_LABELS = Object.freeze({
  leftForward: '左轮正向', leftBackward: '左轮反向',
  rightForward: '右轮正向', rightBackward: '右轮反向', standby: 'STBY 使能',
});
const VALUE_LABELS = Object.freeze({ speed: '动作速度', duration: '动作时长', leftSpeed: '左轮速度', rightSpeed: '右轮速度' });
const ACTIONS = Object.freeze({
  forward: { label: '前进', signs: [1, 1] },
  backward: { label: '后退', signs: [-1, -1] },
  left: { label: '原地左转', signs: [-1, 1] },
  right: { label: '原地右转', signs: [1, -1] },
  custom: { label: '自定义差速' },
  stop: { label: '停止', signs: [0, 0] },
});

/** Older projects omit controls; numeric values are never silently coerced or clamped. */
export function validateRoverControls(raw) {
  if (raw === undefined || raw === null) return { ...DEFAULT_ROVER_CONTROLS };
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('小车控制参数应为一个对象。');
  const settings = {};
  for (const [key, fallback] of Object.entries(DEFAULT_ROVER_CONTROLS)) {
    const value = Object.hasOwn(raw, key) ? raw[key] : fallback;
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${PIN_LABELS[key] || VALUE_LABELS[key]}需要有效数值。`);
    if (Object.hasOwn(PIN_LABELS, key)) {
      if (!Number.isInteger(value) || value < 0 || value > 27) throw new Error(`${PIN_LABELS[key]}需要 BCM 0–27 的整数引脚编号。`);
    } else {
      const [low, high] = key === 'duration' ? [0.1, 10] : key === 'speed' ? [0, 100] : [-100, 100];
      if (value < low || value > high) throw new Error(`${VALUE_LABELS[key]}应为 ${low}–${high}${key === 'duration' ? ' 秒' : '%' }。`);
    }
    settings[key] = Object.is(value, -0) ? 0 : value;
  }
  if (new Set(Object.keys(PIN_LABELS).map(key => settings[key])).size !== 5) throw new Error('左右电机与 STBY 的五个控制 GPIO 必须互不重复。');
  return settings;
}

/** Only produces code: actual motion must pass through PythonRunner and Circuit. */
export function roverCommand(action, raw) {
  if (typeof action !== 'string' || !Object.hasOwn(ACTIONS, action)) throw new Error('未知的小车运动方向。');
  const settings = validateRoverControls(raw), definition = ACTIONS[action];
  const speeds = action === 'custom'
    ? [settings.leftSpeed / 100, settings.rightSpeed / 100]
    : definition.signs.map(sign => sign * settings.speed / 100);
  const [left, right] = speeds.map(value => Object.is(value, -0) ? 0 : value);
  const lines = [
    'from gpiozero import DigitalOutputDevice, Motor, Robot',
    'from time import sleep',
    '',
    '# 使用 BCM 编号；正、反向输入接 TB6612，电机接驱动器输出',
    '# PWMA / PWMB 接 3.3V，本例通过方向输入控制 PWM',
    `standby = DigitalOutputDevice(${settings.standby})`,
    `left_motor = Motor(${settings.leftForward}, ${settings.leftBackward})`,
    `right_motor = Motor(${settings.rightForward}, ${settings.rightBackward})`,
    'robot = Robot(left=left_motor, right=right_motor)',
    '',
  ];
  if (action !== 'stop') {
    lines.push('standby.on()', '# 轮速范围 -1 到 1：正值前进，负值后退');
    lines.push(action === 'custom' ? `robot.value = [${left}, ${right}]` : `robot.${action}(${settings.speed / 100})`);
    lines.push(`sleep(${settings.duration})`, '');
  }
  lines.push('robot.stop()', 'standby.off()', '');
  return { action, label: definition.label, left, right, code: lines.join('\n') };
}
