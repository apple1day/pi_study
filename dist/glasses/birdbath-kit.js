// Quote worksheet for a matched kit. Prices, supply and wiring details are not inferred.
export function mountKit(host) {
  const vendor = 'https://www.jekedisplay.com/Binocular-Birdbath-Optical-Module-AR-Glasses-Module-p.html';
  const storageKey = 'pi-lab-birdbath-quote-v1';
  const modes = { buy: '采购', unsure: '待确认', included: '套内已含', have: '已有', skip: '暂不购' };
  const items = [
    ['核心', '双目光机与匹配驱动板', '套', '两块 0.49″ 微显示屏、双目 Birdbath 光学组件、一块双眼 Type-C 板。同一套只填一次总价。', 'buy'],
    ['连接', '左右眼配套互连组件', '对', '先索要装配照片。若已预装或已含整对排线，选择“套内已含”。单条报价请合成一对。', 'unsure'],
    ['连接', '全功能 USB-C 视频线', '根', '要求明确支持 DP Alt Mode 视频传输。只标快充功率不足以判断，优先拿已验证线材对照。', 'unsure'],
    ['台架', '可调支架与绝缘固定件', '组', '按实物孔位和眼距固定光机及板卡，预留插接、散热和排线弯曲空间。', 'skip'],
    ['调试', '支持视频直通的功率表', '台', '确认 CC、SBU 和高速通道均透传。先不串表点亮，串表后比对，排除仪表干扰。', 'skip'],
    ['装配', '试制镜框与固定结构', '套', '双目合像、热稳定与佩戴位置验证后再打样。加工和材料可合计在此。', 'skip']
  ];
  const checks = [
    '已验证信号源和线材可输出 DP 视频',
    '已收到双眼同屏视频、板号、固件版及装箱单',
    '已拿到左右互连图和插接方向说明',
    '已确认输入电压、峰值电流及供电方式',
    '已核对安装尺寸、眼距范围和退换条件'
  ];
  const urls = [
    ['Jeke 规格与询价', vendor],
    ['光机尺寸图', 'https://www.jekedisplay.com/Uploads/image/20250906/20250906212445_56968.jpg'],
    ['驱动板尺寸图', 'https://www.jekedisplay.com/Uploads/image/20250906/20250906212501_99714.jpg'],
    ['VESA 视频接口', 'https://www.displayport.org/displayport-over-usb-c/'],
    ['iPhone 14 接口', 'https://support.apple.com/zh-cn/111850']
  ];
  const link = ([name,url]) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${name}</a>`;
  const money = cents => '¥' + (cents / 100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const allowed = (i) => i === 0 ? ['buy','have'] : i < 3 ? ['unsure','included','buy','have'] : ['skip','buy','have'];
  const row = ([kind,name,unit,note],i) => `
    <div class="kit-line">
      <div class="kit-title"><span>${kind}</span><strong>${name}</strong><p>${note}</p></div>
      <label><span>计价方式</span><select aria-label="${name}计价方式" data-mode>${allowed(i).map(key=>`<option value="${key}">${modes[key]}</option>`).join('')}</select></label>
      <label><span>数量</span><span class="kit-unit"><input type="number" aria-label="${name}数量" min="1" max="999" step="1" inputmode="numeric" data-qty>${unit}</span></label>
      <label><span>单价（元）</span><input aria-label="${name}单价（元）" type="number" min="0" max="9999999" step="0.01" inputmode="decimal" placeholder="待报价" data-price></label>
      <output data-subtotal aria-label="${name}小计"></output>
    </div>`;
  host.innerHTML = `
  <div class="kit-root">
    <section class="kit-card kit-ref">
      <div>
        <div class="kit-tag">厂商初步规格 · Jeke Display</div>
        <h2>先按双目整套询价</h2>
        <p>0.49″ × 2，单眼 1920 × 1080（子像素渲染），对角视场 43°（−1 D）。匹配板接收 USB-C DP 视频，板端向双眼输出 MIPI，2D 最高 90 Hz。网页未列单套报价。</p>
        <div class="kit-links">${urls.map(link).join('')}</div>
      </div>
      <div class="kit-info">
        <strong>40 针只说明模组端接口</strong>
        <p>光机图标有 HRS BM23PF0.8-40DP-0.35V。可查${link(['同系列插头规格','https://www.hirose.com/en/product/p/CL0480-0317-0-95'])}核对外形。具体后缀、驱动板端接头、方向及针序须由供应商确认。勿按针数购买通用排线或直接加电。</p>
        <p data-match></p>
      </div>
    </section>
    <div class="kit-grid">
      <section class="kit-card">
        <div class="kit-bar"><h2>样机预算</h2><button type="button" data-export>导出采购记录 CSV</button></div>
        <p class="kit-caption">人民币 · 不含手机或电脑。空白表示未报价，免运费填 0。已有、套内已含和暂不购均不计费。</p>
        <div class="kit-fields">
          <label>供应商与报价日期<input type="text" maxlength="120" placeholder="填写本次报价来源" data-owner></label>
          <label>套件料号与板卡版本<input type="text" maxlength="120" placeholder="按卖家实发版本填写" data-sku></label>
        </div>
        <div class="kit-head" aria-hidden="true"><span>物料与用途</span><span>计价方式</span><span>数量</span><span>单价（元）</span><span>小计</span></div>
        ${items.map(row).join('')}
        <div class="kit-total">
          <label>另付运费及税费（元）<input type="number" min="0" max="9999999" step=".01" inputmode="decimal" placeholder="待确认" data-fee></label>
          <div aria-live="polite"><span data-total-title></span><strong data-total></strong></div>
        </div>
        <p class="kit-caption" data-missing></p>
        <p class="kit-caption" data-storage></p>
      </section>
      <div class="kit-side">
        <section class="kit-card">
          <div class="kit-bar"><h2>采购前核对</h2><strong data-progress></strong></div>
          <p class="kit-caption">拿到实物或书面依据后再勾选，仿真通过不代替验收。</p>
          ${checks.map(label=>`<label class="kit-check"><input type="checkbox" data-check><span>${label}</span></label>`).join('')}
        </section>
        <section class="kit-card">
          <div class="kit-bar"><h2>发给供应商的问题</h2><button type="button" class="kit-copy" data-copy>复制询价单</button></div>
          <textarea rows="13" aria-label="询价单内容" readonly data-questions></textarea>
          <p class="kit-caption" role="status" data-copy-status>跟随模拟信号源、时序、供电预算和套件数量更新。</p>
        </section>
      </div>
    </div>
  </div>`;
  const get = sel => host.querySelector('[data-'+sel+']');
  const many = sel => [...host.querySelectorAll('[data-'+sel+']')];
  const lines = [...host.querySelectorAll('.kit-line')].map(el=>{
    const [mode,qty,price,subtotal] = ['mode','qty','price','subtotal'].map(k=>el.querySelector('[data-'+k+']'));
    return {mode,qty,price,subtotal};
  });
  const checkboxes = many('check'), owner=get('owner'), sku=get('sku'), fee=get('fee'), questions=get('questions');
  let state={source:'phone',hz:60,cable:'video'};
  let draft;
  try { draft=JSON.parse(localStorage.getItem(storageKey)); } catch {}
  const str = value => typeof value === 'string' ? value.slice(0,120) : '';
  owner.value=str(draft?.owner);
  sku.value=str(draft?.sku);
  fee.value=str(draft?.fee);
  lines.forEach(({mode,qty,price},i)=>{
    const d=draft?.rows?.[i];
    mode.value=allowed(i).includes(d?.mode) ? d.mode : items[i][4];
    qty.value=d?.qty === undefined ? '1' : str(d.qty);
    price.value=str(d?.price);
  });
  checkboxes.forEach((box,i)=>box.checked=draft?.verified?.[i]===true);
  function persist() {
    const rows=lines.map(({mode,qty,price})=>({mode:mode.value,qty:qty.value,price:price.value}));
    try {
      localStorage.setItem(storageKey,JSON.stringify({owner:owner.value,sku:sku.value,fee:fee.value,rows,verified:checkboxes.map(b=>b.checked)}));
      get('storage').textContent='报价及核对进度已存于本浏览器。可导出 CSV 留档。';
    } catch {
      get('storage').textContent='浏览器未能保存，请在关闭页面前导出 CSV。';
    }
  }
  const valid=input=>input.value!=='' && input.validity.valid && Number.isFinite(input.valueAsNumber);
  const cents=input=>Math.round(input.valueAsNumber*100);
  function summarize(){
    let amount=0, billed=0;
    const missing=[];
    const subtotals=lines.map(({mode,qty,price,subtotal},i)=>{
      const buy=mode.value==='buy';
      price.disabled=!buy;
      qty.disabled=!buy;
      if (mode.value==='unsure') missing.push(items[i][1]+'是否随套件提供');
      if (!buy) { subtotal.textContent=modes[mode.value];return null; }
      billed++;
      if (!valid(qty)||!valid(price)) {
        missing.push(items[i][1]+(!valid(qty)?'数量':'单价'));
        subtotal.textContent=(!valid(qty)||price.value!==''||price.validity.badInput)?'请核对':'待报价';
        return null;
      }
      const sub=qty.valueAsNumber*cents(price);
      subtotal.textContent=money(sub);
      amount+=sub;
      return sub;
    });
    fee.disabled=!billed;
    if (billed) {
      if (valid(fee)) amount+=cents(fee);
      else missing.push('运费及税费');
    }
    const noFigures=missing.length>0&&!subtotals.some(n=>n!==null)&&!(billed&&valid(fee)&&cents(fee)>0);
    get('total-title').textContent=missing.length?'已填金额 · 非总价':'预计新增支出';
    get('total').textContent=noFigures?'待报价':money(amount);
    get('missing').textContent=missing.length?'待核对 · '+missing.join('、'):'已计入所有选为采购的项目。请核对报价有效期和最小订购量。';
    get('progress').textContent=checkboxes.filter(b=>b.checked).length+' / '+checks.length;
    return {subtotals,missing,billed,amount,noFigures};
  }
  function updateQuestions() {
    const source=({phone:'支持 DP Alt Mode 的 USB-C 手机',mac:'支持 DP 输出的 Mac',usb:'仅 USB 数据的手机',lightning:'iPhone 14（Lightning）'})[state.source]||'待核实的信号源';
    const incompatible=['lightning','usb'].includes(state.source);
    const problems=[];
    if(incompatible) problems.push('当前信号源无法单线直连。先用已验证 DP 输出的电脑做台架测试。');
    if(state.cable!=='video') problems.push('请换用支持视频的全功能线。');
    if(state.hz>90) problems.push('当前时序超出参考板 2D 上限。');
    if(!problems.length&&state.count<2) problems.push('模拟结果为“'+state.status+'”，请结合链路检查逐项排除问题。');
    const summary=get('match');
    summary.classList.toggle('kit-warning',problems.length>0);
    summary.textContent='当前模拟 · '+source+' · '+state.hz+' Hz。'+(problems.join('')||'下单前请卖家确认实际设备、分辨率和刷新率。');
    const qty=lines[0].mode.value==='buy'&&valid(lines[0].qty)?lines[0].qty.valueAsNumber:null;
    const need=lines[0].mode.value==='have'?'已有套件，需核对配件与兼容性。':'拟采购'+(qty?' '+qty+' 套':'样品')+'。';
    const text=[
      '您好，我在评估 0.49 英寸双目 Birdbath + 双 Micro-OLED + 配套 Type-C DP 驱动板。'+need,
      '参考资料 '+vendor,
      '1. 请给出套件、板卡及固件版本，列明是否含左右互连组件和 USB-C 视频线，缺件请单独报价。',
      '2. 计划使用'+source+'。'+(incompatible?'此设备不具备 USB-C DP 直出，我会先以 DP 电脑测试。如有经实测的转换方案，请附具体型号、方向及供电要求。':'请列出实测的主机型号和线材。'),
      '3. 请提供 2D 双眼同屏 1920×1080 的 EDID 时序列表和点亮视频，说明 60 Hz'+(state.hz!==60?' 和 '+state.hz+' Hz':'')+' 是否可用。',
      '4. 请提供输入电压范围、是否要求 PD、启动峰值与持续电流、满亮度功耗和散热条件。'+
        (Number.isFinite(state.limit)?'我计划按 '+state.limit+' mA 的主机端电流预算评估，单线供电是否足够？':' '),
      '5. 请发左右端子料号、每端针序、插接方向照片、线长及安装步骤。支持遇到单眼黑屏时的诊断吗？',
      '6. 请提供光机和板卡的尺寸公差图、STEP、推荐眼距、眼盒、出瞳距离，以及瞳距调节范围。',
      '7. 请报含税价、运费、最小订购量、交期、退换条件及左右眼坏点和对位的验收标准。'
    ].join('\n');
    if(questions.value!==text) {
      questions.value=text;
      get('copy-status').textContent='跟随模拟信号源、时序、供电预算和套件数量更新。';
    }
  }
  host.addEventListener('input',event=>{
    if(!event.target.matches('input,select'))return;
    summarize();updateQuestions();persist();
  });
  get('copy').addEventListener('click',async()=>{
    try {
      await navigator.clipboard.writeText(questions.value);
      get('copy-status').textContent='询价单已复制，可粘贴给供应商。';
    } catch {
      questions.focus();questions.select();
      get('copy-status').textContent='已选中询价单，请使用系统复制功能。';
    }
  });
  get('export').addEventListener('click',()=>{
    const {subtotals,missing,billed,amount,noFigures}=summarize();
    const yuan=c=>(c/100).toFixed(2);
    const rows=[
      ['双目投屏眼镜','采购记录','人民币'],
      ['当前仿真（非实测）',get('match').textContent],['供应商与报价日期',owner.value],['套件料号与板卡版本',sku.value],
      ['用途','物料','计价方式','数量','单位','单价（元）','计入小计（元）','核对说明'],
      ...items.map(([kind,name,unit,note],i)=>{
        const {mode,qty,price}=lines[i],buy=mode.value==='buy';
        return [kind,name,modes[mode.value],buy&&valid(qty)?qty.value:'',unit,buy&&valid(price)?yuan(cents(price)):'',subtotals[i]===null?'':yuan(subtotals[i]),note];
      }),
      ['另付运费及税费（元）',!billed?'无需计入':valid(fee)?yuan(cents(fee)):'待确认'],
      [get('total-title').textContent,noFigures?'待报价':yuan(amount)],['待核对',missing.join('、')],
      ...checks.map((label,i)=>[label,checkboxes[i].checked?'已核对':'待核对']),
      ...urls,['本次询价单',questions.value]
    ];
    const escape=v=>{const s=String(v);return '"'+(/^\s*[=+@\-\t\r]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';};
    const blob=new Blob(['\uFEFF'+rows.map(cells=>cells.map(escape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='Pi-Lab-Birdbath-采购记录.csv';
    host.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  });
  get('storage').textContent='仅在此浏览器记录填写内容，不发送给供应商。';
  summarize();updateQuestions();
  return evaluatedState=>{state={...state,...evaluatedState};updateQuestions();};
}
