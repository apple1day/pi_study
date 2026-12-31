// Functional model of a matched dual-panel kit in 2D mirror mode.
// Supply limits and load are scenario assumptions, not USB negotiation or measurements.
export const defaults = Object.freeze({
  source: 'phone', cable: 'video', board: true, left: true, right: true,
  opticsL: true, opticsR: true, limit: 900, hz: 60, brightness: 85,
  fov: 43, distance: 4, ambient: 25, eye: 'L'
});

export function evaluate(config = {}) {
  const s = { ...defaults, ...config };
  const plugged = s.board && s.cable !== 'off' && s.source !== 'lightning';
  const dp = plugged && s.cable === 'video' && ['phone', 'mac'].includes(s.source);
  const timing = [30, 60, 90].includes(s.hz);
  const panels = Number(s.left) + Number(s.right);
  // 5 V input-equivalent load. When the video link fails only the idle board remains.
  const milliwatts = dp && timing ? 1150 + panels * (200 + 6.5 * s.brightness) : 500;
  const demand = plugged ? Math.ceil(milliwatts / 5) : 0;
  const powered = plugged && demand <= s.limit;
  const signal = powered && dp && timing;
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
  } else if (!powered) {
    status = '供电不足'; hint = '估算需要 ' + demand + ' mA，超过当前上限。可降低亮度或换用供电充足的信号源。';
  } else if (s.cable === 'charge') {
    status = '有电，无视频'; hint = '充电线缺少视频通道，换回全功能 USB-C 视频线。';
  } else if (!dp) {
    status = '未进入 DP 模式'; hint = '这个 USB-C 端口只支持数据和供电。请选择支持 DP Alt Mode 的手机或电脑。';
  } else if (!timing) {
    status = '不支持该时序'; hint = '参考驱动板的 2D 上限为 1080p 90 Hz。选择 60 Hz 再试。';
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
  return { ...s, plugged, dp, timing, demand, powered, signal, litL, litR, visibleL, visibleR,
    count, status, hint, watts: powered ? milliwatts / 1000 : 0,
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
