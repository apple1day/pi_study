import test from 'node:test';
import assert from 'node:assert/strict';
import {EncoderOdometry,WheelPI} from '../dist/encoder-navigation.js';
const near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`);
const calibration={wheelDiameter:1/Math.PI,ticksPerRevolution:1,wheelbase:10};

test('encoder odometry integrates signed measured distance and returns detached pose values',()=>{
  const odometry=new EncoderOdometry({...calibration,x:7,y:-4});
  const returned=odometry.update(20,20);
  near(returned.x,27);near(returned.y,-4);near(returned.heading,0);
  returned.x=1000;
  odometry.update(-15,-15);
  near(odometry.pose.x,12);near(odometry.pose.y,-4);
});

test('opposite wheel travel rotates in place with clockwise-positive screen coordinates',()=>{
  const odometry=new EncoderOdometry(calibration);
  odometry.update(5*Math.PI/2,-5*Math.PI/2);
  near(odometry.pose.heading,Math.PI/2);near(odometry.pose.x,0);near(odometry.pose.y,0);
  odometry.update(10,10);
  near(odometry.pose.x,0);near(odometry.pose.y,10);
});

test('finite-radius arc has the analytic radius and is invariant to subdivision',()=>{
  const whole=new EncoderOdometry(calibration),steps=new EncoderOdometry(calibration);
  const left=15*Math.PI/2,right=5*Math.PI/2;
  whole.update(left,right);
  for(let i=0;i<100;i++)steps.update(left/100,right/100);
  near(whole.pose.heading,Math.PI/2);near(whole.pose.x,10);near(whole.pose.y,10);
  near(steps.pose.x,whole.pose.x);near(steps.pose.y,whole.pose.y);near(steps.pose.heading,whole.pose.heading);
});

test('gyro fusion blends increments and does not pretend to know absolute heading',()=>{
  const odometry=new EncoderOdometry({...calibration,heading:1});
  const p=odometry.update(0,0,{gyroRate:.1,dt:.2,gyroWeight:.8});
  near(p.heading,1+.016);near(p.x,0);near(p.y,0);
  const encoderOnly=new EncoderOdometry(calibration);
  encoderOnly.update(3,1,{gyroRate:1,dt:.2,gyroWeight:0});
  near(encoderOnly.pose.heading,.2);
});

test('invalid calibration, readings and gyro periods are rejected before corrupting pose',()=>{
  for(const options of [{wheelDiameter:0},{ticksPerRevolution:1.2},{wheelbase:-1},{x:NaN},{heading:Infinity},{wheelDiameter:Number.MAX_VALUE}])assert.throws(()=>new EncoderOdometry(options),RangeError);
  const odometry=new EncoderOdometry();
  for(const reading of [[NaN,0],[0,Infinity],['3',0]])assert.throws(()=>odometry.update(...reading),RangeError);
  assert.throws(()=>odometry.update(0,0,{gyroRate:0,dt:0}),RangeError);
  assert.throws(()=>odometry.update(0,0,{gyroRate:0,dt:1}),RangeError);
  assert.throws(()=>odometry.update(0,0,{gyroRate:0,dt:.1,gyroWeight:2}),RangeError);
  assert.deepEqual(odometry.pose,{x:0,y:0,heading:0});
});

test('wheel PI compensates a weaker motor instead of accepting feed-forward speed error',()=>{
  const controller=new WheelPI();let speed=0;
  for(let i=0;i<300;i++)speed=controller.update(10,speed,.04)*30*.75;
  near(speed,10,.05);
  assert.ok(controller.integral>0);
  assert.ok(Math.abs(speed-10)<Math.abs(10*.75-10));
});

test('antiwindup keeps a saturated actuator bounded and recovers on stop/reverse',()=>{
  const controller=new WheelPI();
  for(let i=0;i<1000;i++)near(controller.update(100,0,.04),.7);
  near(controller.integral,0);
  assert.ok(controller.update(-5,0,.04)<0);
  near(controller.update(0,10,.04),0);near(controller.integral,0);
  near(controller.previousTarget,0);
  assert.ok(controller.update(5,0,.04)>0);
});

test('bad feedback and invalid periods reset PI output and integral to stop',()=>{
  for(const sample of [[NaN,0,.04],[10,Infinity,.04],[10,0,0],[10,0,-.1],[10,0,.6]]){
    const controller=new WheelPI();controller.update(10,0,.04);
    assert.equal(controller.update(...sample),0);assert.equal(controller.integral,0);
  }
  for(const options of [{kp:-1},{ki:NaN},{maxSpeed:0},{outputLimit:2}])assert.throws(()=>new WheelPI(options),RangeError);
});
