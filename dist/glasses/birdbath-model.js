// Functional model of a matched dual-panel kit in 2D mirror mode.
// Supply limits and load are scenario assumptions, not USB negotiation or measurements.
export const defaults = Object.freeze({
  source: 'phone', cable: 'video', board: true, left: true, right: true,
  opticsL: true, opticsR: true, limit: 900, hz: 60, brightness: 85,
  fov: 43, distance: 4, ambient: 25, eye: 'L',
  supply: 5, resistance: 0.24, minV: 4.65, boardMw: 1150, panelMw: 850,
  cc: true, hpd: true, aux: true, training: true, lanes: 2, laneRate: 5.4, blanking: 19.36
});

export function evaluate(config = {}) {
  const s = { ...defaults, ...config };
  // A functional receiver, not a USB PD stack. Faults are independent scenario inputs.
  const plugged = s.board && s.cable !== 'off' && s.source !== 'lightning';
  const ccOK = plugged && s.cc;
  const dpCapable = ccOK && s.cable === 'video' && ['phone','mac'].includes(s.source);
  const timing = [30,60,90].includes(s.hz);
  const payload = s.lanes * s.laneRate * 0.8; // legacy DP RBR, HBR or HBR2
  const activeRate = 1920 * 1080 * 24 * s.hz / 1e9;
  const transport = activeRate * (1 + s.blanking / 100);
  const bandwidthOK = transport <= payload;
  const panels = Number(s.left) + Number(s.right);
  const candidate = dpCapable && s.hpd && s.aux && s.training && bandwidthOK && timing;
  // Constant input-current approximation referenced to 5 V, for comparing cables.
  // Compute the requested operating point before applying any failure latch.
  const eachMw = 200 + (s.panelMw - 200) * s.brightness / 100;
  const milliwatts = candidate ? s.boardMw + panels * eachMw : 500;
  const demand = ccOK ? Math.ceil(milliwatts / 5) : 0;
  const sourceV = ccOK ? s.supply : 0;
  const drop = demand / 1000 * s.resistance;
  const vin = Math.max(0,sourceV - drop);
  const wireLoss = (demand / 1000) ** 2 * s.resistance;
  const currentOK = demand <= s.limit;
  const voltageOK = vin >= s.minV;
  const powered = ccOK && currentOK && voltageOK;
  const dp = powered && dpCapable;
  const dpReady = dp && s.hpd && s.aux && s.training && bandwidthOK && timing;
  const signal = dpReady;
  const litL = signal && s.left, litR = signal && s.right;
  const visibleL = litL && s.opticsL, visibleR = litR && s.opticsR;
  const count = Number(visibleL) + Number(visibleR);
  let status = '双目同步', hint = '同一帧分别送到左右屏。试试断开一侧排线，观察另一侧的画面。';
  if (!s.board) {
    status = '驱动板已移除'; hint = '装回匹配的 DP 转双路 MIPI 驱动板，Micro-OLED 不能直连 USB-C。';
  } else if (s.cable === 'off') {
    status = '线缆已拔出'; hint = '插入全功能 USB-C 视频线，恢复供电和视频。';
  } else if (s.source === 'lightning') {
    status = '接口不匹配'; hint = 'iPhone 14 使用 Lightning，无法单线直连这块 DP 板。请切换到支持 DP 的信号源。';
  } else if (!ccOK) {
    status = 'CC 未连接'; hint = '模拟 C 对 C 连接检测失败，源端未开启 VBUS。换已知良好的线，核对端口和插接状态。';
  } else if (!currentOK) {
    status = '供电不足'; hint = '估算需要 ' + demand + ' mA，超过当前上限。可降低亮度或换用供电充足的信号源。';
  } else if (!voltageOK) {
    status = '板端欠压'; hint = '带载预测电压低于假设门限。先换短线、去掉转接头，再在同一负载下测量两端电压。';
  } else if (s.cable === 'charge') {
    status = '有电，无视频'; hint = '充电线缺少视频通道，换回全功能 USB-C 视频线。';
  } else if (!dp) {
    status = '未进入 DP 模式'; hint = '这个 USB-C 端口只支持数据和供电。请选择支持 DP Alt Mode 的手机或电脑。';
  } else if (!s.hpd) {
    status = '未检测到显示器'; hint = 'DP 模式已进入，但 HPD 未就绪。检查驱动板启动和热插拔状态，先用已知正常的主机复测。';
  } else if (!s.aux) {
    status = '显示信息读取失败'; hint = '模拟 AUX 访问失败。核对主机能否读到 EDID 与 DPCD，先移除扩展坞和不透传视频的电流表。';
  } else if (!timing) {
    status = '不支持该时序'; hint = '参考驱动板的 2D 上限为 1080p 90 Hz。选择 60 Hz 再试。';
  } else if (!bandwidthOK) {
    status = '带宽预算不足'; hint = '降低刷新率，核对主机、线缆和板卡共同支持的链路速率和通道数。';
  } else if (!s.training) {
    status = 'DP 训练失败'; hint = '已识别显示器但主链路未锁定。以 1080p60 短线直连复测，必要时导出主机链路日志。';
  } else if (count < 2) {
    status = count ? (visibleL ? '仅左眼可见' : '仅右眼可见') : '双眼均无画面';
    const issues = [];
    for (const [name, lit, optical] of [['左', litL, s.opticsL], ['右', litR, s.opticsR]]) {
      if (!lit) issues.push(name + '屏排线已断开');
      if (!optical) issues.push(name + '侧 Birdbath 已移除' + (lit ? '，屏亮但光路中断' : ''));
    }
    hint = issues.join('。') + '。点击对应元件可恢复。';
  }
  const diagonal = 2 * s.distance * Math.tan(s.fov * Math.PI / 360);
  return { ...s, plugged, ccOK, dp, dpReady, timing, payload, activeRate, bandwidthOK, transport,
    sourceV, drop, vin, wireLoss, currentOK, voltageOK, eachMw, candidate, demand, powered, signal, litL, litR, visibleL, visibleR,
    count, status, hint, watts: powered ? sourceV * demand / 1000 : 0,
    // One RGB888 stream is duplicated inside the board. Excludes blanking and link encoding.
    gbps: signal ? 1920 * 1080 * 24 * s.hz / 1e9 : 0,
    inches: diagonal / 0.0254, width: diagonal * 16 / Math.hypot(16, 9) };
}

// Letterbox portrait or ultrawide content without stretching.
export function fitFrame(w, h, width, height) {
  const scale = Math.min(width / w, height / h);
  const dw = Math.round(w * scale), dh = Math.round(h * scale);
  return [Math.floor((width - dw) / 2), Math.floor((height - dh) / 2), dw, dh];
}
