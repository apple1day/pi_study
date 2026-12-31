// Electrical and software prerequisites for both Sense storage presets.
// The solver supplies real net membership. Interface groups model factory
// connectors, not a single wire capable of carrying the whole bus.
export function senseModel({ pins, board, parts, endpoints, same, wired, propsOf,
  gndRef, p3Ref, batteries, addSource, diagnostic, configs }) {
  const ports = new Map(pins.filter(p=>p.senseNet).map(p=>[p.senseNet,'pi:'+p.physical]));
  const sense = ports.has('BAT') && (!board || board === 'xiao_s3');
  const port = name => ports.get(name);
  const partsOf = type => parts.filter(c=>c.type===type);
  // Reject a correct pair with an extra GPIO, rail, or another device on it.
  const pair = (a,b) => same(a,b) && endpoints.every(e=>e===a || e===b || !same(a,e));
  const cells = partsOf('lipo_battery');
  const cell = cells.length===1 && cells[0];
  const rail = sense && cell && batteries.get(cell.id)?.valid && same(cell.id+':P',port('BAT'));
  const blocks = partsOf('usb_power');
  const power = blocks.length===1 && blocks[0];
  const powerProps = power && propsOf(power);
  const batOK = rail && endpoints.every(e=>!same(e,port('BAT')) ||
    [cell.id+':P',port('BAT'),power && power.id+':IN'].includes(e));
  const boost = batOK && power && same(power.id+':IN',port('BAT')) &&
    same(power.id+':GND',gndRef) && powerProps.enabled===true &&
    powerProps.protected===true && powerProps.isolated===true &&
    powerProps.overcurrent===false && !wired(port('VBUS_IN'));
  const outPin = power && power.id+':OUT';
  const safeOut = boost && endpoints.every(e=>!same(e,outPin) || e===outPin ||
    partsOf('usb_drive').some(d=>e===d.id+':VCC'));
  if (safeOut) addSource(outPin,5,1,'usb_power',power.id);
  const missingBattery = sense && !batOK && parts.some(c=>
    ['cam_module','usb_power','usb_drive','sd_card','lipo_battery'].includes(c.type));
  const unsafe = !!(sense && ((power && wired(port('VBUS_IN'))) || (boost && !safeOut) ||
    (rail && !batOK)));
  if (unsafe) diagnostic('error','SENSE_BACKFEED','检查供电。5V 只到 USB-A 1 脚，板端 VBUS 断开。电池只到 BAT+ 和升压输入。');
  if (missingBattery)
    diagnostic('error','SENSE_BAT','核对受保护的电池、BAT± 极性、共地与电量。');

  function evaluate(c,out,voltage,fault) {
    const p=propsOf(c), pin=t=>c.id+':'+t;
    const fail=(code,message)=>{
      out.error=message;
      out.stage=code;
      diagnostic('error',code,c.id+' · '+message,c.id);
    };
    if (c.type==='usb_power') {
      out.on=out.connected=!!safeOut && !fault;
      out.voltage=out.on?5:null;
      if (!out.on) fail('USB_POWER',p.overcurrent?'过流保护已关断 VBUS。':'核对 BAT 输入、共地、升压使能、限流及 VBUS 隔离。');
      return;
    }
    const cam=c.type==='cam_module', usb=c.type==='usb_drive';
    const grounded=same(pin('GND'),gndRef);
    const supply=voltage(pin('VCC'));
    out.voltage=grounded?supply:null;
    out.on=out.connected=out.powered=false;
    if (cam) out.ready=false;
    else {
      out.mounted=false;
      out.freeMb=Number.isFinite(p.freeMb)?Math.max(0,Math.min(p.freeMb,32768)):0;
    }
    if (!sense) return fail('SENSE_BOARD','请选择 XIAO ESP32-S3 Sense 并加载新版接线。');
    if (fault || !batOK) {
      out.voltage=null;
      return fail('SENSE_INPUT','检查 BAT±、电量和电路故障。');
    }
    if (cam) {
      out.powered=grounded && pair(pin('VCC'),port('CAM'));
      // Multiple rails on this harness. No single sensor VCC reading.
      out.voltage=null;
      if (!out.powered) return fail('CAM_SUPPLY','通过 Sense 扩展座供电并共地，禁止电池直供。');
      if (!pair(pin('SCCB'),port('SCCB')) || !pair(pin('DVP'),port('DVP')))
        return fail('CAM_BUS','需要 SCCB 控制和 DVP 图像总线，检查扩展座及排线。');
      out.on=out.connected=out.ready=true;
      return;
    }
    if (usb) {
      out.powered=!!safeOut && grounded && pair(pin('VCC'),outPin) && supply>=4.75 && supply<=5.25;
      if (!out.powered) return fail('USB_SUPPLY','需要隔离的 5V VBUS、限流保护与公共地。');
      if (!pair(pin('DP'),port('DP')) || !pair(pin('DN'),port('DN')))
        return fail('USB_BUS','USB-A 3 脚 D+ 接 IO20，2 脚 D− 接 IO19，禁止并接 GPIO。');
      if (p.host!==true) return fail('USB_HOST','启用 USB Host 并释放 USB Serial/JTAG 占用的 PHY。');
      if (p.present!==true) return fail('USB_REMOVED','U 盘已拔出，写入中断。');
      if (p.enumerated!==true) return fail('USB_ENUM','设备枚举未成功。');
      if (p.msc!==true) return fail('USB_MSC','未绑定 MSC 驱动，需兼容 BOT / SCSI。');
    } else {
      out.powered=grounded && same(pin('VCC'),p3Ref) && supply>=3 && supply<=3.6;
      if (!out.powered) return fail('SD_SUPPLY','TF 卡槽需要 3V3 和公共地。');
      const spi=[['CLK',7],['D0',8],['CMD',9]];
      if (!pair(pin('CS'),port('CS')) || !spi.every(([t,n])=>
        !configs.has(n) && pair(pin(t),'pi:'+pins.find(x=>x.num===n)?.physical)))
        return fail('SD_BUS','检查 SPI 7/8/9 和 CS 21，释放 GPIO 占用。');
    }
    if (p.fat!==true) return fail(usb?'USB_FAT':'SD_FAT','无法挂载 FAT 分区，不自动格式化。');
    if (usb && p.writable!==true) return fail('USB_READONLY','介质只读，禁止拍摄。');
    out.stage='mounted';
    out.on=out.connected=out.mounted=true;
    if (out.freeMb<=0) diagnostic('warning','STORAGE_FULL',c.id+' · 存储空间已满。',c.id);
  }
  // Validate the dedicated forward LED, not an arbitrary lit LED elsewhere.
  function indicator(outputs) {
    if (!sense) return false;
    const ledPin = 'pi:'+pins.find(p=>p.num===4).physical;
    return partsOf('led').some(led=>outputs[led.id]?.on && same(led.id+':K',gndRef) &&
      partsOf('resistor').some(r=>Number(propsOf(r).ohms)>=220 &&
        [['A','B'],['B','A']].some(([a,b])=>pair(ledPin,r.id+':'+a) && pair(led.id+':A',r.id+':'+b))));
  }
  return {unsafe:unsafe||missingBattery,evaluate,indicator};
}
