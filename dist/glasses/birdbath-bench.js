// All nodes are virtual diagnostic locations, not manufacturer test-pad designators.
import { drawProbe } from './birdbath-probe.js';
export function mountBench(host, initial, set, jump) {
  const $ = id => host.querySelector('#hw-' + id);
  const presets = [
    ['基准点亮','vin',{}], ['插上线没电','cc',{cc:false}],
    ['有电无画面','dp',{cable:'charge'}], ['板端掉压','vin',{resistance:1.1}],
    ['电源限流','src',{limit:500}], ['未读到 EDID','dp',{aux:false}],
    ['训练失败','dp',{training:false}], ['高刷黑屏','dp',{hz:90,laneRate:2.7}],
    ['右屏不亮','right',{right:false}], ['右屏亮但不可见','opticsR',{opticsR:false}]
  ];
  const points = {
    src: ['源端供电','USB-C 源端 VBUS 对 GND','先验证主机能带动一台已知正常的 USB-C 显示器。测功耗时选明确支持 DP Alt Mode 透传的仪表，再移除仪表直连作对照。','主机端口能力、供电上限、是否有过流重启。电流表接入后才黑屏时，先排除仪表。'],
    cc: ['连接检测','CC1 / CC2 与 PD 协商','用支持抓取 DP Alt Mode 的 USB PD 分析仪看连接方向和模式协商。普通功率表读不到这些报文。','同一条短线换插头方向复测。只有受电下拉不能请求 DP 模式，成品板不另加 CC 电阻。'],
    vin: ['驱动板输入','板端 VBUS 对板端 GND','仅在厂家明确标出的输入和地测点测直流电压。没有测点时使用支持视频透传的专用测试夹具。记录相同亮度、同一负载下的源端和板端电压。','先用短线直连。若降亮度后稳定，核对供电、接触电阻和实际启动电流。不要向输入口并接第二路电源。'],
    dp: ['视频接收','DP 输入与显示器枚举','在 Mac 的系统信息中打开「图形卡／显示器」，或在终端执行 system_profiler SPDisplaysDataType。先核对外接屏和 1080p60，进阶再查 EDID、DPCD 和训练日志。','无枚举先查 DP 能力与线缆。能枚举但高刷黑屏时，先恢复 60 Hz、2D、短线直连，去掉转接坞。'],
    left: ['左屏接口','驱动板左路 → 原配转接 → 左屏','断电后按厂商 L / R 标识、1 脚方向与扣合方式装好原装线束。上电用固定校准图，遮挡另一眼的观察窗口，检查左眼。','左右同时黑先查公共供电和 DP。单侧故障先拍照记录连接器方向，断电复座，只有厂家确认可互换才交叉排查。'],
    right: ['右屏接口','驱动板右路 → 原配转接 → 右屏','两眼显示同一校准图，逐眼检查。若厂家提供模块自检或屏状态，先读取右路状态，再断电检查原配转接件和接口损伤。','主机识别到显示器不能证明右屏点亮。万用表无法判定 MIPI 数据，未知端子不要送电、短接或盲测。'],
    opticsL: ['左眼光路','左眼出瞳与眼位','使用低亮度校准图，在正常观察位置微调高度和前后距离，确认四角、中心十字及文字能否同时看清。','单眼移动后能找到画面，优先检查眼位、鼻托高度和模组偏移。避免直视裸微显示器。'],
    opticsR: ['右眼光路','右眼出瞳与眼位','固定模组，先遮左侧观察口，再看右眼。记录边缘裁切、偏色和重影，使用「装配与眼位」对比双眼光轴。','屏有输出但眼侧不可见时先查观察位置、保护膜和光路。真实设备若无独立自检，不能仅凭黑屏判定光学件失效。']
  };
  let s, selected='vin', activePreset=0;
  const spec = [
    ['supply','源端电压',4.75,5.25,0.01,'V'], ['resistance','供电回路电阻',0,1.5,0.01,'Ω'],
    ['minV','假设欠压门限',4,4.95,0.05,'V'], ['brightness','面板亮度',5,100,5,'%'],
    ['boardMw','板工作负载',500,3000,50,'mW'], ['panelMw','单屏满亮负载',200,1800,50,'mW'],
    ['blanking','消隐等预算余量',0,40,0.01,'%']
  ];
  const slider = ([key,label,min,max,step,unit])=>`<label>${label}<output id="hw-out-${key}"></output><input data-tune="${key}" type="range" min="${min}" max="${max}" step="${step}"></label>`;
  const select = (key,label,opts)=>`<label>${label}<select data-tune="${key}">${opts.map(x=>Array.isArray(x)?`<option value="${x[0]}">${x[1]}</option>`:`<option>${x}</option>`).join('')}</select></label>`;
  const roles = {
    GND:['地','供电回流与电压参考，实物只在已确认的地测试点接参考表笔。'],
    VBUS:['总线电源','本设计只估算 5 V 受电。不可假定此板支持较高 PD 电压。'],
    CC:['配置通道','检测插接、角色和方向，承载 PD 通信与 DP 模式协商。两路 CC 不能短接。'],
    SBU:['边带信号','DP Alt Mode 用这对引脚传输 AUX。正负与方向由硬件切换，不能按固定极性飞线。'],
    USB:['USB 2.0','D+ 和 D− 可以有数据，但不能据此判断设备支持 DP 视频。'],
    HS:['高速差分对','按 DP 引脚分配和插接方向复用，可能配置两条或四条通道。表中标的是 Type-C 本名。']
  };
  const row=(labels,b)=>labels.split(' ').map((name,i)=>{
    const key=/^[TR]X/.test(name)?'HS':/^CC/.test(name)?'CC':/^SBU/.test(name)?'SBU':/^D/.test(name)?'USB':name;
    return `<button class="hw-pin hw-${key}" data-pin="${key}"><b>${b?'B'+(12-i):'A'+(i+1)}</b>${name}</button>`;
  }).join('');
  host.innerHTML=`<div class="hw-cases"><strong>模拟故障</strong><div>${presets.map((p,i)=>`<button data-case="${i}">${p[0]}</button>`).join('')}</div></div>
  <section class="hw-card hw-top">
    <div class="hw-title"><h2>套件接线与虚拟测点</h2><span id="hw-status" role="status"></span></div>
    <div class="hw-config">
      ${select('source','信号源',[['phone','手机 · 支持 DP'],['mac','Mac · 支持 DP'],['usb','仅 USB 数据'],['lightning','iPhone 14 · Lightning']])}
      ${select('cable','线缆',[['video','全功能 USB-C'],['charge','仅充电线'],['off','拔出线缆']])}
      ${select('limit','电流上限 / mA',[300,500,900,1500])}
      ${select('hz','1080p / Hz',[30,60,90,120])}
      <button id="hw-preview">看双眼画面</button>
    </div>
    <div class="hw-board"><div><div id="hw-map"></div>
      <div class="hw-caption">点击 01–08 切换测点。驱动板按功能分区，编号仅用于仿真，不对应真实焊盘。窄屏可横向滑动。</div>
      <div id="hw-points"></div></div>
      <div class="hw-meter">
        <div id="hw-device" aria-live="polite"></div>
        <div id="hw-info"></div>
        <div class="hw-tools"><button id="hw-switch"></button><button id="hw-log">记录实测</button></div>
      </div>
    </div>
  </section>
  <div class="hw-grid">
    <section class="hw-card">
      <h2>供电与线损</h2>
      <p>这些是可调假设。回路电阻包括往返导体、插头和转接件。可用实测的压差和电流反推。</p>
      <div class="hw-kpis" id="hw-dc"></div><div class="hw-knobs">${spec.slice(0,6).map(slider).join('')}</div>
      <div id="hw-equation" class="hw-math"></div>
    </section>
    <section class="hw-card">
      <h2>DP 协商与视频带宽</h2>
      <p>按 2D 镜像估算。选项模拟主机和板卡的协商结果，不能强制改变实物配置。</p>
      <div id="hw-trace"></div>
      <div class="hw-knobs">
        ${select('lanes','通道数',[2,4])}${select('laneRate','单通道速率 / Gbps',[[1.62,'RBR · 1.62'],[2.7,'HBR · 2.70'],[5.4,'HBR2 · 5.40']])}
        ${slider(spec[6])}
        <div id="hw-margin"></div>
      </div>
      <div id="hw-video" class="hw-math"></div>
    </section>
  </div>
  <section class="hw-card">
    <div class="hw-title"><h2>USB-C 输入端子</h2><a href="https://www.ti.com/lit/an/sdaa284/sdaa284.pdf" target="_blank" rel="noopener">TI 接口资料</a></div>
    <p>标准 24 针母座正面，点击任一脚查看同类端子。焊盘视图方向可能相反。首版只插完整视频线，禁止在高速端子上接杜邦线。</p>
    <div class="hw-socket"><div>${row('GND TX1+ TX1− VBUS CC1 D+ D− SBU1 VBUS RX2− RX2+ GND',false)}${row('GND RX1+ RX1− VBUS SBU2 D− D+ CC2 VBUS TX2− TX2+ GND',true)}</div></div>
    <div id="hw-pinnote" class="hw-math" role="status"></div>
  </section>
  <section class="hw-card">
    <h2>首版装配顺序与接口边界</h2>
    <ol class="hw-order">
      <li><b>核对整套料号</b>模组图标有 BM23PF0.8-40DP-0.35V、40 针。驱动板图的接口编号可见 80，不能假定两端同序。先向卖家索取同批次转接图、原配线束、正反面照片和屏初始化固件。</li>
      <li><b>先断电装左右路</b>按板端与模块端 L / R 及方向标记装配，核对实际连接器锁合方式。没有对应图纸时暂停插接。屏端电压、上电顺序、MIPI lane 映射和复位脚均需厂商资料，禁止裸屏接 5 V。</li>
      <li><b>先在桌面点亮</b>驱动板绝缘固定 → 连接支持 DP 的电脑 → 选择 2D 1080p60、低亮度 → 逐眼查看校准图。板卡异常发热、异味或反复掉电立即断开。换排线前先拔下电源。</li>
      <li><b>最后换手机和镜架</b>先在同一根线、同一时序下只换主机。稳定后再装框、逐眼对位、提亮和测试 90 Hz。每次只改一项，记录板号、线材、亮度、启动及稳态读数。</li>
    </ol>
    <div class="hw-refs">
      <a target="_blank" rel="noopener" href="https://www.jekedisplay.com/Binocular-Birdbath-Optical-Module-AR-Glasses-Module-p.html">厂家规格</a>
      <a target="_blank" rel="noopener" href="https://www.jekedisplay.com/Uploads/image/20250906/20250906212445_56968.jpg">模组机械图</a>
      <a target="_blank" rel="noopener" href="https://www.jekedisplay.com/Uploads/image/20250906/20250906212501_99714.jpg">板卡机械图</a>
      <a target="_blank" rel="noopener" href="https://www.hirose.com/en/product/p/CL0480-0317-0-95">Hirose 接口系列</a>
      <a target="_blank" rel="noopener" href="https://www.displayport.org/displayport-over-USB-c/">VESA DP 模式</a>
      <a target="_blank" rel="noopener" href="https://www.ti.com/en-us/design-development/educational-resources/video/6275649988001">TI 链路训练</a>
    </div>
  </section>`;

  function pin(key) {
    host.querySelectorAll('[data-pin]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.pin===key));
    $('pinnote').textContent=roles[key].join(' · ');
  }
  pin('CC');
  function showPoint(id) {
    selected=id;
    const map=$('map');
    drawProbe(map,s,id,showPoint);
    if (map.scrollWidth > map.clientWidth) {
      const target=map.querySelector('[data-probe="'+id+'"]').getBoundingClientRect();
      const view=map.getBoundingClientRect();
      if (target.left < view.left || target.right > view.right)
        map.scrollLeft += (target.left + target.right - view.left - view.right) / 2;
    }
    const i=Object.keys(points).indexOf(id),[name,place,method,step]=points[id];
    const eye=id==='left'||id==='opticsL'?'L':'R';
    const optical=id.startsWith('optics'), fpc=id==='left'||id==='right';
    const ok={src:s.ccOK&&s.currentOK,vin:s.powered,cc:s.ccOK,dp:s.signal,left:s.litL,right:s.litR,opticsL:s.visibleL,opticsR:s.visibleR};
    const value=optical?(s['visible'+eye]?'可见':s['lit'+eye]?'光路中断':'无屏幕输入'):fpc?(s['lit'+eye]?'输出点亮':s[id]?'未驱动':'排线断开'):id==='dp'?(s.signal?'1080p · '+s.hz+' Hz':'未锁定'):id==='cc'?(s.ccOK?'已识别':'未识别'):(id==='src'?s.sourceV:s.vin).toFixed(3)+' V';
    const sub=optical?'查看眼侧成像，屏亮不代表能看清':fpc?'屏端电压与时序待供应商确认':id==='dp'?'2D 镜像 · 两眼共用输入流':id==='cc'?'连接检测与视频协商分开判断':!s.ccOK?'无有效供电':s.powered?'负载估算 '+s.demand+' mA':'触发关断前的负载预测，非稳态值';
    $('device').className=ok[id]?'':'fault';
    $('device').innerHTML=`<div>虚拟测点 0${i+1} / ${name}</div><strong>${value}</strong><div>${sub}</div>`;
    $('info').innerHTML=`<h3>${place}</h3><p>${method}</p><h4>排查建议</h4><p>${step}</p>`;
    $('points').innerHTML=Object.entries(points).map(([k,row],j)=>`<button data-pick="${k}" class="${ok[k]?'':'fault'}" aria-pressed="${k===id}"><i></i>0${j+1} ${row[0]}</button>`).join('');
    const sw=$('switch');
    sw.textContent=id==='src'?(s.cable==='off'?'恢复线缆':'拔出线缆'):id==='dp'?(s.training?'模拟训练失败':'恢复训练'):id==='vin'?(s.board?'断开驱动板':'装回驱动板'):id==='cc'?(s.cc?'断开 CC':'恢复 CC'):(s[id]?'模拟断开':'模拟装回');
  }
  function modify(patch) {activePreset=-1;set(patch);}
  host.addEventListener('click',e=>{
    const b=e.target.closest('button'); if(!b)return;
    const d=b.dataset;
    if(d.pin)pin(d.pin);
    if(d.pick)showPoint(d.pick);
    if(d.stage)modify({[d.stage]:!s[d.stage]});
    if(d.case!==undefined) {
      activePreset=Number(d.case);
      const [,id,overrides]=presets[activePreset];
      selected=id;
      set({...initial,...overrides});
    }
  });
  $('switch').onclick=()=>{
    const k=({src:'cable',vin:'board',dp:'training'})[selected]||selected;
    modify({[k]:k==='cable'?(s.cable==='off'?'video':'off'):!s[k]});
  };
  $('log').onclick=()=>jump('records',selected);
  $('preview').onclick=()=>jump('preview');
  for(const input of host.querySelectorAll('[data-tune]')){
    input.oninput=()=>{
      const k=input.dataset.tune;
      modify({[k]:typeof initial[k]==='number'?Number(input.value):input.value});
    };
  }
  const metric=(label,value)=>`<div><small>${label}</small><b>${value}</b></div>`;
  const update=(next)=>{
    s=next;
    if (activePreset>=0) {
      const ref={...initial,...presets[activePreset][2]};
      if(Object.keys(initial).some(k=>ref[k]!==s[k]))activePreset=-1;
    }
    for(const b of host.querySelectorAll('[data-case]')) b.setAttribute('aria-pressed',Number(b.dataset.case)===activePreset);
    for(const b of host.querySelectorAll('[data-tune]')) b.value=s[b.dataset.tune];
    for(const [k,,,,,unit] of spec) $('out-'+k).textContent=s[k]+' '+unit;
    $('status').textContent=s.status;
    $('status').className=s.count===2?'':'fault';
    $('dc').innerHTML=metric('需求电流',s.demand+' mA')+metric('预测板端',s.vin.toFixed(3)+' V')+metric('估算线损',Math.round(s.wireLoss*1000)+' mW');
    $('equation').textContent=`按 5 V 等效恒流近似。单屏负载 = 200 + (满亮负载 − 200) × 亮度比例。${!s.ccOK?'未建立供电。':s.candidate?'工作负载 '+s.boardMw+' + '+(Number(s.left)+Number(s.right))+' × '+s.eachMw.toFixed(1)+' mW。':'未锁定输入，按待机 500 mW 假设。'} 电流向上取整至 1 mA。压降 I × R = ${s.drop.toFixed(3)} V，线损 I²R。${!s.powered&&s.ccOK?'超限时仅显示关断前预测，模型输出已关断。':''}不含启动浪涌、温升和音频。`;
    const link=[['cc','CC 接入',s.ccOK],['','板端供电',s.powered],['','DP 模式',s.dp],['hpd','HPD',s.hpd],['aux','AUX / EDID',s.aux],['','时序',s.timing],['','带宽',s.bandwidthOK],['training','链路训练',s.training]];
    let pending=false;
    $('trace').innerHTML=link.map(([key,label,pass])=>{
      const state=pending?'等待':pass?'通过':'阻断';
      if(!pass)pending=true;
      return `<button class="t-${state}" ${key?'data-stage="'+key+'" aria-pressed="'+s[key]+'"':'disabled'}>${label}<small>${state}${key&&!s[key]?' · 已断开':''}</small></button>`;
    }).join('')+'<small>点选 CC、HPD、AUX 或链路训练注入故障。这里按排查顺序展示，未解码协议报文。</small>';
    $('margin').innerHTML=metric('吞吐余量',(s.payload-s.transport).toFixed(2)+' Gbps');
    $('margin').className=s.bandwidthOK?'':'fault';
    $('video').textContent=`单路像素 1920 × 1080 × 24 bit × ${s.hz} Hz = ${s.activeRate.toFixed(3)} Gbps。加预算余量约 ${s.transport.toFixed(3)} Gbps。8b/10b 编码下容量上限 ${s.lanes} × ${s.laneRate} × 0.8 = ${s.payload.toFixed(2)} Gbps。此处不含音频和封包开销，实际应核对 EDID 与链路日志。`;
    showPoint(selected);
  };
  update.point=()=>selected;
  update.reset=()=>{selected='vin';activePreset=0;pin('CC');};
  return update;
}
