// Package only the public simulator. Personal courses, tests and media live outside this tree.
import { embedVisionExample } from './embed-vision-example.mjs';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { strict as assert } from 'node:assert';
import { LESSONS } from '../dist/lessons.js';

const root = new URL('../dist/', import.meta.url);
const sha = process.env.GITHUB_SHA;
const run = Number(process.env.GITHUB_RUN_ID);
assert.match(sha, /^[0-9a-f]{40}$/);
assert(Number.isSafeInteger(run) && run > 0);
const files = {};
for (const f of readdirSync(root, {withFileTypes:true})) {
  if (!f.isFile() || !/^[\w.-]+\.(?:js|css|svg|html|json|mjs)$/.test(f.name)) continue;
  files[f.name] = readFileSync(new URL(f.name, root), 'utf8');
}
files['vision-lab.js'] = embedVisionExample(files['vision-lab.js']);
function insert(file, before, after) {
  const source = files[file];
  assert(source.includes(before) && source.indexOf(before) === source.lastIndexOf(before),
    'Review Sites integration hook in ' + file + ' near ' + before);
  files[file] = source.replace(before, () => after);
}
const app = (a,b) => insert('app.js',a,b);
const camera = (a,b) => insert('local-camera-panel.js',a,b);
const html = (a,b) => insert('index.html',a,b);
html('href="./" aria-label="Pi Lab 首页"', 'href="/" aria-label="Pi Lab 首页"');
html('href="./glasses/"','href="/"');
html('智能眼镜模拟器<span','返回 Pi Lab 工作台<span');
// The Sites host serves only flat public paths. Keep modules external for CSP.
html('href="./glasses/birdbath.html"', 'href="./birdbath.html"');
for (const asset of ['birdbath.html','birdbath.css','birdbath.js','birdbath-model.js',
    'birdbath-demo.js','birdbath-diagram.js',
    'birdbath-probe.js','birdbath-bench.js','birdbath-assembly.js','birdbath-kit.js','birdbath-log.js',
    'birdbath-bench.css','birdbath-assembly.css','birdbath-kit.css','birdbath-log.css',
    'birdbath-frame.svg','stream.js','scenery.svg']) {
  assert(!(asset in files), 'Sites name collision: ' + asset);
  files[asset] = readFileSync(new URL('glasses/' + asset, root), 'utf8');
}
insert('birdbath.html', 'href="../"', 'href="./"');
insert('birdbath.html', 'href="./mirror.html" class="back">UNO 双屏实验', 'href="./" class="back">返回实验台');
app('onStop:reason=>{',"onStop:reason=>{if(reason!=='error')finishRun(reason==='completed'?'已完成':'已停止',reason==='completed'?'程序完成':'停止模拟');");
app('function resetRuntime(announce=false){',"function resetRuntime(announce=false){finishRun('已停止','停止或重置模拟');");
app('try{const bindingError=roverBindingError()', 'runId=true;try{const bindingError=roverBindingError()');
app('function handleRuntimeError(error){',"function handleRuntimeError(error){finishRun('失败',String(error.message||error));");
app("runner.paused=true;addLog('接线检查","finishRun('失败','电气冲突');runner.paused=true;addLog('接线检查");
app('glassesState.photo();dirty',"glassesState.photo();benchRecord('已完成','模拟拍照');dirty");
app('glassesState.stop();addLog',"glassesState.stop();benchRecord('已完成','模拟录像 '+result.name);addLog");
for (const mode of ['manual','mechanism']) {
  const key = "runtimeMode='"+mode+"';runner.start";
  app(key, 'runId=true;'+key);
}
files['app.js'] = `import {saveResult} from './record.js';
let runId=null;
function benchRecord(state,note){saveResult(lesson.id,lesson.title,project.board,'原版模拟',state,note)}
function finishRun(status,note){if(runId){runId=null;benchRecord(status,note)}}
window.addEventListener('pagehide',()=>finishRun('已停止','离开原版实验台'));
` + files['app.js'];
camera("el('Status').textContent = text;","if(error)result('失败','设备或存储错误，请核对授权与连接');\n    el('Status').textContent = text;");
camera("count++;","count++;result('已写入',file.blob.type+' · '+file.blob.size+' 字节，所选目录');");
camera("if (folder) return flush();","if (folder) return flush();\n    result('待下载',blob.type+' · 浏览器临时文件');");
files['local-camera-panel.js'] = `import {saveResult} from './record.js';
const result=(status,msg)=>saveResult('local','电脑实拍','Mac / PC','电脑实拍',status,msg);
` + files['local-camera-panel.js'];
// The host supplies record.js. It is deliberately absent from the public release.
assert(!files['record.js']);
for (const [name, body] of Object.entries(files)) {
  if (/\.[cm]?js$/.test(name)) execFileSync(process.execPath, ['--input-type=module','--check'],{input:body});
  for (const m of body.matchAll(/['"]\.\/([\w.-]+\.(?:js|css|svg|json|mjs))(\?[^'"]*)?['"]/g)) {
    assert(m[1]==='record.js' || files[m[1]], 'Missing asset ' + m[1]);
  }
}
const seen=new Set();
const courses=LESSONS.map(({id,title,code},i)=>{
  assert(/^[\w-]+$/.test(id)&&!seen.has(id)&&title&&typeof code==='string','Invalid course '+id);
  seen.add(id);
  return {id,title,number:i+1,code};
});
for (const id of ['glasses-photo','i2c','rover_line','rover_path','rover_drive','gripper','rover_navigation','vision_color','vision_motion','vision_line']) assert(seen.has(id),'Missing '+id);
const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).version;
const header={schema:1,repo:'apple1day/pi_study',branch:'main',sha,run,version,count:courses.length};
const dir=resolve(process.argv[2]||'build/sites');
mkdirSync(dir,{recursive:true});
const body=JSON.stringify({...header,courses,files});
assert(Buffer.byteLength(body)<8*1024*1024,'Bundle too large');
writeFileSync(join(dir,'release.json'),body);
writeFileSync(join(dir,'channel.json'),JSON.stringify(header,null,2)+'\n');
console.log('Pi Lab release',header);
