import { validateNavigationConfig, NavigationSensors } from './navigation-model.js?v=1.16.0';
import { validateRoverControls } from './rover-controls.js?v=1.16.0';

/** A small, deterministic differential-drive teaching world. Distances are centimetres. */
const TAU = Math.PI * 2;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const angle = n => ((n + Math.PI) % TAU + TAU) % TAU - Math.PI;
const identifier = value => typeof value === 'string' && /^[-a-zA-Z0-9_]{1,60}$/.test(value);

export function validateRoverConfig(raw) {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object' || !['drive', 'avoid', 'path', 'line', 'navigation'].includes(raw.scenario)) throw new Error('小车场景类型无效。');
  const map = raw.map;
  if (!Array.isArray(map) || map.length < 3 || map.length > 40 || typeof map[0] !== 'string' || map[0].length < 3 || map[0].length > 40 || map.some(row => typeof row !== 'string' || row.length !== map[0].length || !/^[01]+$/.test(row))) throw new Error('小车地图应为 3–40 行、3–40 列的矩形 0/1 字符串。');
  const point = (value, name) => {
    if (!value || !Number.isInteger(value.row) || !Number.isInteger(value.col) || value.row < 0 || value.row >= map.length || value.col < 0 || value.col >= map[0].length || map[value.row][value.col] !== '0') throw new Error(`${name}必须位于地图内的空地。`);
    return {row: value.row, col: value.col};
  };
  const number = (key, lo, hi, fallback) => {
    const value = raw[key] === undefined ? fallback : raw[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < lo || value > hi) throw new Error(`小车参数 ${key} 应为 ${lo}–${hi}。`);
    return value;
  };
  const start = point(raw.start, '起点'), goal = point(raw.goal, '目标');
  const heading = raw.start.heading ?? 0;
  if (typeof heading !== 'number' || !Number.isFinite(heading)) throw new Error('小车初始朝向无效。');
  const cellSize = number('cellSize', 20, 100, 25);
  const radius = number('radius', 4, 15, 8);
  if (radius >= cellSize / 2) throw new Error('小车半径必须小于半个格子。');
  const width = map[0].length * cellSize, height = map.length * cellSize;
  let track;
  if (raw.track !== undefined) {
    if (!Array.isArray(raw.track) || raw.track.length < 2 || raw.track.length > 300) throw new Error('巡线轨道应为 2–300 个 [x, y] 坐标点（厘米）。');
    track = raw.track.map((point, index) => {
      if (!Array.isArray(point) || point.length !== 2 || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) throw new Error(`巡线轨道第 ${index + 1} 个点无效；每个点需要 [x, y] 厘米坐标。`);
      if (point[0] < 0 || point[1] < 0 || point[0] > width || point[1] > height) throw new Error(`巡线轨道第 ${index + 1} 个点超出场地范围。`);
      return [point[0], point[1]];
    });
  }
  if (raw.scenario === 'line' && !track) throw new Error('巡线课程需要项目 rover.track 轨道点。');
  let qr;
  if (raw.qr !== undefined) {
    if (!Array.isArray(raw.qr) || raw.qr.length > 20) throw new Error('二维码标记最多 20 个。');
    qr = raw.qr.map((tag, index) => {
      if (!tag || typeof tag !== 'object' || !Number.isFinite(tag.x) || !Number.isFinite(tag.y) || typeof tag.text !== 'string' || !tag.text || tag.text.length > 64) throw new Error(`二维码标记第 ${index + 1} 项无效；需要 x、y 厘米坐标和不超过 64 字符的文本。`);
      if (tag.x < 0 || tag.y < 0 || tag.x > width || tag.y > height) throw new Error(`二维码标记第 ${index + 1} 项超出场地范围。`);
      return { x: tag.x, y: tag.y, text: tag.text };
    });
  }
  for (const key of ['leftMotorId', 'rightMotorId', 'sensorId']) if (!identifier(raw[key])) throw new Error(`小车元件标识 ${key} 无效。`);
  if (raw.leftMotorId === raw.rightMotorId) throw new Error('左右电机必须是两个不同元件。');
  return {scenario:raw.scenario, leftMotorId:raw.leftMotorId, rightMotorId:raw.rightMotorId, sensorId:raw.sensorId, map:[...map], start:{...start, heading:angle(heading)}, goal, cellSize, maxSpeed:number('maxSpeed', 1, 60, 30), wheelBase:number('wheelBase', 8, 30, 16), radius, controls:validateRoverControls(raw.controls), ...(track ? {track} : {}), ...(qr ? {qr} : {}), ...(raw.scenario==='navigation'?{navigation:validateNavigationConfig(raw.navigation,map,start,goal)}:{})};
}

export class RoverWorld {
  constructor(config) { this.configure(config); }
  configure(config) {
    this.config = validateRoverConfig(config);
    this.enabled = !!this.config;
    this.reset();
  }
  reset() {
    const c = this.config;
    this.x = c ? (c.start.col + .5) * c.cellSize : 0;
    this.y = c ? (c.start.row + .5) * c.cellSize : 0;
    this.heading = c?.start.heading || 0;
    this.groundMap = c ? [...c.map] : [];
    this.sensors = c?.scenario==='navigation' ? new NavigationSensors(c.navigation) : null;
    this.estimate=null;this.estimatedTrace=[];this.navigationStop='';this.obstacleApplied=false;this.obstacleNotice='';
    this.elapsed = 0; this.leftSpeed = 0; this.rightSpeed = 0;
    this.collisionCount = 0; this.contact = false; this.travelled = 0;
    this.path = []; this.trace = c ? [[this.x, this.y]] : [];
    this.status = c ? '点击运行，观察程序控制小车。' : '';
    this.distanceCm = c ? this.sense() : 200;
  }
  get width() { return this.config ? this.config.map[0].length * this.config.cellSize : 0; }
  get height() { return this.config ? this.config.map.length * this.config.cellSize : 0; }
  get arrived() { const c = this.config; return !!c && Math.hypot(this.x-(c.goal.col+.5)*c.cellSize, this.y-(c.goal.row+.5)*c.cellSize) < c.radius; }
  getArena() {
    if (!this.enabled) throw new Error('此实验没有小车场景，请先选择小车课程。');
    const c = this.config;
    if(c.scenario==='navigation')throw new Error('编码器实验不提供 arena 真值定位；请读取 navigation 传感器。');
    return {grid:c.map.map(row=>[...row].map(Number)), rows:c.map.length, cols:c.map[0].length, goal_row:c.goal.row, goal_col:c.goal.col, x:this.x, y:this.y, heading:this.heading, row:Math.floor(this.y/c.cellSize), col:Math.floor(this.x/c.cellSize), cell_size:c.cellSize};
  }
  setPath(path) {
    if (!this.enabled) throw new Error('当前实验没有小车场景。');
    const c = this.config;
    if (!Array.isArray(path) || path.length > 1600 || path.some(p => !Array.isArray(p) || p.length !== 2 || !Number.isInteger(p[0]) || !Number.isInteger(p[1]) || p[0] < 0 || p[0] >= c.map.length || p[1] < 0 || p[1] >= c.map[0].length || c.map[p[0]][p[1]] !== '0')) throw new Error('路线必须是地图内空格的 [行, 列] 列表。');
    this.path = path.map(p=>[...p]);
  }
  setStatus(text) { this.status = String(text).slice(0, 180); }
  blocked(x, y) {
    const c = this.config, r = c.radius, size = c.cellSize;
    if (x-r < 0 || y-r < 0 || x+r > this.width || y+r > this.height) return true;
    const minRow = Math.max(0, Math.floor((y-r)/size)), maxRow = Math.min(c.map.length-1, Math.floor((y+r)/size));
    const minCol = Math.max(0, Math.floor((x-r)/size)), maxCol = Math.min(c.map[0].length-1, Math.floor((x+r)/size));
    for (let row=minRow; row<=maxRow; row++) for (let col=minCol; col<=maxCol; col++) {
      if (this.groundMap[row][col] !== '1') continue;
      const dx=x-clamp(x,col*size,(col+1)*size), dy=y-clamp(y,row*size,(row+1)*size);
      if (dx*dx+dy*dy < r*r) return true;
    }
    return false;
  }
  step(dt, left, right) {
    if (!this.enabled) return;
    if (!Number.isFinite(dt) || dt < 0) throw new Error('仿真时间增量无效。');
    dt = Math.min(dt, .5);
    this.leftSpeed = Number.isFinite(left) ? clamp(left,-1,1) : 0;
    this.rightSpeed = Number.isFinite(right) ? clamp(right,-1,1) : 0;
    const c=this.config,n=c.navigation;
    if(this.sensors?.feedbackActive && this.sensors.time+dt-this.sensors.lastRead>0.6 && (this.leftSpeed!==0||this.rightSpeed!==0))this.navigationStop='反馈超时：600ms 未读取传感器，驱动已停用';
    if(this.navigationStop){this.leftSpeed=0;this.rightSpeed=0;}
    const wheelLeft=this.leftSpeed*c.maxSpeed*(n?.leftGain??1), wheelRight=this.rightSpeed*c.maxSpeed*(n?.rightGain??1);
    const groundScale=1-(n?.slip??0)/100;
    const v=(wheelLeft+wheelRight)*groundScale/2;
    const omega=(wheelLeft-wheelRight)*groundScale/c.wheelBase;
    const steps=Math.max(1,Math.ceil(dt/.02)), h=dt/steps;
    let touching=false;
    for(let i=0;i<steps;i++) {
      const mid=this.heading+omega*h/2, nx=this.x+Math.cos(mid)*v*h, ny=this.y+Math.sin(mid)*v*h;
      this.heading=angle(this.heading+omega*h);
      if (!this.blocked(nx,ny)) {
        this.travelled+=Math.hypot(nx-this.x,ny-this.y);this.x=nx;this.y=ny;
      } else if (Math.abs(v)>.001) touching=true;
    }
    if (touching && !this.contact) this.collisionCount++;
    this.contact=touching;this.elapsed+=dt;
    this.sensors?.step(dt,wheelLeft*dt,wheelRight*dt,omega);
    if(n?.obstacleAt>0 && !this.obstacleApplied && this.elapsed>=n.obstacleAt){
      this.obstacleApplied=true;
      try{this.setDynamicObstacle(n.obstacleRow,n.obstacleCol,true);this.obstacleNotice='定时障碍已加入：只更新环境，等待测距发现';}
      catch(error){this.obstacleNotice='定时障碍未放置：'+error.message;}
    }
    this.distanceCm=this.sense();
    const last=this.trace.at(-1);
    if (!last || Math.hypot(this.x-last[0],this.y-last[1])>=1) {
      this.trace.push([this.x,this.y]);if(this.trace.length>1500)this.trace.shift();
    }
  }
  setDynamicObstacle(row,col,occupied=true) {
    if(!this.sensors)throw new Error('只有编码器实验支持运行中改变环境。');
    const c=this.config;
    if(!Number.isInteger(row)||!Number.isInteger(col)||row<0||row>=c.map.length||col<0||col>=c.map[0].length)throw new Error('障碍格子超出地图范围。');
    if([c.start,c.goal].some(p=>p.row===row&&p.col===col))throw new Error('起点和终点必须保持为空地。');
    const size=c.cellSize,dx=this.x-clamp(this.x,col*size,(col+1)*size),dy=this.y-clamp(this.y,row*size,(row+1)*size);
    if(occupied&&dx*dx+dy*dy<(c.radius+1)**2)throw new Error('不能把障碍放在车身所在位置。');
    const line=[...this.groundMap[row]];line[col]=occupied?'1':'0';this.groundMap[row]=line.join('');this.distanceCm=this.sense();
  }
  setEstimate(x,y,heading,leftSpeed,rightSpeed) {
    if(!this.sensors || ![x,y,heading,leftSpeed,rightSpeed].every(Number.isFinite))throw new Error('估计位姿或轮速不是有效数值。');
    if(Math.abs(x)>this.width*4||Math.abs(y)>this.height*4||Math.abs(leftSpeed)>200||Math.abs(rightSpeed)>200)throw new Error('估计位姿或轮速超出教学范围，已停止。');
    this.estimate={x,y,heading:angle(heading),leftSpeed,rightSpeed};
    const last=this.estimatedTrace.at(-1);
    if(!last||Math.hypot(x-last[0],y-last[1])>=.5){this.estimatedTrace.push([x,y]);if(this.estimatedTrace.length>1500)this.estimatedTrace.shift();}
  }
  rayDistance(x, y, heading, maximum=200) {
    const dx=Math.cos(heading),dy=Math.sin(heading),c=this.config,size=c.cellSize;
    let distance=maximum;
    if(dx>1e-9)distance=Math.min(distance,(this.width-x)/dx);else if(dx< -1e-9)distance=Math.min(distance,-x/dx);
    if(dy>1e-9)distance=Math.min(distance,(this.height-y)/dy);else if(dy< -1e-9)distance=Math.min(distance,-y/dy);
    for(let row=0;row<c.map.length;row++)for(let col=0;col<c.map[0].length;col++) {
      if(this.groundMap[row][col]!=='1')continue;
      let lo=0,hi=distance;
      for(const [origin,direction,min,max] of [[x,dx,col*size,(col+1)*size],[y,dy,row*size,(row+1)*size]]) {
        if(Math.abs(direction)<1e-9) { if(origin<min||origin>max){hi=-1;break;} }
        else { const a=(min-origin)/direction,b=(max-origin)/direction;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b)); }
      }
      if(hi>=lo)distance=Math.min(distance,lo);
    }
    return clamp(distance,0,maximum);
  }
  sense() {
    if(!this.enabled)return 200;
    const originX=this.x+Math.cos(this.heading)*this.config.radius, originY=this.y+Math.sin(this.heading)*this.config.radius;
    return Math.min(...[-.2,-.1,0,.1,.2].map(offset=>this.rayDistance(originX,originY,this.heading+offset)));
  }
}
