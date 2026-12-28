import { Bench } from './bench.js?v=1.13.1';
import { encodeFrame, streamRGB } from './stream.js?v=1.13.1';

// UART is one 8N1 packet at a time. Model the link floor using bytes actually
// transferred. The JS interpreter and its scheduler are not an AVR cycle clock.
const uartBps=9600, spiBps=8000000;
export class MirrorBoard {
  constructor(kit, usb='usbL', route='rgb') {
    this.bench=new Bench(kit.diagram,kit.chips);
    const b=this.bench;
    b.set(usb,true);
    b.set('video',true);
    b.start(kit.sketch);
    this.direct=route==='rgb';
    for(let n=0;n<40 && b.runner.running && !b.runner.wait;n++) b.tick(0.01);
    if (b.fault || b.runner.error || b.runner.env.get('previous')!==3 ||
        !b.screens.L.visible || !b.screens.R.visible) throw Error('请检查主程序和两路屏幕接线');
    this.serial=null;
    this.clock=null;
  }

  get ready() { return this.serial===null; }
  // In direct mode a pair can be completed synchronously. In serial mode
  // advance() yields true just once after both RAM writes and SPI budget.
  submit(rgba,now) {
    if (!this.ready) return false;
    if (this.direct) return streamRGB(this.bench,rgba);
    const packet=encodeFrame(rgba);
    this.serial={packet,due:now+packet.length*10*1000/uartBps};
    return false;
  }

  advance(now) {
    const b=this.bench, transfer=this.serial;
    const dt=this.clock===null?0:Math.max(0,now-this.clock);
    this.clock=now;
    if (transfer?.packet && now>=transfer.due) {
      b.transmit(transfer.packet);
      transfer.packet=null;
      transfer.sent=b.sent;
      transfer.ack=b.finished[0];
      transfer.writeStart=now;
    }
    b.tick(dt/1000);
    if (b.fault || !b.runner.running) throw Error('仿真停止，请重新测试');
    if (!transfer || transfer.packet || b.finished[0]===transfer.ack) return false;
    if (transfer.done===undefined) {
      transfer.done=transfer.writeStart+(b.sent-transfer.sent)*8000/spiBps;
    }
    if (now<transfer.done) return false;
    this.serial=null;
    return true;
  }

  dispose() {
    this.serial=null;
    this.bench.reset();
  }
}
