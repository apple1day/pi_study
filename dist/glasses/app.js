import { initialState, output, connect, advance } from './model.js?v=1.11.0';
import { desktops, widgets, frame, screenSVG, wearer } from './screens.js?v=1.11.0';
import { cutaway } from './cutaway.js?v=1.11.0';
import { device } from './device.js?v=1.11.0';

const byId = id => document.getElementById(id);
const paths = {
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2.2Q12 12.5 12 14M12 17h.01',
  reset: 'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  back: 'M20 12H4m7-7-7 7 7 7',
  glasses: 'M2 12l2-6q.5-1 2-1h1m15 7-2-6q-.5-1-2-1h-1M2 11h8v4a4 4 0 1 1-8 0zm12 0h8v4a4 4 0 1 1-8 0zm-4 2q2-2 4 0',
  eye: 'M1 12Q12-5 23 12 12 29 1 12Zm14 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  layers: 'M2 7 12 2 22 7 12 12ZM2 12l10 5 10-5M2 17l10 5 10-5',
  expand: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  mirror: 'M8 4h13v11H8zM4 9H2v11h13v-2',
  extend: 'M2 5h10v12H2zm14 0h6v12h-6zM5 20h4m8 0h4',
  bolt: 'M14 2 4 14h7l-1 8L20 10h-7Z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 12h2m16 0h2M12 2v2m0 16v2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  port: 'M7 7h10a5 5 0 0 1 0 10H7A5 5 0 0 1 7 7Zm1 5h8',
  camera: 'M2 7h5l2-3h6l2 3h5v13H2zm14 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  forward: 'M3 5v14l9-7zm10 0v14l9-7z',
  computer: 'M3 4h18v13H3zm9 13v3m-5 0h10',
  close: 'M5 5l14 14M19 5 5 19'
};
document.querySelectorAll('[data-icon]').forEach(icon => {
  icon.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[icon.dataset.icon]}"/></svg>`;
});
for (const id of ['desktop', 'video']) {
  for (const [value, name] of Object.entries(desktops)) byId(id).add(new Option(name, value));
}

const views = { device: '眼镜外观', wearer: '佩戴视角', structure: '结构拆解' };
const dialog = byId('dialog');
let state = initialState();
let view = 'device';
let started = Date.now();

function currentDate() {
  return new Date(started + state.minutes * 60000);
}

function scene() {
  const display = output(state);
  const props = { ...state, ...display };
  const markup = frame(display.content, state, currentDate());
  if (view === 'structure') return cutaway(props);
  if (view === 'wearer') return wearer(markup, state.brightness, display.rgb);
  return device(markup, props);
}

// The enlarged copy shares the document, so SVG paint servers need separate IDs.
function enlargedScene(picture) {
  return picture.replaceAll('id="', 'id="zoom-').replaceAll('url(#', 'url(#zoom-').replaceAll('href="#', 'href="#zoom-');
}

function paintModel() {
  const model = byId('model');
  const picture = scene();
  // Preserve the keyboard focus on interactive hardware when redrawing.
  if (model.firstElementChild) model.firstElementChild.outerHTML = picture;
  else model.innerHTML = picture;
  if (dialog.open && dialog.classList.contains('enlarged')) byId('dialogContent').innerHTML = enlargedScene(picture);
  if (view !== 'device') {
    model.querySelectorAll('.hit').forEach(button => button.remove());
    return;
  }
  if (!byId('cameraHit')) {
    model.insertAdjacentHTML('beforeend', `
      <button class="hit" data-jack="left"></button>
      <button class="hit" data-jack="right"></button>
      <button class="hit" id="cameraHit" aria-label="切换鼻梁摄像头" title="切换鼻梁摄像头"></button>`);
    byId('cameraHit').onclick = toggleCamera;
  }
  byId('cameraHit').disabled = !output(state).power;
  byId('cameraHit').setAttribute('aria-pressed', String(state.camera));
  for (const jack of model.querySelectorAll('[data-jack]')) {
    const side = jack.dataset.jack;
    const port = output(state).port;
    const action = port === side ? '拔线' : port ? '换到此侧' : '连接电脑';
    jack.title = (side === 'left' ? '左' : '右') + '侧 Type-C · ' + action;
    jack.setAttribute('aria-label', jack.title);
    jack.onclick = () => setMode(port === side ? 'standalone' : port ? state.mode : 'mirror', side);
  }
}

function render() {
  const { rgb, port, power, charging, content, camera } = output(state);
  const side = state.side === 'left' ? '左' : '右';
  const hint = {
    standalone: '双侧电池供电，显示绿色单色信息。选择任一接口后，可切换到电脑或充电模式。',
    charge: side + '侧接入充电线。当前没有视频信号，镜片保持单色显示。',
    mirror: side + '侧接入电脑。切换电脑主屏画面，两片镜片同步显示相同内容。',
    extend: side + '侧接入电脑。镜片作为第二块屏幕，画面可与电脑主屏分别切换。'
  };
  const summary = !power ? '电量耗尽，请接入电源' : hint[state.mode];
  if (byId('modeHint').textContent !== summary) byId('modeHint').textContent = summary;
  byId('displayStatus').textContent = !power ? '镜片熄屏' : rgb ? 'RGB 三色显示' : '单色显示';
  byId('displayStatus').className = 'chip' + (!power ? ' off' : rgb ? ' rgb' : '');
  byId('viewHint').textContent = {
    device: '按佩戴方向标注 · 点击接口可插拔',
    wearer: '虚拟街景 · 镜片叠加效果',
    structure: '镜片分层与双侧镜腿 · 示意图'
  }[view];
  byId('signal').textContent = !power ? '无供电' : rgb ? '电脑视频输入' : '本机信息';
  byId('powerSource').textContent = port ? side + '侧 Type-C 供电' : power ? '电池供电' : '已关机';
  byId('unplug').disabled = !port;
  document.querySelector('.ports').dataset.wired = port ? 'yes' : 'no';
  for (const key of ['view','mode','hud','side']) {
    for (const button of document.querySelectorAll('[data-' + key + ']')) {
      button.setAttribute('aria-pressed', String(button.dataset[key] === (key === 'view' ? view : state[key])));
      if (key === 'hud') button.disabled = !power;
    }
  }
  byId('widgets').hidden = rgb;
  byId('videoSource').hidden = !rgb;
  document.querySelector('label[for="video"]').textContent = state.mode === 'extend' ? '扩展屏画面' : '电脑主屏画面';
  byId('video').value = state.mode === 'extend' ? state.extended : state.desktop;
  byId('desktop').value = state.desktop;
  byId('transfer').hidden = !state.photo;
  byId('transfer').disabled = !rgb;
  byId('transfer').textContent = rgb ? '照片传到主屏' : '接电脑传照片';
  byId('transfer').title = rgb ? '把最近拍下的模拟照片显示到电脑主屏' : '选择电脑镜像或扩展显示后可传照片';
  byId('brightness').disabled = !power;
  byId('brightness').value = state.brightness;
  byId('brightnessValue').textContent = state.brightness + '%';
  byId('camera').disabled = !power;
  byId('camera').setAttribute('aria-checked', String(camera));
  byId('preview').hidden = !camera;
  byId('charging').textContent = port ? (charging ? '充电中' : '已充满') : power ? '放电中' : '已耗尽';
  for (const cell of ['left', 'right']) {
    byId(cell).value = state[cell];
    byId(cell + 'Value').textContent = Math.ceil(state[cell]) + '%';
  }
  byId('runtime').textContent = '已模拟 ' + state.minutes + ' 分钟';
  const date = currentDate();
  byId('computer').innerHTML = screenSVG(frame(state.desktop, state, date));
  byId('lens').classList.toggle('rgb', rgb);
  byId('lens').innerHTML = screenSVG(frame(content, state, date), state.brightness);
  byId('lensSource').textContent = !power ? '无供电' : rgb ?
    (state.mode === 'mirror' ? '同步主屏' : '扩展屏') : widgets[content];
  paintModel();
}

function setMode(mode, side) {
  state = connect(state, mode, side);
  render();
}

function toggleCamera() {
  if (!output(state).power) return;
  state.camera = !state.camera;
  render();
}

document.querySelectorAll('[data-view]').forEach(button => button.onclick = () => {
  view = button.dataset.view;
  render();
});
document.querySelectorAll('[data-mode]').forEach(button => button.onclick = () => setMode(button.dataset.mode));
document.querySelectorAll('[data-side]').forEach(button => button.onclick = () => setMode(state.mode, button.dataset.side));
document.querySelectorAll('[data-hud]').forEach(button => button.onclick = () => {
  state.hud = button.dataset.hud;
  render();
});
byId('unplug').onclick = () => setMode('standalone');
byId('desktop').onchange = event => { state.desktop = event.target.value; render(); };
byId('video').onchange = event => {
  state[state.mode === 'extend' ? 'extended' : 'desktop'] = event.target.value;
  render();
};
byId('brightness').oninput = event => { state.brightness = Number(event.target.value); render(); };
byId('camera').onclick = toggleCamera;
byId('advance').onclick = () => { state = advance(state, 30); render(); };
byId('transfer').onclick = () => {
  if (!state.photo || !output(state).rgb) return;
  const desktop = byId('desktop');
  if (!desktop.querySelector('option[value="photo"]')) {
    desktop.add(new Option('眼镜照片', 'photo'));
    byId('video').add(new Option('眼镜照片', 'photo'));
  }
  state.desktop = 'photo';
  state.transferred = state.photo;
  render();
};
byId('reset').onclick = () => {
  document.querySelectorAll('option[value="photo"]').forEach(option => option.remove());
  state = initialState();
  view = 'device';
  started = Date.now();
  render();
};

function openDialog(title, html, enlarged = false) {
  byId('dialogTitle').textContent = title;
  byId('dialogContent').innerHTML = html;
  dialog.classList.toggle('enlarged', enlarged);
  dialog.setAttribute('aria-labelledby', 'dialogTitle');
  dialog.showModal();
}
byId('close').onclick = () => dialog.close();
byId('help').onclick = () => openDialog('模拟说明', byId('guide').innerHTML);
byId('enlarge').onclick = () => openDialog(views[view], enlargedScene(scene()), true);
byId('preview').onclick = () => {
  openDialog('鼻梁摄像头 · 模拟取景', `
    <div class="shot"><img src="./scenery.svg" alt="虚拟街景，没有镜片上的信息叠加"><span id="stamp">取景中</span></div>
    <button id="capture"><span>模拟拍照</span></button>`);
  byId('capture').onclick = () => {
    state.photo = currentDate();
    byId('stamp').textContent = '已拍摄 · ' + state.photo.toLocaleString('zh-CN');
    byId('capture').textContent = '再拍一张';
    render();
  };
};

// Time only advances while the experiment is open. Fast forward never requests device access.
let anchor = Date.now();
setInterval(() => {
  if (started > anchor) anchor = started;
  const elapsed = Math.floor((Date.now() - anchor) / 60000);
  if (elapsed <= 0) return;
  anchor += elapsed * 60000;
  state = advance(state, elapsed);
  if (dialog.open && !output(state).power && byId('capture')) dialog.close();
  render();
}, 1000);
render();
