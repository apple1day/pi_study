// Operator-entered observations. All predicted readings are snapshots of the model.
export function mountLog(host) {
  const key = 'pi-lab-birdbath-log-v1';
  const stages = [
    ['前置确认','断电核对装箱单、板号、左右排线方向、原厂接线图和额定输入。确认信号源支持 DP 视频输出。','记录板卡标签、线材料号及未确认项。针序不明时先向原厂确认。'],
    ['上电检查','按厂家方案用已确认的视频源和线材直连。按原厂指定测点记录同一稳定负载的源端、板端电压及输入电流。','写明亮度、时序、仪表和取样时刻。发现异常发热、异味或反复保护时断电排查。'],
    ['主机枚举','在主机的显示器设置中检查是否出现外接屏。先选双方都支持的 2D 模式，记下实际可选分辨率与刷新率。','记录系统识别名、实际时序和是否掉线。可换已知正常的主机或视频线做对照。'],
    ['左右显示','固定同一张校准图，分别观察左右画面的完整性、颜色、方向、缺线和闪烁。','写明问题在左、右或双侧。排线检查须断电，不按外形推测左右接口可以互换。'],
    ['眼位与合像','固定光机，逐眼核对画面四角和中心，记录眼距、佩戴距离、屈光设置及双眼合像情况。','记录边缘裁切、重影方向及支架位置。请区分单眼成像异常与双眼相对偏移。'],
    ['稳定性','按厂家测试条件固定主机、亮度与内容，对比启动和稳定后的多组读数。每个时刻单独保存一条。','记录运行时长、环境及温度测点、掉帧或断连次数。按实物规格判断，勿以仿真门限代替验收值。']
  ];
  const points = {src:'源端 VBUS',cc:'CC 连接检测',vin:'板端输入',dp:'DP 视频链路',left:'左眼显示',right:'右眼显示',opticsL:'左眼光学',opticsR:'右眼光学'};
  const results = ['待判定','符合预期','发现异常'];
  const params = [
    ['src','源端电压','V',3],['vin','板端电压','V',3],['ma','输入电流','mA',1],
    ['drop','路径压降','V',3],['r','等效回路电阻','Ω',3],['sourceW','源端功耗','W',3],
    ['boardW','板端功耗','W',3],['loss','路径损耗','W',3]
  ];
  const fields = ['board','source','wire','src','vin','ma','result','note'];
  const text = (x,n=240) => typeof x==='string' ? x.slice(0,n) : '';
  const finite = Number.isFinite;
  const num = x => finite(x) && x>=0 && x<=1000000 ? x : null;
  function readings(src, vin, ma) {
    src=num(src);vin=num(vin);ma=num(ma);
    const a = ma===null ? null : ma/1000;
    const drop = vin===null || src===null ? null : src-vin;
    const product = v => v===null || a===null ? null : v*a;
    return {src,vin,ma,drop,r:drop!==null&&drop>=0&&a>0 ? drop/a : null,
      sourceW:product(src), boardW:product(vin), loss:drop!==null&&drop>=0 ? product(drop) : null};
  }
  const format=(n,d)=>finite(n)?n.toFixed(d):'—';
  const labels=['项目','模型预估','手填 / 推算','差值'];
  function drawTable(target, model, actual) {
    const html = params.map(([name,label,unit,precision])=>{
      const x=model[name],y=actual[name];
      const delta=finite(x)&&finite(y)?y-x:null;
      const diff=delta===null?'—':(delta>0?'+':'')+format(delta,precision);
      return `<tr><th scope="row">${label} <small>${unit}</small></th><td>${format(x,precision)}</td><td data-read="${name}">${format(y,precision)}</td><td>${diff}</td></tr>`;
    }).join('');
    // Only constant headings and formatted finite numbers enter the HTML.
    target.innerHTML='<table><thead><tr>'+labels.map(t=>'<th scope="col">'+t+'</th>').join('')+'</tr></thead><tbody>'+html+'</tbody></table>';
  }
  host.innerHTML=`
    <div class="bb-log">
      <section class="bb-log-card">
        <div class="bb-log-row"><h2>分阶段调试</h2><span data-complete></span></div>
        <div class="bb-log-steps">${stages.map(([name],i)=>`<button data-stage="${i}" type="button">0${i+1}　${name}<small></small></button>`).join('')}</div>
        <div class="bb-log-tip"><strong data-action></strong><p data-advice></p></div>
      </section>
      <div class="bb-log-grid">
        <section class="bb-log-card">
          <h2>记录实物结果</h2>
          <p>本页不会读取硬件。没有仪表数据时可以只记观察现象，空项保留为未知。</p>
          <div class="bb-log-inputs">
            <label>套件料号、板号与固件版本<input data-field="board" maxlength="120" placeholder="照抄实物标签或写样机编号"></label>
            <label>主机与系统版本<input data-field="source" maxlength="120" placeholder="型号、系统、端口"></label>
            <label class="bb-log-full">线材与仪表<input data-field="wire" maxlength="120" placeholder="线长、转接、表计型号和测量位置"></label>
          </div>
          <div class="bb-log-values">${params.slice(0,3).map(([name,label,unit])=>`<label>${label}（${unit}）<input type="number" min="0" max="1000000" step="any" inputmode="decimal" data-field="${name}" placeholder="未测"></label>`).join('')}</div>
          <label>实测现象与条件<textarea data-field="note" maxlength="1200" rows="3" placeholder="如实记录实际时序、亮度、环境、异常和复测结果"></textarea></label>
          <div class="bb-log-row bb-log-actions">
            <label>人工判定<select data-field="result">${results.map((r,i)=>`<option value="${i}">${r}</option>`).join('')}</select></label>
            <button type="button" class="bb-log-primary" data-save>保存本次记录</button>
          </div>
          <p data-message role="status"></p>
        </section>
        <section class="bb-log-card">
          <div class="bb-log-row"><h2>模拟与实测对照</h2><span data-point></span></div>
          <p data-scene></p>
          <div class="bb-log-table" data-current></div>
          <p data-warning role="status"></p>
          <p>前三项由你填写。差值 = 实测或推算值 − 模型值。测点为虚拟位置，实物只按厂家说明测量。</p>
          <details><summary>计算方法与误差来源</summary>
            <p>电流 I = 输入毫安数 ÷ 1000。ΔV = 源端电压 − 板端电压。R = ΔV ÷ I，功耗 P = V × I，损耗 = ΔV × I。</p>
            <p>仅对同一路径、同一稳定负载的读数做比较。R 包含往返导线、接点、转接件及串接仪表的影响。小电流时结果容易受分辨率影响。<a href="https://www.fluke.com/en-us/learn/blog/electrical/what-is-ohms-law" target="_blank" rel="noopener noreferrer">欧姆定律说明</a></p>
          </details>
        </section>
      </div>
      <section class="bb-log-card">
        <div class="bb-log-row"><h2 data-title>历史记录</h2><button type="button" data-export-log>导出全部 CSV</button></div>
        <p data-store>按保存时间倒序显示，展开可看当时的模拟快照。仅保存在本浏览器，请定期导出。</p>
        <div data-history></div>
      </section>
    </div>`;
  const node = n=>host.querySelector('[data-'+n+']');
  const steps=[...host.querySelectorAll('[data-stage]')];
  const input=Object.fromEntries(fields.map(k=>[k,host.querySelector('[data-field="'+k+'"]')]));
  const value=k=>input[k].value.trim();
  const collect=()=>Object.fromEntries(fields.map(k=>[k,value(k)]));
  let data;
  try { data=JSON.parse(localStorage.getItem(key)); } catch {}
  const validStage=i=>Number.isInteger(i)&&i>=0&&i<stages.length;
  const validResult=i=>[0,1,2].includes(Number(i));
  const records=(Array.isArray(data?.records)?data.records:[]).filter(r=>
    validStage(r?.stage)&&validResult(r.result)&&typeof r.time==='string'&&typeof r.board==='string'&&
    typeof r.source==='string'&&r.model&&r.actual&&typeof r.scene==='string'&&Object.hasOwn(points,r.point));
  let stage=validStage(data?.stage)?data.stage:0;
  let state={}, point='vin';
  const draft=data?.draft??{};
  for (const k of fields) input[k].value=k==='result'?(validResult(draft[k])?String(draft[k]):'0'):text(draft[k],k==='note'?1200:120);
  function store() {
    try {
      localStorage.setItem(key,JSON.stringify({stage,records,draft:collect()}));
      node('store').textContent='已保存在此浏览器，按时间倒序显示。展开可看保存时的模拟快照，请定期导出。';
    } catch {
      node('store').textContent='浏览器无法持久保存更改。刷新可能丢失本次记录，请立即导出 CSV。';
    }
  }
  function renderSteps() {
    let passed=0;
    steps.forEach((button,i)=>{
      const last=records.find(r=>r.stage===i&&r.board===value('board')&&r.source===value('source')&&r.wire===value('wire'));
      const result=last?Number(last.result):-1;
      if (result===1) passed++;
      button.querySelector('small').textContent=results[result]||'未记录';
      button.dataset.verdict=result;
      button.setAttribute('aria-pressed',String(stage===i));
    });
    node('complete').textContent='当前板卡、主机及线材 · 符合预期 '+passed+' / 6';
    node('action').textContent=stages[stage][1];
    node('advice').textContent=stages[stage][2];
  }
  function comparison() {
    const s=state;
    const measured=['src','vin','ma'].map(k=>value(k)&&input[k].validity.valid?input[k].valueAsNumber:null);
    const actual=readings(...measured);
    const model=readings(s.sourceV,s.vin,s.demand);
    const reasons=[];
    if (actual.drop!==null&&actual.drop<0) reasons.push('板端电压高于源端。请核对测点、参考地和取样时间，暂不估算电阻与损耗。');
    if (actual.ma===0) reasons.push('电流为零，无法估算回路电阻。');
    if (!s.powered&&s.demand>0) reasons.push('模型已触发保护，表内为保护动作前的需求估算，不能当作关断后的实测读数。');
    const simSource={phone:'DP 手机',mac:'Mac',usb:'仅 USB 数据',lightning:'iPhone 14'}[s.source];
    const cable={video:'视频线',off:'拔线',charge:'充电线'}[s.cable];
    const scene=simSource?[simSource,cable,s.hz+' Hz','亮度 '+s.brightness+'%',s.limit+' mA 上限',s.status].join(' · '):'等待模拟参数';
    node('point').textContent='模拟测点 · '+points[point];
    node('scene').textContent=scene;
    node('warning').textContent=reasons.join(' ');
    drawTable(node('current'),model,actual);
    return {actual,model,scene,flag:reasons.join(' ')};
  }
  const date = iso=>new Date(iso).toLocaleString('zh-CN',{hour12:false});
  function element(parent,tag,content='') {
    const el=document.createElement(tag);
    el.textContent=content;parent.appendChild(el);return el;
  }
  function history() {
    const list=node('history'); list.replaceChildren();
    node('title').textContent='历史记录 · '+records.length;
    node('export-log').disabled=!records.length;
    if(!records.length)element(list,'p','还没有保存的实物记录。');
    for (const [i,r] of records.entries()) {
      const row=element(list,'details');
      const summary=element(row,'summary');
      element(summary,'strong',stages[r.stage][0]+' · '+results[r.result]);
      element(summary,'span',date(r.time)+' · '+(r.board||'板号未记')+' · '+(r.source||'主机未记'));
      element(row,'p','线材与仪表　'+(text(r.wire)||'未记录'));
      element(row,'p','模拟测点　'+points[r.point]+' · '+r.scene);
      const grid=element(row,'div');grid.className='bb-log-table';
      drawTable(grid,r.model,r.actual);
      if (r.flag) element(row,'p',text(r.flag));
      if (r.note) element(row,'p','实测备注　'+text(r.note,1200));
      const remove=element(row,'button','删除此条');remove.type='button';
      remove.onclick=()=>{
        if(!window.confirm('删除 '+date(r.time)+' 的这条记录？'))return;
        records.splice(i,1);history();renderSteps();store();
        node('message').textContent='已删除一条记录。';
      };
    }
  }
  steps.forEach((button,i)=>button.addEventListener('click',()=>{
    stage=i;renderSteps();store();
    node('message').textContent='保存阶段为“'+stages[stage][0]+'”。请核对读数和备注。';
  }));
  host.addEventListener('input',event=>{
    if(!event.target.matches('[data-field]'))return;
    node('message').textContent='';
    comparison();renderSteps();store();
  });
  node('save').addEventListener('click',()=>{
    const invalid=['src','vin','ma'].find(k=>!input[k].validity.valid);
    if (invalid) { input[invalid].reportValidity();return; }
    const {actual,model,scene,flag}=comparison();
    if([actual.src,actual.vin,actual.ma].every(v=>v===null)&&!value('note')){
      node('message').textContent='至少填一项实物读数或一条观察备注。模拟值不会自动填入。';return;
    }
    const {board,source,wire,note,result}=collect();
    records.unshift({time:new Date().toISOString(),stage,point,board,source,wire,note,result,actual,model,scene,flag});
    for (const k of ['src','vin','ma','note']) input[k].value='';
    input.result.value='0';
    history();renderSteps();comparison();store();
    node('message').textContent='已记录“'+stages[stage][0]+'”，可在下方展开查看。';
  });
  node('export-log').addEventListener('click',()=>{
    const titles=params.flatMap(([,name,unit])=>['模型','实测或推算','差值'].map(x=>x+' '+name+' ('+unit+')'));
    const rows=[['保存时间 UTC','阶段','人工判定','套件与板号','主机与系统','线材与仪表','模拟测点','模拟状态',...titles,'对照提示','实测备注']];
    for(const r of records){
      const values=params.flatMap(([k,,unit,n])=>{
        const x=r.model[k],y=r.actual[k];
        return [x,y,finite(x)&&finite(y)?y-x:null].map(v=>finite(v)?v.toFixed(n):'');
      });
      rows.push([r.time,stages[r.stage][0],results[r.result],r.board,r.source,r.wire,points[r.point],r.scene,...values,r.flag,r.note]);
    }
    const escape=v=>{
      let s=String(v??'');
      if(/^\s*[=+@\-\t\r\n＝＋－＠]/.test(s)&&!/^-[0-9]+(?:\.[0-9]+)?$/.test(s)) s="'"+s;
      return '"'+s.replaceAll('"','""')+'"';
    };
    const csv=rows.map(row=>row.map(escape).join(',')).join('\r\n');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
    a.download='Pi-Lab-Birdbath-实测记录.csv';
    host.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  });
  renderSteps();history();comparison();
  return (s,selected='vin')=>{
    state=s||{};
    point=Object.hasOwn(points,selected)?selected:'vin';
    comparison();
  };
}
