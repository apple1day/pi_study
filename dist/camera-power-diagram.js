// Simplified XIAO ESP32-S3 Sense supply paths. Arrows show current flow,
// not the control wiring of the MOSFET or the pinout of a protection IC.
const ink='#193932', muted='#506666', idle='#adbfbe';
const usb='#1662a6', batt='#087655', charge='#a45808', error='#b42e32';
const tint=c=>({[usb]:'#e9f3fd',[batt]:'#e5f6ee',[charge]:'#fff2d7',[error]:'#ffedeb'}[c]||'#f4f7f7');
const label=(x,y,text,color=ink,size=15,weight=600)=>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${weight}">${text}</text>`;
const trace=(d,color,width=2)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const wire=(d,color)=>trace(d,color,color===idle?2:3.2);
const dot=(x,y,color)=>`<circle cx="${x}" cy="${y}" r="4" fill="${color}"/>`;
const arrow=(x,y,angle,color)=>color===idle?'':`<path transform="translate(${x} ${y}) rotate(${angle})" d="M-5 -5.5 6 0 -5 5.5Z" fill="${color}"/>`;
const box=(x,y,w,h,color)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" stroke="${color}" stroke-width="1.5" fill="${tint(color)}"/>`;
const block=(x,y,w,name,detail,color)=>box(x-w/2,y,w,54,color)
  +label(x,y+22,name,color===idle?ink:color,16,700)+label(x,y+43,detail,muted,14);
const ground=(x,y,color)=>trace(`M${x-10} ${y}h20m-16 4h12m-8 4h4`,color);
const resistance=n=>n<=0?'开路':n<1000?n+' Ω':+(n/1000).toFixed(2)+' kΩ';

function ccPin(x,index,value,selected,shorted) {
  const n=Number(value)||0;
  const color=shorted||n!==5100?error:selected?usb:muted;
  const symbol=n>0
    ? `<rect x="${x-5}" y="118" width="10" height="25" fill="${tint(color)}" stroke="${color}" stroke-width="2"/>`
    : `<g fill="white" stroke="${color}" stroke-width="2"><circle cx="${x}" cy="118" r="3"/><circle cx="${x}" cy="143" r="3"/></g>`;
  return label(x,81,'CC'+index,color,14,700)
    +trace(`M${x} 88v30m0 25v16`,color,selected?2.8:2)
    +symbol+ground(x,159,color)+label(x,189,resistance(n),color,14);
}

export function powerDiagram(config,reading,storage) {
  const host=storage==='usb';
  const plugged=!host&&config.usb;
  const pin=Number(config.orientation)===2?2:1;
  const shorted=Boolean(config.shortCC);
  const ccFault=shorted||(plugged&&!reading.ccOK);
  const usbOn=!host&&reading.source==='usb';
  const batteryOn=reading.source==='battery';
  const charging=!host&&reading.chargeMa>0;
  const supply=usbOn?usb:batteryOn?batt:idle;
  const input=usbOn||charging?usb:idle;
  const discharge=batteryOn?batt:idle;
  const charger=charging?charge:idle;
  const pack=charging?charge:discharge;
  const packColor=reading.packOK?pack:error;
  const soc=Math.max(0,Math.min(100,Math.round(Number(reading.soc)||0)));
  const inputState=host?'主机模式':!plugged?'未连接':ccFault?'CC 异常':reading.usbOK?'已接入':'输入异常';
  const portColor=ccFault||plugged&&!reading.usbOK?error:input;
  const status=usbOn?'USB 供电':batteryOn?'电池供电':'供电中断';
  const rdState=shorted?'CC 短接':host?'禁用输入':!plugged?'等待插入':ccFault?'识别失败':'识别通过';
  const absent=!reading.packOK&&!reading.trip;
  const packState=absent?'未接入':!reading.packOK?'已隔离':charging?'充电':batteryOn?'放电':'待机';
  const chargeState=charging?(reading.phase==='cv'?'恒压充电':reading.phase==='cc'?'恒流充电':'预充电'):
    reading.phase==='full'?'充满停充':usbOn&&reading.packOK?'暂停充电':'充电器';
  const description=`USB-C ${inputState}，CC1 ${resistance(Number(config.cc1)||0)}，CC2 ${resistance(Number(config.cc2)||0)}，${rdState}。${status}，电池${packState}${absent?'':'，剩余 '+soc+'%'}。`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 430 280" width="430" height="280"
    style="display:block;width:100%;height:auto;max-width:570px;margin:auto;background:white;border-radius:10px"
    role="img" aria-label="${description}" font-family="Arial, PingFang SC, Microsoft YaHei, Noto Sans CJK SC, sans-serif"
    text-anchor="middle" stroke-linecap="round" stroke-linejoin="round">
    <title>电源路径模拟</title><desc>${description}</desc>
    <rect width="430" height="280" rx="10" fill="white"/>
    <g>
      ${box(6,9,114,79,portColor)}
      ${label(63,32,'USB-C · 5 V',portColor===idle?ink:portColor,16,700)}
      ${label(63,53,inputState,portColor===idle?muted:portColor,14)}
      ${trace('M16 61H110','#cadae1',1)}
      ${ccPin(34,1,config.cc1,plugged&&pin===1,shorted)}
      ${ccPin(92,2,config.cc2,plugged&&pin===2,shorted)}
      ${shorted?wire('M34 102H92',error)+dot(34,102,error)+dot(92,102,error):''}
      ${box(6,215,114,54,portColor)}
      ${label(63,237,host?'U 盘模式':'检测 CC'+pin,ink,14)}
      ${label(63,258,rdState,portColor===idle?muted:portColor,15)}
    </g>
    <g>
      ${wire('M120 43H171',input)}
      ${wire('M171 43H207M226 43H264',usbOn?usb:idle)}
      <path d="M207 33V53L225 43Z" fill="${usbOn?usb:idle}"/>
      ${trace('M221 32H226V54H231',usbOn?usb:idle,2.5)}
      ${label(161,26,'VBUS',usbOn?usb:muted,14)}
      ${label(217,26,'D2',ink,14)}
      ${label(264,26,'VIN',supply===idle?muted:supply,14)}
      ${wire('M264 43H299M365 43H392V101',supply)}
      ${arrow(143,43,0,input)}${arrow(281,43,0,supply)}${arrow(392,85,90,supply)}
      ${block(332,16,66,'U3','降压',supply)}
      ${label(397,26,'3V3',supply===idle?muted:supply,14)}
      ${block(372,101,102,'ESP32-S3',host?'U 盘另供电':'主控与 TF',supply)}
      ${label(372,186,status,supply===idle?error:supply,15,700)}
    </g>
    <g>
      ${wire('M171 43V101',charger)}${wire('M171 155V186',charger)}
      ${arrow(171,76,90,charger)}${arrow(171,170,90,charger)}
      ${dot(171,43,input)}
      ${block(171,101,78,'U4',chargeState,charger)}
      ${wire('M171 186H264V155M264 101V43',discharge)}
      ${arrow(217,186,0,discharge)}${arrow(264,75,-90,discharge)}
      ${block(264,101,72,'Q1',usbOn?'关断':batteryOn?'导通':'电源开关',discharge)}
      ${dot(264,43,supply)}
      ${wire('M171 186V242H219M297 242H327',pack)}
      ${arrow(171,217,charging?90:-90,pack)}${arrow(312,242,charging?0:180,pack)}
      ${dot(171,186,pack)}${label(143,191,'BAT',pack===idle?muted:pack,14)}
      ${block(258,215,78,'PCM',reading.packOK?'保护板':absent?'未连接':'保护断开',packColor)}
      ${box(327,215,96,54,packColor)}
      ${label(375,237,absent?'未接电池':'1S · '+soc+'%',packColor===idle?ink:packColor,16,700)}
      <rect x="341" y="247" width="68" height="10" rx="3" fill="#d3e1df"/>
      <rect x="341" y="247" width="${absent?0:68*soc/100}" height="10" rx="3" fill="${packColor===idle?muted:packColor}"/>
    </g>
  </svg>`;
}
