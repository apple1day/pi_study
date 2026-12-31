import { normalizeBoardId } from './board-profiles.js?v=1.16.0';

export const DESIGN_TEMPLATES = Object.freeze([
  {id:'blank',label:'空白设计',description:'只放一块主板，自由添加器件与接线。'},
  {id:'pir_led',label:'人体感应灯',description:'PIR 输入与 LED 联动，运行后可切换感应状态。'},
  {id:'ir_led',label:'红外障碍提示',description:'低电平有效的红外输入，驱动 LED 指示。'},
  {id:'camera_csi',label:'CSI 摄像头设计',description:'按主板版本选择专用相机接口和排线。'},
  {id:'camera_usb',label:'USB 摄像头设计',description:'分配 USB 接口，检查端口是否被占用。'},
  {id:'camera_motion',label:'摄像头＋人体感应',description:'规划相机连接，同时运行 PIR 与 LED 联动。'},
].map(Object.freeze));

const blankCode = '# 在左侧元件库选择器件，放到画布后连接电源、地和信号。\n# 点击元件查看参数；代码使用 BCM 编号。\n# 摄像头是专用接口设计，当前不采集视频。\n';
const sensorCode = (infrared=false) => `from gpiozero import DigitalInputDevice, LED
from time import sleep

# 感应器 OUT → GPIO17（物理11）；LED 经330Ω → GPIO27（物理13）。
# ${infrared?'红外模型为低电平有效，使用内部上拉。':'PIR 模型为5V供电、3.3V输出，高电平有效，使用内部下拉。'}
sensor = DigitalInputDevice(17, pull_up=${infrared?'True':'False'})
led = LED(27)
print("选择感应器，切换触发状态，观察 LED")
while True:
    led.value = sensor.value
    sleep(0.05)
`;

/** Independent initial documents, never a reference to a lesson or another design. */
export function createDesignDocument({board='pi4b',title='我的硬件设计',template='blank'}={}) {
  board = normalizeBoardId(board);
  if (!DESIGN_TEMPLATES.some(item=>item.id===template)) throw new Error('请选择有效的设计模板。');
  if (typeof title !== 'string' || !title.trim() || title.trim().length>80) throw new Error('设计名称需要1–80个字符。');
  const project={board,components:[],wires:[]};
  let code=blankCode;
  if (['pir_led','ir_led','camera_motion'].includes(template)) {
    const infrared=template==='ir_led';
    project.components.push(
      {id:'sensor1',type:infrared?'ir_sensor':'pir_sensor',x:650,y:100,props:{triggered:false,activeLow:infrared}},
      {id:'resistor1',type:'resistor',x:650,y:365,props:{ohms:330}},
      {id:'led1',type:'led',x:865,y:365,props:{color:'#ff5968',vf:1.9}},
    );
    const connections=[['sensor1:VCC',infrared?'pi:1':'pi:2'],['sensor1:GND','pi:6'],['sensor1:OUT','pi:11'],['pi:13','resistor1:A'],['resistor1:B','led1:A'],['led1:K','pi:9']];
    project.wires=connections.map(([from,to],i)=>({id:'design_wire_'+i,from,to,color:i===0?'#cf5a68':i===1||i===5?'#526171':'#4b8bb7'}));
    code=sensorCode(infrared);
  }
  if (['camera_csi','camera_usb','camera_motion'].includes(template)) {
    const combo=template==='camera_motion';
    project.components.push({id:'camera1',type:template==='camera_usb'?'usb_camera':'csi_camera',x:combo?870:745,y:combo?100:160,props:{port:'auto'}});
    if(combo)code+='\n# 相机连接仅用于设计，本段程序只控制感应灯，没有拍照或视频采集。\n';
  }
  return {version:1,lessonId:'blank',title:title.trim(),customDesign:true,code,project};
}
