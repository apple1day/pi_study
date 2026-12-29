// Pi Lab estimates in simulated seconds. No media files or sound are created.
const PHOTO_MB=0.45, VIDEO_MB_S=0.45, RESERVE_MB=0.125;

export class Capture {
  constructor(circuit) {
    this.circuit=circuit;
    this.photos=0;
    this.flashUntil=0;
    this.abort();
  }
  abort() {
    if (this.recording && this.circuit.configs.get(2)?.mode==='out') this.circuit.setPin(2,0);
    this.recording=false;
    this.recordSeconds=0;
    this.media=null;
  }
  check() {
    const parts=this.circuit.project.components;
    const state=this.circuit.evaluate();
    const cam=parts.find(c=>c.type==='cam_module');
    const media=parts.filter(c=>['sd_card','usb_drive'].includes(c.type));
    const battery=parts.find(c=>c.type==='lipo_battery');
    const camera=state.components[cam?.id];
    if (!camera?.ready) throw Error(camera?.error || '缺少 Sense 摄像头扩展板。');
    if (media.length!==1) throw Error('请选择一个拍摄目标，TF 卡或 U 盘。');
    const target=media[0], drive=state.components[target.id];
    if (this.media && this.media!==target) throw Error('录像介质已更换。');
    if (!drive?.mounted) throw Error(drive?.error || '存储未就绪。');
    if (!state.captureLight) throw Error('拍摄前请点亮 D1 / GPIO2 串联限流电阻的前向 LED。');
    return {target,free:drive.freeMb,battery,level:state.components[battery.id].level};
  }
  write(mb,drain) {
    const {target,free,battery,level}=this.check();
    if (free<mb+RESERVE_MB) throw Error('存储空间不足，未保存。');
    if (level<=drain) throw Error('电池电量不足，未保存。');
    target.props.freeMb=free-mb;
    battery.props.level=level-drain;
  }
  photo() {
    if (this.recording) throw Error('录像中不能另拍照片。');
    this.write(PHOTO_MB,0.02);
    this.photos++;
    this.flashUntil=Date.now()+450;
    return {name:'IMG_'+String(this.photos).padStart(4,'0')+'.JPG',photos:this.photos};
  }
  start() {
    if (this.recording) throw Error('已经在录像。');
    const {target,free,level}=this.check();
    if (free<RESERVE_MB+0.1 || level<=0.01) throw Error('存储空间或电量不足，无法开始录像。');
    this.media=target;
    this.recording=true;
    this.recordSeconds=0;
    return {seconds:0};
  }
  tick(dt) {
    if (!this.recording) return;
    try {
      if (!Number.isFinite(dt) || dt<0) throw Error('无效时间增量。');
      this.write(dt*VIDEO_MB_S,dt*0.06);
      this.recordSeconds+=dt;
    } catch (error) {
      this.abort();
      throw Error('录像中断，未完成文件。'+error.message);
    }
  }
  stop() {
    if (!this.recording) throw Error('当前没有在录像。');
    this.tick(0); // Recheck power and media even for a stop between frames.
    const seconds=this.recordSeconds;
    this.abort();
    if (seconds<=0) throw Error('没有录到有效画面。');
    return {seconds};
  }
  state() {
    const parts=this.circuit.project.components, data=this.circuit.evaluate().components;
    const first=(...types)=>data[parts.find(c=>types.includes(c.type))?.id];
    return {photos:this.photos,recording:this.recording,recordSeconds:this.recordSeconds,
      storageFreeMb:Math.floor(first('sd_card','usb_drive')?.freeMb??0),
      batteryLevel:Math.round(first('lipo_battery')?.level??0)};
  }
}
