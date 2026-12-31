import {bindShutter, frameJPEG, mediaName, recordVideo, requestCamera} from './local-camera.js?v=1.16.0';
import {pickMediaFolder, saveMediaFile} from './local-media-store.js?v=1.16.0';

const cameraErrors = {
  NotAllowedError:'摄像头权限未开启。请在浏览器和系统设置里允许本页使用摄像头，再重试。',
  NotFoundError:'没有找到摄像头，请检查设备是否已连接。',
  OverconstrainedError:'所选摄像头不可用，请重新选择。',
  NotReadableError:'摄像头被占用或不可用，请关闭其他使用它的程序再试。',
  SecurityError:'页面无权使用摄像头。请在桌面浏览器新标签页打开，或使用本地版。',
};

export function localCameraPanel() {
  const el = key => document.getElementById('local'+key);
  const video = el('Video'), shutter = el('Shutter'), device = el('Device');
  const picker = typeof window.showDirectoryPicker === 'function';
  let stream = null, folder = null, recording = null, pending = null;
  let opening = false, working = false, choosing = false, generation = 0;
  let timer = 0, url = '', count = 0;
  const ready = () => stream?.active && video.readyState >= 2;
  function status(text, error = false) {
    el('Status').textContent = text;
    el('Status').classList.toggle('problem',error);
  }
  function render() {
    const locked = working || choosing || opening;
    const rec = !!recording;
    el('Panel').classList.toggle('is-recording',rec);
    el('Panel').classList.toggle('is-live',!!stream);
    el('Open').hidden = !!stream || opening;
    el('Open').disabled = choosing || working;
    el('Close').hidden = !stream && !opening;
    el('Close').textContent = rec ? '停止保存并关闭' : '关闭摄像头';
    el('Folder').disabled = rec || locked;
    el('Folder').hidden = !picker;
    el('Folder').textContent = folder ? '更换文件夹' : '选择 U 盘文件夹';
    el('Target').textContent = folder ? '写入文件夹 · '+folder.name :
      picker ? '未选目录，拍摄后可手动下载' : '本浏览器仅支持手动下载，直写请用桌面 Chrome 或 Edge';
    el('DeviceRow').hidden = !stream || device.length < 2;
    device.disabled = rec || locked;
    el('Idle').hidden = !!stream;
    el('IdleTitle').textContent = opening ? '等待摄像头授权' : '摄像头未开启';
    el('Indicator').textContent = rec ? '● REC' : stream ? '● 实时预览' : '待机';
    shutter.disabled = locked || !!pending || (!rec && !ready());
    shutter.textContent = rec ? '停止保存' : '快门';
    shutter.setAttribute('aria-label',rec ? '停止录像并保存' : '实拍快门，单击拍照，长按两秒录像');
    el('Record').hidden = rec;
    el('Record').disabled = shutter.disabled || !window.MediaRecorder;
    el('Retry').hidden = !pending || !picker;
    el('Retry').disabled = locked || rec;
    el('Retry').textContent = folder ? '保存到所选目录' : '选目录并保存';
    el('Discard').hidden = !pending;
    el('Discard').disabled = locked;
    el('Result').hidden = !url;
    el('Unsaved').hidden = !pending;
    el('Count').textContent = '本次已写入 '+count+' 个文件';
  }
  function showFile(file) {
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(file.blob);
    el('Download').href = url;
    el('Download').download = file.name;
    el('File').textContent = file.name+' · '+(file.blob.size/1048576).toFixed(2)+' MB';
    el('Preview').textContent = file.blob.type.startsWith('video/') ? '播放' : '看照片';
  }
  function clearFile() {
    if (url) URL.revokeObjectURL(url);
    url = '';
    el('Download').removeAttribute('href');
  }
  async function choose() {
    if (!picker || recording || choosing || working) return false;
    choosing = true;
    render();
    try {
      const handle = await pickMediaFolder();
      folder = handle;
      status(pending ? '已选目录，请点击「保存到所选目录」。' :
        stream ? '目录已选好，可以拍摄。' : '目录已选好，请开启摄像头。');
      return true;
    } catch (err) {
      if (err.name !== 'AbortError') status(err.message, true);
      return false;
    } finally { choosing = false; render(); }
  }
  async function flush() {
    if (!pending || !folder || working || choosing) return;
    working = true;
    const file = pending;
    status('正在写入 '+folder.name+'，请勿拔盘。');
    render();
    try {
      const name = await saveMediaFile(folder, file.blob, file.name);
      count++;
      file.name = name;
      pending = null;
      el('Download').download = name;
      el('File').textContent = name+' · '+(file.blob.size/1048576).toFixed(2)+' MB';
      status(file.note+'已保存到 '+folder.name+' / '+name);
    } catch (err) {
      status('未确认保存。'+err.message+' 可换目录重试或下载。',true);
    } finally { working = false; render(); }
  }
  function received(blob, note = '') {
    recording = null;
    working = false;
    pending = {blob, name:mediaName(blob), note:note ? note+'。' : ''};
    showFile(pending);
    if (folder) return flush();
    status(pending.note+'仅暂存在本页，请下载或选择保存目录。');
    render();
  }
  function failed(err) {
    recording = null;
    working = false;
    clearInterval(timer);
    status(err.message,true);
    render();
  }
  function canShoot() {
    return ready() && !working && !opening && !choosing && !recording && !pending;
  }
  async function photo() {
    if (!canShoot()) return;
    working = true;
    status('正在生成照片…');
    render();
    try { await received(await frameJPEG(video)); }
    catch (err) { failed(err); }
  }
  function start() {
    if (!canShoot()) return;
    try {
      recording = recordVideo(stream,{
        onStopping() {
          clearInterval(timer);
          recording = null;
          working = true;
          status('正在封装视频，请稍候。');
          render();
        },
        onComplete(blob, note) {
          clearInterval(timer);
          received(blob,note);
        },
        onError:failed,
      });
      const started = performance.now();
      function tick() {
        const t = Math.floor((performance.now()-started)/1000);
        el('Timer').textContent = [Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':');
      }
      tick();
      timer = setInterval(tick,250);
      status('录像中 · 静音。松手继续，再点快门停止保存。');
      render();
    } catch (err) { failed(err); }
  }
  const cancelHold = bindShutter(shutter,{
    photo, start, stop:()=>recording?.stop(), recording:()=>!!recording,
  });
  function close(reason = '摄像头已关闭') {
    ++generation;
    cancelHold();
    opening = false;
    recording?.stop(reason);
    const previous = stream;
    stream = null;
    previous?.getTracks().forEach(track=>track.stop());
    video.srcObject = null;
    el('Resolution').textContent = '';
    if (!pending && !working) status(reason+'。');
    render();
  }
  async function open(deviceId) {
    if (working || choosing || opening || recording) return;
    if (stream) close();
    const current = ++generation;
    opening = true;
    status('请允许浏览器使用摄像头。');
    render();
    try {
      const input = await requestCamera(deviceId);
      if (current !== generation || document.hidden || el('Panel').hidden) {
        input.getTracks().forEach(t=>t.stop());
        return;
      }
      stream = input;
      const track = input.getVideoTracks()[0];
      track.onended = () => { if (input===stream) close('摄像头连接中断'); };
      video.srcObject = input;
      await video.play();
      if (current !== generation) return;
      const settings = track.getSettings();
      const fps = settings.frameRate ? ' · '+Math.round(settings.frameRate)+' fps' : '';
      el('Resolution').textContent = video.videoWidth+' × '+video.videoHeight+fps;
      status(pending ? '上一文件待保存，请先处理。' : '摄像头已就绪。');
      device.replaceChildren();
      const devices = await navigator.mediaDevices.enumerateDevices().catch(()=>[]);
      if (current !== generation) return;
      for (const d of devices.filter(d=>d.kind==='videoinput' && d.deviceId)) {
        device.add(new Option(d.label || '摄像头 '+(device.length+1),d.deviceId));
      }
      device.value = settings.deviceId || deviceId || device.options[0]?.value;
    } catch (err) {
      if (current !== generation) return;
      close();
      status(cameraErrors[err.name] || err.message,true);
    } finally {
      if (current === generation) { opening = false; render(); }
    }
  }
  function leave() {
    if (stream || opening) close('已退出实拍，摄像头已关闭');
    if (el('Review').open) el('Review').close();
  }
  el('Folder').onclick = choose;
  el('Open').onclick = ()=>open();
  el('Close').onclick = ()=>close();
  el('Record').onclick = start;
  device.onchange = ()=>open(device.value);
  video.oncanplay = render;
  el('Retry').onclick = async () => { if (folder || await choose()) await flush(); };
  el('Discard').onclick = () => {
    if (!pending || working || !confirm('清除本页暂存的文件？请先确认已另行保存。')) return;
    pending = null;
    clearFile();
    status('已清除暂存，可继续拍摄。');
    render();
  };
  el('Preview').onclick = () => {
    const isMovie = el('Download').download.endsWith('.jpg') === false;
    const viewer = document.createElement(isMovie ? 'video' : 'img');
    if (isMovie) { viewer.controls = true; viewer.autoplay = true; viewer.muted = true; }
    else viewer.alt = '本次拍摄的照片';
    viewer.src = url;
    el('ReviewBody').replaceChildren(viewer);
    el('Review').showModal();
  };
  el('Review').onclose = () => el('ReviewBody').replaceChildren();
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) leave(); });
  window.addEventListener('pagehide',leave);
  window.addEventListener('beforeunload',e=>{
    if (recording || working || pending) { e.preventDefault(); e.returnValue = true; }
  });
  render();
  return {leave};
}
