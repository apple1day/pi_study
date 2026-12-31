import { getBoardProfile } from './board-profiles.js?v=1.16.0';
import { isPiBoard } from './board-pins.js?v=1.16.0';
import { normalizeVisionConfig, analyzeVisionFrame, drawVisionDemo } from './vision-model.js?v=1.16.0';

const MODE_LABELS = {color:'颜色目标', motion:'画面运动', line:'黑线循迹'};
const SOURCE_LABELS = {demo:'内置演示', image:'本地图片', camera:'本机摄像头'};
const DIRECTIONS = {left:'向左修正', right:'向右修正', straight:'保持居中', stop:'停止 / 不输出'};
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 20000000;
const now = () => performance.now();

/** Local image processing. Never sends pixels or controls physical hardware. */
export class VisionLab {
  constructor(host, {onConfigChange = () => {}, onOpenCircuit = () => {}} = {}) {
    this.host = host;
    this.onConfigChange = onConfigChange;
    this.onOpenCircuit = onOpenCircuit;
    this.config = normalizeVisionConfig();
    this.key = null;
    this.source = 'demo';
    this.scenario = 'normal';
    this.active = false;
    this.running = false;
    this.pending = false;
    this.generation = 0;
    this.frameRequest = null;
    this.stream = null;
    this.image = null;
    this.imageName = '';
    this.objectUrl = null;
    this.previous = null;
    this.lastResult = null;
    this.lastVideoTime = -1;
    this.lastTick = 0;
    this.demoTime = 0;
    this.records = [];
    this.lastRecordTime = -Infinity;
    this.disposed = false;
    this.raw = document.createElement('canvas');
    this.raw.width = 320; this.raw.height = 240;
    this.rawContext = this.raw.getContext('2d', {willReadFrequently:true});
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.setAttribute('playsinline', '');
    this.video.setAttribute('muted', '');
    this.host.classList.add('vision-lab');
    this.host.innerHTML = this.markup();
    this.nodes = Object.fromEntries([...host.querySelectorAll('[data-vision]')].map(node => [node.dataset.vision, node]));
    this.previewContext = this.nodes.preview.getContext('2d');
    this.maskContext = this.nodes.mask.getContext('2d');
    this.clickHandler = event => this.handleClick(event);
    this.changeHandler = event => this.handleChange(event);
    this.host.addEventListener('click', this.clickHandler);
    this.host.addEventListener('change', this.changeHandler);
    this.visibilityHandler = () => {
      if (document.hidden && this.active) {
        this.releaseSource();
        this.setStatus('页面已隐藏，图像输入已停止。返回后点击开始继续。', 'waiting');
        this.updateControls();
      }
    };
    this.pageHideHandler = () => this.releaseSource();
    document.addEventListener('visibilitychange', this.visibilityHandler);
    window.addEventListener('pagehide', this.pageHideHandler);
    this.syncConfigControls();
    this.updateControls();
    this.clearFrame();
  }

  markup() {
    return `<div class="vision-heading"><div><span class="vision-kicker">VISION LAB · 让图像成为输入</span><h2>视觉感知实验</h2><p>观察原图与分割结果，调整阈值，看见像素如何变成反馈。</p></div><button type="button" class="button" data-vision-action="circuit">查看摄像头接线</button></div>
    <div class="vision-mode-tabs" role="group" aria-label="视觉实验类型">
      <button type="button" data-vision-mode="color" aria-pressed="true"><strong>颜色目标</strong><span>寻找色块与中心</span></button>
      <button type="button" data-vision-mode="motion" aria-pressed="false"><strong>画面运动</strong><span>比较相邻画面</span></button>
      <button type="button" data-vision-mode="line" aria-pressed="false"><strong>黑线循迹</strong><span>观察线路偏差</span></button>
    </div>
    <div class="vision-input-bar"><label>图像来源<select data-vision="source" aria-label="图像来源"><option value="demo">内置演示</option><option value="image">本地图片</option><option value="camera">本机摄像头</option></select></label>
      <label data-vision="scenarioField">演示情境<select data-vision="scenario" aria-label="演示情境"><option value="normal">正常画面</option><option value="missing">目标消失</option><option value="dim">光线变暗</option><option value="noise">干扰与噪点</option></select></label>
      <div class="vision-input-actions"><input data-vision="file" type="file" accept="image/png,image/jpeg,image/webp" hidden><button type="button" class="button" data-vision="choose" data-vision-action="choose" hidden>选择图片</button><button type="button" class="vision-primary" data-vision="start" data-vision-action="start">开始演示</button><button type="button" class="button" data-vision="pause" data-vision-action="pause" disabled>暂停分析</button><button type="button" class="button" data-vision="stop" data-vision-action="stop" disabled>停止输入</button></div>
    </div>
    <p class="vision-source-note" data-vision="sourceNote"></p>
    <div class="vision-status" data-vision="status" role="status" aria-live="polite">准备演示画面</div>
    <div class="vision-images">
      <figure><figcaption><strong>输入画面</strong><span data-vision="frameInfo">320 × 240 · 演示像素</span></figcaption><div class="vision-canvas-wrap"><canvas data-vision="preview" width="320" height="240" role="img" aria-label="图像输入与检测边框、中心位置"></canvas><span class="vision-frame-tag" data-vision="sourceTag">合成演示</span></div><p data-vision="overlayNote">方框为检测区域，十字为目标中心。</p></figure>
      <figure><figcaption><strong data-vision="maskTitle">颜色分割</strong><span>实际像素计算</span></figcaption><div class="vision-canvas-wrap"><canvas data-vision="mask" width="320" height="240" role="img" aria-label="视觉分析的二值分割图"></canvas></div><p data-vision="maskNote">亮区是通过阈值的像素；结果按最大连通色块计算。</p></figure>
    </div>
    <div class="vision-metrics" aria-label="当前分析结果">
      <div><span data-vision="coverageLabel">目标占整帧</span><strong data-vision="coverage">—</strong></div>
      <div><span>检测中心（像素）</span><strong data-vision="center">—</strong></div>
      <div><span>水平偏差 · 左负右正</span><strong data-vision="error">—</strong></div>
      <div><span data-vision="directionLabel">方向建议 · 仅观察</span><strong data-vision="direction">停止 / 不输出</strong></div>
    </div>
    <p class="vision-measure-note">占比表示符合条件的像素面积，不代表识别置信度。方向建议不会控制实物，也不会驱动小车模拟。</p>
    <section class="vision-parameters" aria-label="视觉算法参数"><div class="vision-section-heading"><h3>调整检测参数</h3><button type="button" class="button small" data-vision-action="reset">恢复本实验默认参数</button></div>
      <div class="vision-fields" data-vision-fields="color">
        <label>目标颜色<input type="color" data-vision-config="targetColor" value="#e45b45" aria-label="目标颜色"></label>
        <label>色相容差（°）<input type="number" data-vision-config="hueTolerance" min="1" max="90" step="1" value="25"></label>
        <label>最小目标占比（%）<input type="number" data-vision-config="minArea" data-scale="100" min="0.1" max="40" step="0.1" value="0.4"></label>
        <label>最小饱和度（%）<input type="number" data-vision-config="minSaturation" data-scale="100" min="0" max="100" step="1" value="35"></label>
        <label>最小亮度（%）<input type="number" data-vision-config="minValue" data-scale="100" min="0" max="100" step="1" value="20"></label>
      </div>
      <div class="vision-fields" data-vision-fields="motion" hidden>
        <label>亮度变化阈值（0–255）<input type="number" data-vision-config="motionThreshold" min="1" max="255" step="1" value="28"></label>
        <label>最小变化占比（%）<input type="number" data-vision-config="motionMinArea" data-scale="100" min="0.1" max="100" step="0.1" value="1.5"></label>
      </div>
      <div class="vision-fields" data-vision-fields="line" hidden>
        <label>暗色阈值（0–255）<input type="number" data-vision-config="lineThreshold" min="1" max="254" step="1" value="90"></label>
        <label>观察区起点（画面高度 %）<input type="number" data-vision-config="roiTop" data-scale="100" min="10" max="90" step="5" value="60"></label>
      </div>
      <p class="vision-parameter-help" data-vision="parameterHelp"></p><p class="vision-error" data-vision="parameterError" role="alert" hidden></p>
    </section>
    <div class="vision-record-row"><div><strong>留下这一帧，比较调参结果</strong><span data-vision="recordCount">尚无分析记录</span></div><button type="button" class="button" data-vision="snapshot" data-vision-action="snapshot" disabled>保存标注图片</button><button type="button" class="button" data-vision="export" data-vision-action="export" disabled>导出分析记录</button></div>
    <details class="vision-guide"><summary>实验原理与树莓派实拍</summary>
      <div class="vision-guide-content"><p><strong>颜色目标：</strong>按 HSV 色相、饱和度和亮度筛选像素，选择最大的连通色块。只能定位颜色，不能判断物体类别；同色背景、阴影和反光都会影响结果。</p>
      <p><strong>画面运动：</strong>比较相邻两帧的亮度差。第一帧建立基线；镜头抖动、曝光变化也会被计入，不能据此断定某个物体在运动。单张图片不提供运动信息。</p>
      <p><strong>黑线循迹：</strong>只分析下方观察区的暗色像素，计算水平偏差。无线路、大片黑色或多条相近线路时应停止并检查。这里显示感知结果，不执行电机指令。</p>
      <div class="vision-hardware"><strong data-vision="boardLabel">当前设计 · Pi 4B</strong><p data-vision="connections"></p><p data-vision="boardCable"></p></div>
      <p>本机摄像头读取的是当前浏览器设备。图像在本页分析，不上传、不保存在项目 JSON；设计中的 CSI / USB 接口不会自动连接另一台树莓派。</p>
      <p>树莓派上可先执行 <code>rpicam-hello --list-cameras</code>，再执行 <code>rpicam-still -o test.jpg</code>，把照片传到本页后选择“本地图片”。实时树莓派视频需要单独接入。</p>
      <p><a href="examples/vision_capture.py" download>下载树莓派采集示例 vision_capture.py</a>；这是树莓派终端程序，请按说明安装 Picamera2 / OpenCV，不在右侧 Python 教学编辑器内运行。</p>
      <p class="vision-reference-links"><a href="https://www.raspberrypi.com/quickstart/raspberry-pi-camera-module-3/" target="_blank" rel="noopener noreferrer">树莓派摄像头安装</a><a href="https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia" target="_blank" rel="noopener noreferrer">浏览器摄像头权限</a><a href="https://docs.opencv.org/4.x/da/d97/tutorial_threshold_inRange.html" target="_blank" rel="noopener noreferrer">HSV 颜色筛选</a></p></div>
    </details>`;
  }

  setContext({key, config, board = 'pi4b', connections = {connections:[]}} = {}) {
    if (this.disposed) return;
    const next = normalizeVisionConfig(config);
    const changed = this.key !== key;
    if (changed) {
      this.releaseSource({clearImage:true});
      this.key = key;
      this.source = 'demo';
      this.scenario = 'normal';
      this.demoTime = 0;
      this.records = [];
      this.lastRecordTime = -Infinity;
      this.clearFrame();
    }
    const configurationChanged = JSON.stringify(this.config) !== JSON.stringify(next);
    this.config = next;
    if (changed || configurationChanged) {
      this.previous = null;
      this.syncConfigControls();
    }
    this.nodes.boardLabel.textContent = `当前设计 · ${getBoardProfile(board).shortName}`;
    this.nodes.boardCable.textContent = !isPiBoard(board)
      ? '本页图像在浏览器内处理。要练习树莓派 CSI 或 USB 摄像头接线，请切换至 Pi 4B 或 Pi 5。'
      : board === 'pi5'
      ? 'Pi 5：两个 22 针 CAM/DISP 口。连接 15 针相机端模块须使用 15–22 针相机排线。'
      : 'Pi 4B：独立的 15 针 CSI / CAMERA 口。连接 15 针相机端模块使用 15–15 针相机排线。';
    const list = Array.isArray(connections) ? connections : connections.connections || [];
    this.nodes.connections.textContent = !isPiBoard(board) ? '当前主板不使用树莓派摄像头接线模型。' : list.length
      ? list.map(item => `${item.componentId}：${item.portLabel || '未分配接口'}（${item.status === 'assigned' ? '设计已连接' : '请检查接口'}）`).join('；') + '。接口设计与本页图像来源独立。'
      : '当前设计没有摄像头元件。可以先完成图像实验，再从元件库添加 CSI 或 USB 摄像头。';
    this.updateControls();
    if (this.active && !this.running && this.source === 'demo' && changed) this.start();
    else if (this.active && configurationChanged && this.raw.width && this.lastResult) this.renderFrame(false);
  }

  setActive(active) {
    if (this.disposed || this.active === !!active) return;
    this.active = !!active;
    if (!this.active) {
      this.releaseSource();
      this.setStatus('已离开视觉实验，图像输入已停止。', 'waiting');
    } else if (this.source === 'demo' && !document.hidden) {
      this.start();
    } else if (this.source === 'image' && this.image) {
      this.drawImage();
    } else {
      this.setStatus(this.source === 'camera' ? '摄像头已关闭，点击“开启本机摄像头”重新授权或启动。' : '请选择本地图片。', 'waiting');
    }
    this.updateControls();
  }

  handleClick(event) {
    if (this.disposed || !this.active || event.target?.disabled) return;
    const modeButton = event.target.closest('[data-vision-mode]');
    if (modeButton && !modeButton.disabled) {
      this.applyConfig({...this.config, mode:modeButton.dataset.visionMode});
      return;
    }
    const button = event.target.closest('[data-vision-action]');
    if (!button || button.disabled) return;
    switch (button.dataset.visionAction) {
      case 'start': this.start(); break;
      case 'pause': this.pause(); break;
      case 'stop': this.stop(); break;
      case 'choose': this.nodes.file.click(); break;
      case 'circuit': this.onOpenCircuit(); break;
      case 'reset': this.applyConfig(normalizeVisionConfig({mode:this.config.mode})); break;
      case 'snapshot': this.saveSnapshot(); break;
      case 'export': this.exportRecords(); break;
    }
  }

  handleChange(event) {
    if (this.disposed || !this.active || event.target?.disabled) return;
    const node = event.target;
    if (node === this.nodes.source) this.switchSource(node.value);
    else if (node === this.nodes.scenario) {
      this.scenario = node.value; this.previous = null;
      if (this.active && this.source === 'demo') this.drawDemo(false);
    } else if (node === this.nodes.file && node.files?.[0]) {
      const file = node.files[0]; node.value = ''; this.loadImage(file);
    } else if (node.dataset.visionConfig) {
      if (!node.checkValidity() || node.value === '') {
        this.parameterError('请填写范围内的有效数值。'); this.syncConfigControls(); return;
      }
      const field = node.dataset.visionConfig;
      const value = field === 'targetColor' ? node.value : Number(node.value) / Number(node.dataset.scale || 1);
      this.applyConfig({...this.config, [field]:value});
    }
  }

  applyConfig(value) {
    if (this.disposed) return;
    try {
      const next = normalizeVisionConfig(value);
      const modeChanged = next.mode !== this.config.mode;
      this.config = next;
      this.previous = null;
      this.parameterError('');
      this.syncConfigControls();
      this.onConfigChange({...next});
      if (!this.active) return;
      if (this.source === 'demo') this.drawDemo(false);
      else if (this.source === 'image' && this.image) this.drawImage();
      else if (this.lastResult) this.renderFrame(false);
      else if (modeChanged) this.resetMetrics();
    } catch (error) { this.parameterError(error.message || '参数无效，请检查范围。'); this.syncConfigControls(); }
  }

  parameterError(message) {
    this.nodes.parameterError.hidden = !message;
    this.nodes.parameterError.textContent = message;
  }

  syncConfigControls() {
    for (const button of this.host.querySelectorAll('[data-vision-mode]')) {
      const selected = button.dataset.visionMode === this.config.mode;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    for (const group of this.host.querySelectorAll('[data-vision-fields]')) group.hidden = group.dataset.visionFields !== this.config.mode;
    for (const input of this.host.querySelectorAll('[data-vision-config]')) {
      const value = this.config[input.dataset.visionConfig];
      input.value = typeof value === 'number' ? Number((value * Number(input.dataset.scale || 1)).toFixed(4)) : value;
    }
    const text = {
      color:['颜色分割','目标占整帧','方框为最大目标色块，十字为中心；预览没有镜像。','亮区是通过颜色阈值的像素；结果按最大连通色块计算。','演示目标为红色。提高最小占比可滤除小色块；放宽色相容差容易把背景一起选中。'],
      motion:['帧间变化','变化占整帧','方框覆盖变化像素；曝光与镜头抖动也会造成变化。','亮区是与上一有效帧相比、亮度差超过阈值的像素。','需要连续画面。增大亮度差阈值可减少小幅波动；第一帧只建立基线。'],
      line:['暗色线路','线路占观察区','虚线框是下方观察区，十字为线路中心。','只分析观察区内的暗色像素；过暗或多条线路时停止。','观察区从画面指定高度延伸到底部。调高暗色阈值会纳入更多阴影与背景。']
    }[this.config.mode];
    this.nodes.maskTitle.textContent = text[0];
    this.nodes.coverageLabel.textContent = text[1];
    this.nodes.overlayNote.textContent = text[2];
    this.nodes.maskNote.textContent = text[3];
    this.nodes.parameterHelp.textContent = text[4];
    this.nodes.directionLabel.textContent = this.config.mode === 'motion' ? '控制输出 · 无' : '方向建议 · 仅观察';
    this.updateControls();
  }

  switchSource(source) {
    if (!Object.hasOwn(SOURCE_LABELS, source)) return;
    this.releaseSource({clearImage:true});
    this.source = source;
    this.records = [];
    this.lastRecordTime = -Infinity;
    this.clearFrame();
    this.updateControls();
    if (source === 'demo' && this.active) this.start();
    else this.setStatus(source === 'camera' ? '点击“开启本机摄像头”，浏览器会请求摄像头权限。' : '选择 JPG、PNG 或 WebP 图片；仅在当前页面分析。', 'waiting');
  }

  start() {
    if (!this.active || this.disposed || document.hidden || this.pending) return;
    if (this.source === 'camera') { this.startCamera(); return; }
    if (this.source === 'image') { if (this.image) this.drawImage(); else this.nodes.file.click(); return; }
    if (this.running) return;
    this.previous = null;
    this.running = true;
    this.lastTick = 0;
    this.drawDemo(false);
    this.scheduleFrame();
    this.updateControls();
  }

  pause() {
    if (!this.active) return;
    if (this.source === 'camera') {
      this.releaseSource();
      this.setStatus('分析已暂停，摄像头已释放。点击开启本机摄像头继续。', 'waiting');
    } else if (this.source === 'demo') {
      if (this.running) {
        this.running = false;
        this.cancelFrame();
        this.previous = null;
        this.setStatus('演示已暂停，可调整参数或保存当前画面。', 'waiting');
      } else this.start();
    }
    this.updateControls();
  }

  stop() {
    this.releaseSource();
    this.setStatus(this.source === 'camera' ? '摄像头已关闭，最后一帧仅供查看。' : '图像输入已停止，最后一帧仅供查看。', 'waiting');
    this.updateControls();
  }

  async startCamera() {
    if (this.disposed || !this.active || document.hidden || this.pending || this.stream) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.setStatus('当前环境不能使用摄像头。请在 HTTPS 或 localhost 页面打开，或使用演示与本地图片。', 'error'); return;
    }
    this.releaseSource({clearImage:true});
    const request = this.generation;
    this.pending = true;
    this.setStatus('等待浏览器摄像头授权… 可点“取消授权等待”返回。', 'waiting');
    this.updateControls();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640}, height:{ideal:480}, facingMode:'environment'}, audio:false});
      if (request !== this.generation || !this.active || document.hidden || this.source !== 'camera' || this.disposed) {
        stream.getTracks().forEach(track => track.stop()); return;
      }
      this.stream = stream;
      for (const track of stream.getVideoTracks()) track.addEventListener('ended', () => {
        if (this.stream === stream) {
          this.releaseSource(); this.setStatus('摄像头已断开或被系统关闭，可重新启动。', 'error'); this.updateControls();
        }
      }, {once:true});
      this.video.srcObject = stream;
      await this.video.play();
      if (request !== this.generation || !this.active || document.hidden || this.source !== 'camera' || this.disposed) {
        stream.getTracks().forEach(track => track.stop()); return;
      }
      this.pending = false;
      this.running = true;
      this.previous = null;
      this.lastVideoTime = -1;
      this.lastTick = 0;
      this.setStatus('摄像头已开启，正在等待有效画面。', 'waiting');
      this.scheduleFrame();
      this.updateControls();
    } catch (error) {
      if (request !== this.generation || this.disposed) return;
      this.releaseSource();
      const messages = {
        NotAllowedError:'尚未获得摄像头权限。请在浏览器地址栏允许访问，或切换到演示画面。',
        NotFoundError:'没有找到可用摄像头，可以先用图片或演示完成实验。',
        NotReadableError:'摄像头当前无法读取，可能被其他应用占用。关闭占用后重试。',
        OverconstrainedError:'摄像头不支持请求的画面设置，请换用可用设备或图片输入。',
        AbortError:'摄像头启动已中断，请重试或使用演示画面。',
        SecurityError:'浏览器限制了摄像头访问，请从允许使用摄像头的 HTTPS 页面打开。'
      };
      this.setStatus(messages[error.name] || '摄像头未能启动。请检查浏览器权限与设备连接，或使用演示画面。', 'error');
      this.updateControls();
    }
  }

  async loadImage(file) {
    if (!this.active || this.disposed) return;
    this.releaseSource({clearImage:true});
    this.source = 'image';
    this.clearFrame();
    this.records = [];
    this.lastRecordTime = -Infinity;
    const request = this.generation;
    this.pending = true;
    this.setStatus('正在读取本地图片…', 'waiting');
    this.updateControls();
    try {
      if (!file.size || file.size > MAX_FILE_BYTES) throw new Error('请选择不超过 15 MB 的 JPG、PNG 或 WebP 图片。');
      const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      if (request !== this.generation || !this.active || this.disposed) return;
      const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
      const png = [137,80,78,71,13,10,26,10].every((v,i) => header[i] === v);
      const webp = String.fromCharCode(...header.slice(0,4)) === 'RIFF' && String.fromCharCode(...header.slice(8,12)) === 'WEBP';
      if (!jpeg && !png && !webp) throw new Error('文件不是受支持的 JPG、PNG 或 WebP 图片。');
      this.objectUrl = URL.createObjectURL(file);
      const url = this.objectUrl;
      const picture = new Image();
      await new Promise((resolve,reject) => {picture.onload=resolve;picture.onerror=()=>reject(new Error('图片损坏或无法解码，请重新选择。'));picture.src=url;});
      if (request !== this.generation || !this.active || this.disposed) return;
      if (!picture.naturalWidth || !picture.naturalHeight || picture.naturalWidth * picture.naturalHeight > MAX_IMAGE_PIXELS) throw new Error('图片尺寸过大，请缩小到 2000 万像素以内再试。');
      URL.revokeObjectURL(url); this.objectUrl = null;
      this.image = picture;
      this.imageName = file.name;
      this.pending = false;
      this.drawImage();
      this.updateControls();
    } catch (error) {
      if (request !== this.generation || this.disposed) return;
      this.releaseSource({clearImage:true});
      this.setStatus(error.message || '图片读取失败，请重新选择。', 'error');
      this.updateControls();
    }
  }

  resizeFrame(width, height) {
    const scale = Math.min(320 / width, 240 / height, 1);
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    if (this.raw.width === w && this.raw.height === h) return;
    this.raw.width = w; this.raw.height = h;
    this.nodes.preview.width = w; this.nodes.preview.height = h;
    this.nodes.mask.width = w; this.nodes.mask.height = h;
    this.previous = null;
  }

  drawImage() {
    if (!this.image || !this.active) return;
    this.resizeFrame(this.image.naturalWidth, this.image.naturalHeight);
    this.rawContext.fillStyle = '#ffffff'; this.rawContext.fillRect(0,0,this.raw.width,this.raw.height);
    this.rawContext.drawImage(this.image,0,0,this.raw.width,this.raw.height);
    this.previous = null;
    this.renderFrame(false);
  }

  drawDemo(advance = true) {
    this.resizeFrame(320, 240);
    if (advance) this.demoTime += 1 / 12;
    drawVisionDemo(this.rawContext,{mode:this.config.mode,time:this.demoTime,width:this.raw.width,height:this.raw.height,scenario:this.scenario});
    this.renderFrame(true);
  }

  scheduleFrame() {
    this.cancelFrame();
    if (!this.active || !this.running || this.disposed || document.hidden) return;
    const frame = timestamp => {
      this.frameRequest = null;
      if (!this.active || !this.running || this.disposed || document.hidden) return;
      if (timestamp - this.lastTick >= 1000 / 12) {
        this.lastTick = timestamp;
        if (this.source === 'demo') this.drawDemo();
        else if (this.source === 'camera' && this.video.readyState >= 2 && this.video.videoWidth && this.video.videoHeight && this.video.currentTime !== this.lastVideoTime) {
          this.lastVideoTime = this.video.currentTime;
          this.resizeFrame(this.video.videoWidth,this.video.videoHeight);
          this.rawContext.drawImage(this.video,0,0,this.raw.width,this.raw.height);
          this.renderFrame(true);
        }
      }
      this.frameRequest = requestAnimationFrame(frame);
    };
    this.frameRequest = requestAnimationFrame(frame);
  }

  renderFrame(continuous) {
    if (!this.active || this.disposed) return;
    try {
      const frame = this.rawContext.getImageData(0,0,this.raw.width,this.raw.height);
      const analysis = analyzeVisionFrame(frame,this.config,this.previous);
      if (this.source === 'image' && this.config.mode === 'motion') {
        analysis.status = 'waiting';
        analysis.message = '单张图片无法检测运动，请使用演示或本机摄像头。';
        analysis.centroid = null; analysis.bbox = null; analysis.coverage = 0;
        analysis.error = null; analysis.steering = 'stop'; analysis.pixels = 0;
      }
      this.previous = continuous ? frame : null;
      this.lastResult = analysis;
      this.previewContext.drawImage(this.raw,0,0);
      this.drawOverlay(analysis);
      this.maskContext.putImageData(new ImageData(analysis.mask,this.raw.width,this.raw.height),0,0);
      this.nodes.frameInfo.textContent = `${this.raw.width} × ${this.raw.height} · ${this.source === 'demo' ? '演示像素' : this.source === 'image' ? '图片像素' : '实时画面'}`;
      this.nodes.coverage.textContent = this.source === 'image' && this.config.mode === 'motion' ? '不适用' : `${(analysis.coverage*100).toFixed(2)}%`;
      this.nodes.center.textContent = analysis.centroid ? `${analysis.centroid.x.toFixed(1)}, ${analysis.centroid.y.toFixed(1)}` : '—';
      this.nodes.error.textContent = analysis.error === null || analysis.error === undefined ? '—' : `${analysis.error > 0 ? '+' : ''}${analysis.error.toFixed(3)}`;
      this.nodes.direction.textContent = this.config.mode === 'motion' ? '不输出方向' : DIRECTIONS[analysis.steering] || '停止 / 不输出';
      this.setStatus(analysis.message,analysis.status);
      this.nodes.snapshot.disabled = false;
      if (now() - this.lastRecordTime >= 500 || !continuous || this.records.at(-1)?.status !== analysis.status) {
        this.lastRecordTime = now();
        this.records.push({time:new Date().toISOString(),source:this.source,synthetic:this.source==='demo',scenario:this.source==='demo'?this.scenario:null,mode:this.config.mode,width:this.raw.width,height:this.raw.height,status:analysis.status,message:analysis.message,coverage:analysis.coverage,pixels:analysis.pixels,centroid:analysis.centroid,bbox:analysis.bbox,error:analysis.error,steering:analysis.steering,config:{...this.config}});
        if (this.records.length > 120) this.records.shift();
        this.nodes.recordCount.textContent = `本次输入保留最近 ${this.records.length} 条结果；不含照片`;
        this.nodes.export.disabled = false;
      }
    } catch (error) {
      this.releaseSource();
      this.setStatus(`图像分析暂不可用：${error.message || '请重新选择输入。'}`, 'error');
      this.updateControls();
    }
  }

  drawOverlay(result) {
    const ctx = this.previewContext, w=this.raw.width, h=this.raw.height;
    ctx.save();
    if (this.config.mode === 'line') {
      const top = Math.round(h*this.config.roiTop);
      ctx.fillStyle = 'rgba(11,33,28,.28)';ctx.fillRect(0,0,w,top);
      ctx.strokeStyle='#f1c86c';ctx.lineWidth=1.5;ctx.setLineDash([5,4]);ctx.strokeRect(1,top,w-2,h-top-1);ctx.setLineDash([]);
    }
    if (result.bbox) {
      ctx.strokeStyle = '#31e5a5';ctx.lineWidth=2;
      ctx.strokeRect(result.bbox.x,result.bbox.y,result.bbox.width,result.bbox.height);
    }
    if (result.centroid) {
      const {x,y}=result.centroid;
      ctx.strokeStyle='#f6d36e';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(x-7,y);ctx.lineTo(x+7,y);ctx.moveTo(x,y-7);ctx.lineTo(x,y+7);ctx.stroke();
      ctx.beginPath();ctx.arc(x,y,3,0,Math.PI*2);ctx.stroke();
    }
    ctx.restore();
  }

  clearFrame() {
    for (const canvas of [this.raw,this.nodes.preview,this.nodes.mask]) {canvas.width=320;canvas.height=240;}
    this.previewContext.fillStyle='#152d27';this.previewContext.fillRect(0,0,320,240);
    this.maskContext.fillStyle='#07140f';this.maskContext.fillRect(0,0,320,240);
    this.lastResult = null;
    this.previous = null;
    this.nodes.snapshot.disabled=true;
    this.resetMetrics();
  }

  resetMetrics() {
    this.nodes.coverage.textContent='—';this.nodes.center.textContent='—';this.nodes.error.textContent='—';
    this.nodes.direction.textContent=this.config.mode==='motion'?'不输出方向':'停止 / 不输出';
  }

  setStatus(message, state='waiting') {
    if(this.nodes.status.textContent !== message)this.nodes.status.textContent=message;
    this.nodes.status.dataset.state=state;
  }

  updateControls() {
    this.nodes.source.value=this.source;
    this.nodes.scenario.value=this.scenario;
    this.nodes.scenarioField.hidden=this.source!=='demo';
    this.nodes.choose.hidden=this.source!=='image';
    this.nodes.choose.disabled=this.pending;
    this.nodes.start.textContent=this.source==='demo'?'开始演示':this.source==='camera'?'开启本机摄像头':this.image?'重新分析图片':'选择图片';
    this.nodes.start.hidden=this.source==='image';
    this.nodes.start.disabled=this.pending||this.running;
    this.nodes.pause.hidden=this.source==='image';
    this.nodes.pause.textContent=this.source==='demo'&&!this.running&&!!this.lastResult?'继续演示':'暂停分析';
    this.nodes.pause.disabled=this.pending||(!this.running&&!(this.source==='demo'&&this.lastResult));
    this.nodes.stop.disabled=!this.running&&!this.pending;
    this.nodes.stop.textContent=this.pending?'取消授权等待':this.source==='camera'?'关闭摄像头':'停止输入';
    if(this.pending&&this.source==='image')this.nodes.stop.textContent='取消读取';
    this.nodes.sourceTag.textContent=this.source==='demo'?'合成演示':this.source==='image'?'本地图片':'本机摄像头';
    this.nodes.sourceNote.textContent=this.source==='demo'
      ? '无需硬件或权限。演示图像与真实输入经过相同的像素分析流程。'
      :this.source==='camera'
        ? '只读取当前设备摄像头，不申请麦克风。分析在本页完成；离开实验或隐藏页面会关闭摄像头。'
        :this.imageName?`${this.imageName} · 保持比例缩小分析，透明区域铺白；不会上传或写入项目。`:'支持 JPG / PNG / WebP，最大 15 MB、2000 万像素；不会上传或写入项目。';
    this.nodes.recordCount.textContent=this.records.length?`本次输入保留最近 ${this.records.length} 条结果；不含照片`:'尚无分析记录';
    this.nodes.export.disabled=!this.records.length;
  }

  releaseSource({clearImage=false} = {}) {
    this.generation++;
    this.running=false;
    this.pending=false;
    this.cancelFrame();
    if(this.stream){this.stream.getTracks().forEach(track=>track.stop());this.stream=null;}
    this.video.pause();this.video.srcObject=null;
    if(this.objectUrl){URL.revokeObjectURL(this.objectUrl);this.objectUrl=null;}
    if(clearImage){this.image=null;this.imageName='';}
    this.previous=null;this.lastVideoTime=-1;
  }

  cancelFrame() { if(this.frameRequest!==null){cancelAnimationFrame(this.frameRequest);this.frameRequest=null;} }

  download(blob, filename) {
    const url=URL.createObjectURL(blob), link=document.createElement('a');
    link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  saveSnapshot() {
    if(this.disposed||!this.lastResult)return;
    const filename=`pi-lab-${this.config.mode}-${this.source}-${Date.now()}.png`;
    this.nodes.preview.toBlob(blob=>{if(blob&&!this.disposed)this.download(blob,filename);},'image/png');
  }

  exportRecords() {
    if(this.disposed||!this.records.length)return;
    const document={version:1,kind:'pi-lab-vision-observations',exportedAt:new Date().toISOString(),coordinateSystem:'分析画面像素坐标；水平偏差左负右正；预览未镜像',coverageMeaning:'color：最大目标色块 / 整帧；motion：变化像素 / 整帧；line：最大暗色线路 / 下方观察区',scope:'像素实验结果，不是置信度，不控制实物。没有包含图像或视频。',records:this.records};
    this.download(new Blob([JSON.stringify(document,null,2)],{type:'application/json'}),`pi-lab-vision-records-${Date.now()}.json`);
  }

  destroy() {
    if(this.disposed)return;
    this.releaseSource({clearImage:true});
    this.disposed=true;
    this.active=false;
    this.host.removeEventListener('click',this.clickHandler);
    this.host.removeEventListener('change',this.changeHandler);
    document.removeEventListener('visibilitychange',this.visibilityHandler);
    window.removeEventListener('pagehide',this.pageHideHandler);
    this.host.replaceChildren();
  }
}
