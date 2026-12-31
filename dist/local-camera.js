// Real media never enters the lesson interpreter, simulator journal or drafts.
export const MAX_SECONDS = 300;
const MAX_BYTES = 128 * 1024 * 1024;
const VIDEO_TYPES = [
  'video/mp4;codecs=avc1.42E01E', 'video/mp4',
  'video/webm;codecs=vp8', 'video/webm',
];

export function requestCamera(deviceId) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw Error('无法调用摄像头。请用桌面浏览器单独打开 HTTPS 页面或 localhost。');
  }
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      ...(deviceId ? {deviceId:{exact:deviceId}} : {}),
      width:{ideal:1920}, height:{ideal:1080}, frameRate:{ideal:30},
    },
  });
}

export function frameJPEG(video) {
  if (!video.videoWidth || !video.videoHeight || video.readyState < 2) {
    throw Error('取景画面尚未就绪，请稍后重试。');
  }
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob?.size && blob.type === 'image/jpeg') resolve(blob);
      else reject(Error('未能生成 JPEG 照片，请重试。'));
    }, 'image/jpeg', 0.94);
  });
}

export function mediaName(blob, date = new Date()) {
  const stamp = date.toISOString().replace(/[-:.]/g,'').replace('T','_');
  const ext = {'image/jpeg':'jpg','video/mp4':'mp4','video/webm':'webm'}[blob.type.split(';')[0]];
  if (!ext) throw Error('未知的媒体格式。');
  return (ext === 'jpg' ? 'IMG_' : 'VID_') + stamp + '.' + ext;
}

// Stop always precedes the final dataavailable/stop pair. Assemble only on stop.
// A bounded in-memory copy makes a manual download possible after a USB error.
export function recordVideo(stream, {onStopping, onComplete, onError}) {
  const Recorder = globalThis.MediaRecorder;
  if (!Recorder) throw Error('当前浏览器无法录像，可使用拍照功能。');
  if (stream.getAudioTracks().length) throw Error('本实验只允许静音视频。');
  let recorder;
  for (const mimeType of VIDEO_TYPES) {
    if (Recorder.isTypeSupported && !Recorder.isTypeSupported(mimeType)) continue;
    try {
      recorder = new Recorder(stream, {mimeType, videoBitsPerSecond: 3_000_000});
      recorder.start(1000);
      break;
    } catch { recorder = null; }
  }
  if (!recorder) throw Error('浏览器无法启动 MP4 或 WebM 录制，请换用桌面版 Chrome 或 Edge。');
  const chunks = [];
  let bytes = 0, stopping = false, failed = false, reason = '';
  const timer = setTimeout(() => stop('已到 5 分钟上限'), MAX_SECONDS * 1000);
  function fail() {
    if (failed) return;
    failed = true;
    clearTimeout(timer);
    if (recorder.state !== 'inactive') recorder.stop();
    onError(Error('录像编码中断，未保存本段。请重新打开摄像头。'));
  }
  function stop(note = '') {
    if (stopping || failed) return;
    stopping = true;
    reason = note;
    clearTimeout(timer);
    onStopping();
    try {
      if (recorder.state !== 'inactive') recorder.stop();
    } catch { fail(); }
  }
  recorder.ondataavailable = ({data}) => {
    if (failed || !data?.size) return;
    chunks.push(data);
    bytes += data.size;
    if (bytes >= MAX_BYTES) stop('已达到短片容量上限');
  };
  recorder.onerror = fail;
  recorder.onstop = () => {
    clearTimeout(timer);
    if (failed) return;
    if (!bytes) return onError(Error('没有录到有效画面，请重试。'));
    const type = (chunks[0].type || recorder.mimeType).split(';')[0];
    onComplete(new Blob(chunks,{type}), reason || (stopping ? '' : '视频流已结束'));
  };
  return {stop};
}

// One down/up pair owns one action, even when the recording starts mid-press.
export function bindShutter(button, {photo, start, stop, recording}) {
  let held = null;
  function cancel() {
    if (!held) return;
    clearTimeout(held.timer);
    held = null;
    button.classList.remove('holding');
  }
  function begin(id) {
    if (held || button.disabled) return;
    if (recording()) { stop(); return; }
    const press = held = {id, at:performance.now()};
    button.classList.add('holding');
    press.timer = setTimeout(() => {
      if (press !== held) return;
      cancel();
      start();
    }, 2000);
  }
  function release(id) {
    if (!held || id !== held.id) return;
    const elapsed = performance.now() - held.at;
    cancel();
    if (elapsed >= 2000) start();
    else photo();
  }
  button.onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary) return;
    button.setPointerCapture(e.pointerId);
    begin(e.pointerId);
  };
  button.onpointerup = e => release(e.pointerId);
  button.onlostpointercapture = button.onpointercancel = e => {
    if (e.pointerId === held?.id) cancel();
  };
  button.oncontextmenu = e => e.preventDefault();
  button.onkeydown = e => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.repeat) begin(e.key);
  };
  button.onkeyup = e => release(e.key);
  button.onclick = e => {
    if (e.detail === 0 && !held) recording() ? stop() : photo();
  };
  button.onblur = cancel;
  window.addEventListener('blur',cancel);
  return cancel;
}
