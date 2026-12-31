// XIAO ESP32-S3 Sense teaching model. All currents are estimates in mA.
// Seeed Sense schematic, sheet 4: R1/R2 = 5.1 kΩ, U4 = SGM40567-4.2,
// R10 = 220 kΩ. SGM40567 datasheet pp. 3–4 gives the IREF formula
// and typical precharge/termination ratios. SOC boundaries, efficiency,
// voltage display, reserve and load profiles below are simulation choices.
const FAST_MA = 24000 / 220;
const RESERVE = 20, PRE_END = 5, CV_START = 80;
const PRE_RATIO = 0.075, END_RATIO = 0.065;
const CV_SLOPE = (1 - END_RATIO) / (100 - CV_START);
const BAT_V = 3.7, USB_V = 5, USB_EFF = 0.90, PHOTO_SECONDS = 2;
const trips = {
  overcharge: '过充保护', overdischarge: '过放保护', overcurrent: '过流保护',
  short: '短路保护', hot: '过温停机'
};

export function powerDefaults() {
  return {
    capacity: 200, soc: 100, connected: true, usb: false, orientation: 1,
    cc1: 5100, cc2: 5100, shortCC: false, limit: 500, chargeRate: 1,
    standby: 3, photo: 180, video: 200, fault: 'none', speed: 1
  };
}

// Whitelist fields before reusing a saved project or a form value.
// A zero CC setting means an open circuit. A tied pair is a separate fault.
export function powerConfig(raw = {}) {
  const c = powerDefaults();
  if (!raw || typeof raw !== 'object') return c;
  const number = key => {
    const v = raw[key];
    return typeof v === 'number' || (typeof v === 'string' && v.trim()) ? Number(v) : NaN;
  };
  function range(key, min, max) {
    const n = number(key);
    if (Number.isFinite(n)) c[key] = Math.min(max, Math.max(min, n));
  }
  function option(key, values, fallback = c[key]) {
    const n = number(key);
    if (Object.hasOwn(raw, key)) c[key] = values.includes(n) ? n : fallback;
  }
  range('capacity', 50, 2000);
  range('soc', 0, 100);
  range('standby', 0.01, 100);
  range('photo', 1, 1000);
  range('video', 1, 1000);
  option('orientation', [1, 2]);
  option('limit', [100, 500, 1500, 3000]);
  option('chargeRate', [0.2, 0.5, 1, 2]);
  option('speed', [1, 10, 60, 600]);
  for (const key of ['cc1', 'cc2']) option(key, [0, 1000, 2550, 5100, 10000], 0);
  for (const key of ['connected', 'usb', 'shortCC']) {
    if (typeof raw[key] === 'boolean') c[key] = raw[key];
  }
  if (typeof raw.fault === 'string' && Object.hasOwn(trips, raw.fault)) c.fault = raw.fault;
  return c;
}

// Advance in units of SOC points deliverable at the nominal fast charge rate.
// Solve each segment analytically so a single long step and many short ones
// agree. In CV, dSOC/dt decreases linearly with SOC, down to the cutoff.
function chargeSoc(soc, points) {
  for (const [end, ratio] of [[PRE_END, PRE_RATIO], [CV_START, 1]]) {
    if (soc >= end) continue;
    const need = (end - soc) / ratio;
    if (points < need) return soc + ratio * points;
    points -= need;
    soc = end;
  }
  const ratio = 1 - CV_SLOPE * (soc - CV_START);
  if (points >= Math.log(ratio / END_RATIO) / CV_SLOPE) return 100;
  return Math.min(100, soc - ratio * Math.expm1(-CV_SLOPE * points) / CV_SLOPE);
}

// Pure step: supply the returned SOC to the next call. Time is already in
// simulated seconds. Currents are end-of-step values, consumedMah is the
// signed integral (+ discharge, − charge). No wall clock or hardware reads.
export function cameraPower(config, mode = 'standby', seconds = 0, storage = 'sd', packOK = true) {
  const c = powerConfig(config);
  if (mode !== 'photo' && mode !== 'video') mode = 'standby';
  const elapsed = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const warnings = [];
  const rd = c.orientation === 1 ? c.cc1 : c.cc2;
  const ccOK = !c.shortCC && rd === 5100;
  const usbLoad = BAT_V * c[mode] / (USB_V * USB_EFF);
  const allowedChargeMa = c.capacity * c.chargeRate;
  const present = !!packOK && c.connected;
  let trip = trips[c.fault] || '';
  let usbOK = false;
  if (c.usb && !trip) {
    if (storage === 'usb') warnings.push('U 盘占用 USB Host，禁止接入 USB-C 供电');
    else if (c.shortCC) warnings.push('CC1 与 CC2 短接，应各自独立下拉');
    else if (!ccOK) warnings.push('CC' + c.orientation + (rd ? ' 下拉阻值错误' : ' 开路'));
    else if (usbLoad > c.limit) warnings.push('USB 电流预算不足，拒绝接入');
    else {
      usbOK = true;
      if (c.cc1 !== c.cc2) warnings.push('另一方向的 CC 下拉异常，翻转会断电');
    }
  }

  // These are bench interlocks, not firmware control of U4. Reserve room for
  // full CC before charging. Never silently reduce the fixed IREF setting.
  let charging = usbOK && present;
  if (charging && FAST_MA > allowedChargeMa) {
    charging = false;
    warnings.push('约 109 mA 超过电池允许充电倍率，模拟器禁充');
  } else if (charging && usbLoad + FAST_MA > c.limit) {
    charging = false;
    warnings.push('USB 预算不足以同时供电和恒流充电，模拟器禁充');
  }

  let soc = c.soc, secondsUsed = 0;
  if (usbOK) {
    secondsUsed = elapsed;
    if (charging) soc = chargeSoc(soc, FAST_MA * elapsed / (36 * c.capacity));
  } else if (!trip && present) {
    // End a capture exactly at the reserve boundary. The caller can save,
    // then step in standby. Do not debit any unrecorded portion as video.
    const floor = mode === 'standby' ? 0 : RESERVE;
    const remaining = Math.max(0, soc - floor) * 36 * c.capacity / c[mode];
    secondsUsed = Math.min(elapsed, remaining);
    if (soc > floor) soc = elapsed >= remaining ? floor : soc - c[mode] * elapsed / (36 * c.capacity);
  }
  if (!trip && present && soc === 0 && !usbOK) trip = trips.overdischarge;
  const usable = present && !trip && (soc > 0 || charging);
  const source = usbOK ? 'usb' : usable ? 'battery' : 'off';
  const canCapture = usbOK || (usable && soc > RESERVE);
  const phase = !charging ? 'off' : soc >= 100 ? 'full' :
    soc < PRE_END ? 'precharge' : soc < CV_START ? 'cc' : 'cv';
  const chargeMa = phase === 'precharge' ? FAST_MA * PRE_RATIO : phase === 'cc' ? FAST_MA :
    phase === 'cv' ? FAST_MA * (1 - CV_SLOPE * (soc - CV_START)) : 0;
  const loadMa = source === 'off' ? 0 : canCapture ? c[mode] : c.standby;
  const batMa = source === 'battery' ? loadMa : chargeMa ? -chargeMa : 0;
  const usbMa = usbOK ? usbLoad + chargeMa : 0;
  const labels = {precharge:'预充', cc:'恒流充电', cv:'恒压收尾', full:'充满停充', off:'暂停充电'};
  let state;
  if (trip) {
    state = trip;
    warnings.push('模拟保护断开，停止拍摄与充放电');
  } else if (usbOK) state = present ? 'USB · ' + labels[phase] : '仅 USB 供电';
  else if (!present) state = '未接可用电源';
  else if (!canCapture) {
    state = '低电量待机';
    warnings.push('电量 ≤ 20%，停止拍摄并预留保存电量');
  } else state = '电池供电';

  const available = usable ? Math.max(0, soc - RESERVE) * c.capacity / 100 : 0;
  const volts = !present ? 0 : phase === 'cv' ? 4.2 : 3.3 + 0.9 * soc / 100;
  return {
    soc, source, state, warning: warnings.join('。'), usbOK, packOK: usable, canCapture,
    stop: !canCapture, trip, phase, rd, ccOK, allowedChargeMa, chargeMa, batMa, usbMa,
    loadMa, mw: BAT_V * loadMa, volts, reserve: RESERVE, secondsUsed,
    mAh: c.capacity * soc / 100, consumedMah: c.capacity * (c.soc - soc) / 100,
    minutes: 60 * available / c[mode], standbyMinutes: 60 * available / c.standby,
    videoMinutes: 60 * available / c.video, photos: Math.floor(3600 * available / (c.photo * PHOTO_SECONDS))
  };
}
