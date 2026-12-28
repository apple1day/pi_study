import { FrameMeter } from './stream.js?v=1.13.2';
import { MirrorBoard } from './mirror-board.js?v=1.13.2';

const localKit = null;
const get = id => document.getElementById(id);
const output = [get('left'),get('right')].map(canvas=>{
  const context=canvas.getContext('2d',{alpha:false});
  return {canvas,context,image:context.createImageData(240,320)};
});
const buffers=document.createElement('canvas');
const scaled=buffers.getContext('2d',{willReadFrequently:true,alpha:false});
const video=document.createElement('video');
video.muted=true;
video.playsInline=true;
const profile=()=>get('route').value;
const fpsLimit=()=>Number(get('speed').value);
const controls=['route','speed','usb'];
let circuitKit, active=null, fullView=false, demoBoard;
const nowMs=()=>performance.now();

async function loadCircuit() {
  if(localKit) return localKit;
  const read=async name=>{
    const response=await fetch('./kit/'+name,{cache:'no-store'});
    if(!response.ok) throw Error('未找到 '+name);
    return response.text();
  };
  const [sketch,diagram,temple,camera]=await Promise.all(
    ['sketch.ino','diagram.json','temple.chip.json','bridgecam.chip.json'].map(read));
  return {sketch,diagram:JSON.parse(diagram),chips:{temple:JSON.parse(temple),camera:JSON.parse(camera)}};
}

function showPair(board) {
  for (const [i,side] of ['L','R'].entries()) {
    const {canvas,context,image}=output[i], dst=image.data, pixels=board.bench.screens[side].pixels;
    const width=fullView?240:board.direct?240:216;
    const height=fullView?320:board.direct?135:144;
    const ox=fullView||board.direct?0:12, oy=fullView?0:80;
    if(canvas.width!==width || canvas.height!==height){canvas.width=width;canvas.height=height;}
    for (let y=oy;y<oy+height;y++) {
      let pos=y*240+ox;
      for (let x=0;x<width;x++,pos++) {
        const v=pixels[pos], j=pos*4;
        dst[j]=((v>>11)*527+23)>>6;
        dst[j+1]=(((v>>5)&63)*259+33)>>6;
        dst[j+2]=((v&31)*527+23)>>6;
        dst[j+3]=255;
      }
    }
    context.putImageData(image,-ox,-oy,ox,oy,width,height);
  }
}

function setBusy(busy) {
  for(const id of controls)get(id).disabled=busy;
  get('start').hidden=get('test').hidden=busy;
  get('stop').hidden=!busy;
  document.querySelector('.stage').classList.toggle('active',busy);
}

function blank() {
  scaled.clearRect(0,0,buffers.width,buffers.height);
  for(const {canvas,context,image} of output) {
    image.data.fill(0);
    context.clearRect(0,0,canvas.width,canvas.height);
  }
}

function prepareSource() {
  const rgb=profile()==='rgb';
  buffers.width=rgb?240:12;buffers.height=rgb?135:8;
  scaled.imageSmoothingEnabled=true;
  scaled.imageSmoothingQuality='high';
  get('explain').textContent=rgb
    ?'双屏直写将 RGB565 像素通过模拟 SPI 写入两块屏，跳过 UNO 串口与硬件时钟限制。用它查看浏览器的处理能力。'
    :'Arduino 程序接收 12 × 8 八色帧，按 9600 波特和 8 MHz SPI 估算传输用时。此处运行的是 Pi Lab 模型。';
}

function patternFrame(seconds,ctx=scaled) {
  const {width:w,height:h}=ctx.canvas;
  const bars=['#eef3fc','#ffdc31','#04d7d3','#22dd71','#ed39af','#ff5735','#2752ef','#112c47'];
  const offset=(seconds*2)%8;
  for(let i=0;i<=8;i++){
    ctx.fillStyle=bars[(i+Math.floor(offset))%8];
    ctx.fillRect(Math.floor((i-offset%1)*w/8),0,Math.ceil(w/8)+1,h);
  }
  ctx.fillStyle='#06141e';
  ctx.fillRect(0,h*0.64,w,h*0.36);
  ctx.fillStyle='#81ffcf';
  ctx.fillRect(0,h*0.94,w*(seconds%1),Math.ceil(h*0.06));
  if(w>12) {
    ctx.font='bold '+Math.round(w/16)+'px monospace';
    ctx.fillStyle='white';ctx.fillText('DUAL TFT',w*.042,h*.83);
    ctx.fillStyle='#8fffd4';ctx.fillText(seconds.toFixed(2)+' s',w*.68,h*.83);
  }
}

// Exercise the same MediaStream, video callback and downsampling steps as live
// sharing. Only the source differs. No screen permission is needed for a chart.
function testStream(s) {
  const canvas=document.createElement('canvas');
  canvas.width=1280;canvas.height=720;
  const ctx=canvas.getContext('2d',{alpha:false});
  const origin=nowMs();
  function paint(){
    if(active!==s)return;
    if(!document.hidden)patternFrame((nowMs()-origin)/1000,ctx);
    s.animation=requestAnimationFrame(paint);
  }
  paint();
  return canvas.captureStream(fpsLimit());
}

function newBoard() {
  return new MirrorBoard(circuitKit,get('usb').value,profile());
}

function preview() {
  if(active||!circuitKit)return;
  prepareSource();
  demoBoard?.dispose();
  demoBoard=newBoard();
  patternFrame(0);
  demoBoard.submit(scaled.getImageData(0,0,buffers.width,buffers.height).data,0);
  for(let t=0;t<2000 && !demoBoard.ready;t+=20)demoBoard.advance(t);
  showPair(demoBoard);
  get('status').textContent='待开始 · 静态测试图';
  clearStats();
}

function clearStats() {
  for(const name of ['fps','input','avg'])get(name).textContent='—';
  get('frames').textContent='0';
  document.querySelector('progress').value=0;
  get('detail').textContent='每帧都写入左右两块模拟屏的显存。默认放大显示画面区域。';
}

function stats(session,time) {
  if (!session.started) return;
  const m=session.meter.read(time);
  get('fps').textContent=m.displayFPS.toFixed(1);
  get('input').textContent=m.captureFPS.toFixed(1);
  get('frames').textContent=m.frames;
  document.querySelector('progress').value=Math.min(m.elapsed,10);
  const mean=session.average;
  get('avg').textContent=mean===null?'—':mean.toFixed(2);
  get('detail').textContent=(session.demo?'动态图':'本地共享')+' · '+(session.board.direct?'RGB565':'UNO 串口模型')+' · '+
    (mean===null?'采样 '+m.elapsed.toFixed(1)+' / 10 秒':'前 10 秒完成 '+session.sampleCount+' 帧，平均 '+mean.toFixed(2)+' FPS')+
    (!session.demo && mean!==null?'。共享仍在继续，可随时停止。':'');
}

function stopSession(message) {
  const s=active;
  if(!s)return;
  active=null;
  cancelAnimationFrame(s.raf);
  if(s.animation!==undefined)cancelAnimationFrame(s.animation);
  if (s.callback!==undefined)video.cancelVideoFrameCallback(s.callback);
  s.stream?.getTracks().forEach(t=>t.stop());
  video.pause();video.srcObject=null;
  s.board?.dispose();
  blank();
  setBusy(false);
  get('status').textContent=message||'已停止 · 已清屏';
  if(!s.demo)get('detail').textContent=get('detail').textContent.replace('。共享仍在继续，可随时停止。','。已停止共享。');
}

function receiveVideo(s) {
  // Don't process the same frame twice, even if the UI refreshes at 120 Hz.
  s.callback=video.requestVideoFrameCallback(()=>{
    if(active!==s)return;
    if(!document.hidden && s.board)markInput(s,nowMs());
    receiveVideo(s);
  });
}

function markInput(s,t) {
  if(!s.started){
    s.started=true;s.meter.reset(t);s.next=t;
    get('status').textContent=s.demo?'动态图测试中':'正在共享 · 仅本机';
  }
  s.meter.capture(t);s.fresh=true;
}

function fromVideo(){
  const {width:w,height:h}=buffers;
  const factor=Math.min(w/video.videoWidth,h/video.videoHeight);
  const dw=Math.round(video.videoWidth*factor),dh=Math.round(video.videoHeight*factor);
  scaled.fillStyle='black';scaled.fillRect(0,0,w,h);
  scaled.drawImage(video,Math.floor((w-dw)/2),Math.floor((h-dh)/2),dw,dh);
}

function step(s) {
  if(active!==s)return;
  try {
    const t=nowMs(), interval=1000/fpsLimit();
    if(s.started && !document.hidden){
      // Freeze the ten-second sample before processing any later frames.
      if (s.average===null && t-s.meter.started>=10000) {
        s.average=s.sampleCount/10;stats(s,t);
        if(s.demo){stopSession('测试完成 · 已清屏');return;}
      }
      const board=s.board;
      let complete=board.advance(t);
      if(s.fresh && board.ready && !complete && t>=s.next-0.5) {
        fromVideo();
        s.next+=Math.max(1,Math.floor((t-s.next)/interval)+1)*interval;
        const data=scaled.getImageData(0,0,buffers.width,buffers.height).data;
        complete=board.submit(data,t);
        s.fresh=false;
      }
      if(complete) {
        showPair(board);
        const done=nowMs();
        s.meter.complete(done);
        if(done-s.meter.started<10000)s.sampleCount++;
      }
      if(t-s.lastStat>=180){stats(s,nowMs());s.lastStat=t;}
    }
    s.raf=requestAnimationFrame(()=>step(s));
  } catch (error) { stopSession('测试中断 · '+error.message); }
}

async function begin(demo) {
  if(active||!circuitKit)return;
  demoBoard?.dispose();demoBoard=null;
  prepareSource();clearStats();blank();
  const s=active={demo,meter:new FrameMeter(),fresh:false,started:false,next:0,lastStat:0,sampleCount:0,average:null};
  setBusy(true);
  get('status').textContent=demo?'准备测试':'请在浏览器中选择共享源';
  try {
    if(!video.requestVideoFrameCallback || (!demo && !navigator.mediaDevices?.getDisplayMedia))
      throw Error('请在桌面 Chrome 中单独打开本页，使用 HTTPS 或 localhost。');
    const source=demo?testStream(s):await navigator.mediaDevices.getDisplayMedia({
      video:{frameRate:{ideal:fpsLimit(),max:fpsLimit()}},audio:false,selfBrowserSurface:'exclude'
    });
    if(active!==s){source.getTracks().forEach(t=>t.stop());return;}
    s.stream=source;
    source.getVideoTracks()[0].addEventListener('ended',()=>{if(active===s)stopSession();},{once:true});
    video.srcObject=source;
    await video.play();
    if(active!==s)return;
    receiveVideo(s);
    get('status').textContent=demo?'等待动态图':'等待共享画面';
    if(!demo)get('detail').textContent='如果选择了静止窗口，请滚动一下内容。测试时保留当前页面在前台。';
    s.board=newBoard();
    step(s);
  }catch(error){
    if(active!==s)return;
    stopSession(error.name==='NotAllowedError'?'已取消或未授权，请允许浏览器录屏后重试。':error.message);
  }
}

get('start').onclick=()=>begin(false);
get('test').onclick=()=>begin(true);
get('stop').onclick=()=>stopSession();
get('size').onclick=()=>{
  fullView=!fullView;
  get('lenses').classList.toggle('full',fullView);
  get('size').setAttribute('aria-pressed',String(fullView));
  get('size').textContent=fullView?'只看画面区域':'查看完整镜片';
  const board=active?.board||demoBoard;
  if(board && board.ready)showPair(board);
};
for(const id of controls)get(id).onchange=preview;
window.addEventListener('pagehide',()=>stopSession());
document.addEventListener('visibilitychange',()=>{
  const s=active;
  if(!s)return;
  if(document.hidden && s.board) {
    s.fresh=false;s.started=false;s.next=0;s.sampleCount=0;s.average=null;
    s.suspended=true;s.board.dispose();s.board=null;blank();clearStats();
    get('status').textContent='页面隐藏，暂停测速';
  } else if(!document.hidden && s.suspended) {
    s.board=newBoard();s.suspended=false;
    get('status').textContent='已回到前台 · 等待新帧';
  }
});
loadCircuit().then(kit=>{
  circuitKit=kit;preview();
  get('start').disabled=get('test').disabled=false;
}).catch(err=>{get('status').textContent='初始化失败 · '+err.message;});
