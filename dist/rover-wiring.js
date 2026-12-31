import { navigationWiringModel, navigationWiringSVG } from './navigation-sensors.js?v=1.16.0';
import { getBoardProfile } from './board-profiles.js?v=1.16.0';
/** Live wire-derived learning diagrams. Logical symbols are not package pin order. */
import { PINS, COMPONENTS } from './simulator.js?v=1.16.0';
const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const byNum=new Map(PINS.filter(p=>p.num!==null).map(p=>[p.num,p]));
const byPhysical=new Map(PINS.map(p=>[p.physical,p]));
const GROUPS=[
  {id:'power',label:'电源与使能',color:'#ad7134',description:'Pi 提供 3.3V 逻辑；独立电池给电机供电。Pi、驱动器与电池负极共地，STBY 为高才启用。'},
  {id:'left',label:'左电机',color:'#287e72',description:'GPIO 控制 AIN1/AIN2；A 通道的 AO1/AO2 接左电机。两条电机线互换会反转轮向。'},
  {id:'right',label:'右电机',color:'#487ba5',description:'GPIO 控制 BIN1/BIN2；B 通道的 BO1/BO2 接右电机。左右轮速度差决定转弯方向。'},
  {id:'sensor',label:'测距与分压',color:'#8e69a9',description:'HC-SR04 的 ECHO 经过两只电阻分压后接 GPIO24；GPIO 不能直接承受 5V ECHO。'},
];
const DEFAULT_PINS={leftForward:17,leftBackward:18,rightForward:22,rightBackward:23,standby:27};
function wireGraph(project){
  const graph=new Map(PINS.map(p=>[`pi:${p.physical}`,[]])),components=new Map();
  for(const part of project.components||[]){if(!part||typeof part.id!=='string'||!Object.hasOwn(COMPONENTS,part.type))continue;components.set(part.id,part);for(const t of COMPONENTS[part.type].terminals)graph.set(`${part.id}:${t.id}`,[]);}
  const add=(from,to,wireId=null)=>{if(!graph.has(from)||!graph.has(to))return;graph.get(from).push({to,wireId});graph.get(to).push({to:from,wireId});};
  for(const w of project.wires||[])if(w&&w.from!==w.to)add(w.from,w.to,String(w.id));
  for(const kind of ['power3','power5','gnd']){const pins=PINS.filter(p=>p.kind===kind);for(const p of pins.slice(1))add(`pi:${pins[0].physical}`,`pi:${p.physical}`);}
  for(const p of components.values())if((p.type==='switch'&&p.props?.closed)||(p.type==='button'&&p.props?.pressed))add(`${p.id}:A`,`${p.id}:B`);
  const path=(from,to)=>{if(!graph.has(from)||!graph.has(to))return null;const queue=[from],previous=new Map([[from,null]]);for(let i=0;i<queue.length;i++){const at=queue[i];if(at===to)break;for(const e of graph.get(at))if(!previous.has(e.to)){previous.set(e.to,{from:at,wireId:e.wireId});queue.push(e.to);}}if(!previous.has(to))return null;const endpoints=[to],wireIds=[];let at=to;while(at!==from){const e=previous.get(at);if(e.wireId!==null)wireIds.push(e.wireId);at=e.from;endpoints.push(at);}return{endpoints:endpoints.reverse(),wireIds:[...new Set(wireIds.reverse())]};};
  const net=endpoint=>{if(!graph.has(endpoint))return[];const queue=[endpoint],seen=new Set(queue);for(let i=0;i<queue.length;i++)for(const e of graph.get(queue[i]))if(!seen.has(e.to)){seen.add(e.to);queue.push(e.to);}return queue;};
  return{graph,components,path,net};
}

/** The expected control-pin contract is compared with the current physical wire graph. */
export function roverWiringModel(project={},result=null,controls=null){
  const graph=wireGraph(project),config=project.rover||{},pins={...DEFAULT_PINS,...(config.controls||{}),...(controls||{})};
  const pi=bcm=>`pi:${byNum.get(Number(bcm))?.physical??'missing'}`,ofType=type=>[...graph.components.values()].filter(p=>p.type===type);
  const left=config.leftMotorId||'motor_left',right=config.rightMotorId||'motor_right',sensor=config.sensorId||'sonar1';
  const drivers=ofType('tb6612');
  const driver=drivers.find(p=>['AO1','AO2','BO1','BO2'].some(output=>[left,right].some(m=>['M1','M2'].some(pin=>graph.path(`${p.id}:${output}`,`${m}:${pin}`)))))?.id||drivers[0]?.id||'driver1';
  const battery=ofType('battery').find(p=>graph.path(`${p.id}:P`,`${driver}:VM`))?.id||ofType('battery')[0]?.id||'battery1';
  const resistors=ofType('resistor'),seriesPart=resistors.find(p=>['A','B'].some(pin=>graph.path(`${sensor}:ECHO`,`${p.id}:${pin}`)))||graph.components.get('echo_series')||resistors.find(p=>['A','B'].some(pin=>graph.path('pi:18',`${p.id}:${pin}`))&&!['A','B'].some(pin=>graph.path('pi:6',`${p.id}:${pin}`)));
  const series=seriesPart?.id||'echo_series',seriesInput=graph.path(`${sensor}:ECHO`,`${series}:B`)?'B':'A',seriesOutput=seriesInput==='A'?'B':'A';
  const groundPart=resistors.find(p=>p.id!==series&&['A','B'].some(pin=>graph.path('pi:6',`${p.id}:${pin}`)))||graph.components.get('echo_ground')||resistors.find(p=>p.id!==series&&['A','B'].some(pin=>graph.path('pi:18',`${p.id}:${pin}`)));
  const ground=groundPart?.id||'echo_ground',groundOutput=graph.path(`${ground}:A`,'pi:6')?'A':'B',groundInput=groundOutput==='A'?'B':'A';
  const ids={driver,battery,left,right,sensor,series,ground};
  const ohms=id=>{const n=Number(graph.components.get(id)?.props?.ohms??330);return Number.isFinite(n)?`${n}Ω`:'电阻';};
  const labels=new Map([[driver,'TB6612'],[battery,'外置电池'],[left,'左电机'],[right,'右电机'],[sensor,'HC-SR04'],[series,`R1 ${ohms(series)}`],[ground,`R2 ${ohms(ground)}`]]);
  const label=endpoint=>{const i=endpoint.lastIndexOf(':'),id=endpoint.slice(0,i),t=endpoint.slice(i+1);if(id==='pi'){const p=byPhysical.get(Number(t));return p?`${p.label} · 物理 ${p.physical}`:'无效 GPIO';}return `${labels.get(id)||id} · ${t}`;};
  const specs=[
    ['logic','power','pi:1',`${driver}:VCC`,'驱动器逻辑供电 3.3V','VCC = 3.3V'],
    ['ground','power','pi:6',`${driver}:GND`,'树莓派与驱动器共地','共同的 GND 是信号参考'],
    ['battery','power',`${battery}:P`,`${driver}:VM`,'独立电池驱动电机，不从 GPIO 取电','VM = 外置电机电源'],
    ['battery_ground','power',`${battery}:N`,`${driver}:GND`,'电池负极接公共地','电池 − 接 GND'],
    ['standby','power',pi(pins.standby),`${driver}:STBY`,'拉高启用驱动器，拉低停止输出',`standby = DigitalOutputDevice(${pins.standby})`],
    ['left_forward','left',pi(pins.leftForward),`${driver}:AIN1`,'左电机正向输入；PWM 占空比控制输出',`left_motor = Motor(${pins.leftForward}, ${pins.leftBackward})`],
    ['left_backward','left',pi(pins.leftBackward),`${driver}:AIN2`,'左电机反向输入','left_motor.backward(speed)'],
    ['left_pwm','left','pi:1',`${driver}:PWMA`,'PWMA 固定拉高，PWM 加在方向输入','PWMA = 3.3V'],
    ['left_output_1','left',`${driver}:AO1`,`${left}:M1`,'A 通道输出 1 接左电机 M1','M1→AO1、M2→AO2 为正向约定'],
    ['left_output_2','left',`${driver}:AO2`,`${left}:M2`,'A 通道输出 2 接左电机 M2','互换两条电机线会改变轮向'],
    ['right_forward','right',pi(pins.rightForward),`${driver}:BIN1`,'右电机正向输入；PWM 占空比控制输出',`right_motor = Motor(${pins.rightForward}, ${pins.rightBackward})`],
    ['right_backward','right',pi(pins.rightBackward),`${driver}:BIN2`,'右电机反向输入','right_motor.backward(speed)'],
    ['right_pwm','right','pi:1',`${driver}:PWMB`,'PWMB 固定拉高，PWM 加在方向输入','PWMB = 3.3V'],
    ['right_output_1','right',`${driver}:BO1`,`${right}:M1`,'B 通道输出 1 接右电机 M1','M1→BO1、M2→BO2 为正向约定'],
    ['right_output_2','right',`${driver}:BO2`,`${right}:M2`,'B 通道输出 2 接右电机 M2','互换两条电机线会改变轮向'],
    ['sensor_power','sensor','pi:2',`${sensor}:VCC`,'超声波模块使用 5V 供电','HC-SR04 VCC = 5V'],
    ['sensor_ground','sensor','pi:6',`${sensor}:GND`,'测距模块接公共地','HC-SR04 GND = 公共地'],
    ['sensor_trigger','sensor',pi(25),`${sensor}:TRIG`,'GPIO25 发出测距触发信号','DistanceSensor(echo=24, trigger=25)'],
    ['echo_series','sensor',`${sensor}:ECHO`,`${series}:${seriesInput}`,'5V ECHO 先经过上臂电阻',`ECHO → R1 ${ohms(series)}`],
    ['echo_gpio','sensor',`${series}:${seriesOutput}`,pi(24),'从电阻分压中点读取信号','GPIO24 · 物理第 18 针'],
    ['echo_lower','sensor',pi(24),`${ground}:${groundInput}`,'分压中点同时接下臂电阻',`GPIO24 → R2 ${ohms(ground)}`],
    ['echo_ground','sensor',`${ground}:${groundOutput}`,'pi:6','下臂电阻接地，形成分压回路','330Ω / 470Ω 时高电平约 2.94V'],
  ];
  const rows=specs.map(([id,group,from,to,purpose,code])=>{
    const path=graph.path(from,to),present=graph.graph.has(from)&&graph.graph.has(to);let alternatives=[];
    if(!path&&present){const tn=graph.net(to),sn=graph.net(from);if(from.startsWith('pi:'))alternatives=tn.filter(e=>e.startsWith('pi:')&&e!==from);else if(from.startsWith(`${driver}:`))alternatives=tn.filter(e=>e.startsWith(`${driver}:`)&&e!==from);else if(to.startsWith('pi:'))alternatives=sn.filter(e=>e.startsWith('pi:')&&e!==to);if(!alternatives.length)alternatives=[...tn.filter(e=>e!==to),...sn.filter(e=>e!==from)];}
    alternatives=[...new Set(alternatives)].slice(0,3);const status=path?'connected':!present?'missing':alternatives.length?'changed':'open';
    const relatedWireIds=[...new Set([...(graph.graph.get(from)||[]),...(graph.graph.get(to)||[])].map(e=>e.wireId).filter(id=>id!==null))];
    return{id,group,from,to,fromLabel:label(from),toLabel:label(to),purpose,code,present,connected:!!path,status,wireIds:path?.wireIds||[],relatedWireIds,path:path?.endpoints||[],actual:alternatives.map(endpoint=>({endpoint,label:label(endpoint)})),note:status==='connected'?`已通过 ${path.wireIds.length} 段导线连通`:status==='missing'?'缺少元件或端子':status==='changed'?`当前网络：${alternatives.map(label).join('；')}`:'未按图连接；点击端子进入编辑'};
  });
  const navigation=navigationWiringModel(project);rows.push(...navigation.rows);
  const summary={total:rows.length,connected:rows.filter(r=>r.connected).length,changed:rows.filter(r=>r.status==='changed').length,open:rows.filter(r=>r.status==='open').length,missing:rows.filter(r=>r.status==='missing').length};
  const groups=[...GROUPS,...navigation.groups].map(g=>({...g,count:rows.filter(r=>r.group===g.id).length,connected:rows.filter(r=>r.group===g.id&&r.connected).length}));
  const orientation=(motor,a,b)=>graph.path(`${driver}:${a}`,`${motor}:M1`)&&graph.path(`${driver}:${b}`,`${motor}:M2`)?'forward':graph.path(`${driver}:${a}`,`${motor}:M2`)&&graph.path(`${driver}:${b}`,`${motor}:M1`)?'reversed':'unwired';
  const motorStates={};for(const [side,id]of[['left',left],['right',right]]){const n=Number(result?.components?.[id]?.speed||0);motorStates[side]={orientation:orientation(id,side==='left'?'AO1':'BO1',side==='left'?'AO2':'BO2'),speed:Number.isFinite(n)?Math.max(-1,Math.min(1,n)):0};}
  return{navigation,boardName:getBoardProfile(project.board).shortName,groups,rows,summary,ids,pins,labels:Object.fromEntries(labels),motorStates,voltage:Number(graph.components.get(battery)?.props?.voltage??6),hasRover:!!project.rover};
}

/** Returns SVG contents for an outer <svg viewBox="0 0 1000 600">. */
export function roverWiringSVG(model,{group='left',selectedRow=''}={}){
  if(!model||!Array.isArray(model.rows))return'';
  if(['encoder','imu'].includes(group)&&model.navigation?.active)return navigationWiringSVG(model.navigation,{group,selectedRow});
  const groups=new Map(model.groups.map(g=>[g.id,g])),rows=new Map(model.rows.map(r=>[r.id,r])),active=groups.has(group)?group:group==='all'?'all':'left',parts=[];
  const text=(x,y,value,size=13,fill='#425953',extra='')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${escape(value)}</text>`;
  const box=(x,y,w,h,title,subtitle,color='#eaf4ed')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="${color}" stroke="#c6d9cf"/>${text(x+18,y+30,title,19,'#254c40','font-weight="700"')}${text(x+18,y+52,subtitle,12,'#5f746c')}`;
  const endpoint=(value,x,y,label,side='left')=>`<g data-wiring-endpoint="${escape(value)}" role="button" tabindex="0" aria-label="${escape(`编辑 ${label} 的接线`)}"><title>${escape(`${label} · 点击到电路实验台编辑`)}</title><circle cx="${x}" cy="${y}" r="13" fill="transparent"/><circle cx="${x}" cy="${y}" r="5" fill="#fff" stroke="#4a7868" stroke-width="2"/>${text(x+(side==='left'?14:-14),y+4,label,13,'#264d40',`text-anchor="${side==='left'?'start':'end'}"`)}</g>`;
  const edge=(id,path,at=null)=>{const r=rows.get(id);if(!r)return'';const color=r.connected?groups.get(r.group).color:'#b67150';return`<g data-wiring-row="${escape(id)}" role="button" tabindex="0" aria-label="${escape(`${r.fromLabel} 接 ${r.toLabel}，${r.connected?'已连通':'接线待检查'}`)}"><title>${escape(`${r.purpose}；${r.note}`)}</title><path d="${path}" fill="none" stroke="transparent" stroke-width="16"/><path d="${path}" fill="none" stroke="${color}" stroke-width="${selectedRow===id?4:2.5}" ${r.connected?'':'stroke-dasharray="7 6"'}/>${at?text(at[0],at[1],r.connected?'已连接':'待检查',11,color):''}</g>`;};
  const footer=message=>text(25,575,message,12,'#64756e');
  const heading=active==='all'?'树莓派小车 · 连接总览':`${groups.get(active).label} · 逐根查看`;
  parts.push(`<rect width="1000" height="600" rx="12" fill="#f7faf7"/>${text(25,30,heading,18,'#254c40','font-weight="700"')}${text(25,53,'实线：与当前控制引脚约定连通　虚线：断开、改接或缺少元件',12,'#6a756b')}`);
  const ids=model.ids,piLabel=value=>{const p=byNum.get(Number(value));return p?`GPIO${p.num} · 物理 ${p.physical}`:'无效 GPIO';};
  if(active==='left'||active==='right'){
    const side=active,prefix=side==='left'?'A':'B',name=side==='left'?'左':'右',r1=rows.get(`${side}_forward`),r2=rows.get(`${side}_backward`),rp=rows.get(`${side}_pwm`),o1=rows.get(`${side}_output_1`),o2=rows.get(`${side}_output_2`);
    parts.push(box(35,105,275,320,model.boardName||'Raspberry Pi 4B','BCM 编号与物理针脚同时标注'),box(455,105,230,320,'TB6612','双 H 桥 · '+prefix+' 通道','#edf4f7'),box(815,210,160,170,`${name}电机`,'M1 / M2','#f4f0e8'));
    parts.push(edge(r1.id,'M310 205H455',[350,194]),edge(r2.id,'M310 275H455',[350,264]),edge(rp.id,'M310 345H455',[350,334]),edge(o1.id,'M685 285H815'),edge(o2.id,'M685 345H815'));
    parts.push(endpoint(r1.from,310,205,piLabel(model.pins[side+'Forward']),'right'),endpoint(r2.from,310,275,piLabel(model.pins[side+'Backward']),'right'),endpoint(rp.from,310,345,'3.3V · 物理 1','right'),endpoint(r1.to,455,205,`${prefix}IN1`),endpoint(r2.to,455,275,`${prefix}IN2`),endpoint(rp.to,455,345,`PWM${prefix}`),endpoint(o1.from,685,285,`${prefix}O1`,'right'),endpoint(o2.from,685,345,`${prefix}O2`,'right'),endpoint(o1.to,815,285,'M1'),endpoint(o2.to,815,345,'M2'));
    const motor=model.motorStates[side],orientation={forward:'M1/O1、M2/O2：正向约定',reversed:'当前两根电机线反接：轮向反转',unwired:'当前电机输出连接待检查'}[motor.orientation];
    parts.push(`<rect x="35" y="450" width="940" height="86" rx="10" fill="#fff" stroke="#dce5df"/>${text(55,477,`${name}轮输出 ${Math.round(motor.speed*100)}%　${orientation}`,14,'#355a4c','font-weight="600"')}${text(55,503,`Motor(${model.pins[side+'Forward']}, ${model.pins[side+'Backward']})　正值前进，负值后退；两输入控制驱动器，再由驱动器给电机供电。`,13)}${text(55,523,`电源与使能：${groups.get('power').connected} / ${groups.get('power').count} 项连通。请同时检查 VCC、VM、GND 和 STBY。`,12)}`,footer('点击针脚进入电路实验台编辑；图示端子按功能排列，不代表 TB6612 模块实物脚序。'));
  }else if(active==='power'){
    parts.push(box(35,100,285,325,model.boardName||'Raspberry Pi 4B','逻辑电源与控制信号'),box(475,100,245,325,'TB6612','VCC 与 VM 是两路不同电源','#edf4f7'),box(795,100,180,225,'独立电池',`${Number.isFinite(model.voltage)?model.voltage:6} V 电机电源`,'#f7f1e4'));
    parts.push(edge('logic','M320 205H475',[360,194]),edge('ground','M320 275H475',[360,264]),edge('standby','M320 345H475',[360,334]),edge('battery','M720 205H795'),edge('battery_ground','M720 275H795'));
    parts.push(endpoint('pi:1',320,205,'3.3V · 物理 1','right'),endpoint('pi:6',320,275,'GND · 物理 6','right'),endpoint(rows.get('standby').from,320,345,piLabel(model.pins.standby),'right'),endpoint(`${ids.driver}:VCC`,475,205,'VCC'),endpoint(`${ids.driver}:GND`,475,275,'GND'),endpoint(`${ids.driver}:STBY`,475,345,'STBY'),endpoint(`${ids.driver}:VM`,720,205,'VM','right'),endpoint(`${ids.driver}:GND`,720,275,'GND','right'),endpoint(`${ids.battery}:P`,795,205,'＋ P'),endpoint(`${ids.battery}:N`,795,275,'− N'));
    parts.push(`<rect x="35" y="450" width="940" height="86" rx="10" fill="#fff" stroke="#dce5df"/>${text(55,479,`standby = DigitalOutputDevice(${model.pins.standby})　→　standby.on() 启用；standby.off() 关闭`,14,'#355a4c')}${text(55,507,'Pi 的 GPIO 只输出控制信号。电机电流由独立电源经过驱动器提供；三者需要共地。',13)}${text(55,527,'PWMA / PWMB 在左右电机分组中查看；本课固定接 3.3V。',12)}`,footer('图中电源连通状态来自实际导线；短路、电压与电源冲突请结合“接线检查”查看。'));
  }else if(active==='sensor'){
    parts.push(box(35,95,270,465,model.boardName||'Raspberry Pi 4B','HC-SR04 测距接口'),box(740,95,210,275,'HC-SR04','5V 供电，ECHO 需分压','#edf4f7'));
    parts.push(`<rect x="480" y="395" width="175" height="64" rx="9" fill="#f7f1e4" stroke="#c6d9cf"/>${text(540,419,'R1',14)}${text(530,445,model.labels[ids.series]?.replace('R1 ','')||'上臂电阻',12)}<rect x="369" y="465" width="52" height="61" rx="8" fill="#f7f1e4" stroke="#c6d9cf"/>${text(435,490,'R2',14)}${text(435,511,model.labels[ids.ground]?.replace('R2 ','')||'下臂电阻',12)}`);
    parts.push(edge('sensor_power','M305 180H740',[495,169]),edge('sensor_trigger','M305 260H740',[495,249]),edge('sensor_ground','M305 550H975V230H950'),edge('echo_series','M845 370V430H655'),edge('echo_gpio','M480 430H305'),edge('echo_lower','M305 430H395V465'),edge('echo_ground','M395 526V550H305'));
    parts.push(endpoint('pi:2',305,180,'5V · 物理 2','right'),endpoint('pi:22',305,260,'GPIO25 · 物理 22','right'),endpoint('pi:18',305,430,'GPIO24 · 物理 18','right'),endpoint('pi:6',305,550,'GND · 物理 6','right'),endpoint(`${ids.sensor}:VCC`,740,180,'VCC 5V'),endpoint(`${ids.sensor}:TRIG`,740,260,'TRIG'),endpoint(`${ids.sensor}:ECHO`,845,370,'ECHO 5V','right'),endpoint(`${ids.sensor}:GND`,950,230,'GND','right'));
    const small=(value,x,y)=>`<g data-wiring-endpoint="${escape(value)}" role="button" tabindex="0" aria-label="${escape(`编辑 ${value} 接线`)}"><circle cx="${x}" cy="${y}" r="12" fill="transparent"/><circle cx="${x}" cy="${y}" r="4.5" fill="#fff" stroke="#4a7868" stroke-width="2"/><title>${escape(value)}</title></g>`;
    parts.push(small(rows.get('echo_series').to,655,430),small(rows.get('echo_gpio').from,480,430),small(rows.get('echo_lower').to,395,465),small(rows.get('echo_ground').from,395,526),'<circle cx="395" cy="430" r="4" fill="#8e69a9"/><circle cx="395" cy="550" r="4" fill="#8e69a9"/>',footer('分压点接 GPIO24；电阻本身没有正负极。导线连通不等于电压安全，请同时查看接线检查。'));
  }else{
    parts.push(box(35,175,245,210,model.boardName||'Raspberry Pi 4B','40 针 · 3.3V GPIO'),box(415,175,230,210,'TB6612','逻辑信号转为电机驱动','#edf4f7'),box(800,180,170,95,'左电机','A 通道','#f4f0e8'),box(800,290,170,95,'右电机','B 通道','#f4f0e8'),box(415,75,230,75,'独立电池',`${Number.isFinite(model.voltage)?model.voltage:6} V → VM`,'#f7f1e4'),box(425,465,300,85,'HC-SR04 + 分压电阻','5V 模块；分压后接 GPIO24','#f1eef7'));
    const bundle=(group,path,x,y)=>{const g=groups.get(group);return`<g data-wiring-group="${group}" role="button" tabindex="0" aria-label="${escape(`查看${g.label}逐根接线`)}"><path d="${path}" fill="none" stroke="${g.connected===g.count?g.color:'#b67150'}" stroke-width="4" ${g.connected===g.count?'':'stroke-dasharray="7 6"'}/>${text(x,y,`${g.label} ${g.connected}/${g.count}`,12,g.color)}<title>${escape(g.description)}</title></g>`;};
    parts.push(bundle('power','M530 150V175',665,106),bundle('left','M280 235H415M645 235H800',665,220),bundle('right','M280 335H415M645 335H800',665,320),bundle('sensor','M170 385V505H425',190,490),text(303,220,'AIN1 / AIN2',11),text(303,320,'BIN1 / BIN2',11),text(50,292,'GPIO 发指令',16,'#355a4c'),text(50,318,'驱动器给电机供电',14,'#355a4c'),text(35,425,`当前约定连通 ${model.summary.connected} / ${model.summary.total} 项。选择分组展开单根导线、端子及代码。`,14,'#355a4c'),footer('总览按功能归并导线；点击分组查看详细接线。所有状态均随项目真实导线更新。'));
  }
  return parts.join('');
}
