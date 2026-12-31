import { mountBench } from './birdbath-bench.js';
import { mountKit } from './birdbath-kit.js';
import { mountAssembly } from './birdbath-assembly.js';
import { mountLog } from './birdbath-log.js';
import { defaults, evaluate, fitFrame } from './birdbath-model.js';
import { renderWiring, renderOptics } from './birdbath-diagram.js';
import { drawDemo } from './birdbath-demo.js';
import { FrameMeter } from './stream.js';

const el = id => document.getElementById(id);
const text = (id, value) => { el(id).textContent = value; };
const pressed = (node, value) => node.setAttribute('aria-pressed', String(value));
const context = id => el(id).getContext('2d', {alpha:false});
const lenses = [context('lensL'), context('lensR')];
const image = context('image');
let panels = [];
const demo = document.createElement('canvas');
const meter = new FrameMeter();
const configs = ['source','cable','limit','hz','brightness','distance','fov','ambient'];
const parts = {cable:'USB-C 线', board:'驱动板', left:'左排线', right:'右排线', opticsL:'左光学组', opticsR:'右光学组'};
const modes = [...document.querySelectorAll('#preview [data-mode]')];
let config = {...defaults}, state = evaluate(config);
let lastCable = 'video';
let wearing = false, section = false, paused = false, mode = 'film';
let elapsed = 0, previous = 0, next = 0, updated = 0, media = null, message = '';

function resetMeter() {
  meter.reset(performance.now());
  next = 0;
  updated = 0;
  text('fps', '—');
}

function clear(ctx) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function clearAll() {
  for (const ctx of [...lenses, image, ...panels]) clear(ctx);
}

// Duplicate the same source frame after fitting it to the 16:9 panel.
// No readback of user media, audio access, persistence or network transport.
function draw(force = false) {
  if ((!state.litL && !state.litR) || !mode || (media && media.video.readyState < 2)) {
    if (force) clearAll();
    return false;
  }
  let src, w, h;
  if (media) {
    const v = media.video;
    if (!v.videoWidth || !v.videoHeight) return false;
    if (!v.requestVideoFrameCallback && media.lastTime !== v.currentTime) {
      media.lastTime = v.currentTime;
      media.fresh = true;
    }
    if (!force && !media.fresh) return false;
    media.fresh = false;
    src = v; w = v.videoWidth; h = v.videoHeight;
  } else {
    drawDemo(demo, elapsed / 1000, mode);
    src = demo; w = src.width; h = src.height;
  }
  // The board can still drive an OLED after its optical block has been removed.
  const paint = (ctx, lit) => {
    if (force || lit) clear(ctx);
    if (!lit) return;
    ctx.globalAlpha = state.brightness / 100;
    ctx.drawImage(src, ...fitFrame(w, h, ctx.canvas.width, ctx.canvas.height));
    ctx.globalAlpha = 1;
  };
  paint(lenses[0], state.visibleL);
  paint(lenses[1], state.visibleR);
  if (panels.length) {
    paint(panels[0], state.litL);
    paint(panels[1], state.litR);
  }
  if (wearing) {
    if (state.count) image.drawImage(lenses[state.visibleL ? 0 : 1].canvas, 0, 0);
    else clear(image);
  }
  return true;
}

function tick(t) {
  requestAnimationFrame(tick);
  if (document.hidden || el('preview').hidden || paused || !mode || (!state.litL && !state.litR) || mode === 'grid') return;
  if (previous) elapsed += t - previous;
  previous = t;
  if (t < next - 0.6) return;
  const interval = 1000 / state.hz;
  next = next && t - next < interval ? next + interval : t + interval;
  if (draw()) meter.complete(t);
  if (t - updated > 300 && t - meter.started >= 1000) {
    text('fps', meter.read(t).displayFPS.toFixed(1));
    updated = t;
  }
}

function endMedia() {
  const old = media;
  media = null;
  if (old) {
    old.stream?.getTracks().forEach(track => track.stop());
    const v = old.video;
    if (old.callback != null) v.cancelVideoFrameCallback(old.callback);
    v.onerror = null;
    v.pause();
    v.srcObject = null;
    v.removeAttribute('src');
    v.load();
    if (old.url) URL.revokeObjectURL(old.url);
  }
  paused = false;
  previous = elapsed = 0;
  mode = '';
  clearAll();
  resetMeter();
}

function stop(reason = '已停止并清屏。选择一项演示内容即可重新预览。') {
  endMedia();
  message = reason;
  render();
}

function selectDemo(key) {
  endMedia();
  mode = key;
  message = '';
  demo.width = key === 'phone' ? 540 : 960;
  demo.height = key === 'phone' ? 960 : 540;
  render();
}

// A session identity also guards against a late screen-picker result after reset.
async function playMedia(file) {
  endMedia();
  const v = document.createElement('video');
  const session = media = {video:v, fresh:false};
  mode = file ? 'file' : 'share';
  v.muted = true;
  v.playsInline = true;
  message = file ? '正在读取本地视频…' : '请选择要共享的窗口。建议选择另一个标签页，避免重复套画。';
  render();
  const fail = () => {
    if (media === session) stop(file ? '当前浏览器无法播放该视频，请换一个可解码的文件。' :
      '未能共享。请使用支持屏幕共享的桌面浏览器并允许访问，也可以选择本地视频。');
  };
  try {
    v.onerror = fail;
    if (file) {
      session.url = URL.createObjectURL(file);
      v.loop = true;
      v.src = session.url;
    } else {
      const stream = await navigator.mediaDevices.getDisplayMedia({video:true, audio:false});
      if (media !== session) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      session.stream = stream;
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        if (media === session) stop('共享已结束，画面已清除。');
      }, {once:true});
      v.srcObject = stream;
    }
    if (v.requestVideoFrameCallback) {
      function fresh() {
        if (media !== session) return;
        session.fresh = true;
        session.callback = v.requestVideoFrameCallback(fresh);
      }
      fresh();
    }
    await v.play();
    if (media !== session) return;
    message = file ? '本地视频正在静音循环播放。' : '正在共享所选画面，仅在当前页面预览。';
    render();
  } catch { fail(); }
}

function inspect() {
  const s = state;
  const checks = [
    ['供电', s.powered, s.powered ? s.vin.toFixed(2)+' V' : s.ccOK ? (s.currentOK?'欠压':'超出预算') : '无输入'],
    ['DP Alt Mode', s.powered && s.dp, s.powered && s.dp ? '已进入' : '未进入'],
    ['驱动板时序', s.signal, s.signal ? '1080p · ' + s.hz + ' Hz' : !s.board ? '未安装' : '未锁定'],
    ...['L','R'].map(side => [(side === 'L' ? '左' : '右') + '眼 Micro-OLED', s['lit'+side],
      !(side === 'L' ? s.left : s.right) ? '排线断开' : s['lit'+side] ? '已点亮' : '无信号']),
    ['Birdbath 成像', s.count === 2, s.count + ' / 2 眼可见']
  ];
  el('checks').replaceChildren(...checks.map(([name, ok, value]) => {
    const row = document.createElement('li'), label = document.createElement('span');
    row.className = ok ? 'ok' : 'fail';
    label.textContent = name;
    row.append(label, value);
    return row;
  }));
  el('diagram').innerHTML = section ? renderOptics(s) : renderWiring(s);
  panels = section ? [] : [context('panelL'), context('panelR')];
  el('eyeSelect').hidden = !section;
  pressed(el('wiring'), !section);
  pressed(el('optics'), section);
  pressed(el('leftEye'), s.eye === 'L');
  pressed(el('rightEye'), s.eye === 'R');
  text('instructions', section ? '沿绿色箭头看画面光如何进入眼睛，蓝色虚线表示环境光。' :
    s.count === 2 ? '点击线缆、驱动板、排线或光学组，查看画面变化。' : s.hint);
  for (const button of el('parts').children) {
    const key = button.dataset.part;
    const present = key === 'cable' ? s.cable !== 'off' : s[key];
    pressed(button, present);
    button.title = (present ? '断开' : '装回') + parts[key];
  }
}

function render() {
  state = evaluate(config);
  const s = state;
  if (media && !s.count) {
    endMedia();
    message = '显示链路中断，已停止播放。请重新选择内容。';
  }
  for (const id of configs) el(id).value = config[id];
  text('status', s.count === 2 && !mode ? '已清屏' : s.status);
  el('status').parentNode.classList.toggle('warn', s.count < 2);
  el('note').classList.toggle('warn', s.count < 2);
  text('note', s.count < 2 ? s.hint + (!mode ? message : '') : message || (wearing ?
    '单幅叠加示意。改变视场角可调画面占比，拉高环境光可观察对比度下降。' :
    mode === 'phone' ? '竖屏内容等比居中，两侧保留黑边。切换横屏影片可以铺满 16∶9 面板。' : s.hint));
  for (const side of ['L','R']) {
    const visible = s['visible' + side];
    const description = !s['lit' + side] ? '屏幕未亮' : !visible ? '光路中断' : mode ? '1920 × 1080' : '已清屏';
    text('label'+side, (side === 'L' ? '左眼' : '右眼') + '  ·  ' + description);
    el('label'+side).classList.toggle('fault', !visible);
    el('lens'+side).classList.toggle('lit', visible && !!mode);
  }
  for (const b of modes) pressed(b, mode === b.dataset.mode);
  el('pause').hidden = !mode || mode === 'grid' || mode === 'share' || (media && media.video.readyState < 2);
  text('pause', paused ? '继续' : '暂停');
  el('stop').hidden = !media;
  el('share').hidden = mode === 'share';
  el('share').disabled = el('fileBtn').disabled = !s.count;
  el('glasses').style.visibility = wearing ? 'hidden' : 'visible';
  document.querySelector('.eyes').hidden = wearing;
  el('pov').hidden = document.querySelector('.povTools').hidden = !wearing;
  pressed(el('wear'), wearing);
  pressed(el('pair'), !wearing);
  // Scale against a fixed 60-degree diagonal reference viewport.
  el('image').style.setProperty('--scale', Math.tan(s.fov * Math.PI/360) / Math.tan(Math.PI/6));
  el('city').style.opacity = s.ambient / 100;
  text('povScale', s.distance + ' m 处约 ' + Math.round(s.inches) + '″ · ' + s.fov + '°');
  text('rate', s.gbps.toFixed(2));
  text('power', s.watts.toFixed(2));
  text('inches', Math.round(s.inches));
  text('level', s.brightness + '%');
  text('angle', s.fov + '°');
  text('dist', s.distance.toFixed(1) + ' m');
  text('demand', s.demand + ' / ' + s.limit + ' mA');
  el('gauge').max = s.limit;
  el('gauge').value = s.demand;
  el('gauge').parentNode.classList.toggle('over', s.demand > s.limit);
  text('opticalNote', '相当于在 ' + s.distance + ' 米外看宽 ' + s.width.toFixed(2) + ' 米的屏幕。' +
    (s.fov === 43 ? '43° 为参考模组参数。' : '已切换到假设视场角。'));
  inspect();
  updateActive();
  previous = 0;
  resetMeter();
  draw(true);
}

function togglePart(key) {
  if (!Object.hasOwn(parts, key)) return;
  if (key === 'cable') {
    if (config.cable !== 'off') lastCable = config.cable;
    config.cable = config.cable === 'off' ? lastCable : 'off';
  }
  else config[key] = !config[key];
  render();
}

for (const [part, label] of Object.entries(parts)) {
  const b = document.createElement('button');
  b.dataset.part = part;
  b.textContent = label;
  b.onclick = () => togglePart(part);
  el('parts').append(b);
}
function changeDiagram(event) {
  const key = event.target.closest('[data-part]')?.dataset.part;
  if (!key) return;
  event.preventDefault();
  togglePart(key);
  if (event.type === 'keydown') el('diagram').querySelector('[data-part="' + key + '"]').focus({preventScroll:true});
}
el('diagram').onclick = changeDiagram;
el('diagram').onkeydown = e => {
  if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) changeDiagram(e);
};
for (const id of configs) {
  el(id).oninput = e => {
    if (id === 'cable' && config.cable !== 'off') lastCable = config.cable;
    config[id] = typeof defaults[id] === 'number' ? Number(e.target.value) : e.target.value;
    render();
  };
}
for (const b of modes) b.onclick = () => selectDemo(b.dataset.mode);
el('pair').onclick = () => { wearing = false; render(); };
el('wear').onclick = () => { wearing = true; render(); };
el('optics').onclick = () => { section = true; render(); };
el('wiring').onclick = () => { section = false; render(); };
el('leftEye').onclick = () => { config.eye = 'L'; render(); };
el('rightEye').onclick = () => { config.eye = 'R'; render(); };
el('pause').onclick = () => {
  paused = !paused;
  if (media) {
    const session = media;
    if (paused) session.video.pause();
    else session.video.play().catch(() => { if (media === session) stop('请重新选择视频。'); });
    message = paused ? '本地视频已暂停。' : '本地视频正在静音循环播放。';
  }
  render();
};
el('fileBtn').onclick = () => el('file').click();
el('file').onchange = e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (file) playMedia(file);
};
el('share').onclick = () => playMedia(null);
el('stop').onclick = () => stop();
el('reset').onclick = () => {
  config = {...defaults};
  bench.reset();
  lastCable = 'video';
  wearing = section = false;
  selectDemo('film');
};
el('help').onclick = () => el('guide').showModal();
document.addEventListener('visibilitychange', () => { previous = 0; resetMeter(); });
window.addEventListener('pagehide', () => { if (media) stop(); });
const tabs=[...document.querySelectorAll('.bb-tabs a')];
let current='preview';
const assembly=mountAssembly(el('assembly'));
const quote=mountKit(el('procure'));
const logbook=mountLog(el('records'));
const bench=mountBench(el('hardware'),defaults,changes=>{
  Object.assign(config,changes);
  if (config.cable!=='off') lastCable=config.cable;
  render();
}, switchView);
function updateActive(){
  if (current==='hardware') bench(state);
  if (current==='assembly') assembly(state);
  if (current==='procure') quote(state);
  if (current==='records') logbook(state,bench.point());
}
function switchView(key) {
  if(!tabs.some(t=>t.hash.slice(1)===key)) key='preview';
  if(current==='preview' && key!=='preview' && media) {
    endMedia();
    mode='film'; demo.width=960; demo.height=540;
    message='已关闭外部画面。返回预览后如需继续，请重新选择。';
  }
  current=key;
  for(const tab of tabs){
    const active=tab.hash.slice(1)===key;
    el(tab.hash.slice(1)).hidden=!active;
    if(active) {
      tab.setAttribute('aria-current','page');
      const nav=tab.parentElement;
      if(nav.scrollWidth>nav.clientWidth) nav.scrollLeft=tab.offsetLeft-nav.offsetLeft-(nav.clientWidth-tab.offsetWidth)/2;
    }
    else tab.removeAttribute('aria-current');
  }
  if(location.hash.slice(1)!==key && (key!=='preview'||location.hash)) history.pushState(null,'','#'+key);
  if(key==='preview') render();
  else updateActive();
  window.scrollTo(0,0);
}
for(const t of tabs)t.onclick=e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();switchView(t.hash.slice(1));}};
window.addEventListener('hashchange',()=>switchView(location.hash.slice(1)));
selectDemo('film');
switchView(location.hash.slice(1)||'preview');
requestAnimationFrame(tick);
