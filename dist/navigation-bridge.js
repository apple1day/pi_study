import { navigationMission } from './navigation-model.js?v=1.16.0';
import { navigationWiringModel } from './navigation-sensors.js?v=1.16.0';

/** Narrow capability boundary: static mission + sensors in, visualization out. */
export function navigationCallbacks(world,circuit,onChange=()=>{}) {
  const stop = message => {
    world.navigationStop=message;circuit.reset();world.leftSpeed=0;world.rightSpeed=0;
    world.setStatus(message);onChange();throw new Error(message);
  };
  return {
    getNavigationMission:()=>navigationMission(world.config),
    readNavigationSensors:()=>{
      if(!world.sensors)throw new Error('当前实验没有编码器传感器。');
      if(world.navigationStop)stop(world.navigationStop);
      const wiring=navigationWiringModel(circuit.project);
      if(!wiring.validEncoders)stop('编码器接线异常：'+wiring.encoderErrors.join('；'));
      if(world.config.navigation.useImu&&!wiring.validImu)stop('IMU 接线异常：'+wiring.imuErrors.join('；'));
      if(circuit.evaluate().fault)stop('电气冲突：导航驱动已停止。');
      try{return world.sensors.read();}catch(error){stop(error.message);}
    },
    navigationPose:(...pose)=>{world.setEstimate(...pose);onChange();},
    navigationPath:path=>{world.setPath(path);onChange();},
    navigationStatus:text=>{world.setStatus(text);onChange();},
  };
}
