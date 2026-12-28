// Circuit and firmware share the same diagram.json, pin names and sketch.ino as the Wokwi kit.
import { CRunner } from '../c-runner.js?v=1.13.0';
import { TFT, driver } from './tft.js?v=1.13.0';
import { geometry } from './parts/geometry.js?v=1.13.0';

export const kinds = {
  'wokwi-arduino-uno':'uno', 'wokwi-ili9341':'ili9341', 'wokwi-slide-switch':'switch',
  'wokwi-potentiometer':'pot', 'wokwi-resistor':'resistor', 'wokwi-led':'led',
  'wokwi-pushbutton':'button', 'chip-temple':'temple', 'chip-bridgecam':'camera'
};
export const types = {
  uno:'uno', lcdL:'ili9341', lcdR:'ili9341', armL:'temple', armR:'temple', cam:'camera',
  video:'switch', usbL:'switch', usbR:'switch', extend:'switch', source:'switch',
  shutter:'button', res:'resistor', led:'led', sensor:'pot', batL:'pot', batR:'pot'
};
const sides = ['L', 'R'];
const cameraScene = '333333333333333933333993339993333993398889333333388888939933888888898893111111111111222222222222';
const digital = n => 'uno:' + (n < 14 ? n : 'A' + (n - 14));
const GND = 'uno:GND.1';
const VCC = 'uno:5V';
const io = (v, min, max) => Math.min(max, Math.max(min, Math.round(Number(v) || 0)));

export function terminals(chips) {
  return new Set(Object.entries(types).flatMap(([id,type]) =>
    (chips[type]?.pins || Object.keys(geometry[type].pins)).filter(Boolean).map(pin=>id+':'+pin)));
}

export function validate(diagram, pins) {
  if (!Array.isArray(diagram?.parts) || !Array.isArray(diagram.connections) ||
      diagram.connections.length > 180) throw Error('请导入本实验导出的 diagram.json');
  if (diagram.parts.length>80 || diagram.parts.some(p=>!Number.isFinite(p?.left) ||
      !Number.isFinite(p.top) || Math.abs(p.top)>4096 || Math.abs(p.left)>4096 ||
      (p.attrs!=null && (typeof p.attrs!=='object' || Array.isArray(p.attrs))) || p.rotate)) {
    throw Error('仅支持有效的未旋转元件坐标');
  }
  const components = diagram.parts.filter(p=>p.type!=='wokwi-text');
  for (const [id,type] of Object.entries(types)) {
    const match = components.filter(part=>part.id===id);
    if (match.length !== 1 || kinds[match[0].type] !== type) throw Error('缺少或更换了元件 ' + id);
  }
  if (components.length !== Object.keys(types).length) throw Error('仅支持本实验的 17 个器件');
  for (const wire of diagram.connections) {
    if (wire?.[3]!==undefined && (!Array.isArray(wire[3]) || wire[3].length>50 ||
        wire[3].some(x=>typeof x!=='string' || !/^(?:[*]|[hv]-?[0-9]{1,5}(?:[.][0-9]+)?)$/.test(x)))) {
      throw Error('导线路径应使用 h、v 或 * 指令');
    }
    if (wire?.[2]!==undefined && (typeof wire[2]!=='string' || !/^(?:[a-z]+|#[0-9a-f]{6})$/i.test(wire[2]))) throw Error('导线颜色无效');
    if (!Array.isArray(wire) || !pins.has(wire[0]) || !pins.has(wire[1]) || wire[0]===wire[1]) {
      throw Error('接线端子无效，请检查 diagram.json');
    }
  }
}

// Electrical nodes are rebuilt from wires and physical switch contacts, never from screen mode.
function netlist(wires, controls) {
  const parent = new Map();
  function root(p) {
    while (parent.has(p)) p = parent.get(p);
    return p;
  }
  function join(a,b) {
    const x=root(a), y=root(b);
    if (x !== y) parent.set(x,y);
  }
  join(GND,'uno:GND.2'); join(GND,'uno:GND.3');
  join('uno:A4','uno:A4.2'); join('uno:A5','uno:A5.2');
  for (const [a,b] of wires) join(a,b);
  for (const [id,type] of Object.entries(types)) {
    if (type==='switch') join(id+':2', id+(controls[id] ? ':3' : ':1'));
  }
  join('shutter:1.l','shutter:1.r'); join('shutter:2.l','shutter:2.r');
  if (controls.shutter) join('shutter:1.l','shutter:2.l');
  return (a,b) => root(a) === root(b);
}

// Restricted library calls. Circuit inputs remain digitalRead/analogRead in the actual sketch.
class Sketch extends CRunner {
  *call(node) {
    const name = node.name.name;
    if (!Object.hasOwn(this.peripherals, name)) return yield* super.call(node);
    const fn = this.peripherals[name];
    this.checkArgs(name,node.args,fn.length,fn.length);
    const args=[];
    for (const arg of node.args) args.push(yield* this.evaluate(arg));
    for (let i=0; i<args.length; i++) {
      if (name === 'label' && i === 5) {
        if (typeof args[i] !== 'string' || args[i].length > 128) this.fail('label 需要 128 字符以内的字符串');
      } else args[i] = Math.trunc(this.number(args[i]));
    }
    return fn(...args) ?? 0;
  }
}

export function pattern(extended, index, test) {
  const x=index%12, y=Math.floor(index/12);
  if (extended) return y >= 7 - (x*3+1)%7 ? 3 : 1;
  if (test) return x < 4 ? 4 : x < 8 ? 2 : 1;
  return (Math.floor(x/2)+Math.floor(y/2))%2 ? 5 : 3;
}

export class Bench {
  constructor(diagram, chips) {
    this.pins=terminals(chips);
    validate(diagram,this.pins);
    this.diagram=structuredClone(diagram);
    this.controls={};

    for (const part of diagram.parts) {
      if (types[part.id]==='pot') this.controls[part.id]=io(part.attrs?.value,0,1023);
      if (types[part.id]==='switch') this.controls[part.id]=part.attrs?.value==='1';
    }

    this.screens={L:new TFT(),R:new TFT()};
    this.reset();
  }
  reset() {
    this.runner?.stop();
    this.cells={L:{charge:818,set:-1},R:{charge:818,set:-1}};
    this.logs=[]; this.traces=[]; this.sent=0; this.accepted={L:0,R:0};
    this.frames=[null,null]; this.pendingAck=[null,null]; this.finished=[0,0]; this.pending=[]; this.generation=0;
    this.cameraIndex=96; this.pixelCount=0; this.camExposure=0;
    this.nextSample=0.1; this.runner=null;
    this.screens.L.reset(); this.screens.R.reset();
    this.refresh();
  }
  log(message) {
    this.logs.push(message.trimEnd());
    if (this.logs.length>60) this.logs.shift();
  }
  refresh() {
    this.ohms=io(this.diagram.parts.find(p=>p.id==='res').attrs?.value || 330,1,1000000);
    this.same=netlist(this.diagram.connections,this.controls);
    this.sources = [[GND,0],[VCC,1023],['uno:3.3V',675]];
    for (const id of ['batL','batR','sensor']) {
      this.sources.push([id+':SIG', this.powered(id) ? this.controls[id] : 0]);
    }
    for (const side of sides) {
      const id='arm'+side, cell=this.cells[side];
      cell.power=this.powered(id);
      cell.plug=cell.power && this.same(id+':USB_N',GND);
      this.sources.push([id+':PRESENT_N',cell.plug ? 0 : 1023],
        [id+':SOC',cell.power ? cell.charge : 0],[id+':CHG',cell.plug && cell.charge<1023 ? 1023 : 0]);
    }
    this.sources.push(['cam:PIX',null]);
    this.problems=[];
    const drivers=new Set([8,9,10,11,13]);
    for (const [pin,cfg] of this.runner?.pinConfig || []) if (cfg.mode==='out') drivers.add(pin);
    for (const pin of drivers) this.sources.push([digital(pin),null]);
    for (let i=0;i<this.sources.length;i++) {
      for (let j=0;j<i;j++) {
        const a=this.sources[i][0], b=this.sources[j][0];
        if (this.same(a,b)) this.problems.push('输出冲突：'+a+' ↔ '+b);
      }
    }
    if (this.same('led:A',digital(7)) && this.same('led:C',GND)) this.problems.push('LED 缺少串联限流电阻');
    this.fault=this.problems.length>0;
    for (const side of sides) {
      const id='lcd'+side;
      if (!this.powered(id)) this.problems.push(id+' 缺少 5V 或 GND');
      for (const [name,pin] of [['SCK',13],['MOSI',11]]) {
        if (!this.same(id+':'+name,digital(pin))) this.problems.push(id+' '+name+' 未接 D'+pin);
      }
      for (const pin of ['CS','D/C']) {
        if (!Array.from({length:20},(_,i)=>digital(i)).some(p=>this.same(id+':'+pin,p))) {
          this.problems.push(id+' '+pin+' 悬空');
        }
      }
      if (!this.powered('arm'+side)) this.problems.push('arm'+side+' 供电断开');
    }
    if (!this.powered('cam')) this.problems.push('相机供电断开');
  }
  powered(id) { return this.same(id+':VCC',VCC) && this.same(id+':GND',GND); }
  read(endpoint, fallback=0) {
    for (const [pin,value] of this.sources) {
      if (value !== null && this.same(endpoint,pin)) return value;
    }
    if (this.same(endpoint,'cam:PIX')) {
      return this.cameraIndex<96 && this.powered('cam')
        ? Math.floor(Number(cameraScene[this.cameraIndex])*this.camExposure/9) : 0;
    }
    for (const [pin,value] of this.runner?.pinValues || []) {
      if (this.runner.pinConfig.get(pin)?.mode==='out' && this.same(endpoint,digital(pin))) return Math.round(value*1023);
    }
    return fallback;
  }
  input(pin) {
    return this.read(digital(pin), this.runner?.pinConfig.get(pin)?.pull==='up' ? 1023 : 0) >= 512 ? 1 : 0;
  }
  snapshot() {
    const copy=structuredClone(this.diagram);
    for (const p of copy.parts) {
      if (p.type==='wokwi-potentiometer' || p.type==='wokwi-slide-switch') {
        p.attrs={...p.attrs,value:p.type==='wokwi-potentiometer' ? String(this.controls[p.id]) : (this.controls[p.id]?'1':'')};
      }
    }
    return copy;
  }
  set(id, value) {
    const isPot=types[id]==='pot';
    if (!isPot && types[id]!=='switch' && id!=='shutter') throw Error('无效输入');
    this.controls[id]=isPot ? io(value,0,1023) : Boolean(value);
    this.refresh();
  }
  sample() {
    for (const side of sides) {
      const cell=this.cells[side];
      if (!cell.power) continue;
      const setting=this.read('arm'+side+':SET');
      if (Math.abs(setting-cell.set)>2 || cell.set<0) {
        cell.set=setting; cell.charge=setting;
      } else cell.charge=io(cell.charge+(cell.plug ? 12 : -3),0,1023);
    }
    this.refresh();
  }
  setPin(pin,value) {
    if (!this.powered('cam') || this.runner.pinConfig.get(pin)?.mode!=='out') return;
    const trig=this.same('cam:TRIG',digital(pin)), clk=this.same('cam:CLK',digital(pin));
    if (trig && !!value !== this.trigger) {
      this.trigger=!!value;
      this.camExposure=this.read('cam:EXP');
      this.cameraIndex=value ? 0 : 96;
      if (value) this.pixelCount=0;
    }
    if (clk) {
      if (value && !this.clock && this.cameraIndex<96) {
        this.cameraIndex++; this.pixelCount++;
      }
      this.clock=!!value;
    }
  }
  get ledCurrent() {
    const series = (a,b) => this.same('res:'+a,'led:A') && this.read('res:'+b)>=512;
    if (this.fault || !this.same('led:C',GND) || !(series(1,2)||series(2,1))) return 0;
    return 1000*(5-2)/this.ohms;
  }
  send(cs,dc,data,bytes) {
    if (this.fault) return;
    this.sent+=bytes.length;
    let targets='';
    for (const side of sides) {
      const id='lcd'+side;
      if (!this.powered(id) || !this.same(id+':CS',digital(cs)) || !this.same(id+':D/C',digital(dc)) ||
          !this.same(id+':SCK',digital(13)) || !this.same(id+':MOSI',digital(11))) continue;
      const tft=this.screens[side];
      for (const byte of bytes) tft.write(data,byte);
      targets+=side;
      this.accepted[side]+=bytes.length;
    }
    this.traces.push({cs,dc,data,targets,bytes:bytes.length,head:bytes.slice(0,4)});
    if (this.traces.length>30) this.traces.shift();
  }
  transmit(text) {
    const packet=/^([ME])([0-7]{96})$/.exec(text);
    if (!packet) throw Error('需要 M 或 E 加 96 个 RGB111 数字');
    this.pending.push(packet);
  }
  start(code) {
    this.reset();
    this.trigger=false; this.clock=false;
    const screen=driver((...args)=>this.send(...args));
    const runner=this.runner=new Sketch({
      configurePin:()=>this.refresh(),
      readPin:pin=>this.input(pin),
      readPinVoltage:pin=>this.read(digital(pin))/1023,
      setPin:(pin,val)=>this.setPin(pin,val),
      log:msg=>this.log(msg)
    },{cpp:true});
    runner.boardConstants={ isPi:false, LED_BUILTIN:13 };
    runner.maxMillisPerTick=14;
    runner.peripherals={
      ...screen,
      startPort:()=>{ this.port=true; },
      receiveFrame:()=>{
        if (this.port && this.pending.length) {
          const [,channel,frame]=this.pending.shift();
          const index=channel==='M'?0:1;
          this.frames[index]=frame;
          this.pendingAck[index]=[this.screens.L.revision,this.screens.R.revision];
          this.log('RX '+channel+' · 96 px');
          this.generation=(this.generation+1)%1000;
        }
        return this.generation;
      },
      // Count both completed 96-block TFT writes, never queue insertions.
      frameDone:index=>{
        const start=this.pendingAck[index];
        if (!start) return;
        this.pendingAck[index]=null;
        if (sides.every((side,i)=>this.screens[side].visible &&
            this.screens[side].revision-start[i]>=96*17*17)) {
          this.finished[index]++;
          this.log('FRAME_DONE '+(index?'E':'M'));
        }
      },
      framePixel:(display,index,test)=>{
        if (display<0 || display>1 || index<0 || index>=96) return 0;
        return Number(this.frames[display]?.[index] ?? pattern(display,index,test));
      },
      report:(mode,l,r,exp)=>this.log('MODE='+mode+'  A0='+l+'  A1='+r+'  A2='+exp)
    };
    this.port=false;
    runner.start(code);
    this.tick(0);
  }
  tick(seconds) {
    if (!this.runner?.running || this.runner.paused || this.fault) return;
    while (this.runner.time+seconds>=this.nextSample) {
      this.sample();
      this.nextSample++;
    }
    this.runner.tick(seconds);
  }
}
