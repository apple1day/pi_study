// Differential-drive encoder odometry and bounded wheel PI controller.
// Units: cm, seconds, radians; positive heading turns clockwise in screen coordinates.
export class EncoderOdometry {
  constructor({wheelDiameter=6.5, ticksPerRevolution=360, wheelbase=16, x=0,y=0,heading=0}={}) {
    if (![wheelDiameter,ticksPerRevolution,wheelbase].every(v=>Number.isFinite(v)&&v>0)) throw new RangeError('Invalid geometry');
    this.cmPerTick=Math.PI*wheelDiameter/ticksPerRevolution;
    this.wheelbase=wheelbase;
    this.pose={x,y,heading};
  }
  update(leftTicks,rightTicks) {
    if (![leftTicks,rightTicks].every(Number.isFinite)) throw new RangeError('Invalid encoder reading');
    const l=leftTicks*this.cmPerTick,r=rightTicks*this.cmPerTick;
    const d=(l+r)/2,a=(l-r)/this.wheelbase;
    const scale=Math.abs(a)<1e-9?1:Math.sin(a/2)/(a/2);
    const h=this.pose.heading+a/2;
    this.pose={x:this.pose.x+d*scale*Math.cos(h),y:this.pose.y+d*scale*Math.sin(h),heading:Math.atan2(Math.sin(this.pose.heading+a),Math.cos(this.pose.heading+a))};
    return {...this.pose};
  }
}
export class WheelPI {
  constructor({kp=0.035,ki=0.08}={}) {this.kp=kp;this.ki=ki;this.integral=0;}
  reset(){this.integral=0;}
  update(target,measured,dt){
    if (![target,measured,dt].every(Number.isFinite)||dt<=0||target===0){this.reset();return 0;}
    const error=target-measured;
    const next=this.integral+error*dt;
    const raw=this.kp*error+this.ki*next;
    if(Math.abs(raw)<=1||Math.sign(raw)!==Math.sign(error))this.integral=next;
    return Math.max(-1,Math.min(1,this.kp*error+this.ki*this.integral));
  }
}
