import test from 'node:test';
import assert from 'node:assert/strict';
import {RoverWorld,validateRoverConfig} from '../dist/rover-world.js';

const config=(extra={})=>({scenario:'path',leftMotorId:'left',rightMotorId:'right',sensorId:'sonar',map:['000000','000100','000000','000000'],start:{row:1,col:1,heading:0},goal:{row:2,col:4},cellSize:25,maxSpeed:30,wheelBase:16,radius:8,...extra});
test('map validation rejects invalid geometry, occupied start and invalid motor identifiers',()=>{
  assert.equal(validateRoverConfig(undefined),undefined);
  for(const c of [config({map:['00','000','000']}),config({start:{row:1,col:3}}),config({radius:13}),config({leftMotorId:'pi:3'}),config({rightMotorId:'left'})])assert.throws(()=>validateRoverConfig(c));
});
test('wheel commands alone drive pose; positive left-minus-right turns clockwise',()=>{
  const world=new RoverWorld(config());world.step(.5,0,0);assert.equal(world.x,37.5);
  world.step(.5,.5,.5);assert.ok(Math.abs(world.x-45)<1e-9);assert.equal(world.y,37.5);
  world.step(.5,-.5,.5);assert.ok(world.heading<0);assert.ok(Math.abs(world.x-45)<1e-9);
  world.step(.5,.5,-.5);assert.ok(Math.abs(world.heading)<1e-9);
});
test('sonar follows heading, approaches obstacles and collision never tunnels through them',()=>{
  const world=new RoverWorld(config());assert.ok(Math.abs(world.distanceCm-29.5)<1e-8);
  world.step(.5,1,1);assert.ok(world.distanceCm<15);
  for(let i=0;i<20;i++)world.step(.5,1,1);
  assert.ok(world.x<=67);assert.ok(world.x>66);assert.equal(world.collisionCount,1);
  world.step(.5,-1,-1);assert.ok(world.x<60);assert.equal(world.contact,false);
});
test('arena snapshots and planned paths cannot mutate the map or make the car move',()=>{
  const world=new RoverWorld(config()),arena=world.getArena();arena.grid[0][0]=1;assert.equal(world.getArena().grid[0][0],0);
  const path=[[1,1],[2,1],[2,2]];world.setPath(path);path[0][0]=9;assert.equal(world.path[0][0],1);
  world.step(.5,0,0);assert.equal(world.x,37.5);assert.throws(()=>world.setPath([[1,3]]));
  world.configure(undefined);assert.throws(()=>world.getArena());
});
test('reset restores start, clears route and telemetry, and world boundaries are solid',()=>{
  const world=new RoverWorld(config({start:{row:0,col:0,heading:Math.PI}}));
  for(let i=0;i<10;i++)world.step(.5,1,1);assert.ok(world.x>=8);assert.equal(world.collisionCount,1);
  world.setPath([[0,0]]);world.reset();assert.equal(world.x,12.5);assert.equal(world.elapsed,0);assert.equal(world.path.length,0);assert.equal(world.collisionCount,0);
});
