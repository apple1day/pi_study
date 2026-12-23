/** Differential-drive reference helpers. cm, seconds, radians; clockwise-positive yaw. */
const finite = value => typeof value === 'number' && Number.isFinite(value);
const wrap = radians => Math.atan2(Math.sin(radians), Math.cos(radians));
const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

/** Inputs are signed DELTA counts, not cumulative counters or wheel commands. */
export class EncoderOdometry {
  constructor({wheelDiameter=6.5, ticksPerRevolution=360, wheelbase=16, x=0, y=0, heading=0}={}) {
    if (![wheelDiameter,ticksPerRevolution,wheelbase].every(v=>finite(v)&&v>0)
      || !Number.isSafeInteger(ticksPerRevolution) || ![x,y,heading].every(finite)) throw new RangeError('Invalid odometry calibration or initial pose');
    this.cmPerTick=Math.PI*wheelDiameter/ticksPerRevolution;
    if (!finite(this.cmPerTick)) throw new RangeError('Invalid wheel circumference');
    this.wheelbase=wheelbase;
    this.pose={x,y,heading:wrap(heading)};
  }
  update(leftTicks,rightTicks,{gyroRate=null,dt=null,gyroWeight=.8}={}) {
    if (![leftTicks,rightTicks].every(finite)) throw new RangeError('Invalid encoder reading');
    const l=leftTicks*this.cmPerTick,r=rightTicks*this.cmPerTick;
    const distance=(l+r)/2,encoderYaw=(l-r)/this.wheelbase;
    let yaw=encoderYaw;
    if (gyroRate!==null) {
      if (!finite(gyroRate)||!finite(dt)||dt<=0||dt>.5||!finite(gyroWeight)||gyroWeight<0||gyroWeight>1) throw new RangeError('Invalid gyro integration sample');
      yaw=(1-gyroWeight)*encoderYaw+gyroWeight*gyroRate*dt;
    }
    const scale=Math.abs(yaw)<1e-9?1:Math.sin(yaw/2)/(yaw/2);
    const mid=this.pose.heading+yaw/2;
    const pose={x:this.pose.x+distance*scale*Math.cos(mid),y:this.pose.y+distance*scale*Math.sin(mid),heading:wrap(this.pose.heading+yaw)};
    if (!Object.values(pose).every(finite)) throw new RangeError('Odometry overflow');
    this.pose=pose;
    return {...pose};
  }
}

/** Feed-forward + PI on normalized speed error; gains remain valid when maxSpeed changes. Invalid sample/zero/reversal resets stored integral. */
export class WheelPI {
  constructor({kp=.35,ki=1.0,maxSpeed=30,outputLimit=.7}={}) {
    if (![kp,ki].every(v=>finite(v)&&v>=0)||!finite(maxSpeed)||maxSpeed<=0||!finite(outputLimit)||outputLimit<=0||outputLimit>1) throw new RangeError('Invalid wheel controller gains');
    this.kp=kp;this.ki=ki;this.maxSpeed=maxSpeed;this.outputLimit=outputLimit;this.reset();
  }
  reset(){this.integral=0;this.previousTarget=0;}
  update(target,measured,dt){
    if (![target,measured,dt].every(finite)||dt<=0||dt>.5||target===0){this.reset();return 0;}
    if (target*this.previousTarget<0)this.integral=0;
    this.previousTarget=target;
    const error=(target-measured)/this.maxSpeed,next=this.integral+error*dt;
    const raw=target/this.maxSpeed+this.kp*error+this.ki*next;
    if (!finite(raw)){this.reset();return 0;}
    if(Math.abs(raw)<=this.outputLimit||raw*error<0)this.integral=next;
    return clamp(raw,this.outputLimit);
  }
}
