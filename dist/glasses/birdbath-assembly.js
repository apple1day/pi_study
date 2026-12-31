// Jeke's outline labels the nominal IPD and a circular eye box. This model
// compares pupil centres in that plane only. It does not trace the optical rays.
export function mountAssembly(host) {
  const stock = 63.5, radius = 2;
  const drawings = 'https://www.jekedisplay.com/Uploads/image/20250906/';
  const parts = [
    ['外置驱动板', '先在桌面固定配套板，板边为 83.16 × 38.53 mm，图示 3 个 Ø2 mm 孔。给侧边插头、线缆弯曲和拔插动作另留空间。开孔前索取同版孔位图、板厚及最高器件高度。'],
    ['左右排线', '断电后依供方标记区分左右与接触面。模组图标注两接头中心距 51.29 ± 1 mm，不能当作眼距。沿计划走线路径用纸条量长度，向厂家确认原配线长、弯折半径与固定区，不拉扯接头。'],
    ['双目总成', '图示总宽 119.60 mm，总高 32.60 mm。先核对镜框净空、固定面与光窗位置。两个 0.49 英寸微屏与光学组按整套安装，保留原有相对位置。图中托架、紧固件与走线只示意装配关系。'],
    ['鼻托与眼位', '先调整鼻托与镜腿，让镜框居中、水平，再量偏移。左右瞳距不对称时，以两瞳孔的中点为水平零点。另向厂家索取眼距平面到镜组的轴向距离和测量基准，确认镜片、睫毛及近视内框的净空。'],
    ['逐眼校准', '切回双目预览并选校准图，先排除单侧断线。实物用同一幅带角标的格线图，分别观察每眼中心和四角，再检查双眼合像。若画面随镜架移动被裁切，复核眼位及眼距平面。若一直重影，记录左右轴向、旋转和清晰度差异，交由模组厂复核。']
  ];
  const fields = [
    ['pd', '使用者瞳距', 50, 78, stock],
    ['dx', '镜框横移 · 右为正', -6, 6, 0],
    ['dy', '镜框升降 · 上为正', -6, 6, 0],
    ['span', '光学中心距', 50, 78, stock]
  ];
  const pos = Object.fromEntries(fields.map(([id,,,,initial]) => [id,initial]));
  let selected = 0, compare = false, circuit = {}, previous = '';
  const f = n => (Math.abs(n) < 0.00001 ? 0 : n).toFixed(2);
  const sign = n => (n > 0.00001 ? '+' : '') + f(n);
  const node = name => host.querySelector('[data-asm="' + name + '"]');
  host.innerHTML = `<div class="asm-root">
    <div class="asm-main">
      <div class="asm-left">
        <div class="asm-title"><h2>俯视装配图</h2><span>佩戴者视角 · 示意图，非加工图</span>
          <button type="button" data-asm="zoom" aria-pressed="false">放大图纸</button>
        </div>
        <div class="asm-scroll" data-asm="drawing" tabindex="0" aria-label="俯视图，可横向滚动"></div>
        <div class="asm-tabs" aria-label="装配检查步骤">${parts.map(([label],i)=>`<button type="button" data-asm-check="${i}"><b>${i+1}</b>${label}</button>`).join('')}</div>
        <p data-asm="guide" class="asm-guide" aria-live="polite"></p>
      </div>
      <div class="asm-panel">
        <div class="asm-title"><h2>试戴定位</h2><button type="button" data-asm="restore">位置复位</button></div>
        <div class="asm-units">单位 mm · 输入实测值或拖动滑块</div>
        ${fields.map(([id,name,min,max,value]) => `
          ${id === 'span' ? '<label class="asm-toggle"><input type="checkbox" data-asm="custom">对比定制中心距</label>' : ''}
          <div class="asm-field">
            <label for="asm-${id}">${name}</label>
            <input data-asm="${id}Num" aria-label="${name}，毫米" type="number" min="${min}" max="${max}" step="0.1" value="${value}">
            <input data-asm="${id}" id="asm-${id}" type="range" min="${min}" max="${max}" step="0.1" value="${value}">
          </div>`).join('')}
        <p class="asm-units" data-asm="lock"></p>
        <div class="asm-tools">
          <button type="button" data-asm="center">镜框居中</button>
          <button type="button" data-asm="example">试试单侧偏位</button>
        </div>
      </div>
    </div>
    <div class="asm-result" data-asm="result" aria-live="polite"></div>
    <details class="asm-info"><summary>眼位计算方法、测量基准和原厂图纸</summary>
      <p>参考 Jeke 0.49 英寸双目总成。图上标注 IPD 63.50 mm、EYE BOX Ø4.00 mm。本页用半径 2 mm 的圆作几何初筛，比较的是瞳孔中心与该圆的相对位置。可调范围只是演示范围。向供方核对具体批次与测量条件后再定结构。</p>
      <p>从佩戴者朝前看的方向定义右、上为正。令 D 为光学中心距，P 为两瞳孔中心距离，X、Y 为镜框中心相对瞳孔中点的横移和升降。左眼横差 = (D − P) / 2 − X，右眼横差 = (P − D) / 2 − X，两眼纵差 = −Y。图中余量 = 2 − √(横差² + 纵差²)，负值表示超出参考圆。</p>
      <p>示意按双眼同高、光轴平行且位于设计眼位平面计算。未计入真实瞳孔直径、镜架倾斜、眼球转动、轴向距离和光学畸变。圆内也可能缺角，圆外仍可能看到部分画面。角度公差不能直接换算成这里的毫米余量。</p>
    </details>
    <div class="asm-ref">Jeke 初版资料
      <a href="${drawings}20250906212445_56968.jpg" target="_blank" rel="noopener noreferrer">双目模组尺寸图</a>
      <a href="${drawings}20250906212501_99714.jpg" target="_blank" rel="noopener noreferrer">配套驱动板尺寸图</a>
      <a href="https://www.jekedisplay.com/Binocular-Birdbath-Optical-Module-AR-Glasses-Module-p.html" target="_blank" rel="noopener noreferrer">规格与适用条件</a>
    </div>
  </div>`;
  function label(x,y,str,color='#254658',size=16,anchor='middle') {
    return `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${color}" font-size="${size}" font-weight="600">${str}</text>`;
  }
  function dim(x,x2,y,str,w) {
    return `<path d="M${x} ${y-8}v16m0 -8H${x2}m0 -8v16" stroke="#55758c" fill="none"/>
      <path d="M${x} ${y}l9 -3v6z M${x2} ${y}l-9 -3v6z" fill="#55758c"/>
      <rect x="${(x+x2-w)/2}" y="${y-12}" width="${w}" height="24" rx="4" fill="#f4f9fc"/>
      ${label((x+x2)/2,y+5,str,'#355970',15)}`;
  }
  function pin(x,y,n) {
    return `<circle cx="${x}" cy="${y}" r="13" fill="${selected===n-1?'#087b62':'#2b4c61'}" stroke="#fff" stroke-width="2"/>${label(x,y+5,n,'white',15)}`;
  }
  function draw() {
    const {pd,dx,dy,span}=pos;
    const power=circuit.powered!==false, board=circuit.board!==false;
    const eyes=[-1,1].map(k=>{
      const x=k*(pd-span)/2-dx, y=-dy;
      const margin=radius-Math.hypot(x,y);
      const l=k===-1, side=l?'左':'右', code=l?'L':'R';
      const connected=circuit[l?'left':'right']!==false;
      const optic=circuit['optics'+code]!==false;
      const visible=circuit['visible'+code]!==false && connected && optic && board && power;
      const alarm=margin< -1e-7, edge=Math.abs(margin)<1e-7;
      return {x,y,margin,alarm,edge,k,side,code,connected,optic,visible};
    });
    // Plan view is schematic. Only the two centre-to-centre spans share a scale.
    const centre=450+dx*5, left=centre-span*2.5, right=centre+span*2.5;
    const lines=eyes.map(({k,connected,optic,visible,code})=>{
      const axis=centre+k*span*2.5, pupil=450+k*pd*2.5, from=450+k*124;
      const end=centre+k*128;
      const path=`M${from} 138C${from} 172 ${end} 182 ${end} ${connected?222:188}`;
      const ribbon=connected?'#d48823':'#bdc8ce', on=visible?'#01a17a':'#91a4b0';
      return `<g>
        <path d="${path}" fill="none" stroke="${ribbon}" stroke-width="33"/>
        <path d="${path}" fill="none" stroke="${connected?'#ffe09d':'#d9e1e7'}" stroke-width="24"/>
        <path d="${path}" fill="none" stroke="${ribbon}" stroke-width="16"/>
        <path d="${path}" fill="none" stroke="#fff" opacity=".52" stroke-width="4"/>
        <g transform="translate(${axis},250)" opacity="${optic?1:.25}">
          <rect x="-98" y="-22" width="196" height="82" rx="18" fill="#d4e5ed" stroke="#273f52" stroke-width="3"/>
          <path d="M-87 45Q0 69 87 45L83 24Q0 43 -83 24Z" fill="url(#asm-glass)" stroke="#42748b" stroke-width="2"/>
          <path d="M-86 22Q0 36 86 22" stroke="#fff" stroke-width="3" fill="none"/>
          <rect x="-72" y="-19" height="38" width="144" rx="7" fill="#1e3a50"/>
          ${label(0,5,'Micro-OLED · '+code,'#fff',15)}
          ${label(0,48,'Birdbath','#113c52',14)}
        </g>
        <rect x="${end-24}" y="214" width="48" height="14" rx="2" fill="#20394c" stroke="${connected?'#d9b468':'#ff8642'}" stroke-width="2"/>
        <path d="M${axis} 312v76" stroke="${on}" stroke-dasharray="5 4" stroke-width="2.5"/>
        <ellipse cx="${axis}" cy="382" rx="10" ry="7" fill="${on}" fill-opacity=".17" stroke="${on}" stroke-width="2"/>
        <g transform="translate(${pupil},393)">
          <path d="M-45 13Q-4 -39 45 13Q0 39 -45 13Z" fill="#fff" stroke="#50748b" stroke-width="2"/>
          <circle r="14" cy="6" fill="#4f8993"/><circle r="7" cy="6" fill="#152e40"/><circle r="3" cx="4" cy="2" fill="white"/>
          ${label(k*78,12,(k===-1?'左眼':'右眼'),'#31516b',16)}
        </g>
      </g>`;
    }).join('');
    node('drawing').innerHTML=`<svg class="asm-plan" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 464" role="img" aria-label="桌面驱动板通过左右排线连接镜架，镜架下方为佩戴者眼位。双模组中心距 ${f(span)} 毫米，瞳距 ${f(pd)} 毫米。">
      <defs>
        <pattern id="asm-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M0 20V0H20" fill="none" stroke="#c5d8e1" stroke-width="0.8"/></pattern>
        <linearGradient id="asm-glass" x2="0.2" y2="1"><stop stop-color="#93b9cb"/><stop offset=".5" stop-color="#d8fbf2"/><stop offset="1" stop-color="#6cc4bf"/></linearGradient>
        <pattern id="asm-contact" width="5" height="13" patternUnits="userSpaceOnUse"><rect width="3" height="13" fill="#edbf70"/></pattern>
      </defs>
      <rect width="900" height="464" fill="#f4f9fc"/><rect width="900" height="464" fill="url(#asm-grid)"/>
      <path d="M450 20V450" stroke="#7895ab" stroke-dasharray="6 6" opacity=".7"/>
      <path d="M34 88H248" stroke="#435c6e" stroke-width="9" fill="none"/>
      <rect x="182" y="73" width="52" height="30" rx="7" fill="#1c3044"/><rect x="234" y="78" width="22" height="20" rx="2" fill="#97b0c0"/>
      ${label(126,66,'USB-C · DP 输入')}
      <g opacity="${board?1:.28}">
        <rect x="255" y="21" width="390" height="120" rx="10" fill="#174c49" stroke="#0a3436" stroke-width="3"/>
        <path d="M396 97H347l-13 14v13 M508 97h48l13 14v13 M266 70h71l22 16h36 M312 42h46l21 20h147l22 -20h66" fill="none" stroke="#82c7a3" opacity=".58" stroke-width="2"/>
        <rect x="247" y="65" width="38" height="46" rx="4" fill="#b2c4cb" stroke="#537080" stroke-width="2"/>
        ${[[278,46],[278,121],[622,121]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="7" fill="#12323e" stroke="#e9c187" stroke-width="4"/>`).join('')}
        ${[-1,1].map(k=>`<rect x="${418+k*124}" y="120" width="64" height="19" rx="3" fill="#122834"/><rect x="${425+k*124}" y="122" width="50" height="13" fill="url(#asm-contact)"/>`).join('')}
        ${label(450,50,'配套双路驱动板','#f4fff9',17)}
        ${label(450,88,'83.16 × 38.53 mm','#c6f3e5',16)}
        ${label(450,115,'台架外置','#b9e6d8',14)}
      </g>
      ${pin(664,46,1)}
      ${label(691,51,board?'板边 · 3 × Ø2':'驱动板已移除','#32576d',16,'start')}
      ${pin(234,172,2)}${label(276,178,'FPC L')}${label(636,178,'FPC R')}
      <g transform="translate(${centre},0)">
        <path d="M-370 408L-367 252Q-365 219 -332 219H-64Q0 237 64 219H332Q365 219 367 252L370 408" fill="none" stroke="#263f53" stroke-width="20" stroke-linecap="round"/>
        <path d="M-370 408L-367 252Q-365 219 -332 219H-64Q0 237 64 219H332Q365 219 367 252L370 408" fill="none" stroke="#638699" stroke-width="3" opacity=".7"/>
        <rect x="-299" y="203" width="598" height="31" rx="10" fill="#34556c" stroke="#183349" stroke-width="2"/>
        <path d="M0 231v26M0 248L-29 275M0 248L29 275" fill="none" stroke="#748d99" stroke-width="6"/>
        ${[-1,1].map(k=>`<rect x="${k*34-10}" y="265" width="20" height="44" rx="10" fill="#c2dadc" stroke="#6b878c" stroke-width="2" transform="rotate(${-k*16} ${k*34} 287)"/>`).join('')}
        ${pin(0,279,4)}${label(0,315,'鼻托','#3a6775',14)}
        ${pin(-307,270,3)}
      </g>
      ${lines}
      ${dim(left,right,345,'光学中心距 '+f(span)+' mm',183)}
      ${dim(450-pd*2.5,450+pd*2.5,439,'瞳距 '+f(pd)+' mm',143)}
      ${pin(450,390,5)}
    </svg>`;
    const advice=[];
    const blocked=eyes.filter(e=>!e.visible).map(e=>e.side).join('、');
    if(blocked)advice.push('预览中'+blocked+'眼无有效画面，先排查电源、信号、排线和光学组。');
    if(dx||dy)advice.push('将镜框'+[dx?(dx>0?'向左':'向右')+f(Math.abs(dx))+' mm':'',dy?(dy>0?'下移':'上移')+f(Math.abs(dy))+' mm':''].filter(Boolean).join('、')+'，再看两眼余量。');
    if(Math.abs(pd-span)>=2*radius)advice.push('即使镜框居中，至少一眼也会到达参考圆边缘或之外。先试戴样品或询问不同中心距的版本。');
    if(!advice.length)advice.push('两眼中心都在参考圆内。用实物校准图逐眼确认四角，再检查双眼是否重影。');
    const scale=33/Math.max(3,...eyes.map(e=>Math.hypot(e.x,e.y)));
    node('result').innerHTML=eyes.map(e=>{
      const tone=e.alarm||e.edge?'#ac5113':'#087b62';
      const status=e.alarm?'有遮挡风险':e.edge?'处于边缘':'位于参考圆内';
      return `<div class="asm-eye">
        <svg viewBox="-43 -43 86 86" aria-hidden="true">
          <circle r="41" fill="#edf4f7"/>
          <circle r="${radius*scale}" stroke="#578296" stroke-width="1.6" fill="#d8ecef"/>
          <path d="M-37 0H37M0 -37V37" stroke="#718a99" stroke-width="1" stroke-dasharray="3 3"/>
          <path d="M0 0L${e.x*scale} ${-e.y*scale}" stroke="${tone}" stroke-width="1.8"/>
          <circle cx="${e.x*scale}" cy="${-e.y*scale}" r="4.5" fill="${tone}" stroke="white" stroke-width="1.4"/>
        </svg>
        <div><b>${e.side}眼 · <span style="color:${tone}">${status}</span></b>
        <p>横差 ${sign(e.x)}　纵差 ${sign(e.y)}</p>
        <p>径向余量 <b style="color:${tone}">${f(e.margin)} mm</b></p></div>
      </div>`;
    }).join('')+`<div class="asm-next"><b>调试建议</b><p>${advice.join('')}</p></div>
      <p class="asm-key">圆圈为 Ø4 mm 眼位参考区，圆点为瞳孔中心。横差与纵差单位为 mm，图标自动缩放。此处只评估对位，预览画面不按偏移裁切。</p>`;
  }
  function activate(i) {
    selected=i;
    for (const btn of host.querySelectorAll('[data-asm-check]')) btn.setAttribute('aria-pressed',String(+btn.dataset.asmCheck===i));
    node('guide').textContent=parts[i][1];
    draw();
  }
  function sync() {
    node('custom').checked=compare;
    node('span').disabled=node('spanNum').disabled=!compare;
    node('lock').textContent=compare?'假设另购不同间距的总成，原件不随滑块移动。':'原厂图示 63.50 mm，按固定间距处理。';
    for(const [id] of fields) node(id).value=node(id+'Num').value=pos[id].toFixed(1);
    draw();
  }
  for(const [id,,min,max] of fields) {
    node(id).oninput=()=>{pos[id]=Number(node(id).value);node(id+'Num').value=pos[id].toFixed(1);draw();};
    node(id+'Num').oninput=()=>{
      const val=node(id+'Num').valueAsNumber;
      if(!Number.isFinite(val)||val<min||val>max)return;
      pos[id]=Math.round(val*10)/10;
      node(id).value=pos[id];
      draw();
    };
    node(id+'Num').onchange=()=>{node(id+'Num').value=pos[id].toFixed(1);};
  }
  node('custom').onchange=()=>{compare=node('custom').checked;if(!compare)pos.span=stock;sync();};
  node('restore').onclick=()=>{compare=false;Object.assign(pos,{span:stock,pd:stock,dx:0,dy:0});sync();};
  node('center').onclick=()=>{pos.dx=pos.dy=0;sync();};
  node('example').onclick=()=>{compare=false;Object.assign(pos,{pd:66,dx:1.5,dy:0,span:stock});sync();};
  node('zoom').onclick=()=>{
    const zoom=node('drawing').classList.toggle('asm-zoom');
    node('zoom').setAttribute('aria-pressed',String(zoom));
    node('zoom').textContent=zoom?'适合宽度':'放大图纸';
    const scroller=node('drawing');
    scroller.scrollLeft=(scroller.scrollWidth-scroller.clientWidth)/2;
  };
  for(const btn of host.querySelectorAll('[data-asm-check]')) btn.onclick=()=>activate(Number(btn.dataset.asmCheck));
  activate(0);sync();
  return state=>{
    circuit=state||{};
    const signature=[circuit.powered,circuit.board,circuit.left,circuit.right,circuit.opticsL,circuit.opticsR,circuit.visibleL,circuit.visibleR].join('|');
    if(signature===previous)return;
    previous=signature;
    draw();
  };
}
