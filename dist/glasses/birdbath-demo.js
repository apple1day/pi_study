// A local video source. The lab controls the clock, render rate and output size.
const demoLayers = new WeakMap();

export function drawDemo(canvas, timeSeconds, mode = 'film') {
  const { width, height } = canvas;
  if (!width || !height) return;
  let layer = demoLayers.get(canvas);
  if (!layer || layer.mode !== mode || layer.width !== width || layer.height !== height) {
    const background = document.createElement('canvas');
    background.width = width;
    background.height = height;
    const scene = makeDemoScene(background, mode);
    layer = { background, width, height, mode, scene };
    demoLayers.set(canvas, layer);
  }
  const ctx = canvas.getContext('2d');
  ctx.drawImage(layer.background, 0, 0);
  if (layer.scene) layer.scene(ctx, timeSeconds % 60);
}

// Everything except the glints, boat, birds and timecode is painted once.
function makeDemoScene(canvas, mode) {
  const ctx = canvas.getContext('2d');
  const portrait = mode === 'phone';
  const w = portrait ? 540 : 960;
  const h = portrait ? 960 : 540;
  const scaleX = canvas.width / w;
  const scaleY = canvas.height / h;
  ctx.scale(scaleX, scaleY);
  if (mode === 'grid') {
    drawDemoCalibration(ctx);
    return;
  }

  let seed = 91;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function wash(top, bottom, ...stops) {
    const gradient = ctx.createLinearGradient(0, top, 0, bottom);
    stops.forEach(([at, color]) => gradient.addColorStop(at, color));
    return gradient;
  }
  function polygon(points, color) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  const horizon = Math.round(h * .62);
  const sunX = w * .66, sunY = h * (portrait ? .41 : .353);
  const radius = portrait ? 44 : 56;
  ctx.fillStyle = wash(0, horizon, [0, '#0a497e'], [.29, '#559ecd'], [.48, '#ffb997'],
    [.69, '#ffb349'], [1, '#f96342']);
  ctx.fillRect(0, 0, w, horizon);
  const glow = ctx.createRadialGradient(sunX, sunY, radius, sunX, sunY, w * .37);
  glow.addColorStop(0, '#ffdd77');
  glow.addColorStop(.48, '#ff92634a');
  glow.addColorStop(1, '#ff8d5000');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, horizon);
  ctx.fillStyle = '#fffdda';
  ctx.beginPath();
  ctx.arc(sunX, sunY, radius, 0, Math.PI * 2);
  ctx.fill();
  // Horizontal streaks of cirrus.
  for (let i = 0; i < 25; i++) {
    const x = rand() * w, y = (.08 + rand() * .39) * h;
    const size = 30 + rand() * 165;
    if (Math.abs(x - sunX) < radius * 1.6) continue;
    for (let n = 0; n < 6; n++) {
      const sx = x + rand() * size * .28, sy = y + rand() * 8;
      polygon([[sx, sy], [sx + size * .55, sy - rand() * 5], [sx + size, sy - 5]],
        n % 2 ? '#fff1c031' : '#ff986a36');
    }
  }

  // Subdivide ridgelines with progressively finer rocky edges.
  function rough(x, y, endX, endY, jag, points) {
    if (Math.abs(endX - x) < 3) {
      points.push([endX, endY]);
      return;
    }
    const mx = (x + endX) / 2, my = (y + endY) / 2 + (rand() - .5) * jag;
    rough(x, y, mx, my, jag * .62, points);
    rough(mx, my, endX, endY, jag * .62, points);
  }
  function pine(x, y, size, color) {
    const slope = .16 * size;
    for (let i = 0; i < 5; i++) {
      const py = y - size + i * size * .15, dx = slope * (.38 + i * .18);
      polygon([[x, py], [x - dx, py + size * .38], [x, py + size * .33],
        [x + dx, py + size * .38]], color);
    }
  }
  const ridgeY = y => horizon - (.62 - y) * (portrait ? 590 : h);
  function ridge(profile, color, jag, forest = 0) {
    const points = [[0, ridgeY(profile[0][1])]];
    for (const [x, y] of profile.slice(1)) {
      rough(...points.at(-1), x * w, ridgeY(y), jag, points);
    }
    polygon([...points, [w, horizon + 1], [0, horizon + 1]], color);
    if (forest) for (const [x, y] of points) {
      pine(x, y + 2, 4 + rand() * forest * Math.abs(x / w - .56) * 2, color);
    }
  }
  ridge([[0,.34],[.3,.44],[.48,.355],[.57,.453],[.62,.425],[.68,.474],[.86,.33],[1,.41]],
    wash(horizon - 150, horizon,[0,'#9c6681'],[1,'#ffbc72']), 21);
  ridge([[0,.37],[.088,.31],[.137,.35],[.205,.227],[.275,.33],[.31,.303],[.36,.39],
    [.39,.365],[.46,.427],[.51,.414],[.63,.526],[.73,.48],[.81,.37],[.85,.39],[.94,.235],[1,.305]],
    wash(horizon - 195, horizon, [0,'#243f70'], [1,'#b67a90']), 14);
  // Sunlit facets and snow caps on the flanking peaks.
  for (const [x, y, dir, size] of [[.205,.227,1,1],[.31,.303,1,.65],[.94,.235,-1,1.05],[.809,.373,-1,.45]]) {
    const peak = (pairs, color) => polygon(pairs.map(([dx,dy]) =>
      [(x + dx * dir * size) * w, ridgeY(y + dy * size)]), color);
    peak([[0,0],[.08,.11],[.15,.2],[.059,.145],[.029,.126],[.036,.145],
      [.005,.09],[.018,.096],[-.004,.043]], '#d28582');
    peak([[0,0],[.067,.088],[.043,.073],[.052,.099],[.02,.061],[.021,.074],
      [.005,.045],[-.005,.057],[-.004,.027],[-.03,.056]], '#ffe7b7');
    peak([[-.006,.013],[-.009,.043],[-.031,.092],[-.021,.059],[-.045,.088]], '#aac1d6');
  }
  ridge([[0,.325],[.22,.448],[.27,.431],[.37,.498],[.43,.475],[.58,.565],[.66,.548],
    [.8,.489],[.92,.405],[1,.391]], wash(horizon - 130, horizon,[0,'#194776'],[1,'#6893a5']), 14);
  ridge([[0,.39],[.155,.504],[.25,.53],[.405,.594],[.59,.61],[.76,.58],[.92,.468],[1,.436]],
    '#144765', 9, 16);
  ridge([[0,.46],[.1,.546],[.18,.567],[.29,.593],[.4,.623],[.68,.635],[.871,.586],[1,.535]],
    '#072e43', 7, 28);

  // Mirror thin irregular slices of the distant shore into the water.
  const shore = document.createElement('canvas');
  shore.width = canvas.width;
  shore.height = Math.ceil(horizon * scaleY);
  shore.getContext('2d').drawImage(canvas, 0, 0);
  for (let y = 0; y < h - horizon; y += 2) {
    const offset = (rand() - .5) * (2 + y / 7);
    ctx.drawImage(shore, 0, (horizon - y - 2) * scaleY, shore.width, 2 * scaleY,
      offset - 24, horizon + y, w + 48, 2);
  }
  ctx.fillStyle = wash(horizon, h,[0,'#58dcde36'],[.54,'#00789fa6'],[1,'#003555']);
  ctx.fillRect(0, horizon, w, h - horizon);
  for (let i = 0; i < 440; i++) {
    const y = rand();
    ctx.fillStyle = i % 3 ? '#a0f6ff4a' : '#13395b3a';
    ctx.fillRect(rand() * w, horizon + y * (h - horizon), 2 + rand() * 46, y * 1.5);
  }
  for (let i = 0; i < 60; i++) {
    const x = w * rand() ** 2 * .22;
    pine(x, h + 26, (h * .55 - x * h / 540) * (.23 + rand() * .68), '#062238');
  }
  ctx.fillStyle = wash(.78 * h, h, [0, '#02142300'], [1, '#021423ee']);
  ctx.fillRect(0, .78 * h, w, .22 * h);
  ctx.fillStyle = 'white';
  if (portrait) {
    drawDemoLockScreen(ctx);
  } else {
    ctx.font = 'bold 38px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('湖 上 晨 光', 45, 458);
    ctx.font = '600 15px sans-serif';
    ctx.fillText('A L P I N E    D A W N', 47, 485);
    ctx.fillStyle = '#ffffff63';
    ctx.fillRect(46, 505, 868, 3);
  }
  const glints = Array.from({length: 112}, () => {
    const depth = rand();
    return [sunX + (rand() - .5) * (22 + depth * 147), horizon + depth * h * .23,
      1.5 + rand() * (8 + depth * 24), rand() * 7];
  });

  const sails = new Path2D('M0 -74 L0 -14 L-30 -14 Q-9 -45 0 -74 M4 -59 Q25 -36 27 -14 L4 -14 Z');
  const hull = new Path2D('M-36 -10 L37 -10 L25 0 L-27 0 Z');
  return (g, t) => {
    g.save();
    g.scale(scaleX, scaleY);
    g.fillStyle = '#fff7bb';
    for (const [x, y, len, phase] of glints) {
      g.globalAlpha = .5 + .49 * Math.sin(t * 3 + phase);
      g.fillRect(x + 4 * Math.sin(t * 2 + phase), y, len, 1.6);
    }
    g.globalAlpha = 1;
    g.strokeStyle = '#12354d';
    g.lineWidth = 2.8;
    g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const x = ((t * 33 + w * .42 + i * 31) % (w + 186)) - 93;
      const y = sunY - 64 + Math.abs(i - 2) * 16 + Math.sin(t + i) * 4;
      const wing = Math.sin(t * 5 + i) * 6;
      g.beginPath();
      g.moveTo(x - 9, y - wing);
      g.quadraticCurveTo(x - 3, y - 5, x, y);
      g.quadraticCurveTo(x + 3, y - 5, x + 9, y - wing);
      g.stroke();
    }
    g.save();
    g.translate(w * (.47 + .26 * Math.sin(t * Math.PI / 30)), h * .748 + Math.sin(3 * t) * 1.5);
    g.rotate(Math.sin(t * 2) * .024);
    g.fillStyle = '#fff1dc';
    g.fill(sails);
    g.fillStyle = '#05213a';
    g.fillRect(0, -76, 2, 68);
    g.fill(hull);
    g.fillStyle = '#ffeccba3';
    for (let i = 1; i < 10; i++) g.fillRect(-23 + 5 * Math.sin(t * 3 + i), i * 3, 45 - i * 4, 1.3);
    g.restore();
    if (!portrait) {
      g.fillStyle = 'white';
      g.font = '500 20px monospace';
      g.textAlign = 'right';
      g.fillText('00:' + String(Math.floor(t)).padStart(2, '0') + ' / 01:00', 914, 483);
      g.fillRect(46, 505, 868 * t / 60, 3);
    }
    g.restore();
  };
}

function drawDemoLockScreen(g) {
  g.textAlign = 'center';
  g.font = '500 26px sans-serif';
  g.fillText('6 月 21 日   星期日', 270, 116);
  g.font = 'bold 134px sans-serif';
  g.fillText('06:42', 270, 243);
  for (let i = 0; i < 4; i++) g.fillRect(424 + 8*i, 43, 6, -6 - 4*i);
  g.strokeStyle = 'white';
  g.lineWidth = 2;
  g.strokeRect(467, 25, 38, 18);
  g.fillRect(470, 28, 25, 12);
  g.fillRect(508, 30, 3, 8);
  g.beginPath();
  g.roundRect(192, 18, 156, 44, 22);
  g.fillStyle = '#06101d';
  g.fill();
  g.fillStyle = 'white';
  g.font = '500 21px sans-serif';
  g.fillText('锁屏预览', 270, 889);
  g.beginPath();
  g.roundRect(172, 926, 196, 7, 4);
  g.fill();
}

function drawDemoCalibration(g) {
  g.fillStyle = '#101820';
  g.fillRect(0, 0, 960, 540);
  g.strokeStyle = '#425667';
  g.beginPath();
  for (let x = 0; x <= 960; x += 60) {
    g.moveTo(x, 0); g.lineTo(x, 540);
  }
  for (let y = 0; y <= 540; y += 60) {
    g.moveTo(0, y); g.lineTo(960, y);
  }
  g.stroke();
  g.strokeStyle = 'white';
  g.lineWidth = 3;
  g.strokeRect(2, 2, 956, 536);
  g.beginPath();
  g.arc(480, 270, 240, 0, 2 * Math.PI);
  g.stroke();
  for (let i = 0; i < 7; i++) {
    g.fillStyle = ['#fff','#ff0','#0ff','#0f0','#f0f','#f00','#00f'][i];
    g.fillRect(200 + 80 * i, 120, 80, 84);
    const tone = Math.round(i * 255 / 6);
    g.fillStyle = 'rgb(' + [tone,tone,tone] + ')';
    g.fillRect(200 + 80 * i, 336, 80, 84);
  }
  g.fillStyle = 'white';
  g.fillRect(62, 269, 836, 2);
  g.fillRect(479, 211, 2, 118);
  g.font = 'bold 30px sans-serif';
  g.textAlign = 'center';
  g.fillText('16 : 9', 325, 255);
  g.fillText('双目校准', 631, 255);
  for (let i = 0; i < 4; i++) {
    const size = 2 ** i;
    for (let x = 0; x < 144; x += 2 * size) {
      g.fillRect((i % 2 ? 781 : 35) + x, i < 2 ? 46 : 444, size, 50);
    }
  }
}
