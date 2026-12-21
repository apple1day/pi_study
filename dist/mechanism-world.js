/** Servo-driven geometry only. No grip-force, friction or rigid-body simulation. */
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const identifier = value => typeof value === 'string' && /^[-a-zA-Z0-9_]{1,60}$/.test(value) && value !== 'pi';

export const DEFAULT_MECHANISM_CONTROLS = Object.freeze({
  pin: 18, secondPin: 19,
  openAngle: 120, closedAngle: 30, targetAngle: 90, secondAngle: 90,
  moveSeconds: 1, holdSeconds: .5,
  objectWidth: 30, objectPresent: true, maxGap: 70,
});

/** Retains only the supported fields and never coerces malformed imported values. */
export function validateMechanismConfig(raw) {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw) || !['gripper','gate','gimbal'].includes(raw.kind)) throw new Error('机械场景类型应为 gripper、gate 或 gimbal。');
  if (!identifier(raw.servoId)) throw new Error('机械场景舵机标识无效。');
  if (raw.kind === 'gimbal' && (!identifier(raw.secondServoId) || raw.secondServoId === raw.servoId)) throw new Error('双轴云台需要两个不同的舵机标识。');
  if (raw.secondServoId !== undefined && !identifier(raw.secondServoId)) throw new Error('第二舵机标识无效。');
  const input = raw.controls === undefined ? {} : raw.controls;
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('机械控制参数应为一个对象。');
  const ranges = {
    pin:[0,27,'控制 GPIO'], secondPin:[0,27,'第二轴 GPIO'],
    openAngle:[0,180,'打开角度'], closedAngle:[0,180,'闭合角度'],
    targetAngle:[0,180,'目标角度'], secondAngle:[0,180,'第二轴角度'],
    moveSeconds:[.1,5,'动作时间'], holdSeconds:[0,5,'保持时间'],
    objectWidth:[5,100,'物块宽度'], maxGap:[20,120,'最大开口'],
  };
  const controls = {};
  for (const [key,[low,high,label]] of Object.entries(ranges)) {
    const value = Object.hasOwn(input,key) ? input[key] : DEFAULT_MECHANISM_CONTROLS[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < low || value > high || (['pin','secondPin'].includes(key) && !Number.isInteger(value))) throw new Error(`${label}应为 ${low}–${high}${key.endsWith('Pin') || key==='pin' ? ' 的整数' : ''}。`);
    controls[key] = Object.is(value,-0) ? 0 : value;
  }
  const present = Object.hasOwn(input,'objectPresent') ? input.objectPresent : DEFAULT_MECHANISM_CONTROLS.objectPresent;
  if (typeof present !== 'boolean') throw new Error('物块显示状态应为布尔值。');
  controls.objectPresent = present;
  if (Math.abs(controls.openAngle-controls.closedAngle) < 5) throw new Error('打开与闭合角度至少相差 5°，也可以反向标定。');
  if (controls.objectWidth >= controls.maxGap) throw new Error('物块宽度必须小于夹爪最大开口。');
  if (raw.kind === 'gimbal' && controls.pin === controls.secondPin) throw new Error('双轴云台的两个 GPIO 必须不同。');
  return {kind:raw.kind,servoId:raw.servoId,...(raw.secondServoId ? {secondServoId:raw.secondServoId} : {}),controls};
}

export class MechanismWorld {
  constructor(config) { this.configure(config); }
  configure(config) { this.config=validateMechanismConfig(config);this.enabled=!!this.config;this.reset(); }
  reset() {
    this.kind=this.config?.kind||null;
    this.angle=this.enabled && this.kind!=='gimbal' ? this.config.controls.closedAngle : 90;
    this.secondAngle=90;this.driven=false;this.secondDriven=false;this.elapsed=0;
    this.updateGeometry();
  }
  step(dt,result) {
    if (!Number.isFinite(dt) || dt < 0) throw new Error('机械场景时间增量必须是非负有限数值。');
    if (!this.enabled) return this.snapshot();
    const primary=result?.components?.[this.config.servoId],secondary=result?.components?.[this.config.secondServoId];
    const usable = servo => !!servo && servo.on===true && servo.connected===true && Number.isFinite(servo.angle) && servo.angle>=0 && servo.angle<=180 && !result?.fault;
    this.driven=usable(primary);
    this.secondDriven=this.kind==='gimbal' && usable(secondary);
    if (this.driven) this.angle=primary.angle;
    if (this.secondDriven) this.secondAngle=secondary.angle;
    this.elapsed+=Math.min(dt,.5);this.updateGeometry();
    return this.snapshot();
  }
  updateGeometry() {
    const c=this.config?.controls;
    this.opening=c ? clamp((this.angle-c.closedAngle)/(c.openAngle-c.closedAngle),0,1) : 0;
    this.gap=c ? this.opening*c.maxGap : 0;
    this.contact=!!c && this.kind==='gripper' && this.driven && c.objectPresent && this.gap<=c.objectWidth;
    this.objectPresent=c?.objectPresent??false;this.objectWidth=c?.objectWidth??0;this.maxGap=c?.maxGap??0;
    this.status=!this.enabled?'':!this.driven?'舵机未驱动；保留上次姿态。请检查供电、共地、信号线及程序。':this.kind==='gripper' ? this.contact?'夹爪与物块达到几何接触；不代表已验证夹紧力。':'舵机正在驱动夹爪开合。':this.kind==='gimbal'?!this.secondDriven?'第一轴有效，第二轴未驱动，请检查第二舵机接线。':'两个舵机分别驱动水平与俯仰角度。':'舵机角度决定道闸抬起程度。';
  }
  snapshot() {
    return {enabled:this.enabled,kind:this.kind,angle:this.angle,secondAngle:this.secondAngle,driven:this.driven,secondDriven:this.secondDriven,opening:this.opening,gap:this.gap,contact:this.contact,objectPresent:this.objectPresent,objectWidth:this.objectWidth,maxGap:this.maxGap,elapsed:this.elapsed,status:this.status};
  }
}
