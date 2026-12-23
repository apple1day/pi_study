/** Sensor/plant parameters only. The controller never receives a RoverWorld reference. */
export const NAVIGATION_DEFAULTS = Object.freeze({
  leftGain: 1, rightGain: 0.9, encoderBias: 0, slip: 0,
  useImu: false, imuBias: 0, obstacleAt: 0, obstacleRow: 2, obstacleCol: 4,
});
export const CM_PER_TICK = Math.PI * 6.5 / 360;
export function validateNavigationConfig(raw, map, start, goal) {
  if (raw === undefined) raw = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('编码器参数需要一个对象。');
  const limits = {leftGain:[0,1.5],rightGain:[0,1.5],encoderBias:[-20,20],slip:[0,40],imuBias:[-5,5],obstacleAt:[0,180],obstacleRow:[0,map.length-1],obstacleCol:[0,map[0].length-1]};
  const value = {...NAVIGATION_DEFAULTS};
  // Defaults stay valid for smaller imported maps; a disabled event need not name a free cell.
  value.obstacleRow = Math.min(value.obstacleRow, map.length-1);
  value.obstacleCol = Math.min(value.obstacleCol, map[0].length-1);
  for (const [key,[lo,hi]] of Object.entries(limits)) {
    const n = raw[key] === undefined ? value[key] : raw[key];
    if (typeof n !== 'number' || !Number.isFinite(n) || n < lo || n > hi || (key.startsWith('obstacle') && key !== 'obstacleAt' && !Number.isInteger(n))) throw new Error(`导航参数 ${key} 应为 ${lo}–${hi} 的有效数值。`);
    value[key] = n;
  }
  if (raw.useImu !== undefined && typeof raw.useImu !== 'boolean') throw new Error('useImu 必须是布尔值。');
  value.useImu = raw.useImu ?? value.useImu;
  if (value.obstacleAt > 0) {
    const row=value.obstacleRow,col=value.obstacleCol;
    if (map[row][col] !== '0' || [start,goal].some(p=>p.row===row&&p.col===col)) throw new Error('定时障碍需要选择起终点以外的初始空地。');
  }
  return value;
}

/** Signed, quantized x4 counts, sampled gyro rate and explicit injectable failures. */
export class NavigationSensors {
  constructor(config) { this.config=config; this.reset(); }
  reset() {
    this.time=0;this.leftTicks=0;this.rightTicks=0;this.gyroRate=0;
    this.fault='none';this.frozen=[0,0,0,0];this.lastReported=[0,0,0,0];this.lastRead=0;this.feedbackActive=false;
  }
  step(dt, leftDistance, rightDistance, gyroRate) {
    if (![dt,leftDistance,rightDistance,gyroRate].every(Number.isFinite) || dt<0) throw new Error('传感器积分参数无效。');
    this.time+=dt;
    this.leftTicks+=leftDistance/CM_PER_TICK;
    this.rightTicks+=rightDistance/CM_PER_TICK*(1+this.config.encoderBias/100);
    this.gyroRate=gyroRate+this.config.imuBias*Math.PI/180;
  }
  sample() {
    return [this.time, Math.trunc(this.leftTicks), Math.trunc(this.rightTicks), this.config.useImu?this.gyroRate:0];
  }
  setFault(fault) {
    if (!['none','left','right','both','stale','gyro'].includes(fault)) throw new Error('未知的传感器故障类型。');
    this.frozen=this.sample();this.fault=fault;
  }
  read() {
    this.feedbackActive=true;this.lastRead=this.time;
    const sample=this.sample();
    if (this.fault==='stale') {this.lastReported=[...this.frozen];return [...this.lastReported];}
    if (['left','both'].includes(this.fault)) sample[1]=this.frozen[1];
    if (['right','both'].includes(this.fault)) sample[2]=this.frozen[2];
    if (this.fault==='gyro' && this.config.useImu) throw new Error('IMU 读取超时，已停止。');
    this.lastReported=[...sample];return sample;
  }
  get timedOut() { return this.feedbackActive && this.time-this.lastRead>0.6; }
}

/** Static, surveyed mission only; there is deliberately no live pose or live map. */
export function navigationMission(config) {
  if (config?.scenario!=='navigation') throw new Error('请先打开编码器反馈与自主导航实验。');
  return {
    grid:config.map.map(row=>[...row].map(Number)),rows:config.map.length,cols:config.map[0].length,
    goal_row:config.goal.row,goal_col:config.goal.col,
    start_x:(config.start.col+.5)*config.cellSize,start_y:(config.start.row+.5)*config.cellSize,
    start_heading:config.start.heading,cell_size:config.cellSize,wheel_base:config.wheelBase,
    sensor_offset:config.radius,cm_per_tick:CM_PER_TICK,max_speed:config.maxSpeed,use_imu:config.navigation.useImu,
  };
}
