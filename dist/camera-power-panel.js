import { powerConfig, powerDefaults } from './camera-power.js?v=1.16.1';
import { powerDiagram } from './camera-power-diagram.js?v=1.16.1';

const $ = id => document.getElementById(id);
const put = (id,value) => {
  if ($(id).textContent!==value) $(id).textContent=value;
};
const fmt = n => Number(n.toFixed(n<1?2:1)).toString();
const duration = min => min>=60 ? Math.floor(Math.round(min)/60)+' 小时 '+Math.round(min)%60+' 分' :
  min>=1 ? Math.floor(min)+' 分' : Math.floor(min*60)+' 秒';

// Battery SOC belongs to the wired LiPo component, never to a second copy
// of the battery inside the panel. Imported drafts use the same whitelist.
export function powerSettings(raw) {
  const {soc,...settings}=powerConfig(raw);
  return settings;
}

export function powerPanel(change) {
  const controls=Array.from($('cameraPowerPane').querySelectorAll('[data-power]'));
  function choices(id,values,format) {
    for (const n of values) $(id).add(new Option(format(n),String(n)));
  }
  for (const id of ['powerCC1','powerCC2'])
    choices(id,[5100,0,1000,2550,10000],n=>n?n/1000+' kΩ':'开路');
  choices('powerRate',[0.2,0.5,1,2],n=>n+'C');
  choices('powerLimit',[100,500,1500,3000],n=>n+' mA');
  choices('powerSpeed',[1,10,60,600],n=>n+'×');
  for (const el of controls) {
    el.addEventListener(el.type==='range'?'input':'change',()=>{
      if (el.type==='number' && (!el.value || !el.checkValidity())) {
        el.value=el.defaultValue;
        return;
      }
      change({[el.dataset.power]:el.type==='checkbox'?el.checked:el.value});
    });
  }
  $('powerReset').onclick=()=>change(powerDefaults(),true);
  $('powerDemoCharge').onclick=()=>change({connected:true,usb:true,soc:50,speed:60,
    cc1:5100,cc2:5100,shortCC:false,orientation:1,fault:'none'},true);
  $('powerDemoLow').onclick=()=>change({...powerDefaults(),soc:25,speed:60},true);
  let lastDiagram='';
  return function draw(state,capture,runner) {
    if (!state.energy || $('cameraPowerPane').hidden) return;
    const {config:c,storage,packWired}=state.energy;
    const host=storage==='usb', present=c.connected && packWired;
    const r=capture.readPower(state);
    if (state.fault && r.source!=='off') {
      Object.assign(r,{source:'off',usbOK:false,packOK:false,mw:0,loadMa:0,chargeMa:0,batMa:0,
        usbMa:0,phase:'off',trip:'电路故障',warning:'请检查电路接线，已暂停充放电',state:'断电'});
    }
    for (const el of controls) {
      const value=c[el.dataset.power];
      if (el.type==='checkbox') el.checked=value;
      else if (el.type==='number') {
        if (document.activeElement!==el) el.value=el.defaultValue=String(value);
      } else if (el.value!==String(value)) {
        el.value=String(value);
      }
    }
    for (const id of ['powerDemoCharge','powerDemoLow','powerReset','powerCapacity'])
      $(id).disabled=capture.recording;
    $('powerDemoCharge').disabled=host||capture.recording;
    $('powerUSB').disabled=host;
    $('powerSoc').disabled=!present;
    const off=r.source==='off';
    const phase=off?'停机':{standby:'待机',photo:'拍照',video:'录像'}[capture.mode];
    put('powerMode',phase+(runner.paused?' · 暂停':''));
    put('powerWatts',fmt(r.mw)+' mW');
    put('powerCurrent',fmt(r.loadMa)+' mA 等效');
    put('powerSource',off?'断电':r.state);
    put('powerCharge',r.chargeMa?'充电 '+fmt(r.chargeMa)+' mA':r.batMa>0?'放电 '+fmt(r.batMa)+' mA':
      r.trip || (present?'电池 0 mA':'未接电池'));
    put('powerRemaining',present?fmt(r.mAh)+' mAh':'未接入');
    put('powerVoltage',present?r.volts.toFixed(2)+' V · '+c.soc.toFixed(2)+'%':'检查 BAT±');
    put('powerCapacityLabel',c.capacity+' mAh');
    put('powerSocLabel',present?c.soc.toFixed(1)+'%':'—');
    $('powerFill').style.width=(present?c.soc:0)+'%';
    $('powerFill').classList.toggle('low',off||c.soc<=r.reserve);
    put('powerStandbyTime',r.packOK?duration(r.standbyMinutes):'—');
    put('powerVideoTime',r.packOK?fmt(r.videoMinutes)+' 分':'—');
    for(const [id,mode] of [['Standby','standby'],['Photo','photo'],['Video','video']]){
      const field='power'+id+'Load';
      put(field,fmt(3.7*c[mode])+' mW');
      $(field).parentElement.classList.toggle('pw-active',!off && capture.mode===mode);
    }
    put('powerShots',r.packOK?r.photos.toLocaleString('zh-CN')+' 张':'—');
    put('powerInput',r.usbOK?'5 V · '+fmt(r.usbMa)+' mA 输入':host?'USB Host 隔离':'VBUS 无输入');
    put('powerBudget','允许充电 '+fmt(r.allowedChargeMa)+' mA · 板载恒流约 109 mA');
    const warning=[r.trip,r.warning,c.connected&&!packWired?'电池未正确接入 BAT±，检查接线和保护板':'',
      host&&!c.usb?'U 盘占用 USB Host，切回 TF 卡可测试 Type-C 输入':'',
      off&&!r.trip?'无可用电源，检查 Type-C 或电池连接':''].filter(Boolean).join('。');
    put('powerAlert',warning);
    $('powerAlert').hidden=!warning;
    put('powerHint',host?'主控与独立升压支路共用电池。按整机电流估算，可在下方修改负载。':
      c.usb?'蓝色为 USB 供电，橙色为充电，绿色为放电。翻转插头可切换 CC 引脚。':
      '绿色为电池放电路径。点「50% 充电」可查看 USB 供电与充电分流。');
    const svg=powerDiagram(c,r,storage);
    if (lastDiagram!==svg) {
      $('powerDiagram').innerHTML=svg;
      lastDiagram=svg;
    }
  };
}
