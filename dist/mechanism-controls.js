import { validateMechanismConfig } from './mechanism-world.js?v=1.11.0';

const format = value => Number(value.toFixed(8)).toString();
const startAngle = (value, fallback, name) => {
  const n = value === undefined ? fallback : value;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 180) throw new Error(name + '应为0～180°。');
  return n;
};
const LABELS = {
  gripper:{open:'张开夹爪',close:'闭合夹爪',target:'转到目标角度',cycle:'夹爪开合一次'},
  gate:{open:'抬起道闸',close:'落下道闸',target:'转到目标角度',cycle:'道闸开合一次'},
  gimbal:{open:'转到角度 A',close:'转到角度 B',target:'调整双轴角度',cycle:'云台角度往返'},
};

/** Produces inspectable Python only. Circuit outputs remain the sole cause of movement. */
export function mechanismCommand(action, rawConfig, current = {}) {
  const config = validateMechanismConfig(rawConfig);
  if (!config) throw new Error('当前项目没有机械场景。');
  if (!Object.hasOwn(LABELS[config.kind], action)) throw new Error('未知机械动作。');
  if (!current || typeof current !== 'object' || Array.isArray(current)) throw new Error('当前机械姿态格式无效。');
  const c = config.controls, dual = config.kind === 'gimbal';
  const angle = startAngle(current.angle, dual ? 90 : c.closedAngle, '当前主轴角度');
  const secondAngle = startAngle(current.secondAngle, 90, '当前第二轴角度');
  const lines = [
    'from gpiozero import Servo',
    'from time import sleep',
    '',
    '# 使用BCM编号；舵机独立5V供电，并与树莓派GND共地',
    '# 角度/90-1是本教学模型的归一化映射，实物需要校准',
    'angle = ' + format(angle),
    'servo = Servo(' + c.pin + ', initial_value=angle / 90 - 1)',
  ];
  if (dual) lines.push('second_angle = ' + format(secondAngle), 'second = Servo(' + c.secondPin + ', initial_value=second_angle / 90 - 1)');
  lines.push('STEPS = 20', 'MOVE_SECONDS = ' + format(c.moveSeconds), 'HOLD_SECONDS = ' + format(c.holdSeconds), '');
  const moveTo = target => {
    lines.push('start_angle = angle', 'target_angle = ' + format(target));
    if (dual) lines.push('second_start = second_angle', 'second_target = ' + format(c.secondAngle));
    lines.push(
      'for step in range(1, STEPS + 1):',
      '    angle = max(0, min(180, start_angle + (target_angle - start_angle) * step / STEPS))',
      '    servo.value = angle / 90 - 1',
    );
    if (dual) lines.push('    second_angle = max(0, min(180, second_start + (second_target - second_start) * step / STEPS))', '    second.value = second_angle / 90 - 1');
    lines.push('    sleep(MOVE_SECONDS / STEPS)', 'sleep(HOLD_SECONDS)', '');
  };
  if (action === 'cycle') { moveTo(c.openAngle); moveTo(c.closedAngle); }
  else moveTo(action === 'open' ? c.openAngle : action === 'close' ? c.closedAngle : c.targetAngle);
  lines.push('print("动作完成；仍保持最终目标，点击停止可释放GPIO输出")', '');
  return {label:LABELS[config.kind][action],code:lines.join('\n')};
}
