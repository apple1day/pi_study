import { powerPanel, powerSettings } from './camera-power-panel.js?v=1.16.1';
import { localCameraPanel } from './local-camera-panel.js?v=1.16.0';
import { CAMERA_ID, cameraMode, cameraPanel, migrateCameraDrafts, switchCameraMedia, wiringImage } from './camera-lesson.js?v=1.16.1';
import { Capture, cameraJournal } from './capture.js?v=1.16.1';
import { navigationCallbacks } from './navigation-bridge.js?v=1.16.0';
import { Circuit, PINS, COMPONENTS } from './simulator.js?v=1.16.1';
import { PythonRunner, API_SUPPORTED } from './python.js?v=1.16.0';
import { CRunner, C_SUBSET_HELP, ARDUINO_HELP } from './c-runner.js?v=1.16.0';
import { LESSONS, SOURCES } from './lessons.js?v=1.16.1';
import { PART_CATALOG, PART_CATEGORIES } from './catalog.js?v=1.16.0';
import { partIcon } from './part-icons.js?v=1.16.0';
import { RoverWorld, validateRoverConfig } from './rover-world.js?v=1.16.0';
import { roverSceneSVG, roverModeLabel } from './rover-view.js?v=1.16.0';
import { renderCameraFrame, qrTextInView } from './camera-bridge.js?v=1.16.0';
import { validateRoverControls, roverCommand } from './rover-controls.js?v=1.16.0';
import { roverWiringModel, roverWiringSVG } from './rover-wiring.js?v=1.16.1';
import { MechanismWorld, validateMechanismConfig } from './mechanism-world.js?v=1.16.0';
import { mechanismCommand } from './mechanism-controls.js?v=1.16.0';
import { practiceSceneSVG, mechanismConnections, mechanismWiringSVG } from './practice-view.js?v=1.16.1';

import { BOARD_PROFILES, BOARD_COMPARISON_ROWS, BOARD_SOURCES, normalizeBoardId, getBoardProfile, boardPinInfo, hardwareGuidanceForBoard } from './board-profiles.js?v=1.16.0';
import { boardDrawingSVG, boardPartInfo } from './board-drawing.js?v=1.16.0';
import { boardConnectionRows, boardGuideMarkdown, pinNumberingInfo, PIN_NUMBERING_SOURCES } from './board-learning.js?v=1.16.1';
import { routeWire } from './wire-routing.js?v=1.16.0';
import { normalizeWireWaypoints, withWireWaypoints, resetWireWaypoints, MAX_WIRE_WAYPOINTS, WIRE_LAYOUT_BOUNDS } from './wire-layout.js?v=1.16.0';
import { DESIGN_TEMPLATES, createDesignDocument } from './design-templates.js?v=1.16.0';
import { loadCustomProjects, saveCustomProjects, listCustomProjects, createCustomProject, saveCustomProject, duplicateCustomProject, touchCustomProject, migrateLegacyBlank } from './custom-projects.js?v=1.16.0';
import { cameraPorts, cameraConnections } from './camera-design.js?v=1.16.0';
import { designComponentSVG, cameraConnectionSVG } from './design-view.js?v=1.16.0';
import { normalizeLearningState, mergeLearningState } from './learning-storage.js?v=1.16.0';
import { normalizeVisionConfig } from './vision-model.js?v=1.16.0';
import { VisionLab } from './vision-lab.js?v=1.16.0';
import { activateBoardPins, pinLayout, pinNumberLabel, isPiBoard, pinByNumber, BOARD_PIN_SETS } from './board-pins.js?v=1.16.0';

const $ = id => document.getElementById(id);
const escapeHTML = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = value => JSON.parse(JSON.stringify(value));
const STORAGE = 'pi-lab-learning-v1';
const COLORS = {gpio:'#57b785',adc:'#d8a24a',power3:'#e6ad56',power5:'#df6b6f',gnd:'#83939d',special:'#9aa7ae'};
let metaByNum = new Map();
function syncPinIndex(){metaByNum=new Map(PINS.filter(p=>p.num!==null).map(p=>[p.num,p]));}
function boardLanguages(boardId){
  if(boardId==='uno'||boardId==='stm32f103c8')return ['cpp'];
  if(boardId==='esp32')return ['python','cpp'];
  if(boardId==='pico'||boardId==='xiao_s3')return ['python'];
  return ['python','c','cpp'];
}
function applyBoardConstants(boardId){const profile=getBoardProfile(boardId);const led=profile.builtinLed?profile.builtinLed.num:13;const pi=isPiBoard(boardId);[cRunner,cppRunner].forEach(r=>{if(r&&r.boardConstants){r.boardConstants.LED_BUILTIN=led;r.boardConstants.isPi=pi;}});}
const examples = new Map(LESSONS.map(l=>[l.id,l]));
const catalogById = new Map(PART_CATALOG.map(p=>[p.id,p]));
let catalogCategory='all',catalogQuery='',catalogDrag=null,suppressCatalogClickUntil=0,wirePointer=null;
const sidebarPositions={lessons:{top:0,left:0},parts:{top:0,left:0}};
const C_TEMPLATE = `#include <wiringPi.h>

int main(void) {
    wiringPiSetupGpio();
    printf("从 pinMode 开始你的 C 实验\\n");
    // pinMode(17, OUTPUT);
    // digitalWrite(17, HIGH);
    return 0;
}
`;
const CPP_TEMPLATE = `#include <iostream>
#include <wiringPi.h>
using namespace std;

int main() {
    cout << "从 pinMode 开始你的 C++ 实验" << endl;
    // pinMode(17, OUTPUT);
    // digitalWrite(17, HIGH);
    return 0;
}
`;
const LANGUAGE_INFO = {python:{label:'Python',file:'main.py',ext:'py',mime:'text/x-python',badge:'Py',info:'Python 教学子集'},c:{label:'C',file:'main.c',ext:'c',mime:'text/x-csrc',badge:'C',info:'C 教学子集（wiringPi）'},cpp:{label:'C++',file:'main.cpp',ext:'cpp',mime:'text/x-c++src',badge:'C++',info:'C++ 教学子集（wiringPi + cout）'}};
const ARDUINO_CPP_TEMPLATE = `void setup() {
    // pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
    // digitalWrite(LED_BUILTIN, HIGH);
    // delay(500);
    // digitalWrite(LED_BUILTIN, LOW);
    // delay(500);
}
`;
const MICROPY_TEMPLATE = `from machine import Pin
from time import sleep

# 使用主板原生引脚编号（ESP32 用 GPIO 编号，Pico 用 GP 编号）
led = Pin(2, Pin.OUT)

while True:
    led.on()
    sleep(0.5)
    led.off()
    sleep(0.5)
`;
function boardTemplate(lang, board = project.board){
  if(lang==='cpp'&&['uno','stm32f103c8','esp32'].includes(board))return ARDUINO_CPP_TEMPLATE;
  if(lang==='python'&&['esp32','pico','xiao_s3'].includes(board))return MICROPY_TEMPLATE;
  if(lang==='c')return C_TEMPLATE;
  if(lang==='cpp')return CPP_TEMPLATE;
  return 'from gpiozero import LED\nfrom time import sleep\n\n# 添加 LED 与电阻后，用 BCM 编号编写程序\nled = LED(17)\n\nwhile True:\n    led.on()\n    sleep(0.5)\n    led.off()\n    sleep(0.5)\n';
}
function refreshTemplateOnBoardChange(prevBoard){
  // 切板后，如果当前代码仍是旧板的默认模板（用户没有修改过），换成新板的默认模板；
  // 用户自己写过的代码保持不动。
  const cur=codeByLang[language];
  const defaults=[boardTemplate(language,prevBoard),lesson.code,lesson.cCode||C_TEMPLATE,lesson.cppCode||CPP_TEMPLATE];
  if(cur===undefined||defaults.includes(cur))codeByLang[language]=boardTemplate(language,project.board);
  sanitizeLanguageCode();
}
function sanitizeLanguageCode(){
  // 自愈：语言与代码内容明显不符（例如 C++ 编辑器里是 Python 代码）时，回退到当前板的默认模板。
  // 历史草稿可能被早期切板 bug 写入错误语言的代码，这里兜底恢复。
  const cur=codeByLang[language]||'';
  if(!cur)return;
  const looksPython=/^\s*(from\s+\w+|import\s+\w+)/m.test(cur);
  const looksCpp=/^\s*#include|void\s+(setup|loop)\s*\(|int\s+main\s*\(/m.test(cur);
  if(language==='cpp'&&looksPython&&!looksCpp)codeByLang[language]=boardTemplate(language);
  if(language==='python'&&looksCpp&&!looksPython)codeByLang[language]=boardTemplate(language);
}
const blank = {id:'blank',title:'我的自由实验',subtitle:'从元件库拖入器件，再连接你的第一条导线',concept:'自由搭建 · GPIO 学习',level:'探索',minutes:0,languages:['python','c','cpp'],goals:['添加元件，检查接口与电源。','使用 BCM 编号编写 Python / C / C++ 程序。','连接端子，运行并观察结果。'],steps:['在元件库搜索器件，拖到画布，也可点击添加。','直接点击一个引脚开始拉线，再点击另一个引脚完成；Esc 取消。','代码中的 GPIO 编号使用 BCM 编号，点击主板针脚可以查对应关系。'],explanation:'这个实验属于你。接线、代码和元件参数会保存在当前浏览器，也可以导出项目 JSON。',realWorld:'模型为教学用途，实物接线前请核对模块引脚、电压、电流和驱动支持。',code:'from gpiozero import LED\nfrom time import sleep\n\n# 从元件盒添加 LED 与串联电阻\nled = LED(17)\n\nwhile True:\n    led.on()\n    sleep(0.5)\n    led.off()\n    sleep(0.5)\n',cCode:C_TEMPLATE,cppCode:CPP_TEMPLATE,project:{components:[],wires:[]}};
examples.set('blank',blank);
blank.code=createDesignDocument().code;
blank.subtitle='选择主板，添加摄像头、感应器和其他元件，搭建自己的方案';
blank.concept='自定义设计 · 接线与联动';
blank.goals=['选择 4B 或 5B，再从元件库添加你需要的器件。',...blank.goals.slice(1)];
blank.explanation='每个设计独立保存主板、器件、接线和代码。摄像头按专用接口连接；数字感应器通过实际接线向程序提供输入。';
let stored=normalizeLearningState(null),pendingCourseDrafts={},pendingCompletions={};
let persistenceAvailable=true,learningLoadError='',learningSaveError='';
try {
  const saved=JSON.parse(localStorage.getItem(STORAGE)||'null');
  stored=normalizeLearningState(saved);if(!saved)stored.current='blink';
}catch(error){learningLoadError=(error.message||'无法读取课程草稿。')+' 原存储已保留。';}
if(!Array.isArray(stored.experiments))stored.experiments=[];
if(!stored.ui||typeof stored.ui!=='object')stored.ui={};
migrateCameraDrafts(stored);
const requestedLesson=new URLSearchParams(location.search).get('lesson');
if ([CAMERA_ID,'glasses-video'].includes(requestedLesson)) stored.current=CAMERA_ID;
else if(requestedLesson&&examples.has(requestedLesson))stored.current=requestedLesson;
let preferredBoard='pi4b';try{preferredBoard=normalizeBoardId(stored.preferredBoard);}catch{/* Older or corrupt preferences use Pi 4B. */}
let customRegistry,activeCustomId=null,customLoadError='',customSaveError='',customNotice='',lastSnapshotRetained=true;
try { customRegistry=loadCustomProjects(localStorage,validateDocument); }
catch(error){customRegistry={version:1,projects:[],legacyBlankId:null};customLoadError=error.message||'无法读取自定义设计，原数据已保留。';}
if(!customLoadError){
  try{customRegistry=migrateLegacyBlank(customRegistry,stored.drafts.blank,validateDocument).registry;}
  catch(error){customNotice='旧空白实验未迁移：'+error.message+' 原草稿仍保留。';}
}
let initialDesign=typeof stored.current==='string'&&stored.current.startsWith('custom:')?customRegistry.projects.find(entry=>entry.id===stored.current.slice(7)):null;
if(!initialDesign&&stored.current==='blank')initialDesign=customRegistry.projects.find(entry=>entry.id===customRegistry.legacyBlankId)||listCustomProjects(customRegistry)[0];
if(!initialDesign&&(stored.current==='blank'||String(stored.current).startsWith('custom:'))){
  const created=createCustomProject(customRegistry,createDesignDocument({board:isPiBoard(preferredBoard)?preferredBoard:'pi4b'}),validateDocument);
  customRegistry=created.registry;initialDesign=created.entry;
}
activeCustomId=initialDesign?.id||null;
let lesson=initialDesign?{...blank,title:initialDesign.document.title}:examples.get(stored.current)||LESSONS[0];
function lessonBoard(item,preferred){
  if(item.board)return normalizeBoardId(item.board);
  if(item.id!=='blank'&&!isPiBoard(preferred)&&(preferred==='xiao_s3'||item.project.rover||item.project.vision)){
    return stored.lastPiBoard==='pi5'?'pi5':'pi4b';
  }
  return normalizeBoardId(preferred);
}
let project = {...clone(lesson.project),board:lessonBoard(lesson,preferredBoard)}, source = lesson.code;
let language='python';const codeByLang={python:'',c:'',cpp:''};
const initialDraft=initialDesign?.document||stored.drafts[lesson.id];
if(initialDraft) { try { const d=validateDocument(initialDraft);project=d.project;if(!initialDesign&&requestedLesson)project.board=lessonBoard(lesson,project.board);source=d.code;codeByLang.python=d.code;codeByLang.c=d.cCode||lesson.cCode||C_TEMPLATE;codeByLang.cpp=d.cppCode||lesson.cppCode||CPP_TEMPLATE;if(lessonLanguages().includes(d.language))language=d.language;if(d.title&&lesson.id==='blank')lesson={...blank,title:d.title}; } catch { /* Fall back to the verified example. */ } }
if(!codeByLang.python){codeByLang.python=lesson.code;codeByLang.c=lesson.cCode||C_TEMPLATE;codeByLang.cpp=lesson.cppCode||CPP_TEMPLATE;}
let selection=null, tool='select', pendingEndpoint=null, wireColor='#e8953c', activeLine=0, result=null, faultPaused=false, speed=1, bendDrag=null;
let undoStack=[],redoStack=[],logs=[],saveTimer=null,renderTime=0,dirty=true,drag=null,lastDiagnosticKey='',currentConsole='log';
let programState='idle',startedSource='',logsDirty=false;
let retainedCourseSnapshot=null,visionRevision=0;
const pressedPointers=new Map(),pressTimers=new Map();let keyboardPressed=null;
let simpleView=!!stored.ui.simpleView,simplePinCache=null,simplePinKey='';
let theme=stored.ui.theme||(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
const DARK_PALETTE={'#102118':'#24483a','#0e241f':'#1c382e','#12302a':'#2b4d3f','#172b20':'#26433a','#273932':'#37574b','#14291c':'#234437','#1b3022':'#2a4a38','#1b3024':'#2a4a38','#1c3023':'#2b4b39','#1d2c22':'#2c4737','#263c2d':'#35594a','#263d31':'#35594a','#263f2d':'#35594a','#283f30':'#37574b','#293e32':'#38584c','#2c4935':'#3b634a','#0b5f38':'#128a52','#0f7a48':'#129a5c','#2a633d':'#3d7f52','#347b4d':'#479967','#367746':'#479967','#57915d':'#6aa972','#3e5145':'#52705f','#3f5744':'#52705f','#425c4b':'#5f8069','#425e4d':'#5f8069','#465e4d':'#5f8069','#496451':'#64846f','#4d6255':'#6a8775','#536c5c':'#6f8f7a','#5b7761':'#74957c','#607866':'#7c9484','#647867':'#7c9484','#698273':'#7fa08e','#6a7e6d':'#7c9484','#6c806b':'#7c9484','#71877a':'#8aa396','#748979':'#8aa396','#6a6250':'#7f7661','#907b62':'#a58e74','#0e141b':'#1e2730','#141f26':'#22323c','#15171f':'#23262f','#16232b':'#24343e','#18222c':'#273540','#1e3038':'#2e4751','#21242e':'#323540','#24313a':'#354552','#272c31':'#3a4148','#3d4348':'#556069','#4a5d66':'#5f7a86','#5a626a':'#72808a','#5c636b':'#72808a','#0b5c86':'#1272a6','#084a6c':'#0f6391','#1f4482':'#2a5aa8','#246f9d':'#2f87ba','#2a5aa8':'#3574c4','#829883':'#93ad94','#8ca192':'#9db8a4','#8cc781':'#9ed491','#8ea58e':'#9db8a4','#9bc783':'#9ed491','#a7a78d':'#b8b89e','#b8a36b':'#c3ad72','#baa76c':'#c3ad72','#c9cd87':'#d2d691','#df8581':'#e59895','#e0cb68':'#e6d57a','#eef4f0':'#2a3a33','#2c5240':'#b9d4c4','#345043':'#cfe0d5','#4a6856':'#a9c4b2','#567966':'#8fb6a0','#789380':'#9fc0ab','#c1d9c5':'#b9d4c4','#bdcba9':'#9fb893','#dbffe9':'#c9f2d8','#d8e9dd':'#cfe6d7','#9fb4a6':'#8fb6a0','#dce4d9':'#c9dccd','#e3d7ed':'#cdb9dd','#fff0b8':'#f0dfa0','#f5f6e9':'#dce4cf','#f3f0dc':'#dcd6c0','#edca71':'#e8c76f','#d9bd7c':'#d4b977','#c8d7ba':'#a9c39a','#c7d3b2':'#a5b893','#c5cabb':'#a9b0a0','#879b8f':'#7f988a','#8d9e90':'#7f9589','#645b36':'#6e643c','#4c683c':'#577a45','#5f8f6d':'#6fa37d','#8eb7c5':'#7fabbc','#2d6a9f':'#4a86b8','#267a53':'#2f9163','#879389':'#7f9589','#ddcba4':'#cbb58a','#b7a078':'#a08a62','#d38439':'#d18a44','#866142':'#8a6849','#b3a054':'#b09d50','#2d8c5f':'#35a872','#1b8b61':'#2aa573'};
function themeApply(s){return theme==='dark'?String(s).replace(/#[0-9a-f]{6}/gi,m=>DARK_PALETTE[m.toLowerCase()]||m):s;}
const cameraActive=()=>lesson.id===CAMERA_ID&&project.board==='xiao_s3';
// Old lesson 25 links still enter the merged camera lesson. Respect existing edits.
if (requestedLesson==='glasses-video' && cameraActive() && !stored.drafts[CAMERA_ID]) {
  project=switchCameraMedia(project,'usb');
}
const startLocal=new URLSearchParams(location.search).get('mode')==='local';
const localCamera=localCameraPanel();
let benchView=cameraActive()?(startLocal?'local':'camera'):project.vision?'vision':project.rover?'rover':project.mechanism||lesson.scene?'practice':'circuit',roverEditMode='observe';
let roverPane='drive',wiringGroup='left',wiringSelectedRow=null,wiringCacheKey='',wiringModel=null;
let runtimeMode='program',manualAction='forward',generatedCodeBackup=null,boardPanelKey='';
let wireRoutingCache=new Map(),wireRoutingKey='',wireDrag=null,activeWireBend=null;
let practicePane='observe',practiceInputKey='',practiceWiringKey='',practiceWiringRows=[],sceneInputBefore=null,mechanismAction='open';
const circuit = new Circuit(project);
const glassesState = new Capture(circuit);
let cameraNotice='',cameraDownAt=0;
const drawPower=powerPanel(changeCameraPower);
const drawCamera=cameraPanel({redraw:renderCamera,changeMedia:changeCameraMedia,locate:locateCamera,endpointName});
const roverWorld = new RoverWorld(project.rover);
const mechanismWorld = new MechanismWorld(project.mechanism);
activateBoardPins(project.board);syncPinIndex();
function resetGlasses(){
  if(glassesState.recording){cameraNotice='录像中断，未保存成片。';addLog(cameraNotice,'error');}
  if(glassesState.recording)scheduleSave();
  glassesState.abort();
  if(project.board==='xiao_s3'&&project.components.some(c=>['cam_module','usb_drive','sd_card'].includes(c.type)))circuit.reset();
}
function buildCallbacks(){
  return {
    ...navigationCallbacks(roverWorld,circuit,()=>{dirty=true;}),
    configurePin:(pin,mode,pull)=>{circuit.configurePin(pin,mode,pull);dirty=true;},
    setPin:(pin,value)=>{circuit.setPin(pin,value);dirty=true;},
    readPin:pin=>{if(circuit.evaluate().fault)throw new Error('接线存在电气冲突，不能读取有效输入。请修正接线后重新运行。');return circuit.readPin(pin);},
    readPinVoltage:pin=>circuit.readPinVoltage(pin),
    getI2CAddresses:()=>circuit.getI2CAddresses(),
    readI2C:(addr,reg,length)=>circuit.readI2C(addr,reg,length),
    readDistance:(trigger,echo)=>{syncRoverSensor();return circuit.readDistance(trigger,echo);},
    getArena:()=>roverWorld.getArena(),
    cameraFrame:()=>{const frame=renderCameraFrame(roverWorld);if(!frame)throw new Error('当前实验没有小车场景，无法读取车载摄像头。');return frame;},
    cameraQRText:()=>qrTextInView(roverWorld),
    showPath:path=>{roverWorld.setPath(path);dirty=true;},
    arenaStatus:text=>{roverWorld.setStatus(text);dirty=true;},
    glassesPhoto:()=>{const photo=glassesState.photo();dirty=true;scheduleSave();return photo;},
    glassesRecordStart:()=>glassesState.start(),
    glassesRecordStop:()=>{const result=glassesState.stop();addLog('模拟文件 '+result.name,'system');dirty=true;scheduleSave();return result;},
    glassesState:()=>glassesState.state(),
    log:message=>addLog(String(message),runner&&runner.lastError?'error':'normal'),
    onLine:line=>{if(runtimeMode==='program')activeLine=line;},
    onStop:reason=>{if(roverWorld.enabled){circuit.reset();roverWorld.leftSpeed=0;roverWorld.rightSpeed=0;if(runtimeMode==='manual'&&reason==='completed')roverWorld.setStatus('试车完成，电机已自动停止。可以继续选择方向，或修改参数再试。');}if(mechanismWorld.enabled&&reason==='error')circuit.reset();resetGlasses();dirty=true;programState=reason==='error'?'error':reason==='completed'?'completed':'idle';if(reason==='error'&&runtimeMode==='program'){activeLine=runner.lastError?.line||activeLine;if(roverWorld.sensors)roverWorld.setStatus(roverWorld.navigationStop||runner.lastError?.message||'导航异常，已停用驱动');}}
  };
}
const pythonRunner = new PythonRunner(buildCallbacks());
const cRunner = new CRunner(buildCallbacks(), {cpp:false});
const cppRunner = new CRunner(buildCallbacks(), {cpp:true});
applyBoardConstants(project.board);
if(!lessonLanguages().includes(language))language=languageFallback();
sanitizeLanguageCode();
let runner = language==='c'?cRunner:language==='cpp'?cppRunner:pythonRunner;

const visionLab = new VisionLab($('visionPanel'), {
  onConfigChange(config){project.vision=normalizeVisionConfig(config);scheduleSave();},
  onOpenCircuit(){setBenchView('circuit');selection=project.components.some(c=>c.type==='csi_camera'||c.type==='usb_camera')?{type:'component',id:project.components.find(c=>c.type==='csi_camera'||c.type==='usb_camera').id}:null;renderInspector();scrollWorkspaceTo($('canvasWrap'));},
});

function validateDocument(doc) {
  if(!doc||typeof doc!=='object'||!doc.project||typeof doc.code!=='string')throw new Error('请选择 Pi Lab 导出的项目 JSON。');
  if(doc.version!==undefined&&doc.version!==1)throw new Error('这个项目版本暂不支持，原项目已保留。');
  if(doc.code.length>100000)throw new Error('代码超过 100 KB，本实验台适合小型教学程序。');
  const p=doc.project,board=normalizeBoardId(doc.project.board);
  if(!Array.isArray(p.components)||!Array.isArray(p.wires)||p.components.length>60||p.wires.length>180)throw new Error('项目格式错误或超过 60 个元件 / 180 根导线。');
  const ids=new Set(),endpoints=new Set((BOARD_PIN_SETS[board]||BOARD_PIN_SETS.pi4b).map(p=>`pi:${p.physical}`));
  const components=p.components.map(c=>{
    if(!c||typeof c.id!=='string'||!/^[-a-zA-Z0-9_]{1,60}$/.test(c.id)||c.id==='pi'||ids.has(c.id)||!Object.hasOwn(COMPONENTS,c.type))throw new Error('项目包含无效或重复的元件。');
    ids.add(c.id);const meta=COMPONENTS[c.type];meta.terminals.forEach(t=>endpoints.add(`${c.id}:${t.id}`));
    const props={...meta.defaults};
    for(const key of ['triggered','activeLow'])if(Object.hasOwn(props,key)&&Object.hasOwn(c.props||{},key)&&typeof c.props[key]!=='boolean')throw new Error('感应器的触发与有效电平必须使用布尔值。');
    for(const [k,v] of Object.entries(c.props||{}))if(Object.hasOwn(props,k)&&['string','number','boolean'].includes(typeof v))props[k]=typeof v==='string'?v.slice(0,300):v;
    if(props.color&&!/^#[a-fA-F0-9]{6}$/.test(props.color))props.color=meta.color;
    if(props.ohms!==undefined)props.ohms=Math.max(1,Math.min(1000000,Number(props.ohms)||330));
    if(props.vf!==undefined)props.vf=Math.max(1,Math.min(3.2,Number(props.vf)||1.9));
    if(props.pressed!==undefined)props.pressed=false;
    for(const key of ['position','light'])if(props[key]!==undefined)props[key]=Math.max(0,Math.min(1,Number(props[key])||0));
    if(props.distanceCm!==undefined)props.distanceCm=Number.isFinite(Number(props.distanceCm))?Math.max(0,Math.min(200,Number(props.distanceCm))):100;
    if(props.closed!==undefined)props.closed=!!props.closed;
    for(const key of ['triggered','activeLow'])if(props[key]!==undefined&&typeof props[key]!=='boolean')throw new Error('感应器的触发与有效电平必须使用布尔值。');
    if(meta.interfaceKind&&c.props?.port!==undefined&&typeof c.props.port!=='string')throw new Error('摄像头接口需要有效的文字标识。');
    const label=typeof c.label==='string'?c.label.trim().slice(0,48):'';
    const catalogId=catalogById.get(c.catalogId)?.type===c.type?c.catalogId:undefined;
    return {id:c.id,type:c.type,...(catalogId?{catalogId}:{}),...(label?{label}:{}),x:Math.max(15,Math.min(1050-meta.width,Number(c.x)||650)),y:Math.max(60,Math.min(590-meta.height,Number(c.y)||240)),props};
  });
  const wires=p.wires.map((w,i)=>{
    if(!w||!endpoints.has(w.from)||!endpoints.has(w.to)||w.from===w.to)throw new Error('项目导线连接了不存在的端子。');
    const waypoints=normalizeWireWaypoints(w.waypoints,{strict:true});
    return {id:`wire_${i}`,from:w.from,to:w.to,color:/^#[a-fA-F0-9]{6}$/.test(w.color)?w.color:'#4b8bb7',...(Number.isFinite(w.bend)&&w.bend?{bend:Math.max(-180,Math.min(180,w.bend))}:{}),...(waypoints.length?{waypoints}:{})};
  });
  const rover=validateRoverConfig(p.rover);
  const mechanism=validateMechanismConfig(p.mechanism);
  const vision=p.vision===undefined?undefined:normalizeVisionConfig(p.vision);
  if(rover&&mechanism)throw new Error('一个项目只能绑定一种运动场景，请分别保存小车与机械机构。');
  const language=['python','c','cpp'].includes(doc.language)?doc.language:'python';
  return {version:1,lessonId:examples.has(doc.lessonId)?doc.lessonId:'blank',title:String(doc.title||'我的实验').slice(0,80),code:doc.code,cCode:typeof doc.cCode==='string'?doc.cCode.slice(0,100000):'',cppCode:typeof doc.cppCode==='string'?doc.cppCode.slice(0,100000):'',language,project:{board,components,wires,...(vision?{vision}:{}),...(p.cameraPower?{cameraPower:powerSettings(p.cameraPower)}:{}),...(p.cameraLog?{cameraLog:cameraJournal(p.cameraLog)}:{}),...(rover?{rover}:{}),...(mechanism?{mechanism}:{})}};
}
let retainedUi=JSON.stringify(stored.ui),retainedExperiments=JSON.stringify(stored.experiments);
function snapshot(){codeByLang[language]=$('codeEditor').value;return {version:1,lessonId:lesson.id,title:lesson.title,code:codeByLang.python,cCode:codeByLang.c,cppCode:codeByLang.cpp,language,...(activeCustomId?{customDesign:true}:{}),project:clone(project)};}
function saveNow(){
  clearTimeout(saveTimer);stored.preferredBoard=project.board;
  let failed=false;lastSnapshotRetained=true;
  if(activeCustomId){
    stored.current='custom:'+activeCustomId;
    try{customRegistry=saveCustomProject(customRegistry,activeCustomId,snapshot(),validateDocument);}
    catch(error){customSaveError=error.message;failed=true;lastSnapshotRetained=false;}
  }else{
    stored.current=lesson.id;
    try{
      const document=snapshot();validateDocument(document);const serialized=JSON.stringify(document);
      if(serialized!==retainedCourseSnapshot){stored.drafts[lesson.id]=document;pendingCourseDrafts[lesson.id]=document;retainedCourseSnapshot=serialized;}
    }
    catch(error){customSaveError=error.message;failed=true;lastSnapshotRetained=false;}
  }
  if(!failed&&!customLoadError){
    try{customRegistry=saveCustomProjects(localStorage,customRegistry);customSaveError='';}
    catch(error){customSaveError=error.message;failed=!!activeCustomId;}
  }else if(customLoadError&&activeCustomId)failed=true;
  if(learningLoadError)failed=true;
  else{
    try{
      const latest=normalizeLearningState(JSON.parse(localStorage.getItem(STORAGE)||'null'));
      migrateCameraDrafts(latest);
      const merged=mergeLearningState(latest,{current:stored.current,preferredBoard:project.board,drafts:pendingCourseDrafts,completions:pendingCompletions});
      if(isPiBoard(project.board))merged.lastPiBoard=project.board;
      if(retainedUi!==JSON.stringify(stored.ui))merged.ui={...merged.ui,...stored.ui};
      if(retainedExperiments!==JSON.stringify(stored.experiments))merged.experiments=stored.experiments;
      if(!Array.isArray(merged.experiments))merged.experiments=[];
      if(!merged.ui||typeof merged.ui!=='object')merged.ui={};
      localStorage.setItem(STORAGE,JSON.stringify(merged));
      retainedExperiments=JSON.stringify(merged.experiments);retainedUi=JSON.stringify(merged.ui);
      stored=merged;pendingCourseDrafts={};pendingCompletions={};persistenceAvailable=true;learningSaveError='';
    }catch(error){persistenceAvailable=false;learningSaveError=error.message||'浏览器存储不可用。';failed=true;}
  }
  $('saveStatus').textContent=failed?'未保存，请导出备份':'已保存到此浏览器';
  $('saveStatus').title=customLoadError||customSaveError||learningLoadError||learningSaveError;
  renderCustomStorageMessage();
  return !failed;
}
function retainCurrentForTransition(){saveNow();if(lastSnapshotRetained)return true;toast('当前编辑无法暂存：'+customSaveError+' 请先导出备份或修正内容。');return false;}
function scheduleSave(){clearTimeout(saveTimer);$('saveStatus').textContent='正在保存…';saveTimer=setTimeout(saveNow,400);}
function history(){undoStack.push(clone(project));if(undoStack.length>40)undoStack.shift();redoStack=[];}
function setProject(p){const board=normalizeBoardId(p.board),boardChanged=board!==project.board,changed=JSON.stringify([project.rover,project.mechanism])!==JSON.stringify([p.rover,p.mechanism]);if(changed||boardChanged||glassesState.recording)resetRuntime();const prevBoard=project.board;project={...p,board};if(boardChanged){activateBoardPins(board);syncPinIndex();applyBoardConstants(board);refreshTemplateOnBoardChange(prevBoard);if(!lessonLanguages().includes(language)){language=languageFallback();runner=language==='c'?cRunner:language==='cpp'?cppRunner:pythonRunner;syncLanguageUI();refreshTemplateOnBoardChange(prevBoard);}}circuit.setProject(project);if(changed)configureRover();if(boardChanged){pendingEndpoint=null;wirePointer=null;wiringCacheKey='';practiceWiringKey='';boardPanelKey='';$('wireHint').textContent='点击引脚开始接线 · Esc 取消';}dirty=true;scheduleSave();}
function mutate(fn){history();fn();circuit.setProject(project);
  if(glassesState.recording){try{glassesState.tick(0);}catch(error){handleRuntimeError(error);}}
  dirty=true;renderCircuit();renderInspector();scheduleSave();updateHistoryButtons();}
function restoreHistory(direction){finishWireDrag(true);const from=direction==='undo'?undoStack:redoStack,to=direction==='undo'?redoStack:undoStack;if(!from.length)return;to.push(clone(project));setProject(from.pop());selection=null;activeWireBend=null;pendingEndpoint=null;renderAll();}
function updateHistoryButtons(){$('undoBtn').disabled=!undoStack.length;$('redoBtn').disabled=!redoStack.length;}
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').hidden=true,3500);}
function addLog(message,type='normal'){logs.push({time:Number(runner?.time||0),message:String(message).slice(0,3000),type});if(logs.length>220)logs.shift();logsDirty=true;dirty=true;}
function resetRuntime(announce=false){pressedPointers.clear();keyboardPressed=null;for(const t of pressTimers.values())clearTimeout(t);pressTimers.clear();[pythonRunner,cRunner,cppRunner].forEach(r=>{r.stop();r.paused=false;r.time=0;r.lastError=null;r.error=null;});circuit.reset();runtimeMode='program';activeLine=0;faultPaused=false;programState='idle';startedSource='';dirty=true;project.components.forEach(c=>{if(c.type==='button')c.props.pressed=false;});if(announce){addLog('已停止，GPIO 已复位。','system');if(roverWorld.enabled)roverWorld.setStatus('已停止。试车从当前位置继续；运行程序从起点开始。');}}
function lessonLanguages(){const lessonLangs=Array.isArray(lesson.languages)?lesson.languages:['python'];const boardLangs=boardLanguages(project.board);const shared=lessonLangs.filter(l=>boardLangs.includes(l));return shared.length?shared:boardLangs;}
function languageFallback(){return boardLanguages(project.board)[0]||'python';}
function languageCode(lang){
  if(lang==='c')return codeByLang.c||lesson.cCode||C_TEMPLATE;
  if(lang==='cpp')return codeByLang.cpp||lesson.cppCode||CPP_TEMPLATE;
  return codeByLang.python||lesson.code||'';
}
function renderLanguageSelect(){
  const sel=$('languageSelect');if(!sel)return;
  const supported=lessonLanguages();
  sel.innerHTML=Object.entries(LANGUAGE_INFO).map(([id,info])=>`<option value="${id}" ${!supported.includes(id)?'disabled':''}>${info.label}${supported.includes(id)?'':'（本课暂不支持）'}</option>`).join('');
  sel.value=language;
}
function syncLanguageUI(){
  const info=LANGUAGE_INFO[language]||LANGUAGE_INFO.python;
  $('fileTabDot').textContent=info.badge;
  $('fileTabName').textContent=info.file;
  $('codeInfoLabel').textContent=info.info;
  $('downloadCodeBtn').textContent='下载 .'+info.ext;
  renderLanguageSelect();
}
function setLanguage(lang){
  if(!LANGUAGE_INFO[lang])lang='python';
  if(!lessonLanguages().includes(lang))lang=languageFallback();
  if(lang===language){syncLanguageUI();return;}
  codeByLang[language]=$('codeEditor').value;
  language=lang;
  runner=lang==='python'?pythonRunner:lang==='c'?cRunner:cppRunner;
  resetRuntime();
  syncLanguageUI();
  setEditor(languageCode(lang));
  saveNow();
}
function run(){
  if(runtimeMode==='program'&&runner.running&&$('codeEditor').value===startedSource){if(runner.paused&&result?.fault){toast('请先修正接线检查中的电气冲突。');return;}runner.paused=!runner.paused;addLog(runner.paused?'仿真已暂停。':'继续运行。','system');dirty=true;updateRunControls();return;}
  resetRuntime();cameraNotice='';roverWorld.configure(project.rover);syncRoverSensor();syncNavigationForms();roverEditMode='observe';source=$('codeEditor').value;saveNow();logs=[];renderLogs();
  try{const bindingError=roverBindingError()||mechanismBindingError();if(bindingError)throw new Error(bindingError);runner.start(source);startedSource=source;programState='running';runner.paused=false;faultPaused=false;addLog(`运行 ${LANGUAGE_INFO[language].file} · ${LANGUAGE_INFO[language].info}`,'system');runner.tick(0);dirty=true;renderCircuit();updateRunControls();}
  catch(error){handleRuntimeError(error);}
}
function handleRuntimeError(error){runner.stop();if(mechanismWorld.enabled)circuit.reset();programState='error';faultPaused=true;activeLine=runtimeMode!=='program'?0:error.line||error.lineNumber||activeLine;addLog(`${runtimeMode==='manual'?'试车程序 · ':runtimeMode==='mechanism'?'机械试动 · ':''}${error.line||error.lineNumber?`第 ${error.line||error.lineNumber} 行：`:''}${error.message||error}`,'error');$('runStatus').textContent='程序错误';$('runStatus').className='run-status error';dirty=true;updateRunControls();renderCode();}

function renderCustomStorageMessage(){
  const error=customLoadError||customSaveError||learningLoadError||learningSaveError;
  const message=error?error+' 当前编辑仍在内存中，请导出 JSON 备份。':customNotice;
  for(const id of ['customStorageMessage','designStorageMessage']){const node=$(id);if(node){node.textContent=message;node.hidden=!message;}}
}
function renderCustomDesignBar(){
  $('customDesignBar').hidden=!activeCustomId;
  $('completeBtn').hidden=!!activeCustomId;
  $('lessonGuideBtn').textContent=activeCustomId?'设计指南':'实验指南';
  $('resetBtn').textContent=activeCustomId?'新建设计':'重置本课';
  if(activeCustomId&&document.activeElement!==$('customNameInput'))$('customNameInput').value=lesson.title;
  $('customBoardSummary').textContent=getBoardProfile(project.board).shortName+' · 每个设计独立保存';
  renderCustomStorageMessage();
}
function renderDesignList(){
  const entries=listCustomProjects(customRegistry);
  $('customDesignCount').textContent=entries.length+' 个设计';
  $('customDesignList').innerHTML=entries.length?entries.map(entry=>`<button class="saved-design ${entry.id===activeCustomId?'is-current':''}" data-custom-open="${escapeHTML(entry.id)}"><span><strong>${escapeHTML(entry.document.title)}</strong><small>${escapeHTML(getBoardProfile(entry.document.project.board).shortName)} · ${entry.document.project.components.length} 个元件 · ${entry.document.project.wires.length} 根导线</small></span><span class="saved-design-action">${entry.id===activeCustomId?'当前':'打开'}</span></button>`).join(''):'<p class="design-empty">从一个空白设计或模板开始，设计会保存在此浏览器。</p>';
  renderCustomStorageMessage();
}
function showDesignDialog(){
  commitPracticeInput();releasePointer();finishCatalogDrag();if(!retainCurrentForTransition())return;
  if(runner.running){runner.paused=true;dirty=true;}
  $('designNameInput').value='我的设计 '+(customRegistry.projects.length+1);
  $('designBoardSelect').value=isPiBoard(project.board)?project.board:'pi4b';
  $('designTemplateSelect').value='blank';updateTemplateDescription();
  $('designFormError').hidden=true;renderDesignList();
  $('customDesignDialog').showModal();$('designNameInput').focus();$('designNameInput').select();
}
function updateTemplateDescription(){
  $('designTemplateDescription').textContent=DESIGN_TEMPLATES.find(item=>item.id===$('designTemplateSelect').value)?.description||'';
}
function installDesignDocument(document,customId=null){
  releasePointer();drag=null;finishCatalogDrag();resetRuntime();generatedCodeBackup=null;roverPane='drive';
  activeCustomId=customId;lesson=customId?{...blank,title:document.title}:examples.get(document.lessonId)||blank;
  visionRevision++;project=clone(document.project);
  activateBoardPins(project.board);syncPinIndex();applyBoardConstants(project.board);
  codeByLang.python=document.code;codeByLang.c=document.cCode||lesson.cCode||C_TEMPLATE;codeByLang.cpp=document.cppCode||lesson.cppCode||CPP_TEMPLATE;
  language=lessonLanguages().includes(document.language)?document.language:languageFallback();
  runner=language==='python'?pythonRunner:language==='c'?cRunner:cppRunner;
  syncLanguageUI();sanitizeLanguageCode();setEditor(languageCode(language));circuit.setProject(project);configureRover();
  retainedCourseSnapshot=customId?null:JSON.stringify(snapshot());
  selection=null;pendingEndpoint=null;wirePointer=null;undoStack=[];redoStack=[];logs=[];lastDiagnosticKey='';boardPanelKey='';
  tool='select';$('selectTool').classList.add('active');$('wireTool').classList.remove('active');$('wireHint').textContent='点击引脚开始接线 · Esc 取消';
  renderAll();saveNow();scrollWorkspaceTo();
}
function openCustomDesign(id,{saveCurrent=true}={}){
  if(saveCurrent&&!retainCurrentForTransition())return;
  const entry=customRegistry.projects.find(item=>item.id===id);
  if(!entry)throw new Error('未找到这个设计。');
  customRegistry=touchCustomProject(customRegistry,id);
  installDesignDocument(entry.document,id);
  if($('customDesignDialog').open)$('customDesignDialog').close();
  showParts();
}
function createAndOpenDesign(document){
  if(!retainCurrentForTransition())throw new Error('当前编辑无法暂存，请先导出备份或修正内容。');
  const created=createCustomProject(customRegistry,document,validateDocument);
  customRegistry=created.registry;openCustomDesign(created.entry.id,{saveCurrent:false});
}
function copyCurrentDesign(){
  try{
    if(!retainCurrentForTransition())return;
    if(activeCustomId){const copied=duplicateCustomProject(customRegistry,activeCustomId,validateDocument);customRegistry=copied.registry;openCustomDesign(copied.entry.id,{saveCurrent:false});}
    else createAndOpenDesign({...snapshot(),lessonId:'blank',title:(lesson.title+' · 我的设计').slice(0,80)});
    toast(customLoadError||customSaveError?'已建立副本，请导出备份。':'已复制为独立设计。');
  }catch(error){toast(error.message);}
}
function showDesignParts(category){
  catalogCategory=category;catalogQuery='';$('partCategory').value=category;$('partSearch').value='';
  showParts();$('partCatalogCards').scrollTop=0;sidebarPositions.parts.top=0;renderPartCatalog();$('partSearch').focus({preventScroll:true});
}
function loadLesson(id,{reset=false}={}){
  finishWireDrag(true);
  if(id==='blank'){showDesignDialog();return;}
  if(!retainCurrentForTransition())return;activeCustomId=null;visionRevision++;resetRuntime();generatedCodeBackup=null;roverPane='drive';lesson=examples.get(id)||blank;
  cameraNotice='';glassesState.flashUntil=0;
  const board=lessonBoard(lesson,project.board);
  let d=stored.drafts[id];
  if(d&&!reset){try{d=validateDocument(d);project=clone(d.project);project.board=board;codeByLang.python=d.code;codeByLang.c=d.cCode||lesson.cCode||C_TEMPLATE;codeByLang.cpp=d.cppCode||lesson.cppCode||CPP_TEMPLATE;language=lessonLanguages().includes(d.language)?d.language:(lessonLanguages().includes(language)?language:languageFallback());}catch{project=clone(lesson.project);project.board=board;codeByLang.python=lesson.code;codeByLang.c=lesson.cCode||C_TEMPLATE;codeByLang.cpp=lesson.cppCode||CPP_TEMPLATE;language=lessonLanguages().includes(language)?language:languageFallback();}}
  else{project=clone(lesson.project);project.board=board;codeByLang.python=lesson.code;codeByLang.c=lesson.cCode||C_TEMPLATE;codeByLang.cpp=lesson.cppCode||CPP_TEMPLATE;language=lessonLanguages().includes(language)?language:languageFallback();}
  runner=language==='python'?pythonRunner:language==='c'?cRunner:cppRunner;
  syncLanguageUI();
  activateBoardPins(board);syncPinIndex();applyBoardConstants(board);circuit.setProject(project);configureRover();selection=null;pendingEndpoint=null;wirePointer=null;undoStack=[];redoStack=[];logs=[];activeLine=0;faultPaused=false;tool="select";$("selectTool").classList.add("active");$("wireTool").classList.remove("active");$("wireHint").textContent="点击引脚开始接线 · Esc 取消";sanitizeLanguageCode();setEditor(languageCode(language));retainedCourseSnapshot=reset?null:JSON.stringify(snapshot());saveNow();renderAll();scrollWorkspaceTo();
}


function switchBoard(value){
  let id;try{id=normalizeBoardId(value);}catch(error){renderBoardSelect();toast(error.message);return;}
  if(id===project.board){renderBoardSelect();return;}
  if(selection?.type==='pin')selection=null;
  commitPracticeInput();releasePointer();drag=null;finishCatalogDrag();resetRuntime();history();
  const prevBoard=project.board;
  project.board=id;activateBoardPins(id);syncPinIndex();applyBoardConstants(id);
  refreshTemplateOnBoardChange(prevBoard);
  if(!lessonLanguages().includes(language)){language=languageFallback();runner=language==='c'?cRunner:language==='cpp'?cppRunner:pythonRunner;syncLanguageUI();refreshTemplateOnBoardChange(prevBoard);}
  pendingEndpoint=null;wirePointer=null;wiringCacheKey='';practiceWiringKey='';boardPanelKey='';
  $('wireHint').textContent='点击引脚开始接线 · Esc 取消';
  circuit.setProject(project);setEditor(languageCode(language));
  setBenchView(cameraActive()?'camera':benchView);
  renderBoardSelect();renderHeader();renderCustomDesignBar();renderCircuit();renderPinout();renderInspector();if(benchView==='board')renderBoardPanel();updateHistoryButtons();
  saveNow();
  toast(`已切换 ${getBoardProfile(id).shortName}，接线与代码保留，GPIO 已复位。`);
}
function renderBoardSelect(){
  const board=getBoardProfile(project.board);
  $('boardSelectLabel').textContent=board.shortName;
  $('boardSelectMenu').innerHTML=BOARD_PROFILES.map(b=>`<button type="button" class="board-select-option" role="option" data-board-option="${b.id}" aria-checked="${b.id===board.id?'true':'false'}" tabindex="${b.id===board.id?'0':'-1'}"><span>${escapeHTML(b.shortName)}</span><small>${escapeHTML(b.ramLabel)}</small></button>`).join('');
}
function closeBoardMenu(){if($('boardSelectMenu').hidden)return;$('boardSelectWrap').classList.remove('open');$('boardSelectBtn').setAttribute('aria-expanded','false');$('boardSelectMenu').hidden=true;}
function toggleBoardMenu(open){
  $('boardSelectWrap').classList.toggle('open',open);
  $('boardSelectBtn').setAttribute('aria-expanded',String(open));
  $('boardSelectMenu').hidden=!open;
  if(open)$('boardSelectMenu').querySelector('[aria-checked="true"]')?.focus();
}
function showBoardPart(id){
  const info=boardPartInfo(project.board,id);if(!info)return;
  openDialog(info.title,info.text.map(text=>`<p>${escapeHTML(text)}</p>`).join(''),'认识主板 · '+getBoardProfile(project.board).shortName);
}
function boardSourceLinks(ids){
  return ids.map(id=>BOARD_SOURCES.find(source=>source.id===id)).filter(Boolean).map(source=>`<a href="${escapeHTML(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(source.title)}</a>`).join(' · ');
}
function renderBoardPanel(){
  const key=JSON.stringify([project.board,lesson.id,lesson.title,source,project.wires,project.components.map(c=>[c.id,c.type])]);if(key===boardPanelKey)return;boardPanelKey=key;
  const board=getBoardProfile(project.board),rows=boardConnectionRows(project),guidance=hardwareGuidanceForBoard(source,project.board);
  const pi=isPiBoard(board.id);
  $('boardPanel').innerHTML=`
    <div class="board-panel-heading"><div><span class="rover-kicker">${pi?'SAME HEADER · DIFFERENT HARDWARE':'MORE BOARDS · MORE WAYS TO BUILD'}</span><h2>认识 ${escapeHTML(board.shortName)}</h2><p>先看当前接线，再准备实机操作。</p></div><button class="button small" data-download-hardware>下载实机操作说明</button></div>
    ${board.id==='xiao_s3'?`<section class="board-learning-section"><h3>第 24 课 · ${cameraMode(project)==='usb'?'USB Host':'TF 卡'} 接线参考</h3><a href="${wiringImage(cameraMode(project))}" target="_blank" rel="noopener"><img src="${wiringImage(cameraMode(project))}" style="width:100%;height:auto" alt="打开完整接线图"></a><p>点击放大 · 图示为参考设计。下表是当前模拟接线。</p>${Object.keys(stored.legacyGlasses||{}).filter(id=>/^glasses-(photo|video)(-\d+)?$/.test(id)).map(id=>`<button class="button small" data-legacy-sense="${id}">导出旧版草稿 ${id}.json</button>`).join('')}</section>`:''}
    <div class="board-spec-grid">
      <div><span>处理器 / 参考内存</span><strong>${escapeHTML(board.soc)} · ${escapeHTML(board.ramLabel)}</strong><small>${escapeHTML(board.cpu)}</small></div>
      <div><span>排针 GPIO 控制器</span><strong>${escapeHTML(board.ioController)}</strong><small>${escapeHTML(pi?'BCM 编号与 40 针位置沿用':board.pinModel||pinNumberLabel(board.id)+' 编号，'+PINS.length+' 针排针')}</small></div>
      <div><span>主板电源建议</span><strong>${escapeHTML(board.powerInput)}</strong><small>电机 / 舵机按负载独立供电与共地</small></div>
    </div>
    <div class="board-shared-note"><strong>${pi?'常用 GPIO 接线可以沿用':'先认识引脚，再接第一根导线'}</strong><p>${escapeHTML(board.headerNote)} 切换不会改写代码或重接导线；正在运行的输出会先复位。点击下表中的端子可进入接线编辑。</p></div>
    <section class="board-learning-section"><div class="board-section-heading"><h3>本课实际连接 · ${escapeHTML(lesson.title)}</h3><span>${rows.length} 根导线直接连接排针</span></div>
      <div class="board-table-wrap"><table class="board-connections-table"><thead>${pi?`<tr><th>BCM / 功能</th><th class="${board.id==='pi4b'?'current-board':''}">Pi 4B<br>物理针号</th><th class="${board.id==='pi5'?'current-board':''}">Pi 5<br>物理针号</th><th>gpiozero 代码参数</th><th>实际导线接到</th><th>操作</th></tr>`:`<tr><th>引脚 / 功能</th><th class="current-board">${escapeHTML(board.shortName)}<br>${board.id==='xiao_s3'?'焊盘 / 图号':'物理针号'}</th><th>实际导线接到</th><th>操作</th></tr>`}</thead><tbody>${rows.length?rows.map(row=>pi?`<tr><td><strong>${escapeHTML(row.label)}</strong><small>${escapeHTML(row.functions.join(' / ')||row.note)}</small></td><td class="${board.id==='pi4b'?'current-board':''}">${row.physical}</td><td class="${board.id==='pi5'?'current-board':''}">${row.physical}</td><td>${row.numbering.isGpio?`<code>${row.num}</code>`:'无 · 电源 / 地'}</td><td>${escapeHTML(row.target)}${row.targetNumbering?`<small>${escapeHTML(row.targetNumbering.isGpio?'目标代码参数：'+row.targetNumbering.bcm:'目标为电源 / 地，无代码 GPIO')}</small>`:''}</td><td><button class="endpoint-link" data-board-endpoint="${escapeHTML(row.endpoint)}">编辑端子</button></td></tr>`:`<tr><td><strong>${escapeHTML(row.label)}</strong><small>${escapeHTML(row.functions.join(' / ')||row.note)}</small></td><td class="current-board">${row.physical}</td><td>${escapeHTML(row.target)}</td><td><button class="endpoint-link" data-board-endpoint="${escapeHTML(row.endpoint)}">编辑端子</button></td></tr>`).join(''):`<tr><td colspan="${pi?6:4}">当前没有直接连接排针的导线。先在电路实验台连接元器件。</td></tr>`}</tbody></table></div>
      <p class="board-section-note">表格来自当前项目的导线，针位相同不代表这条连接一定正确；请结合下方“接线检查”。经过电阻、驱动器等器件的后续连接，在电路实验台和课程接线详图中查看。</p>
    </section>
    ${pi?`<section class="board-learning-section"><h3>两代主板：接线与操作差异</h3><div class="board-table-wrap"><table class="board-comparison-table"><thead><tr><th>项目</th><th class="${board.id==='pi4b'?'current-board':''}">Raspberry Pi 4B</th><th class="${board.id==='pi5'?'current-board':''}">Raspberry Pi 5</th><th>怎样操作</th></tr></thead><tbody>${BOARD_COMPARISON_ROWS.map(row=>`<tr><th scope="row">${escapeHTML(row.topic)}</th><td class="${board.id==='pi4b'?'current-board':''}">${escapeHTML(row.pi4b)}</td><td class="${board.id==='pi5'?'current-board':''}">${escapeHTML(row.pi5)}</td><td>${escapeHTML(row.action)}<details class="board-row-sources"><summary>依据</summary>${boardSourceLinks(row.sourceIds)}</details></td></tr>`).join('')}</tbody></table></div></section>`:''}
    <section class="board-learning-section"><h3>${pi?'当前 Python 的实机迁移提示':board.runtime.recommendedApi+' 的实机迁移提示'}</h3><div class="board-guidance-list">${guidance.map(note=>`<div class="board-guidance ${note.level}"><strong>${escapeHTML(note.title)}</strong><p>${escapeHTML(note.text)}</p>${note.sourceIds.length?`<small>${boardSourceLinks(note.sourceIds)}</small>`:''}</div>`).join('')}</div></section>
    <section class="board-learning-section"><h3>在真实 ${escapeHTML(board.shortName)} 上操作</h3><ul class="board-runtime-notes">${board.runtime.guidance.map(note=>`<li>${escapeHTML(note)}</li>`).join('')}</ul><p class="board-section-note">${escapeHTML(pi?'以下在 Raspberry Pi OS 终端执行。GPIO Zero 的启动命令只用于 gpiozero 程序；浏览器中的“运行”使用教学 Python 运行器。':board.runtime.recommendedApi+' 代码写在 '+board.runtime.apiFile+' 里，经 '+board.runtime.toolchain+' 编译 / 运行；浏览器中的“运行”使用教学解释器，不生成固件。')}</p><div class="board-command-list">${board.runtime.commands.map(item=>`<div class="board-command"><h4>${escapeHTML(item.label)}</h4><pre tabindex="0">${escapeHTML(item.command)}</pre><p>${escapeHTML(item.note)}</p></div>`).join('')}</div></section>
    <div class="board-scope"><strong>主板切换的模拟范围</strong><p>${escapeHTML(board.simulationNote)} ${pi?'两代使用同一套 3.3V 教学电路模型；主板专用端口用于认识位置，不模拟 USB、PCIe、摄像头、显示或硬件时序。':'本实验台共用同一套'+board.vref+'V 教学电路模型；板载模组与接口只用于认识位置，不模拟射频、USB 枚举或外设寄存器。'}</p></div>
  `;
}

function syncRoverSensor(){for(const c of project.components.filter(c=>c.type==='hc_sr04')){const manual=Number(c.props?.distanceCm??100);circuit.setDistance(c.id,roverWorld.enabled&&c.id===project.rover.sensorId?roverWorld.distanceCm:Number.isFinite(manual)?Math.max(0,Math.min(200,manual)):100);}}
function roverBindingError(){
  if(!roverWorld.enabled)return '';
  for(const [key,type,label] of [['leftMotorId','dc_motor','左电机'],['rightMotorId','dc_motor','右电机'],['sensorId','hc_sr04','距离传感器']]){const id=project.rover[key];if(!project.components.some(c=>c.id===id&&c.type===type))return `小车场景缺少${label} ${id}（${type}）。请撤销删除、恢复元件，或修正项目 JSON 中的 ${key}。`;}
  return '';
}
function configureRover(){roverWorld.configure(project.rover);mechanismWorld.configure(project.mechanism);roverEditMode='observe';practicePane='observe';wiringCacheKey='';practiceInputKey='';practiceWiringKey='';sceneInputBefore=null;syncRoverSensor();syncRoverForms();syncMechanismForms();setBenchView(cameraActive()?'camera':project.vision?'vision':roverWorld.enabled?'rover':hasPractice()?'practice':'circuit');}
function setBenchView(view){
  if(wireDrag&&view!==benchView)finishWireDrag(true);
  const camera=cameraActive();
  $('cameraTab').hidden=$('localTab').hidden=!camera;
  if(benchView==='local' && (view!=='local'||!camera))localCamera.leave();
  $('speedSelect').disabled=camera;
  $('speedSelect').value=camera?'1':String(speed);
  benchView=(view==='camera'||view==='local')&&!camera||view==='rover'&&!roverWorld.enabled||view==='practice'&&!hasPractice()?'circuit':view;
  $('roverTab').hidden=!roverWorld.enabled;
  $('practiceTab').hidden=!hasPractice();
  document.querySelector('.lab').classList.toggle('is-vision',benchView==='vision');
  for(const [name,panel] of [['local','localPanel'],['camera','cameraPanel'],['circuit','canvasWrap'],['pinout','pinoutPanel'],['board','boardPanel'],['rover','roverPanel'],['practice','practicePanel'],['vision','visionPanel']]){$(panel).hidden=benchView!==name;$(`${name}Tab`).classList.toggle('active',benchView===name);}
  visionLab.setContext({key:`${activeCustomId||lesson.id}:${project.board}:${visionRevision}`,config:project.vision,board:project.board,connections:cameraConnections(project)});
  visionLab.setActive(benchView==='vision');
  $('pinTooltip').hidden=true;renderWireFocus();
  if(benchView==='camera')renderCamera();
  if(benchView==='pinout')renderPinout();if(benchView==='rover')renderRover();if(benchView==='practice')renderPractice();if(benchView==='board')renderBoardPanel();
}
function renderCamera(state){
  if(benchView!=='camera'||!cameraActive())return;
  const error=programState==='error'?(runner.lastError?.message||logs.at(-1)?.message||'程序错误'):cameraNotice;
  state??=circuit.evaluate();
  drawPower(state,glassesState,runner);
  drawCamera({project,result:state,capture:glassesState,runner,error,
    heldSeconds:Math.max(0,runner.time-cameraDownAt)});
}
function stepCameraPower(dt){
  const saved=glassesState.tick(dt);
  if(!saved)return false;
  // The reserve is a clean close. End the Python recording loop as well,
  // so a subsequent shutter press always starts from the idle state.
  resetRuntime();
  addLog('剩余电量 20%，已自动停录并保存 '+saved.name,'system');
  scheduleSave();
  return true;
}
function changeCameraPower(patch,preset=false){
  if(!cameraActive())return;
  if(preset || programState==='error' || (runner.paused && result?.fault))resetRuntime();
  cameraNotice='';
  const pack=project.components.find(c=>c.type==='lipo_battery');
  if(pack && patch.soc!==undefined)pack.props.level=Number(patch.soc);
  project.cameraPower=powerSettings({...project.cameraPower,...patch});
  try{
    if(glassesState.recording)stepCameraPower(0);
    if(circuit.evaluate().fault && runner.running)resetRuntime();
  }catch(error){handleRuntimeError(error);}
  dirty=true;
  scheduleSave();
  renderCamera();
}
function changeCameraMedia(mode){
  if(!cameraActive()||glassesState.recording||project.components.some(c=>c.type==='button'&&c.props.pressed))return;
  if(mode===cameraMode(project)&&project.components.some(c=>c.id===(mode==='usb'?'usb1':'sd1')))return;
  try {
    const next=switchCameraMedia(project,mode);
    history();resetRuntime();selection=null;pendingEndpoint=null;wirePointer=null;
    cameraNotice='';setProject(next);renderAll();saveNow();
    toast('已切换到'+(mode==='usb'?'外接 U 盘':'内置 TF 卡')+'，可撤销。点击快门重新运行。');
  }catch(error){toast(error.message);}
}
function locateCamera(id,type='component'){
  if(id==='pi'){setBenchView('board');return;}
  if(type==='component'&&!project.components.some(c=>c.id===id)){
    toast(['usb1','boost1'].includes(id)?'请先切换至 U 盘预设。':id==='sd1'?'请先切换至 TF 卡预设。':'当前电路中找不到该元件。');
    return;
  }
  selection=id?{type,id}:null;pendingEndpoint=null;wirePointer=null;
  setBenchView('circuit');renderCircuit();renderInspector();showConsole('connections');
  scrollWorkspaceTo($('circuitSvg'),{block:'center'});
}
function startShutter(id){
  if(id!=='button1'||!cameraActive())return true;
  if(!runner.running||runner.paused){
    if(glassesState.recording&&startedSource!==$('codeEditor').value){toast('程序已修改，请先恢复运行中的代码。');return false;}
    run();
    if(!runner.running||runner.paused)return false;
  }
  cameraNotice='';
  return true;
}
function advanceSimulation(dt){
  const bindingError=roverBindingError()||mechanismBindingError();if(bindingError)throw new Error(bindingError);
  if(roverWorld.enabled){const state=circuit.evaluate(),c=project.rover;roverWorld.step(dt,state.fault?0:state.components[c.leftMotorId]?.speed||0,state.fault?0:state.components[c.rightMotorId]?.speed||0);syncRoverSensor();if(roverWorld.navigationStop){circuit.reset();throw new Error(roverWorld.navigationStop);}}
  if(stepCameraPower(dt))return;
  runner.tick(dt);
  if(mechanismWorld.enabled)mechanismWorld.step(dt,circuit.evaluate());
}
function hasPractice(){return !!project.mechanism||!!lesson.scene;}
function mechanismBindingError(){
  if(!mechanismWorld.enabled)return lesson.scene?.kind==='mechanism'?'本课缺少机械场景配置，请重置本课或重新导入完整项目。':'';
  for(const [key,label] of [['servoId','主轴舵机'],...(project.mechanism.kind==='gimbal'?[['secondServoId','俯仰舵机']]:[])]){
    const id=project.mechanism[key];if(!project.components.some(c=>c.id===id&&c.type==='servo'))return `机械场景缺少${label} ${id}。请撤销删除、恢复该元件，或修正项目 JSON 的 ${key}。`;
  }
  return '';
}
function renderPractice(){
  $('practiceTab').hidden=!hasPractice();if(!hasPractice())return;
  const scene=lesson.scene||{kind:'mechanism',inputs:[]},mechanical=mechanismWorld.enabled,state=mechanismWorld.snapshot();
  $('practiceTitle').textContent=mechanical?({gripper:'舵机驱动机械夹爪',gate:'距离感应道闸',gimbal:'双轴云台控制'}[state.kind]):({night:'光控夜灯',alarm:'门磁报警',rgb:'RGB 混色灯'}[scene.kind]||'应用场景');
  $('practiceWiringTab').hidden=!mechanical;if(!mechanical)practicePane='observe';
  document.querySelectorAll('[data-practice-pane]').forEach(b=>{const active=b.dataset.practicePane===practicePane;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));});
  $('practiceObservePane').hidden=practicePane!=='observe';$('practiceWiringPane').hidden=practicePane!=='wiring';$('mechanismControls').hidden=!mechanical;
  $('practiceSvg').innerHTML=practiceSceneSVG(scene,project,result,state);
  const missing=(scene.inputs||[]).filter(i=>!project.components.some(c=>c.id===i.id));
  if(scene.outputId&&!project.components.some(c=>c.id===scene.outputId))missing.push({id:scene.outputId});
  if(scene.buzzerId&&!project.components.some(c=>c.id===scene.buzzerId))missing.push({id:scene.buzzerId});
  const out=result?.components?.[scene.outputId]||{},telemetry=[];
  let status='',scope='';
  if(mechanical){
    telemetry.push(['主轴角度',`${state.angle.toFixed(1)}°${state.driven?'':' · 未驱动'}`]);
    if(state.kind==='gimbal')telemetry.push(['俯仰角度',`${state.secondAngle.toFixed(1)}°${state.secondDriven?'':' · 未驱动'}`],['驱动状态',state.driven&&state.secondDriven?'双轴有效':'核对两路接线']);
    else if(state.kind==='gripper')telemetry.push(['夹爪开口',`${state.gap.toFixed(1)} / ${state.maxGap}`],['参照物块',!state.objectPresent?'未放置':!state.driven?'等待驱动':state.contact?'几何接触':'尚未接触']);
    else{const sensor=project.components.find(c=>c.type==='hc_sr04'),signal=result?.components?.[sensor?.id];telemetry.push(['抬起比例',`${Math.round(state.opening*100)}%`],['测距输入',signal?.connected?`${Number(signal.distanceCm).toFixed(0)} cm`:'运行后测距']);}
    status=mechanismBindingError()||state.status;
    if(runtimeMode==='mechanism'&&programState==='completed'&&state.driven&&(state.kind!=='gimbal'||state.secondDriven))status='试动完成，保持最后目标角度。'+(state.kind==='gripper'&&state.contact?'当前仅表示与物块几何接触。':'可继续调整参数或停止输出。');
    scope=state.kind==='gripper'?'舵机角度控制夹爪几何开合。物块不阻挡运动，不计算夹紧力、摩擦或负载；断电保留图上姿态不代表实物能保持负载。':state.kind==='gimbal'?'两个舵机分别控制水平与俯仰；摄像头外形仅示意，不模拟画面、视觉识别或负载。':'前方距离是可调整的教学输入，程序经 HC-SR04 接线读取后控制舵机；不模拟真实车辆或超声波传播。';
  }else if(scene.kind==='night'){
    const sensor=project.components.find(c=>c.id===scene.inputId),light=Number(sensor?.props.light??0);
    telemetry.push(['教学光照',`${Math.round(light*100)}%`],['灯的电路状态',out.on?'亮灯':'熄灭'],['输入类型','数字阈值判断']);
    status=runner.running?runner.paused?'已暂停；光照可变化，程序继续后才重新判断。':out.on?'分压输入达到程序的亮灯条件，LED 已点亮。':'程序正在检测光照，当前 LED 熄灭。':'点击右侧“运行”，再拖动环境光照滑块。';
    scope='光敏电阻与 10kΩ 电阻形成分压，GPIO 按数字阈值判断。滑块是教学光照比例，不是实际 lux，也不是 Pi 的 ADC 读数。';
  }else if(scene.kind==='alarm'){
    const door=project.components.find(c=>c.id===scene.inputId),buzz=result?.components?.[scene.buzzerId];
    telemetry.push(['门磁状态',door?.props.closed?'门关 · 接通':'门开 · 断开'],['报警 LED',out.on?'亮灯':'熄灭'],['蜂鸣器',buzz?.on?'报警状态':'静音状态']);
    status=runner.running?runner.paused?'已暂停；门磁输入可变化，程序继续后再响应。':out.on||buzz?.on?'报警负载正在响应，可对照门磁输入和程序判断原因。':'当前报警负载未响应；可改变门磁输入，并核对接线与程序。':'点击“运行”，再切换“门已关闭”观察报警。';
    scope='门磁采用保持型开关教学模型；程序读取带上拉的数字输入。蜂鸣器只显示状态，不播放音频。';
  }else if(scene.kind==='rgb'){
    for(const [channel,label] of [['R','红色'],['G','绿色'],['B','蓝色']])telemetry.push([`${label}通道`,`${Math.round((out.channels?.[channel]?.brightness||0)*100)}%`]);
    status=runner.running?runner.paused?'已暂停，保持当前混色输出。':'三个 GPIO 分别驱动 R、G、B 通道，灯色随程序变化。':'点击“运行”看混色演示；修改 main.py 中三个通道的 value，再运行比较效果。';
    scope='共阴极 RGB LED 的三条阳极各串联一只限流电阻，K 接 GND。这里显示电路模型的相对亮度，不是 WS2812 数据协议或色度测量。';
  }
  if(missing.length)status=`场景缺少元件 ${missing.map(i=>i.id).join('、')}，请撤销删除或恢复本课。`;
  if(result?.fault)status='接线存在电气冲突，请查看下方“接线检查”。';
  if(programState==='error')status='程序已停止，请查看运行输出中的错误。';
  $('practiceTelemetry').innerHTML=telemetry.map(([name,value])=>`<div><span>${escapeHTML(name)}</span><strong>${escapeHTML(value)}</strong></div>`).join('');
  $('practiceStatus').textContent=status;$('practiceScope').textContent=scope;
  renderPracticeInputs(scene);
  document.querySelectorAll('[data-mechanism-command]').forEach(b=>b.classList.toggle('running',runtimeMode==='mechanism'&&runner.running&&b.dataset.mechanismCommand===mechanismAction));
  if(mechanical&&practicePane==='wiring')renderPracticeWiring();
}
function renderPracticeInputs(scene){
  const inputs=scene.inputs||[];$('practiceInputs').hidden=!inputs.length;if(!inputs.length)return;
  const key=JSON.stringify([lesson.id,inputs,project.components.map(c=>[c.id,c.type])]);
  if(key!==practiceInputKey){
    practiceInputKey=key;
    $('practiceInputs').innerHTML='<h3>改变输入，观察响应</h3><div class="practice-input-grid">'+inputs.map(input=>{
      const c=project.components.find(c=>c.id===input.id);if(!c)return `<div class="practice-input-missing">缺少 ${escapeHTML(input.id)}，请恢复元件。</div>`;
      const label=escapeHTML(input.label),id=escapeHTML(c.id);
      if(c.type==='button')return `<button type="button" class="press-component" data-press="${id}" aria-label="按住${label}">按住${label}</button>`;
      if(c.type==='ldr')return `<label>${label}<output data-scene-readout="${id}"></output><input data-scene-input="${id}" type="range" min="0" max="100" step="1" value="${Math.round(c.props.light*100)}" aria-label="${label}"></label>`;
      if(c.type==='hc_sr04')return `<label>${label}<output data-scene-readout="${id}"></output><input data-scene-input="${id}" type="range" min="0" max="200" step="1" value="${Number(c.props.distanceCm)||0}" aria-label="${label}"></label>`;
      if(c.type==='switch')return `<label class="practice-check"><input data-scene-input="${id}" type="checkbox" ${c.props.closed?'checked':''}>${label}<output data-scene-readout="${id}"></output></label>`;
      return '';
    }).join('')+'</div><p class="practice-note">先运行课程程序，再操作输入。接线断开时，输入变化不会越过电路直接触发输出。</p>';
  }
  for(const input of inputs){
    const c=project.components.find(c=>c.id===input.id);if(!c)continue;
    const element=$('practiceInputs').querySelector(`[data-scene-input="${c.id}"]`),readout=$('practiceInputs').querySelector(`[data-scene-readout="${c.id}"]`);
    if(readout)readout.textContent=c.type==='ldr'?`${Math.round(c.props.light*100)}%`:c.type==='hc_sr04'?`${c.props.distanceCm} cm`:c.props.closed?'接通':'断开';
    if(element&&document.activeElement!==element){if(c.type==='switch')element.checked=c.props.closed;else element.value=c.type==='ldr'?Math.round(c.props.light*100):c.props.distanceCm;}
    if(c.type==='button'){$('practiceInputs').querySelector(`[data-press="${c.id}"]`)?.classList.toggle('pressed',!!c.props.pressed);}
  }
}
function updatePracticeInput(e){
  const input=e.target.closest('[data-scene-input]');if(!input)return;
  const c=project.components.find(c=>c.id===input.dataset.sceneInput);if(!c)return;
  if(!sceneInputBefore)sceneInputBefore=clone(project);
  if(c.type==='ldr')c.props.light=Math.max(0,Math.min(100,Number(input.value)))/100;
  else if(c.type==='hc_sr04')c.props.distanceCm=Math.max(0,Math.min(200,Number(input.value)));
  else if(c.type==='switch')c.props.closed=input.checked;
  circuit.setProject(project);dirty=true;scheduleSave();renderCircuit();updateInspectorLive();
}
function commitPracticeInput(){if(sceneInputBefore){if(JSON.stringify(sceneInputBefore)!==JSON.stringify(project)){undoStack.push(sceneInputBefore);if(undoStack.length>40)undoStack.shift();redoStack=[];}sceneInputBefore=null;updateHistoryButtons();saveNow();}}
function readMechanismForm(){
  const config=validateMechanismConfig(project.mechanism);if(!config)throw new Error('当前项目没有机械场景。');
  for(const input of document.querySelectorAll('[data-mechanism-control]'))config.controls[input.dataset.mechanismControl]=input.type==='checkbox'?input.checked:input.value.trim()===''?NaN:Number(input.value);
  return validateMechanismConfig(config);
}
function mechanismFormError(error){$('mechanismError').textContent=error?.message||'';$('mechanismError').hidden=!error;}
function syncMechanismForms(){
  if(!mechanismWorld.enabled)return;
  const config=validateMechanismConfig(project.mechanism),dual=config.kind==='gimbal',gate=config.kind==='gate';
  document.querySelectorAll('[data-mechanism-control]').forEach(input=>{if(input.type==='checkbox')input.checked=config.controls[input.dataset.mechanismControl];else input.value=config.controls[input.dataset.mechanismControl];});
  document.querySelectorAll('[data-mechanism-dual]').forEach(el=>el.hidden=!dual);$('mechanismObjectSettings').hidden=config.kind!=='gripper';
  $('mechanismTargetLabel').textContent=dual?'水平目标（°）':'目标角度（°）';$('mechanismOpenLabel').textContent=dual?'水平角度 A（°）':gate?'抬起角度（°）':'张开角度（°）';$('mechanismClosedLabel').textContent=dual?'水平角度 B（°）':gate?'落下角度（°）':'闭合角度（°）';
  const labels={open:dual?'转到角度 A':gate?'抬起':'张开',close:dual?'转到角度 B':gate?'落下':'闭合',target:dual?'双轴到位':'到目标角度',cycle:dual?'水平往返':'开合演示'};
  for(const [action,label] of Object.entries(labels)){document.querySelector(`[data-mechanism-command="${action}"]`).textContent=label;$('mechanismPreviewAction').querySelector(`[value="${action}"]`).textContent=label;}
  mechanismFormError(null);refreshMechanismCommand();
}
function refreshMechanismCommand(){
  if(!mechanismWorld.enabled)return null;
  try{
    const config=readMechanismForm(),command=mechanismCommand($('mechanismPreviewAction').value,config,mechanismWorld.snapshot());
    $('mechanismCodePreview').textContent=command.code;$('mechanismCommandSummary').textContent=`${command.label} · 单程 ${config.controls.moveSeconds} 秒，到位停留 ${config.controls.holdSeconds} 秒。完成后保持目标；停止输出会释放 GPIO。`;
    document.querySelectorAll('[data-mechanism-physical]').forEach(el=>{const p=metaByNum.get(config.controls[el.dataset.mechanismPhysical]);el.textContent=p?`物理第 ${p.physical} 针`:'—';});
    document.querySelectorAll('[data-mechanism-command]').forEach(b=>b.disabled=false);$('mechanismWriteCode').disabled=false;mechanismFormError(null);return command;
  }catch(error){mechanismFormError(error);$('mechanismCodePreview').textContent='请先修正参数，再生成动作代码。';$('mechanismWriteCode').disabled=true;document.querySelectorAll('[data-mechanism-command]').forEach(b=>b.disabled=b.dataset.mechanismCommand!=='stop');return null;}
  finally{$('mechanismRestoreCode').disabled=generatedCodeBackup===null;}
}
function saveMechanismControls(){
  const config=readMechanismForm();
  if(JSON.stringify(config)!==JSON.stringify(validateMechanismConfig(project.mechanism))){resetRuntime();history();project.mechanism=config;mechanismWorld.config=clone(config);mechanismWorld.step(0,circuit.evaluate());practiceWiringKey='';scheduleSave();updateHistoryButtons();}
  refreshMechanismCommand();return config;
}
function runMechanismCommand(action){
  if(!mechanismWorld.enabled)return;
  if(action==='stop'){resetRuntime(true);refreshMechanismCommand();renderCircuit();renderCode();return;}
  let command;
  try{const config=saveMechanismControls();command=mechanismCommand(action,config,mechanismWorld.snapshot());}catch(error){mechanismFormError(error);return;}
  resetRuntime();practicePane='observe';mechanismAction=action;$('mechanismPreviewAction').value=action;refreshMechanismCommand();
  try{
    const bindingError=mechanismBindingError();if(bindingError)throw new Error(bindingError);
    if(circuit.evaluate().fault)throw new Error('请先修正接线检查中的电气冲突，再试动。');
    runtimeMode='mechanism';runner.start(command.code);startedSource=command.code;programState='running';runner.paused=false;
    addLog(`机械试动：${command.label} · main.py 保持原样`,'system');runner.tick(0);
  }catch(error){handleRuntimeError(error);}
  dirty=true;renderCircuit();renderCode();renderLogs();
}
function writeMechanismCode(){
  let code;
  try{const config=readMechanismForm();if(JSON.stringify(config)!==JSON.stringify(validateMechanismConfig(project.mechanism)))saveMechanismControls();if($('mechanismWriteCode').disabled)return;code=$('mechanismCodePreview').textContent;}catch(error){mechanismFormError(error);return;}
  resetRuntime();generatedCodeBackup=$('codeEditor').value;setEditor(code);saveNow();$('mechanismRestoreCode').disabled=false;renderCircuit();toast('预览中的动作代码已写入 main.py。点击运行执行；可以撤回原代码。');
}
function renderPracticeWiring(){
  const key=JSON.stringify([project.board,project.mechanism,project.wires,project.components.map(c=>[c.id,c.type,c.props])]);if(key===practiceWiringKey)return;practiceWiringKey=key;
  practiceWiringRows=mechanismConnections(project);$('practiceWiringSvg').innerHTML=mechanismWiringSVG(project,practiceWiringRows);
  const endpointLink=endpoint=>endpoint&&endpointPoint(endpoint)?`<button class="endpoint-link" data-practice-endpoint="${escapeHTML(endpoint)}">${escapeHTML(endpointName(endpoint))}</button>`:`<span>${escapeHTML(endpoint||'缺少独立 5V 电源')}</span>`;
  $('practiceWiringRows').innerHTML=practiceWiringRows.map((row,i)=>`<tr><td><span class="wiring-state ${row.connected?'connected':'open'}">${row.connected?'已接通':'待连接'}</span></td><td>${endpointLink(row.from)}<span class="wiring-between">连接到</span>${endpointLink(row.to)}</td><td>${escapeHTML(row.label)}<code>${escapeHTML(row.code||'')}</code></td><td><button class="wiring-locate" data-practice-locate="${i}" ${row.wireIds.length?'':'disabled'}>定位导线</button></td></tr>`).join('');
  $('practiceWiringSummary').textContent=`按当前试动参数核对：${practiceWiringRows.filter(r=>r.connected).length} / ${practiceWiringRows.length} 项接通。接通只表示导线通路，供电冲突还需查看接线检查。`;
}
function locatePracticeWire(index){
  const row=practiceWiringRows[index],wireId=row?.wireIds.find(id=>project.wires.some(w=>w.id===id));if(!wireId){toast('此连接没有可定位的导线，请点击端子接线。');return;}
  resetRuntime();pendingEndpoint=null;wirePointer=null;selection={type:'wire',id:wireId};setBenchView('circuit');renderCircuit();renderInspector();renderCode();showConsole('connections');scrollWorkspaceTo($('circuitSvg'),{block:'center',behavior:'smooth'});
}

function renderRover(){
  $('roverTab').hidden=!roverWorld.enabled;if(!roverWorld.enabled)return;
  const c=roverWorld.config,sensor=result?.components?.[c.sensorId],left=result?.components?.[c.leftMotorId],right=result?.components?.[c.rightMotorId];
  $('roverTitle').textContent=roverModeLabel(c.scenario);
  $('roverSvg').setAttribute('viewBox',`-4 -4 ${roverWorld.width+8} ${roverWorld.height+8}`);
  $('roverSvg').classList.toggle('editing',roverEditMode!=='observe');
  $('roverSvg').innerHTML=roverSceneSVG(roverWorld,roverEditMode);
  $('roverDistance').textContent=sensor?.connected?`${roverWorld.distanceCm.toFixed(1)} cm`:runtimeMode==='manual'?'试车未启用测距':!runner.running&&programState==='completed'?'测距已关闭':!runner.running&&programState!=='error'?'运行后测距':'检查传感接线';
  $('roverWheels').textContent=`${Math.round((left?.speed||0)*100)}% / ${Math.round((right?.speed||0)*100)}%`;
  $('roverPosition').textContent=`${roverWorld.x.toFixed(0)} / ${roverWorld.y.toFixed(0)} cm`;
  $('roverCollisions').textContent=`${roverWorld.collisionCount} 次`;
  $('roverStatus').textContent=roverBindingError()||(programState==='error'?(roverWorld.sensors?roverWorld.status:'程序已停止，请查看运行输出中的错误。'):result?.fault?'接线异常：小车已停止，请查看接线检查。':roverWorld.status);
  if(runner.running&&roverWorld.status==='点击运行，观察程序控制小车。'&&!roverBindingError()&&!result?.fault)$('roverStatus').textContent=c.scenario==='avoid'?'程序正在读取距离，并控制前进或转向。':c.scenario==='drive'?'差速程序正在依次控制前进、转向与后退。':c.scenario==='line'?'程序正在读取车载相机画面，修正左右轮速。':'正在准备地图与寻路数据。';
  $('roverPathCount').textContent=roverWorld.path.length?`${roverWorld.path.length} 个航点`:['path','navigation'].includes(c.scenario)?'尚未规划':c.scenario==='line'?'视觉巡线':'轮速驱动';
  $('roverScope').textContent=c.scenario==='navigation'?'橙色为真实模拟轨迹，绿色虚线为程序估算。误差仅在界面展示；控制程序只能读取传感器与初始地图。不是 SLAM，也未经过实机测试。':c.scenario==='path'?'已知地图 + 理想定位。蓝线由 Python 的 A* 计算，橙线来自电机实际驱动；本课不包含 SLAM。':c.scenario==='line'?'画面由小车前方的虚拟相机生成；黑线位置来自画面，轮速由 Python 计算。不模拟真实光学、图像传感器或二维码硬件。':'距离随场景变化；轮速是简化控制效果。正值前进、负值后退，不模拟真实电流和惯性。';
  $('roverEditHint').textContent={observe:['path','navigation'].includes(c.scenario)?`终点：第 ${c.goal.row+1} 行 / 第 ${c.goal.col+1} 列`:'运行后观察距离和轮速',goal:'点击空地设置终点，再运行',obstacle:'点击格子修改初始地图，再运行',dynamic:'点击格子改变当前环境；程序必须通过测距发现'}[roverEditMode];
  document.querySelectorAll('[data-rover-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.roverMode===roverEditMode);b.hidden=(b.dataset.roverMode==='goal'&&!['path','navigation'].includes(c.scenario))||(b.dataset.roverMode==='dynamic'&&c.scenario!=='navigation');});
  document.querySelectorAll('[data-rover-pane]').forEach(b=>{const active=b.dataset.roverPane===roverPane;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));});
  $('roverDrivePane').hidden=roverPane!=='drive';$('roverWiringPane').hidden=roverPane!=='wiring';
  document.querySelectorAll('[data-rover-command]').forEach(b=>b.classList.toggle('running',runtimeMode==='manual'&&runner.running&&b.dataset.roverCommand===manualAction));
  renderNavigation();
  if(roverPane==='wiring'&&benchView==='rover')renderRoverWiring();
  const cameraBox=$('roverCameraBox');if(cameraBox){cameraBox.hidden=c.scenario!=='line';if(!cameraBox.hidden)drawCameraView();}
}
function drawCameraView(){
  const canvas=$('roverCameraCanvas');if(!canvas)return;
  const frame=renderCameraFrame(roverWorld);if(!frame)return;
  canvas.width=frame.width;canvas.height=frame.height;
  canvas.getContext('2d').putImageData(new ImageData(frame.data,frame.width,frame.height),0,0);
}

function renderNavigation(){
  const active=!!roverWorld.sensors;$('navigationLab').hidden=!active;$('navigationLegend').hidden=!active;
  if(!active)return;
  const e=roverWorld.estimate,frame=roverWorld.sensors.lastReported;
  $('navigationCounts').textContent=`${frame[1]} / ${frame[2]}`;
  $('navigationPose').textContent=e?`${e.x.toFixed(1)} / ${e.y.toFixed(1)} cm / ${(e.heading*180/Math.PI).toFixed(1)}°`:'等待传感器';
  const headingError=e?Math.atan2(Math.sin(e.heading-roverWorld.heading),Math.cos(e.heading-roverWorld.heading)):0;
  $('navigationError').textContent=e?`${Math.hypot(e.x-roverWorld.x,e.y-roverWorld.y).toFixed(1)} cm / ${(Math.abs(headingError)*180/Math.PI).toFixed(1)}°`:'—';
  $('navigationSpeeds').textContent=e?`${e.leftSpeed.toFixed(1)} / ${e.rightSpeed.toFixed(1)} cm/s`:'—';
  if(roverWorld.obstacleNotice)$('navigationEvent').textContent=roverWorld.obstacleNotice;
}
function syncNavigationForms(){
  const n=roverWorld.config?.navigation;if(!n)return;
  document.querySelectorAll('[data-navigation-param]').forEach(input=>{
    const key=input.dataset.navigationParam;let value=n[key];
    if(key==='leftGain'||key==='rightGain')value*=100;
    if(key==='obstacleRow'||key==='obstacleCol'){value++;input.max=key==='obstacleRow'?roverWorld.config.map.length:roverWorld.config.map[0].length;}
    input.value=String(value);
  });
  $('navigationUseImu').checked=n.useImu;$('navigationFault').value=roverWorld.sensors?.fault||'none';
  $('navigationFault').querySelector('option[value="gyro"]').disabled=!n.useImu;
  $('navigationFormError').hidden=true;
  $('navigationEvent').textContent='动态障碍只改变环境，程序通过测距发现。异常停车后需重新运行。';
}
function applyNavigationParameters(event){
  event.preventDefault();if(!roverWorld.sensors)return;
  try{
    const navigation={useImu:$('navigationUseImu').checked};
    document.querySelectorAll('[data-navigation-param]').forEach(input=>{
      const key=input.dataset.navigationParam;let value=input.value.trim()===''?NaN:Number(input.value);
      if(key==='leftGain'||key==='rightGain')value/=100;
      if(key==='obstacleRow'||key==='obstacleCol')value--;
      navigation[key]=value;
    });
    const config=validateRoverConfig({...project.rover,navigation});
    resetRuntime();history();project.rover=config;roverWorld.configure(config);syncRoverSensor();syncNavigationForms();
    roverWorld.setStatus('参数已应用并复位，点击运行开始编码器导航。');scheduleSave();updateHistoryButtons();renderCircuit();renderCode();
  }catch(error){$('navigationFormError').textContent=error.message;$('navigationFormError').hidden=false;}
}
function readRoverControls(){
  return validateRoverControls(Object.fromEntries([...document.querySelectorAll('[data-rover-control]')].map(input=>[input.dataset.roverControl,input.value.trim()===''?NaN:Number(input.value)])));
}
function roverFormError(error){$('roverControlError').textContent=error?.message||'';$('roverControlError').hidden=!error;}
function syncRoverForms(){
  if(!roverWorld.enabled)return;
  const c=roverWorld.config,controls=validateRoverControls(project.rover.controls);syncNavigationForms();
  document.querySelectorAll('[data-rover-control]').forEach(input=>input.value=controls[input.dataset.roverControl]);
  $('roverMaxSpeedInput').value=c.maxSpeed;$('roverWheelBaseInput').value=c.wheelBase;$('roverRadiusInput').value=c.radius;$('roverHeadingInput').value=Number((c.start.heading*180/Math.PI).toFixed(2));
  $('roverPhysicsError').hidden=true;roverFormError(null);refreshRoverCommand();
}
function refreshRoverCommand(){
  if(!roverWorld.enabled)return null;
  try{
    const controls=readRoverControls(),command=roverCommand($('roverPreviewAction').value,controls);
    $('roverCodePreview').textContent=command.code;
    $('roverCommandSummary').textContent=`${command.label}：左轮 ${Math.round(command.left*100)}% / 右轮 ${Math.round(command.right*100)}%${command.action==='stop'?'':`，持续 ${controls.duration} 秒`}。正值前进，负值后退。`;
    document.querySelectorAll('[data-control-physical]').forEach(el=>{const p=metaByNum.get(controls[el.dataset.controlPhysical]);el.textContent=p?`物理第 ${p.physical} 针`:'—';});
    $('roverWriteCode').disabled=false;roverFormError(null);return command;
  }catch(error){roverFormError(error);$('roverWriteCode').disabled=true;$('roverCodePreview').textContent='请先修正控制参数，再生成代码。';return null;}
  finally{$('roverRestoreCode').disabled=generatedCodeBackup===null;}
}
function saveRoverControls(){
  const controls=readRoverControls();
  if(JSON.stringify(controls)!==JSON.stringify(validateRoverControls(project.rover.controls))){
    resetRuntime();history();project.rover.controls=controls;roverWorld.config.controls={...controls};wiringCacheKey='';scheduleSave();updateHistoryButtons();
    roverWorld.setStatus('控制参数已更新。选择方向试车；GPIO 改动请在接线详图中核对。');
  }
  refreshRoverCommand();return controls;
}
function runRoverCommand(action){
  if(!roverWorld.enabled)return;
  if(action==='stop'){resetRuntime(true);$('roverPreviewAction').value='stop';refreshRoverCommand();renderCircuit();renderCode();return;}
  let command;
  try{const controls=saveRoverControls();command=roverCommand(action,controls);}catch(error){roverFormError(error);return;}
  resetRuntime();roverEditMode='observe';roverPane='drive';manualAction=action;$('roverPreviewAction').value=action;refreshRoverCommand();
  try{
    const bindingError=roverBindingError();if(bindingError)throw new Error(bindingError);
    syncRoverSensor();const state=circuit.evaluate();if(state.fault)throw new Error('请先修正接线检查中的电气冲突，再试车。');
    if(roverWorld.sensors){
      if(roverWorld.navigationStop)throw new Error('导航保护已停车，请先复位位置或重新运行，再手动试车。');
      // The autonomous program has been stopped above. A bounded manual trial
      // does not read encoders; retire only its predecessor's feedback watchdog.
      roverWorld.sensors.feedbackActive=false;
    }
    runtimeMode='manual';runner.start(command.code);startedSource=command.code;programState='running';runner.paused=false;
    roverWorld.setStatus(`正在试车：${command.label}。${readRoverControls().duration} 秒后自动停止；右侧 main.py 保持不变。`);
    addLog(`试车 · ${command.label} · 左 ${Math.round(command.left*100)}% / 右 ${Math.round(command.right*100)}%`,'system');runner.tick(0);
  }catch(error){handleRuntimeError(error);}
  dirty=true;renderCircuit();renderCode();renderLogs();
}
function writeRoverCode(){
  try{saveRoverControls();}catch(error){roverFormError(error);return;}
  const command=refreshRoverCommand();if(!command)return;
  resetRuntime();generatedCodeBackup=$('codeEditor').value;setEditor(command.code);saveNow();refreshRoverCommand();renderCircuit();
  toast('已写入对应 Python。点击运行从起点执行；可用“撤回原代码”恢复。');
}
function applyRoverPhysics(event){
  event.preventDefault();if(!roverWorld.enabled)return;
  try{
    const heading=Number($('roverHeadingInput').value);if(!Number.isFinite(heading)||heading< -180||heading>180)throw new Error('起始朝向应为 −180°～180°。');
    const config=validateRoverConfig({...project.rover,maxSpeed:Number($('roverMaxSpeedInput').value),wheelBase:Number($('roverWheelBaseInput').value),radius:Number($('roverRadiusInput').value),start:{...project.rover.start,heading:heading*Math.PI/180}});
    resetRuntime();history();project.rover=config;roverWorld.configure(config);syncRoverForms();syncRoverSensor();scheduleSave();updateHistoryButtons();
    roverWorld.setStatus('车体参数已应用并复位。选择方向试车，或运行当前 Python 程序。');renderCircuit();renderCode();
  }catch(error){$('roverPhysicsError').textContent=error.message;$('roverPhysicsError').hidden=false;}
}
function renderRoverWiring(){
  const key=JSON.stringify([project.board,project.components,project.wires,project.rover.controls,wiringGroup,wiringSelectedRow,result?.components?.[project.rover.leftMotorId]?.speed,result?.components?.[project.rover.rightMotorId]?.speed]);if(key===wiringCacheKey)return;wiringCacheKey=key;
  wiringModel=roverWiringModel(project,result,validateRoverControls(project.rover.controls));
  const groups=wiringModel.groups,rows=wiringModel.rows.filter(r=>wiringGroup==='all'||r.group===wiringGroup);
  $('roverWiringGroups').innerHTML=[{id:'all',label:'全部连接'},...groups].map(g=>`<button data-wiring-group="${escapeHTML(g.id)}" class="${g.id===wiringGroup?'active':''}" aria-pressed="${g.id===wiringGroup}">${escapeHTML(g.label)}</button>`).join('');
  const connected=wiringModel.rows.filter(r=>r.connected).length;
  $('roverWiringSummary').textContent=`${connected} / ${wiringModel.rows.length} 项符合当前试车接线约定。连通不等于电气正确，请同时查看下方“接线检查”。`;
  $('roverWiringSvg').innerHTML=roverWiringSVG(wiringModel,{group:wiringGroup,selectedRow:wiringSelectedRow});
  const statuses={connected:'已接通',changed:'接法已变',open:'未接通',missing:'缺少元件'};
  $('roverWiringRows').innerHTML=rows.map(r=>`<tr class="${r.id===wiringSelectedRow?'selected':''}"><td><span class="wiring-state ${r.connected?'connected':'open'}">${escapeHTML(statuses[r.status]||(r.connected?'已接通':'需核对'))}</span></td><td><button class="endpoint-link" data-wiring-endpoint="${escapeHTML(r.from)}">${escapeHTML(r.fromLabel)}</button><span class="wiring-between">接到</span><button class="endpoint-link" data-wiring-endpoint="${escapeHTML(r.to)}">${escapeHTML(r.toLabel)}</button></td><td>${escapeHTML(r.purpose)}<code>${escapeHTML(r.code||'')}</code>${r.note?`<small>${escapeHTML(r.note)}</small>`:''}</td><td><button class="wiring-locate" data-${(r.wireIds?.length||r.relatedWireIds?.length)?'wiring-locate':'wiring-row'}="${escapeHTML(r.id)}">${(r.wireIds?.length||r.relatedWireIds?.length)?'定位导线':'查看端点'}</button></td></tr>`).join('');
  const row=wiringModel.rows.find(r=>r.id===wiringSelectedRow);
  $('roverWiringDetail').innerHTML=row?`<strong>${escapeHTML(row.label||row.purpose)}</strong><p>${escapeHTML(row.fromLabel)} 接到 ${escapeHTML(row.toLabel)}。${escapeHTML(row.note||row.purpose)}</p><code>${escapeHTML(row.code||'')}</code><div><button class="button small" data-wiring-start="${escapeHTML(row.from)}">从起点接线</button>${[...(row.wireIds||[]),...(row.relatedWireIds||[])].length?`<button class="button small" data-wiring-locate="${escapeHTML(row.id)}">在实验台定位</button>`:''}</div>`:'<strong>图与接线表都可以操作</strong><p>点击端子进入接线；点击连线或“定位导线”查看对应代码，再到实验台修改。</p>';
}
function openWiringEndpoint(endpoint){
  if(!endpointPoint(endpoint)){toast('这个端子的元件已移除，请撤销删除或先恢复元件。');return;}
  resetRuntime();pendingEndpoint=null;wirePointer=null;setBenchView('circuit');chooseEndpoint(endpoint);scrollWorkspaceTo($('circuitSvg'),{block:'center',behavior:'smooth'});
}
function locateWiringRow(id){
  const row=wiringModel?.rows.find(r=>r.id===id);if(!row)return;
  const wireId=[...(row.wireIds||[]),...(row.relatedWireIds||[])].find(id=>project.wires.some(w=>w.id===id));
  if(!wireId){openWiringEndpoint(row.from);return;}
  resetRuntime();pendingEndpoint=null;wirePointer=null;selection={type:'wire',id:wireId};setBenchView('circuit');renderCircuit();renderInspector();showConsole('connections');
  $('wireHint').textContent='已选中接线。按 Delete 删除，或在下方导线面板操作，再点击两端重接。';scrollWorkspaceTo($('circuitSvg'),{block:'center',behavior:'smooth'});
}
function editRoverCell(row,col){
  if(!roverWorld.enabled||roverEditMode==='observe')return;
  if(roverEditMode==='dynamic'){
    try{roverWorld.setDynamicObstacle(row,col,roverWorld.groundMap[row][col]!=='1');roverWorld.obstacleNotice=`环境已改变：第 ${row+1} 行、第 ${col+1} 列；等待传感器发现`;syncRoverSensor();dirty=true;renderRover();}catch(error){toast(error.message);}
    return;
  }
  const c=clone(project.rover);
  if(roverEditMode==='goal'&&c.map[row][col]==='1'){toast('终点需要放在空地上。');return;}
  if(roverEditMode==='obstacle'&&((row===c.start.row&&col===c.start.col)||(row===c.goal.row&&col===c.goal.col))){toast('起点和终点需要保留为空地。');return;}
  if(roverEditMode==='goal')c.goal={row,col};else{const line=[...c.map[row]];line[col]=line[col]==='1'?'0':'1';c.map[row]=line.join('');}
  try{
    const config=validateRoverConfig(c);resetRuntime();history();project.rover=config;roverWorld.configure(config);
    roverWorld.setStatus('初始地图已更新，点击运行重新计算并驾驶。');syncRoverSensor();syncNavigationForms();dirty=true;scheduleSave();renderCircuit();updateHistoryButtons();
  }catch(error){toast(error.message);}
}

// Keep navigation and workbench scroll positions independent.
function rememberSidebarPosition(kind){
  const isLesson=kind==='lessons',panel=$(isLesson?'lessonList':'partsList');
  if(panel.hidden)return;
  const scroller=$(isLesson?'lessonList':'partCatalogCards');
  sidebarPositions[kind]={top:scroller.scrollTop,left:scroller.scrollLeft};
}
function restoreSidebarPosition(kind){
  const isLesson=kind==='lessons';
  if($(isLesson?'lessonList':'partsList').hidden)return;
  const scroller=$(isLesson?'lessonList':'partCatalogCards'),position=sidebarPositions[kind];
  scroller.scrollTop=position.top;scroller.scrollLeft=position.left;
}
function scrollWorkspaceTo(target=null,{block='start',behavior='auto'}={}){
  const main=$('workspaceMain');
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)behavior='auto';
  if(window.matchMedia('(min-width: 651px)').matches){
    let top=0;
    if(target){
      const bounds=target.getBoundingClientRect(),viewport=main.getBoundingClientRect();
      const inset=block==='center'?Math.max(16,(main.clientHeight-bounds.height)/2):16;
      top=main.scrollTop+bounds.top-viewport.top-inset;
    }
    main.scrollTo({top:Math.max(0,top),behavior});
  }else{
    (target||$('lessonTitle')).scrollIntoView({block,behavior});
  }
}
function showSidebarPanel(kind){
  rememberSidebarPosition('lessons');rememberSidebarPosition('parts');
  const lessons=kind==='lessons',parts=kind==='parts',experiments=kind==='experiments';
  $('lessonList').hidden=!lessons;$('partsList').hidden=!parts;$('experimentsPanel').hidden=!experiments;
  $('lessonsTab').classList.toggle('active',lessons);$('partsTab').classList.toggle('active',parts);$('experimentsTab').classList.toggle('active',experiments);
  $('lessonsTab').setAttribute('aria-selected',String(lessons));$('partsTab').setAttribute('aria-selected',String(parts));$('experimentsTab').setAttribute('aria-selected',String(experiments));
  if(experiments)renderExperiments();
  restoreSidebarPosition(kind);
}

function experimentMeta(e){const d=new Date(e.savedAt||Date.now());const date=`${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;return `${date} · ${(e.project?.components||[]).length} 个元件 · ${(e.project?.wires||[]).length} 根导线`;}
function renderExperiments(){
  const list=stored.experiments||[];
  $('experimentsCount').textContent=list.length;
  $('experimentsList').innerHTML=list.length?list.map(e=>`<div class="experiment-item"><strong title="${escapeHTML(e.title)}">${escapeHTML(e.title)}</strong><small>${escapeHTML(experimentMeta(e))}</small><div class="experiment-actions"><button class="load" data-load-experiment="${e.id}">载入</button><button class="delete" data-delete-experiment="${e.id}">删除</button></div></div>`).join(''):'<p class="experiments-empty">还没有保存的实验。搭建好电路、改好代码后，点上方「＋ 保存当前实验」。</p>';
}
function defaultExperimentTitle(){return `实验 ${(stored.experiments||[]).length+1}`;}
function showSaveExperimentDialog(){
  openDialog('保存实验','<p>把当前的接线与代码保存为自定义实验，之后可以从「我的实验」随时载入。</p><label class="dialog-field">实验名称<input id="experimentNameInput" type="text" maxlength="40" value="'+escapeHTML(defaultExperimentTitle())+'" aria-label="实验名称"></label><div class="dialog-actions"><button id="experimentSaveCancel" class="button subtle">取消</button><button id="experimentSaveConfirm" class="button is-complete">保存</button></div>','PI LAB');
  const input=$('experimentNameInput');input.select();
  const confirmSave=()=>{const title=input.value.trim().slice(0,40)||'未命名实验';saveExperiment(title);$('infoDialog').close();};
  $('experimentSaveConfirm').onclick=confirmSave;
  $('experimentSaveCancel').onclick=()=>$('infoDialog').close();
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();confirmSave();}if(e.key==='Escape')$('infoDialog').close();});
}
function saveExperiment(title){
  if(!Array.isArray(stored.experiments))stored.experiments=[];
  codeByLang[language]=$('codeEditor').value;
  stored.experiments.unshift({id:'exp_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),title,code:codeByLang.python,cCode:codeByLang.c,cppCode:codeByLang.cpp,language,project:clone(project),savedAt:Date.now()});
  if(stored.experiments.length>30)stored.experiments.length=30;
  saveNow();renderExperiments();toast(`已保存「${title}」，可在「我的实验」载入`);
}
function loadExperiment(id){
  const e=(stored.experiments||[]).find(x=>x.id===id);if(!e)return;
  try{
    const d=validateDocument({lessonId:'blank',title:e.title,code:e.code,cCode:e.cCode,cppCode:e.cppCode,language:e.language,project:e.project});
    // Keep the saved experiment intact and avoid overwriting an older migrated blank draft.
    createAndOpenDesign(d);toast(`已载入「${d.title}」的设计副本`);
  }catch(error){toast(`实验数据无法载入：${error.message||'格式错误'}`);}
}
function confirmDeleteExperiment(id){
  const e=(stored.experiments||[]).find(x=>x.id===id);if(!e)return;
  openDialog('删除实验',`<p>删除实验「${escapeHTML(e.title)}」？此操作不可撤销，接线与代码将无法恢复。</p><div class="dialog-actions"><button id="experimentDeleteCancel" class="button subtle">取消</button><button id="experimentDeleteConfirm" class="button delete-confirm">删除</button></div>`,'我的实验');
  $('experimentDeleteConfirm').onclick=()=>{stored.experiments=stored.experiments.filter(x=>x.id!==id);saveNow();renderExperiments();$('infoDialog').close();toast('已删除实验');};
  $('experimentDeleteCancel').onclick=()=>$('infoDialog').close();
}
function applySidebarState(){
  const collapsed=!!stored.ui.sidebarCollapsed;
  document.body.classList.toggle('sidebar-collapsed',collapsed);
  $('sidebarToggle').textContent=collapsed?'☰':'◀';
  $('sidebarToggle').title=collapsed?'展开左侧导航':'收起左侧导航';
  $('sidebarToggle').setAttribute('aria-label',$('sidebarToggle').title);
}
function applyCodePaneState(){
  const lab=document.querySelector('.lab');if(!lab)return;
  if(Number.isFinite(stored.ui.codePaneWidth))lab.style.setProperty('--code-w',`${stored.ui.codePaneWidth}px`);
  const collapsed=!!stored.ui.codePaneCollapsed;
  lab.classList.toggle('code-collapsed',collapsed);
  $('codeCollapseBtn').textContent=collapsed?'≪':'≫';
  $('codeCollapseBtn').title=collapsed?'展开代码区':'收起代码区';
  $('codeCollapseBtn').setAttribute('aria-label',$('codeCollapseBtn').title);
  $('codeExpandBtn').hidden=!collapsed;
}

function renderSidebar(){
  rememberSidebarPosition('lessons');
  const focusedLesson=$('lessonList').contains(document.activeElement)?document.activeElement.closest('[data-lesson]')?.dataset.lesson:null;
  $('lessonList').innerHTML=LESSONS.map((l,i)=>`<button class="lesson-item ${l.id===lesson.id?'active':''}" data-lesson="${l.id}" aria-current="${l.id===lesson.id?'page':'false'}"><span class="lesson-number">${String(i+1).padStart(2,'0')}</span><span><span class="lesson-name">${escapeHTML(l.title)}</span><span class="lesson-detail">${l.level} · 约 ${l.minutes} 分钟</span></span>${stored.completed.includes(l.id)?'<span class="lesson-tick">✓</span>':''}</button>`).join('');
  renderPartCatalog();
  const done=LESSONS.filter(l=>stored.completed.includes(l.id)).length;$('progressText').textContent=`${done} / ${LESSONS.length}`;$('progressBar').style.width=`${done/LESSONS.length*100}%`;
  const completed=stored.completed.includes(lesson.id);$('completeBtn').textContent=completed?'✓ 已学会':'标记学会';$('completeBtn').classList.toggle('is-complete',completed);
  if(focusedLesson)$('lessonList').querySelector(`[data-lesson="${focusedLesson}"]`)?.focus({preventScroll:true});
  restoreSidebarPosition('lessons');
}
function componentName(c){return c.label||catalogById.get(c.catalogId)?.name||COMPONENTS[c.type].label;}
function renderPartCatalog(){
  rememberSidebarPosition('parts');
  const focusedPart=$('partCatalogCards').contains(document.activeElement)?document.activeElement.closest('[data-catalog-id]')?.dataset.catalogId:null;
  const query=catalogQuery.trim().toLowerCase();
  const items=PART_CATALOG.filter(p=>(catalogCategory==='all'||p.category===catalogCategory)&&(!query||[p.name,p.type,p.description,...(p.keywords||[])].join(' ').toLowerCase().includes(query)));
  $('partCount').textContent=`${items.length} / ${PART_CATALOG.length} 个`;
  const capability={simulation:'功能模拟',identification:'接线与识别',wiring:'接线学习',interface:'接口设计'};
  $('partCatalogCards').innerHTML=items.length?PART_CATEGORIES.map(group=>{
    const groupItems=items.filter(p=>p.category===group.id);if(!groupItems.length)return '';
    return `<section class="catalog-group"><h3>${escapeHTML(group.label)} <span>${groupItems.length}</span></h3>${groupItems.map(p=>`<button class="part-card" data-catalog-id="${p.id}" draggable="false" title="${escapeHTML(p.description+' · 拖入画布或点击添加')}" aria-label="添加 ${escapeHTML(p.name)}"><span class="part-thumbnail">${partIcon(p.type,p.props,COMPONENTS[p.type])}</span><span class="part-card-copy"><strong>${escapeHTML(p.name)}</strong><span class="capability-badge ${p.capability}">${capability[p.capability]||'接线学习'}</span></span><span class="part-drag-handle" aria-hidden="true">⠿</span></button>`).join('')}</section>`;
  }).join(''):'<div class="catalog-empty">没有匹配的元件。<br>试试 LED、按钮、LCD 或电阻。</div>';
  if(focusedPart)$('partCatalogCards').querySelector(`[data-catalog-id="${focusedPart}"]`)?.focus({preventScroll:true});
  restoreSidebarPosition('parts');
}
function showParts(){showSidebarPanel('parts');}

function renderPendingWire(){
  const pending=pendingEndpoint?endpointPoint(pendingEndpoint):null;
  if(!pending){$('pendingLayer').innerHTML='';return;}
  const line=wirePointer?`<path d="M${pending.x} ${pending.y}L${wirePointer.x} ${wirePointer.y}" fill="none" stroke="${wireColor}" stroke-width="3" stroke-dasharray="7 5" pointer-events="none"/>`:'';
  $('pendingLayer').innerHTML=`${line}<circle cx="${pending.x}" cy="${pending.y}" r="10" fill="none" stroke="#1d9d70" stroke-width="2" stroke-dasharray="3 3" pointer-events="none"/>`;
}
function renderHeader(){const board=getBoardProfile(project.board);$('lessonTitle').textContent=lesson.title;$('lessonSubtitle').textContent=lesson.subtitle;$('lessonMeta').textContent=`${lesson.level}实验 · ${lesson.concept}`;renderBoardSelect();$('boardRamBadge').textContent=board.ramLabel;$('boardCanvasLabel').textContent=`${board.shortName} · GPIO 教学模拟`;$('circuitSvg').setAttribute('aria-label',board.shortName+' 和元器件电路接线图');
  if($('pinNumberNote')){
    const led=board.builtinLed;
    $('pinNumberNote').textContent=isPiBoard(board.id)?'BCM 编号：GPIO17 = 物理第 11 针':led?`${pinNumberLabel(board.id)} ${led.num} = 板载 LED${led.activeLow?'（低电平点亮）':''}`:`${pinNumberLabel(board.id)} 编号 · 见排针引脚图`;
  }
}
function setEditor(value){$('codeEditor').value=value;source=value;renderCode();}
function highlight(code){
  const tokens=/(#[^\n]*|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:from|import|as|while|for|in|if|elif|else|True|False|None|and|or|not|break|pass|def|return|void|int|using|namespace|setup|loop)\b|\b(?:0x[a-fA-F0-9]+|\d+(?:\.\d+)?)\b|\b(?:print|sleep|range|LED|PWMLED|Button|DigitalInputDevice|Servo|Buzzer|SMBus|Pin|PWM|ADC|pinMode|digitalWrite|digitalRead|analogWrite|analogRead|delay|wiringPiSetupGpio|LED_BUILTIN|printf|cout)\b)/g;
  let output='',last=0;for(const m of code.matchAll(tokens)){output+=escapeHTML(code.slice(last,m.index));let cls=m[0].startsWith('#')||m[0].startsWith('//')?'comment':/^['"]/.test(m[0])?'str':/^\d/.test(m[0])?'num':/^(print|sleep|range|LED|PWMLED|Button|DigitalInputDevice|Servo|Buzzer|SMBus|Pin|PWM|ADC|pinMode|digitalWrite|digitalRead|analogWrite|analogRead|delay|wiringPiSetupGpio|LED_BUILTIN|printf|cout)$/.test(m[0])?'fn':'kw';output+=`<span class="code-${cls}">${escapeHTML(m[0])}</span>`;last=m.index+m[0].length;}return output+escapeHTML(code.slice(last));
}
function renderCode(){const c=$('codeEditor').value;$('codePaint').innerHTML=highlight(c)+'\n';$('lineNumbers').innerHTML=c.split('\n').map((_,i)=>`<span class="${i+1===activeLine&&(!startedSource||startedSource===c)?'executing':''}">${i+1}</span>`).join('\n');syncCodeScroll();}
function syncCodeScroll(){$('codePaint').scrollTop=$('codeEditor').scrollTop;$('codePaint').scrollLeft=$('codeEditor').scrollLeft;$('lineNumbers').scrollTop=$('codeEditor').scrollTop;}
function simplePinList(){
  const key=project.wires.map(w=>w.from.startsWith('pi:')?w.from:w.to.startsWith('pi:')?w.to:'').filter(Boolean).sort().join(',');
  if(simplePinCache&&key===simplePinKey)return simplePinCache;
  simplePinKey=key;
  const pins=[...new Set(project.wires.flatMap(w=>[w.from,w.to]).filter(e=>e.startsWith('pi:')).map(e=>Number(e.split(':')[1])))].sort((a,b)=>a-b);
  const step=Math.min(44,Math.floor(430/Math.max(pins.length,1)));
  simplePinCache=pins.map((p,i)=>({p,y:110+i*step}));
  return simplePinCache;
}
function simplePinPoint(physical){const item=simplePinList().find(x=>x.p===physical);return item?{x:162,y:item.y}:{x:162,y:110};}
function pinPoint(physical){if(simpleView&&project.board!=='xiao_s3')return simplePinPoint(physical);const entry=pinLayout(project.board)[physical-1];return entry?{x:entry.x,y:entry.y}:{x:108,y:248};}
function simpleRailSVG(){
  const list=simplePinList();
  const pads=list.filter(({p})=>PINS[p-1]).map(({p,y})=>{const meta=PINS[p-1];return `<g><rect x="30" y="${y-17}" width="132" height="34" rx="7" fill="#eef4f0" stroke="#c9d9ce"/><circle cx="48" cy="${y}" r="4.5" fill="${COLORS[meta.kind]}"/><text x="59" y="${y+4.5}" font-size="12" fill="#2c5240" font-family="monospace">物理 ${p} · ${meta.label}</text></g>`;}).join('');
  return `<g data-board-id="simple-rail" role="group" aria-label="极简电路图：只显示本课用到的针脚"><text x="30" y="86" class="board-caption">极简电路图 · 只显示用到的针脚</text>${pads}${list.length?'':'<text x="30" y="130" class="svg-sub">还没有接到排针的导线</text>'}</g>`;
}
function boardSVG(){
  if(simpleView&&project.board==='xiao_s3')return '<rect x="214" y="220" width="284" height="320" rx="14" fill="#173e42"/><text x="356" y="205" text-anchor="middle" class="board-caption">Sense · 仅显示接线端子</text>';
  return simpleView?simpleRailSVG():boardDrawingSVG(project.board);
}
function endpointPoint(id){const [owner,t]=id.split(':');if(owner==='pi')return pinPoint(Number(t));const c=project.components.find(c=>c.id===owner);if(!c)return null;const term=COMPONENTS[c.type].terminals.find(v=>v.id===t);return term?{x:c.x+term.x,y:c.y+term.y}:null;}
function endpointName(id){
  if(id.startsWith('pi:')){const p=PINS[Number(id.split(':')[1])-1];return p?`${p.label} · ${p.internal?'图号':'物理'} ${p.physical}`:id;}
  const [owner,term]=id.split(':'),c=project.components.find(c=>c.id===owner),t=c&&COMPONENTS[c.type].terminals.find(t=>t.id===term);
  return `${owner} · ${t?.label||term}`;
}
function npnStateLabel(state){return {on:'导通',off:'截止',unwired:'接线未完整',error:'请检查接线'}[state]||'等待基极信号';}


function componentSVG(c){
  const m=COMPONENTS[c.type],s=result?.components?.[c.id]||{},w=m.width,h=m.height,selected=selection?.type==='component'&&selection.id===c.id;
  let body='',status='';
  if(c.type==='resistor'){body=`<path d="M0 36H28M72 36H100" stroke="#879389" stroke-width="3"/><rect x="25" y="25" width="50" height="23" rx="7" fill="#ddcba4" stroke="#b7a078"/><rect x="34" y="25" width="5" height="23" fill="#d38439"/><rect x="44" y="25" width="5" height="23" fill="#d38439"/><rect x="54" y="25" width="5" height="23" fill="#866142"/><rect x="65" y="26" width="3" height="21" fill="#b3a054"/>`;status=`${Number(c.props.ohms||330).toLocaleString()} Ω`;}
  if(c.type==='led'){
    const color=c.props.color||m.color,light=Math.max(0,Math.min(1,s.brightness||0));
    body=`${light>0?`<circle cx="50" cy="29" r="31" fill="${color}" opacity="${.25+light*.3}" filter="url(#glow)"/>`:''}<path d="M0 48H39V39" class="led-anode-lead" stroke="#bd4a3b" stroke-width="3.5" fill="none"/><path d="M61 39V48H100" class="led-cathode-lead" stroke="#2d6a9f" stroke-width="3.5" fill="none"/><path d="M33 39V24a17 17 0 0 1 34 0v15z" fill="${color}" fill-opacity="${.25+light*.75}" stroke="${color}" stroke-width="2"/><path d="M39 23q0-10 9-11" stroke="#fff" opacity=".5" stroke-width="3" fill="none"/><rect x="30" y="38" width="40" height="5" rx="2" fill="${color}" opacity=".65"/><path d="M65 31V42" stroke="#2d6a9f" stroke-width="3"/><text x="23" y="37" class="led-body-mark led-positive">+</text><text x="77" y="37" class="led-body-mark led-negative">−</text>`;
    status=s.error?'接线异常':`${s.on?'亮':'灭'} · ${(Number(s.currentMa)||0).toFixed(2)} mA`;
  }
  if(c.type==='npn'){
    const active=!!s.on;
    body=`<path d="M42 62V82L16 96V112" stroke="#2d6a9f" stroke-width="4" fill="none"/><path d="M64 62V112" stroke="#8b55b5" stroke-width="4"/><path d="M86 62V82L112 96V112" stroke="#267a53" stroke-width="4" fill="none"/><path d="M29 62V29Q29 5 64 5Q99 5 99 29V62Z" fill="${active?'#295845':'#34483d'}" stroke="#203b2d" stroke-width="2"/><path d="M32 23Q64 5 96 23" stroke="#90aa9a" opacity=".55" fill="none"/><text x="64" y="39" text-anchor="middle" fill="#fff" font-size="18" font-weight="700">NPN</text><text x="64" y="56" text-anchor="middle" fill="#bed8c9" font-size="11">低侧开关</text>${active?'<circle cx="91" cy="16" r="5" fill="#7de3a3"/>':''}`;
    status=npnStateLabel(s.state);
  }
  if(c.type==='rgb_led'){
    const color=s.color||'#aab5ca';
    body=`<path d="M15 94V76L48 60M55 94V60M95 94V60M135 94V76L102 60" fill="none" stroke="#879b8f" stroke-width="3"/><path d="M45 62V33a30 30 0 0 1 60 0v29z" fill="${color}" stroke="#809b88" stroke-width="2"/><path d="M55 31q1-17 17-20" fill="none" stroke="#fff" stroke-width="4" opacity=".6"/><text x="75" y="52" text-anchor="middle" fill="#345043" font-size="13" font-weight="700">RGB</text>`;
    status=`共阴极 · ${(Number(s.currentMa)||0).toFixed(2)} mA`;
  }
  if(c.type==='diode'){
    body=`<path d="M0 40H28M72 40H100" stroke="#879b8f" stroke-width="3"/><rect x="26" y="27" width="48" height="26" rx="7" fill="#b76c46" stroke="#834b34"/><rect x="62" y="27" width="6" height="26" fill="#3b4640"/><text x="50" y="22" text-anchor="middle" font-size="12" fill="#5b7664">K 端有色环</text>`;
    status=`${s.on?'导通':'截止'} · ${(Number(s.currentMa)||0).toFixed(2)} mA`;
  }
  if(c.type==='switch'){
    body=`<path d="M0 50H24M76 50H100" stroke="#879b8f" stroke-width="3"/><rect x="21" y="19" width="58" height="45" rx="6" fill="#7c9384"/><rect x="28" y="26" width="44" height="31" rx="4" fill="#264332"/><rect x="${c.props.closed?49:29}" y="23" width="22" height="37" rx="4" fill="${c.props.closed?'#7ed7a2':'#d6dfd6'}"/><rect data-toggle="${c.id}" x="21" y="17" width="58" height="49" fill="transparent" role="button" tabindex="0" aria-label="切换 ${c.id} 拨动开关" style="cursor:pointer"/>`;
    status=c.props.closed?'闭合 · 点击切换':'断开 · 点击切换';
  }
  if(c.type==='potentiometer'){
    const position=Math.max(0,Math.min(1,Number(c.props.position??.5)));
    body=`<path d="M0 65H30M90 65H120M60 75V100" stroke="#879b8f" stroke-width="3"/><circle cx="60" cy="43" r="35" fill="#5689ad" stroke="#346486" stroke-width="2"/><circle cx="60" cy="43" r="25" fill="#d9e1d8"/><path d="M60 23V44" stroke="#385844" stroke-width="5" stroke-linecap="round" transform="rotate(${-135+position*270} 60 43)"/>`;
    status=`位置 ${Math.round(position*100)}% · ${Number.isFinite(s.wiperVoltage)?s.wiperVoltage.toFixed(2)+' V':'W 悬空'}`;
  }
  if(c.type==='ldr'){
    body=`<path d="M0 55H26M74 55H100" stroke="#879b8f" stroke-width="3"/><circle cx="50" cy="35" r="27" fill="#d8c284" stroke="#b29b5e"/><path d="M33 22h29v8H36v8h28v8H35" stroke="#9b6351" stroke-width="4" fill="none"/>`;
    status=`光照 ${Math.round((Number(c.props.light)||0)*100)}% · ${Math.round(Number(s.resistance)||0).toLocaleString()} Ω`;
  }
  if(m.capability==='wiring'&&!m.protocol){
    const screenColor=m.visual==='lcd'?'#acc58b':'#17303a';
    body=`<rect width="${w}" height="${h}" rx="9" fill="${m.visual==='lcd'?'#527c43':'#3b688b'}" stroke="#284f4d" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="#c8d7ba"/><circle cx="${w-12}" cy="${h-12}" r="4" fill="#c8d7ba"/>`;
    if(m.visual==='matrix')body+=Array.from({length:64},(_,i)=>`<circle cx="${28+i%8*19}" cy="${22+Math.floor(i/8)*19}" r="6" fill="#82938c" opacity=".55"/>`).join('');
    else if(m.visual==='neopixel'&&m.pixels>1)body+=`<circle cx="${w/2}" cy="${h/2}" r="53" fill="none" stroke="#244538" stroke-width="27"/>`+Array.from({length:m.pixels},(_,i)=>`<circle cx="${w/2+53*Math.cos(i*2*Math.PI/m.pixels)}" cy="${h/2+53*Math.sin(i*2*Math.PI/m.pixels)}" r="7" fill="#dce4d9"/>`).join('');
    else if(m.visual==='strip')body+=Array.from({length:m.pixels},(_,i)=>`<rect x="${19+i*(w-40)/m.pixels}" y="30" width="20" height="27" rx="4" fill="#dce4d9" stroke="#88a093"/>`).join('');
    else if(m.visual==='neopixel')body+=`<rect x="${w/2-27}" y="${h/2-27}" width="54" height="54" rx="7" fill="#dce4d9"/><circle cx="${w/2}" cy="${h/2}" r="17" fill="#f5f6e9"/>`;
    else body+=`<rect x="18" y="20" width="${w-36}" height="${h-40}" rx="4" fill="${screenColor}"/><text x="${w/2}" y="${h/2-4}" text-anchor="middle" fill="${m.visual==='lcd'?'#4c683c':'#8eb7c5'}" font-size="16">接线教学</text><text x="${w/2}" y="${h/2+20}" text-anchor="middle" fill="${m.visual==='lcd'?'#4c683c':'#8eb7c5'}" font-size="12">显示驱动未实现</text>`;
    status=s.powered?'供电已连接 · 仅接线':'仅接线学习 · 等待供电';
  }
  if(c.type==='button'){body=`<path d="M0 48H25M75 48H100" stroke="#8d9e90" stroke-width="3"/><rect x="20" y="16" width="60" height="47" rx="6" fill="#b4beb7" stroke="#85998a"/><circle cx="50" cy="37" r="18" fill="${c.props.pressed?'#309c68':'#4c6154'}" stroke="#84998a" stroke-width="3"/><circle cx="50" cy="37" r="11" fill="${c.props.pressed?'#7fd4a3':'#667d6c'}"/><rect data-press="${c.id}" class="press-cap${programState==='running'&&!c.props.pressed?' running':''}" x="20" y="14" width="60" height="50" fill="transparent" role="button" tabindex="0" aria-label="按住 ${c.id} 按钮" style="cursor:pointer"/>`;status=c.props.pressed?'按下 · A/B 接通':'按住试试';}
  if(c.type==='buzzer'){body=`<path d="M0 48H28M72 48H100" stroke="#8d9e90" stroke-width="3"/><ellipse cx="50" cy="37" rx="27" ry="23" fill="#35463b"/><ellipse cx="50" cy="30" rx="27" ry="22" fill="#4f6254"/><circle cx="50" cy="30" r="6" fill="#24362a"/><text x="31" y="33" fill="#b1c8b6" font-size="12">+</text>${s.on?'<path d="M82 13q15 16 0 32M90 6q24 23 0 46" stroke="#72b58b" stroke-width="2" fill="none"/>':''}`;status=s.on?'正在发声（状态示意）':'静音';}
  if(c.type==='servo'){const angle=Number.isFinite(s.angle)?s.angle:90;body=`<path d="M0 66H18M94 66H112M56 75V88" stroke="#7c8e85" stroke-width="3"/><rect x="15" y="29" width="83" height="47" rx="6" fill="#6897be" stroke="#3a6d95" stroke-width="2"/><rect x="25" y="19" width="62" height="25" rx="6" fill="#80aacb"/><circle cx="56" cy="31" r="12" fill="#d0d6ce"/><g transform="rotate(${angle-90} 56 31)"><rect x="50" y="-1" width="12" height="60" rx="6" fill="#f3f0dc" stroke="#a3ab9e"/><circle cx="56" cy="31" r="5" fill="#8a9c92"/><circle cx="56" cy="6" r="2" fill="#c5cabb"/><circle cx="56" cy="52" r="2" fill="#c5cabb"/></g>`;status=s.connected?`${Math.round(angle)}° · 示意角度`:'等待供电与信号';}
  if(c.type==='bme280'){body=`<rect width="150" height="100" rx="7" fill="#426fa3" stroke="#36577c"/><circle cx="15" cy="12" r="4" fill="#c7d3b2"/><circle cx="134" cy="88" r="4" fill="#c7d3b2"/><rect x="55" y="28" width="40" height="40" rx="4" fill="#a5b0b4"/><circle cx="75" cy="48" r="6" fill="#636f76"/><text x="75" y="87" text-anchor="middle" fill="#c8d9e9" font-size="10">BME280 · 0x76</text>`;status=s.connected?'I²C 已连接':'I²C 未连接';}
  if(c.type==='oled'){body=`<rect width="150" height="100" rx="7" fill="#406998"/><rect x="13" y="15" width="124" height="68" rx="3" fill="#142936"/><text x="75" y="42" text-anchor="middle" fill="#91c8d7" font-size="12">SSD1306</text><text x="75" y="62" text-anchor="middle" fill="#689eac" font-size="10">${s.connected?'I²C 地址 0x3C':'等待接线'}</text>`;status='本版支持接线与地址识别';}
  if(c.type==='supply_5v'){body=`<rect x="5" y="5" width="94" height="80" rx="9" fill="#477e77" stroke="#34605a" stroke-width="2"/><rect x="17" y="15" width="69" height="31" rx="4" fill="#dcece0"/><text x="51" y="37" text-anchor="middle" fill="#345c42" font-size="21" font-family="monospace">5.0V</text><text x="51" y="68" text-anchor="middle" fill="#e1eee4" font-size="12">独立舵机供电</text><path d="M99 26H112" stroke="#d97976" stroke-width="4"/><path d="M99 64H112" stroke="#809990" stroke-width="4"/>`;status=s.error?'检查供电接线':s.connected?'5V 有效 · 已共地':'P +5V / N GND';}
  if(c.type==='battery'){body=`<rect x="6" y="8" width="90" height="74" rx="9" fill="#65745b" stroke="#4b604c" stroke-width="2"/><rect x="17" y="18" width="30" height="54" rx="6" fill="#c6bd89"/><rect x="55" y="18" width="30" height="54" rx="6" fill="#d5ca95"/><text x="32" y="38" text-anchor="middle" fill="#645b36" font-size="20">+</text><text x="70" y="61" text-anchor="middle" fill="#645b36" font-size="20">−</text><path d="M96 26H112M96 64H112" stroke="#a5a37a" stroke-width="4"/><text x="51" y="96" font-size="11" text-anchor="middle" fill="#697c5e">独立 6V 电源</text>`;status=s.error?'检查电池连接':'P 正极 / N 负极';}
  if(c.type==='cam_module'){const photoCount=glassesState?.photos||0,rec=!!glassesState?.recording;
    body=`<rect width="170" height="110" rx="9" fill="#3d5a75" stroke="#2c4358" stroke-width="2"/><circle cx="14" cy="12" r="4" fill="#c7d3b2"/><circle cx="156" cy="98" r="4" fill="#c7d3b2"/>
      <g data-glasses-view><rect x="14" y="38" width="142" height="62" rx="4" fill="#9fb9cf" stroke="#55718c"/><rect x="14" y="38" width="142" height="20" fill="#7fa8d0"/><path d="M14 58l24-12 18 10 30-16 34 20 36-14v22H14z" fill="#5f8868"/><path d="M96 58v42" stroke="#7a5b45" stroke-width="6"/><circle cx="96" cy="50" r="15" fill="#4e7d55"/><circle cx="45" cy="72" r="4" fill="#e8e4d2"/><rect data-glasses-flash x="14" y="38" width="142" height="62" fill="#fff" opacity="${Date.now()<glassesState.flashUntil?0.9:0}"/></g>
      <circle cx="26" cy="27" r="12" fill="#1b2a38" stroke="#8fb0cc" stroke-width="3"/><circle cx="26" cy="27" r="5.5" fill="#4d6f8f"/><circle cx="23" cy="24" r="2" fill="#a9c6dd"/>
      <g data-glasses-rec class="${rec?'':'hidden'}"><circle cx="148" cy="16" r="5" fill="#e14b4b" class="rec-blink"/><text x="140" y="31" text-anchor="middle" fill="#ffb1b1" font-size="10">REC</text></g>
      <rect data-glasses-badge x="45" y="18" width="70" height="17" rx="4" fill="#203a52" class="${photoCount>0?'':'hidden'}"/><text data-glasses-photos x="80" y="30" text-anchor="middle" fill="#cfe4f2" font-size="11">${photoCount} 张</text>
      <text x="85" y="97" text-anchor="middle" fill="#c8d9e9" font-size="10">Sense · 第一视角</text>`;
    status=s.error?'检查扩展座':s.ready?`就绪 · ${photoCount} 张照片${rec?' · 录像中':''}`:'等待 B2B / DVP';}
  if(c.type==='sd_card'){const freeMb=Number.isFinite(s.freeMb)?s.freeMb:32768;
    body=`<rect width="170" height="100" rx="9" fill="#7d8f5e" stroke="#5d6e42" stroke-width="2"/><rect x="16" y="22" width="104" height="56" rx="6" fill="#dfd9b8" stroke="#a89f74"/><rect x="24" y="30" width="24" height="40" rx="3" fill="#b7ad7c"/><path d="M52 30v14m0 6v6m0 6v8" stroke="#a89f74" stroke-width="4"/><path d="M60 30v14m0 6v6m0 6v8M68 30v14m0 6v6m0 6v8" stroke="#a89f74" stroke-width="2"/><rect x="82" y="40" width="24" height="20" rx="3" fill="#c8bd88"/><text x="68" y="94" text-anchor="middle" fill="#f0f2dd" font-size="10">TF · ${(freeMb/1024).toFixed(1)} GB 可用</text><text x="44" y="55" text-anchor="middle" fill="#8a8a6a" font-size="10" font-family="monospace">32GB</text>`;
    status=s.mounted?'TF 卡 · 模拟挂载':'检查 SPI / CS';}
  if(c.type==='usb_power'){
    body=`<rect width="156" height="84" rx="10" fill="#205b5c"/><text x="78" y="25" text-anchor="middle" fill="#e1fffc" font-size="14">1S → 5V</text><path d="M20 42H136" stroke="#4e9493"/><text x="78" y="65" fill="#c0efe0" text-anchor="middle" font-size="12">限流 · 防反灌</text>`;
    status=s.on?'VBUS · 5 V':'输出关断';
  }
  if(c.type==='usb_drive'){const freeMb=Number.isFinite(s.freeMb)?s.freeMb:32768;
    body=`<rect width="170" height="100" rx="9" fill="#6f5f92" stroke="#54466f" stroke-width="2"/><rect x="14" y="30" width="98" height="40" rx="5" fill="#d8d2e8" stroke="#a89cc4"/><rect x="112" y="38" width="20" height="24" rx="4" fill="#b8b0cf"/><rect x="112" y="42" width="20" height="5" fill="#8f86ad"/><rect x="112" y="52" width="20" height="5" fill="#8f86ad"/><circle cx="60" cy="50" r="7" fill="#8a7fb5"/><path d="M60 43v14" stroke="#ece6f7" stroke-width="3"/><text x="85" y="54" text-anchor="middle" fill="#5f5480" font-size="9" font-family="monospace">32GB</text><text x="80" y="94" text-anchor="middle" fill="#ece6f7" font-size="10">USB · ${(freeMb/1024).toFixed(1)} GB 可用</text>`;
    status=s.mounted?'U 盘 · 模拟挂载':s.stage||'等待 Host';}
  if(c.type==='lipo_battery'){const level=Math.max(0,Math.min(100,Number(s.level)||0));
    body=`<rect x="6" y="6" width="70" height="64" rx="10" fill="#d9b13b" stroke="#a8842a" stroke-width="2"/><rect x="79" y="26" width="12" height="24" rx="4" fill="#a8842a"/><rect data-lipo-level x="14" y="14" width="${54*level/100}" height="48" rx="6" fill="${level>30?'#8fd28f':'#e07a5f'}"/><path d="M58 14V62M14 38H58" stroke="#f3e6bd" stroke-width="2" opacity=".7"/><text x="41" y="47" text-anchor="middle" fill="#5c4a16" font-size="17" font-weight="700">${Math.round(level)}%</text><path d="M92 22H110" stroke="#d97976" stroke-width="4"/><path d="M92 54H110" stroke="#809990" stroke-width="4"/>`;
    status=s.error?s.error:s.connected?'供电中 · 已共地':'P 正极 / N 负极 · 需共地';}
  if(c.type==='tb6612'){body=`<rect x="9" y="9" width="202" height="202" rx="9" fill="#755998" stroke="#59436f" stroke-width="2"/>${[60,100,140].map(y=>`<path d="M0 ${y}H25M195 ${y}H220" stroke="#d9bd7c" stroke-width="4"/>`).join('')}${[20,80,140,200].map(x=>`<path d="M${x} 0V22M${x} 198V220" stroke="#d9bd7c" stroke-width="4"/>`).join('')}<rect x="64" y="72" width="92" height="60" rx="3" fill="#30343c"/><text x="110" y="96" text-anchor="middle" fill="#cbd3d5" font-size="14">TB6612FNG</text><text x="110" y="117" text-anchor="middle" fill="#9ca8aa" font-size="11">DUAL H-BRIDGE</text><text x="110" y="40" text-anchor="middle" fill="#e3d7ed" font-size="12">逻辑 3.3V / 电机 6V</text><text x="110" y="165" text-anchor="middle" fill="#e3d7ed" font-size="13">A 左轮 · B 右轮</text><circle cx="110" cy="188" r="5" fill="${s.on?'#9ed9a0':'#a391b6'}"/>`;status=s.error?'检查驱动接线':s.enabled?'驱动已使能':'等待 STBY / 供电';}
  if(c.type==='dc_motor'){const direction=(s.speed||0)>=0?1:-1;body=`<path d="M0 30H18M0 70H18" stroke="#9daca1" stroke-width="3"/><rect x="15" y="15" width="60" height="70" rx="9" fill="#e6bd56" stroke="#b99843"/><rect x="66" y="21" width="30" height="59" rx="6" fill="#c2d0cd" stroke="#8eaba3"/><rect x="32" y="10" width="13" height="81" rx="3" fill="#edca71"/><path d="M96 50H112" stroke="#8eaaa0" stroke-width="5"/><circle cx="37" cy="50" r="16" fill="#fff0b8"/><g transform="rotate(${s.on?(runner.time*360*(s.speed||0))%360:0} 37 50)"><path d="M37 36V64M23 50H51" stroke="#a98b3b" stroke-width="2"/></g>${s.on?`<path d="M54 9q15 8 0 16" stroke="#5f8f6d" fill="none" stroke-width="2"/><text x="65" y="15" fill="#5f8f6d" font-size="13">${direction>0?'↻':'↺'}</text>`:''}`;status=s.error?'检查电机接线':`速度 ${Math.round((s.speed||0)*100)}%`;}
  if(c.type==='wheel_encoder'||c.type==='imu_gyro'){
    const encoder=c.type==='wheel_encoder';
    body=`<rect x="8" y="8" width="${w-16}" height="${h-16}" rx="9" fill="${encoder?'#438971':'#82669d'}" stroke="#385e51"/><rect x="58" y="28" width="58" height="42" rx="5" fill="#d5e8de"/><text x="87" y="53" text-anchor="middle" fill="#315c4c" font-size="17" font-weight="700">${encoder?'A / B':'ω z'}</text><text x="${w/2}" y="91" text-anchor="middle" fill="#edf6f0" font-size="12">${encoder?'轮轴计数 · 3.3V':'角速度 · I²C'}</text>`;
    status=s.connected?'反馈接线有效':'请查看反馈接线详图';
  }
  if(c.type==='hc_sr04'){body=`<rect x="3" y="8" width="158" height="66" rx="6" fill="#477f9d" stroke="#34627b" stroke-width="2"/>${[43,121].map(x=>`<circle cx="${x}" cy="40" r="27" fill="#dce4e2" stroke="#a1b4b3" stroke-width="2"/><circle cx="${x}" cy="40" r="20" fill="#729091"/><circle cx="${x}" cy="40" r="14" fill="#94adad" stroke="#536f70" stroke-dasharray="2 2" stroke-width="3"/>`).join('')}${[16,60,104,148].map(x=>`<path d="M${x} 74V90" stroke="#c8b777" stroke-width="4"/>`).join('')}<text x="82" y="73" text-anchor="middle" fill="#deeced" font-size="10">HC-SR04</text>`;status=s.connected?`${Number(s.distanceCm).toFixed(1)} cm`:'检查 5V / TRIG / ECHO 分压';}
  const designView=designComponentSVG(c,s,m);if(designView){body=designView.body;status=designView.status;}
  const statusY=['npn','rgb_led'].includes(c.type)?h+47:['led','diode'].includes(c.type)?h+36:h+23;
  return `<g class="component ${selected?'selected':''}" data-component="${c.id}" transform="translate(${c.x},${c.y})" role="group" aria-label="${escapeHTML(componentName(c))} ${c.id}"><rect class="component-outline" x="-12" y="-26" width="${w+24}" height="${statusY+38}" rx="9" fill="transparent" stroke="transparent"/><text x="${w/2}" y="-12" text-anchor="middle" class="svg-label">${escapeHTML(c.label||c.id)}</text>${body}<text x="${w/2}" y="${statusY}" text-anchor="middle" class="svg-value">${escapeHTML(status)}</text></g>`;
}

function componentTerminalSVG(c,t){
  const m=COMPONENTS[c.type],pending=pendingEndpoint===c.id+':'+t.id;
  let label='',hit='<rect x="-30" y="-25" width="60" height="50" fill="transparent"/>',color='#819888';
  if(['cam_module','sd_card','lipo_battery','usb_drive','usb_power'].includes(c.type))
    hit='<rect x="-14" y="-12" width="28" height="24" fill="transparent"/>';
  if(c.type==='led'||c.type==='diode'){
    const positive=t.id==='A';color=positive?'#bd4a3b':'#2d6a9f';
    hit='<rect x="-45" y="-18" width="90" height="61" fill="transparent"/>';
    label=`<rect x="-44" y="12" width="88" height="28" rx="6" class="polarity-badge ${positive?'positive':'negative'}"/><text y="32" text-anchor="middle" class="polarity-label ${positive?'positive':'negative'}">${positive?'＋ 阳极 A':'− 阴极 K'}</text>`;
  }else if(c.type==='rgb_led'){
    color={R:'#b4444d',G:'#267a53',B:'#2d6a9f',K:'#677880'}[t.id];
    hit='<rect x="-19" y="-13" width="38" height="56" fill="transparent"/>';
    label=`<text y="22" text-anchor="middle" class="transistor-pin-letter" fill="${color}">${t.id}</text><text y="40" text-anchor="middle" class="transistor-pin-role">${{R:'红＋',G:'绿＋',B:'蓝＋',K:'共阴−'}[t.id]}</text>`;
  }else if(c.type==='npn'){
    color={E:'#2d6a9f',B:'#8b55b5',C:'#267a53'}[t.id];
    hit='<rect x="-23" y="-13" width="46" height="61" fill="transparent"/>';
    const role={E:'发射极',B:'基极',C:'集电极'}[t.id];
    label=`<text y="22" text-anchor="middle" class="transistor-pin-letter" fill="${color}">${t.id}</text><text y="41" text-anchor="middle" class="transistor-pin-role">${role}</text>`;
  }else{
    label=`<text x="${t.x===0?-9:t.x===m.width?9:0}" y="${t.y===m.height?17:-9}" text-anchor="${t.x===0?'end':t.x===m.width?'start':'middle'}" class="svg-terminal-label">${escapeHTML(t.label)}</text>`;
  }
  return `<g class="terminal ${c.type==='led'?'led-terminal':c.type==='npn'?'transistor-terminal':''}" data-endpoint="${c.id}:${t.id}" transform="translate(${c.x+t.x} ${c.y+t.y})" tabindex="0" role="button" aria-label="${escapeHTML(c.id+' '+t.label+' 接线端子')}">${hit}<circle r="10" fill="transparent"/><circle r="4.5" fill="#fff" stroke="${pending?'#159364':color}" stroke-width="2.5"/>${label}<title>${escapeHTML(endpointName(c.id+':'+t.id))}</title></g>`;
}

// Route the Sense connector groups out of the sides, not over other pads.
// All paths follow their current endpoints when a component moves.
function senseWire(w,a,b,bend){
  const line=(via)=>'M'+[a,...via,b].map(p=>p.x+' '+p.y).join(' L');
  const column=x=>line([{x:x+bend,y:a.y},{x:x+bend,y:b.y}]);
  if(w.from==='button1:A')return line([{x:15+bend,y:a.y},{x:15+bend,y:447},{x:196,y:447},{x:196,y:b.y}]);
  if(w.from==='r1:A')return column(31);
  if(w.from==='lipo1:P'&&w.to==='pi:15')return column(183);
  if(w.from==='lipo1:N')return column(206);
  if(w.from==='led1:K')return column(196);
  if(w.to==='boost1:IN')return line([{x:202,y:a.y},{x:202,y:603},{x:525+bend,y:603},{x:525+bend,y:b.y}]);
  if(w.to==='usb1:GND')return line([{x:798+bend,y:a.y},{x:798+bend,y:b.y}]);
  if(w.to==='sd1:GND')return line([{x:b.x+38+bend,y:a.y},{x:b.x+38+bend,y:b.y}]);
  if(w.to==='sd1:CS')return line([{x:b.x+20+bend,y:a.y},{x:b.x+20+bend,y:b.y}]);
  if(w.to==='usb1:VCC')return column(772);
  if(w.to==='boost1:GND')return column(550);
  if(w.to.startsWith('cam1:'))return column(540+['VCC','SCCB','DVP','GND'].indexOf(w.to.split(':')[1])*14);
  if(w.to.startsWith('sd1:'))return column(730-['VCC','CMD','D0','CLK'].indexOf(w.to.split(':')[1])*32);
  return column((a.x+b.x)/2);
}

function wirePath(w,i){const a=endpointPoint(w.from),b=endpointPoint(w.to);if(!a||!b)return '';const bd=Number.isFinite(w.bend)?w.bend:0;
  if(project.board==='xiao_s3')return senseWire(w,a,b,bd);
  if(w.from.startsWith('pi:')||w.to.startsWith('pi:')){const p=w.from.startsWith('pi:')?a:b,o=w.from.startsWith('pi:')?b:a;if(simpleView){const sx=Math.sign(o.x-p.x)||1,bx=o.x-sx*46+bd;if(Math.abs(o.y-p.y)<34)return `M${p.x} ${p.y}H${bx}Q${o.x} ${p.y} ${o.x} ${o.y}`;const ey=p.y+Math.sign(o.y-p.y)*30;return `M${p.x} ${p.y}H${bx}Q${o.x} ${p.y} ${o.x} ${ey}V${o.y}`;}const yy=170-(i%6)*15;return `M${p.x} ${p.y}V${yy+14}Q${p.x} ${yy} ${p.x+14} ${yy}H${Math.max(p.x+28,o.x-36+bd)}Q${o.x} ${yy} ${o.x} ${yy+24}V${o.y}`;}return `M${a.x} ${a.y}C${a.x+40+bd} ${a.y},${b.x-40+bd} ${b.y},${b.x} ${b.y}`;}
function placeBendHandle(){
  $('wireLayer').querySelectorAll('[data-bend-handle]').forEach(n=>n.remove());
  if(selection?.type!=='wire'||!legacyWire(selectedWire()))return;
  const p=$('wireLayer').querySelector(`[data-wire="${selection.id}"] .wire-visible`);if(!p)return;
  const len=p.getTotalLength();if(!len)return;
  const mid=p.getPointAtLength(len/2),h=document.createElementNS('http://www.w3.org/2000/svg','circle');
  h.setAttribute('class','wire-bend-handle');h.setAttribute('data-bend-handle',selection.id);h.setAttribute('cx',mid.x);h.setAttribute('cy',mid.y);h.setAttribute('r','7');
  h.innerHTML='<title>左右拖动调整走线 · 数字键 0–9 或下方色点换颜色</title>';
  $('wireLayer').appendChild(h);
}

function supportsWireWaypoints(){return isPiBoard(project.board)&&!simpleView;}
function legacyWire(w){return !supportsWireWaypoints()||!!(w?.bend&&!w.waypoints?.length);}
// Geometry is cached for the whole layout: other component bodies and earlier
// wire routes also influence a path. Simulation frames do not reroute wires.
function calculateWireRoute(w,i,otherRoutes=[]){
  const start=endpointPoint(w.from),end=endpointPoint(w.to);
  if(!start||!end)return {path:'',points:[],segments:[],clear:false,reason:'导线端点不存在。'};
  if(legacyWire(w))return {path:wirePath(w,i),points:[],segments:[],clear:true,reason:''};
  const owners=new Set([w.from.split(':')[0],w.to.split(':')[0]]);
  const obstacles=project.components.filter(c=>!owners.has(c.id)).map(c=>({id:c.id,left:c.x-7,right:c.x+COMPONENTS[c.type].width+7,top:c.y-7,bottom:c.y+COMPONENTS[c.type].height+7}));
  return routeWire({start,end,startPin:w.from.startsWith('pi:')?Number(w.from.slice(3)):null,endPin:w.to.startsWith('pi:')?Number(w.to.slice(3)):null,lane:i,waypoints:w.waypoints||[],obstacles,otherRoutes});
}
function prepareWireRoutes(){
  const key=JSON.stringify([project.board,simpleView,project.components.map(c=>[c.id,c.type,c.x,c.y]),project.wires.map(w=>[w.id,w.from,w.to,w.bend,w.waypoints])]);
  if(key===wireRoutingKey)return;
  const next=new Map(),routed=[];
  // Keep user anchors first so automatic wires can make room for them.
  const wires=project.wires.map((wire,index)=>({wire,index})).sort((a,b)=>Number(!!b.wire.waypoints?.length)-Number(!!a.wire.waypoints?.length)||a.index-b.index);
  for(const {wire,index} of wires){const route=calculateWireRoute(wire,index,routed);next.set(wire.id,route);if(route.clear&&route.points.length)routed.push(route.points);}
  wireRoutingCache=next;wireRoutingKey=key;
}
function wireGeometry(w){prepareWireRoutes();return wireRoutingCache.get(w.id);}
function wireBendHandles(w,route){
  const waypoints=normalizeWireWaypoints(w.waypoints),handles=waypoints.map((point,index)=>({...point,index,key:String(index),isNew:false}));
  if(waypoints.length>=MAX_WIRE_WAYPOINTS||!route?.points?.length)return handles;
  const equal=(a,b)=>Math.abs(a.x-b.x)<.001&&Math.abs(a.y-b.y)<.001;
  const ends=[endpointPoint(w.from),endpointPoint(w.to)].filter(Boolean);
  let next=0,best=null,bestLength=30;
  for(let i=0;i<route.points.length-1;i++){
    const a=route.points[i],b=route.points[i+1];
    while(next<waypoints.length&&equal(a,waypoints[next]))next++;
    const length=Math.hypot(a.x-b.x,a.y-b.y);if(length<=bestLength)continue;
    // A segment can pass the header while having plenty of editable space
    // outside it. Try interior positions before discarding the whole segment.
    for(const ratio of [.5,1/3,2/3,.2,.8,.1,.9]){
      const point={x:a.x+(b.x-a.x)*ratio,y:a.y+(b.y-a.y)*ratio};
      if(point.x<12||point.x>1088||point.y<36||point.y>620)continue;
      if(point.x>=90&&point.x<=487&&point.y>=225&&point.y<=295)continue;
      if([...ends,...waypoints].some(p=>Math.hypot(p.x-point.x,p.y-point.y)<24))continue;
      best={...point,index:next,key:'new',isNew:true};bestLength=length;break;
    }
  }
  return best?[...handles,best]:handles;
}
function selectedWire(){return selection?.type==='wire'?project.wires.find(w=>w.id===selection.id):null;}
function focusWireBend(id,key){$('wireHandleLayer').querySelector(`[data-wire-handle="${CSS.escape(id)}"][data-bend-key="${CSS.escape(String(key))}"]`)?.focus({preventScroll:true});}
function setWireWaypoints(id,waypoints){const index=project.wires.findIndex(w=>w.id===id);if(index>=0)project.wires[index]=withWireWaypoints(project.wires[index],waypoints);}
function checkWireWaypoints(w,waypoints){
  const ends=[endpointPoint(w.from),endpointPoint(w.to)].filter(Boolean);
  if(waypoints.some(p=>p.x>=90&&p.x<=487&&p.y>=225&&p.y<=295))return '排针区域留给真实接线端点，请把折点放在排针外侧。';
  if(waypoints.some(p=>ends.some(end=>Math.hypot(p.x-end.x,p.y-end.y)<16)))return '折点离接线端点太近，请留出端点标记的位置。';
  const candidate=withWireWaypoints(w,waypoints),others=project.wires.filter(other=>other.id!==w.id).map(other=>wireRoutingCache.get(other.id)?.points).filter(Boolean);
  const route=calculateWireRoute(candidate,project.wires.indexOf(w),others);
  return route.clear?'':route.reason;
}
function commitWireWaypoints(w,waypoints,index=null){
  const reason=checkWireWaypoints(w,waypoints);if(reason){toast(reason);return false;}
  if(JSON.stringify(w.waypoints||[])===JSON.stringify(waypoints))return false;
  activeWireBend=index===null?null:{wireId:w.id,index};
  mutate(()=>setWireWaypoints(w.id,waypoints));
  if(index!==null)focusWireBend(w.id,index);return true;
}
function addWireBend(){
  finishWireDrag(true);
  const w=selectedWire();if(!w)return;
  const handle=wireBendHandles(w,wireGeometry(w)).find(h=>h.isNew);
  if(!handle){toast(w.waypoints?.length>=MAX_WIRE_WAYPOINTS?'每根导线最多保留 12 个折点。':'这根导线没有足够的空白线段，请先移动元件。');return;}
  const points=normalizeWireWaypoints(w.waypoints);points.splice(handle.index,0,{x:handle.x,y:handle.y});
  commitWireWaypoints(w,points,handle.index);
}
function removeWireBend(id,index){
  finishWireDrag(true);
  const w=project.wires.find(w=>w.id===id);if(!w||!Number.isInteger(index)||!w.waypoints?.[index])return;
  const points=normalizeWireWaypoints(w.waypoints);points.splice(index,1);
  // Removing an anchor is always allowed, including a layout blocked by a
  // subsequently moved component. The remaining path reports its own status.
  activeWireBend=null;mutate(()=>setWireWaypoints(w.id,points));
  const remaining=project.wires.find(item=>item.id===id),handles=wireBendHandles(remaining,wireGeometry(remaining));
  const next=handles.find(handle=>handle.index===index&&!handle.isNew)||handles.at(-1);
  if(next)focusWireBend(id,next.key);else $('wireLayer').querySelector(`[data-wire="${CSS.escape(w.id)}"]`)?.focus({preventScroll:true});
}
function restoreAutomaticWire(id){
  finishWireDrag(true);
  const w=project.wires.find(w=>w.id===id);if(!w?.waypoints?.length)return;
  activeWireBend=null;mutate(()=>setWireWaypoints(id,[]));toast('已恢复这根导线的自动布线，可撤销。');
}
function optimizeWireLayout(){
  finishWireDrag(true);if(!project.wires.length)return;
  pendingEndpoint=null;wirePointer=null;activeWireBend=null;
  const manual=project.wires.filter(w=>w.waypoints?.length||w.bend).length;
  if(manual)mutate(()=>{project.wires=project.wires.map(w=>{const auto=resetWireWaypoints(w);delete auto.bend;return auto;});});
  else{wireRoutingKey='';renderCircuit();renderInspector();}
  const blocked=[...wireRoutingCache.values()].filter(route=>!route.clear).length;
  toast(`已重新布置 ${project.wires.length} 根导线${manual?`，清除 ${manual} 根线的手动折点（可撤销）`:''}。${blocked?`${blocked} 根线仍需移开重叠元件。`:'连接端点保持不变。'}`);
}
function startWireDrag(event,handle){
  if(wireDrag||event.button!==0||!event.isPrimary)return;
  const w=project.wires.find(w=>w.id===handle.dataset.wireHandle);if(!w)return;
  const descriptor=wireBendHandles(w,wireGeometry(w)).find(h=>h.key===handle.dataset.bendKey);if(!descriptor)return;
  event.preventDefault();event.stopPropagation();clearTimeout(saveTimer);
  const pointer=svgPoint(event);
  wireDrag={wireId:w.id,pointerId:event.pointerId,descriptor,start:pointer,original:normalizeWireWaypoints(w.waypoints),snapshot:clone(project),moved:false,blocked:'',invalidPoint:null};
  activeWireBend=descriptor.isNew?null:{wireId:w.id,index:descriptor.index};
  handle.focus({preventScroll:true});$('circuitSvg').setPointerCapture(event.pointerId);
}
function moveWireDrag(event){
  const d=wireDrag;if(!d||event.pointerId!==d.pointerId)return;
  event.preventDefault();const p=svgPoint(event),dx=p.x-d.start.x,dy=p.y-d.start.y;
  if(!d.moved&&Math.hypot(dx,dy)<3)return;
  const step=event.shiftKey?1:5,point={x:Math.max(WIRE_LAYOUT_BOUNDS.minX,Math.min(WIRE_LAYOUT_BOUNDS.maxX,Math.round((d.descriptor.x+dx)/step)*step)),y:Math.max(WIRE_LAYOUT_BOUNDS.minY,Math.min(WIRE_LAYOUT_BOUNDS.maxY,Math.round((d.descriptor.y+dy)/step)*step))};
  const w=project.wires.find(w=>w.id===d.wireId);if(!w){finishWireDrag(true);return;}
  const points=normalizeWireWaypoints(d.original);if(d.descriptor.isNew)points.splice(d.descriptor.index,0,point);else points[d.descriptor.index]=point;
  const reason=checkWireWaypoints(w,points);
  d.blocked=reason;d.invalidPoint=reason?point:null;
  if(!reason){setWireWaypoints(w.id,points);d.moved=true;activeWireBend={wireId:w.id,index:d.descriptor.index};}
  renderCircuit();
}
function finishWireDrag(cancel=false){
  const d=wireDrag;if(!d)return;
  wireDrag=null;
  if($('circuitSvg').hasPointerCapture(d.pointerId))$('circuitSvg').releasePointerCapture(d.pointerId);
  const w=project.wires.find(w=>w.id===d.wireId);
  if(w&&cancel){setWireWaypoints(w.id,d.original);activeWireBend=null;}
  else if(w&&JSON.stringify(d.original)!==JSON.stringify(w.waypoints||[])){undoStack.push(d.snapshot);if(undoStack.length>40)undoStack.shift();redoStack=[];}
  scheduleSave();updateHistoryButtons();renderCircuit();renderInspector();
  if(d.blocked&&!cancel)toast(d.blocked+' 已保留上一个可用位置。');
  if(cancel){
    const key=d.descriptor.isNew?'new':d.descriptor.index;
    focusWireBend(d.wireId,key);
    if(!$('wireHandleLayer').contains(document.activeElement))$('wireLayer').querySelector(`[data-wire="${CSS.escape(d.wireId)}"]`)?.focus({preventScroll:true});
  }else if(d.moved)focusWireBend(d.wireId,d.descriptor.index);
}
function wireBendKeydown(event,handle){
  if(wireDrag&&['Delete','Backspace','Enter',' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();return true;}
  const w=project.wires.find(w=>w.id===handle.dataset.wireHandle);if(!w)return;
  const descriptor=wireBendHandles(w,wireGeometry(w)).find(h=>h.key===handle.dataset.bendKey);if(!descriptor)return;
  if(event.key==='Delete'||event.key==='Backspace'){
    event.preventDefault();if(!descriptor.isNew)removeWireBend(w.id,descriptor.index);return true;
  }
  if(event.key==='Enter'||event.key===' '){event.preventDefault();if(descriptor.isNew)addWireBend();return true;}
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  if(!delta)return false;
  event.preventDefault();if(wireDrag)return true;
  const step=event.shiftKey?1:5,point={x:Math.max(WIRE_LAYOUT_BOUNDS.minX,Math.min(WIRE_LAYOUT_BOUNDS.maxX,descriptor.x+delta[0]*step)),y:Math.max(WIRE_LAYOUT_BOUNDS.minY,Math.min(WIRE_LAYOUT_BOUNDS.maxY,descriptor.y+delta[1]*step))};
  const points=normalizeWireWaypoints(w.waypoints);if(descriptor.isNew)points.splice(descriptor.index,0,point);else points[descriptor.index]=point;
  commitWireWaypoints(w,points,descriptor.index);return true;
}
function selectWire(id){
  if(!project.wires.some(w=>w.id===id))return;
  if(selection?.id!==id)activeWireBend=null;
  selection={type:'wire',id};pendingEndpoint=null;wirePointer=null;setBenchView('circuit');renderCircuit();renderInspector();
}
function renderWireFocus(){
  const w=selectedWire();
  const points=w?[w.from,w.to].map(endpoint=>({endpoint,point:endpointPoint(endpoint)})).filter(item=>item.point):[];
  $('wireFocusLayer').innerHTML=points.map(({point})=>`<circle cx="${point.x}" cy="${point.y}" r="7" fill="none" stroke="#fffdf4" stroke-width="5"/><circle cx="${point.x}" cy="${point.y}" r="7" fill="none" stroke="${w.color}" stroke-width="2.5"/>`).join('');
  const handles=w&&!legacyWire(w)?wireBendHandles(w,wireGeometry(w)):[];
  $('wireHandleLayer').innerHTML=handles.map(h=>`<g class="wire-bend-handle ${h.isNew?'new-bend':''} ${activeWireBend?.wireId===w.id&&activeWireBend.index===h.index&&!h.isNew?'is-active':''}" data-wire-handle="${w.id}" data-bend-key="${h.key}" transform="translate(${h.x} ${h.y})" tabindex="0" role="button" aria-label="${h.isNew?'拖动添加折点':`调整折点 ${h.index+1}`}，位置 ${Math.round(h.x)}，${Math.round(h.y)}，方向键移动，Shift 微调，Delete 移除" aria-describedby="wireEditHelp"><circle r="18" fill="transparent"/><rect x="-6" y="-6" width="12" height="12" rx="3"/><text y=".5" text-anchor="middle" dominant-baseline="central">${h.isNew?'+':h.index+1}</text><title>${h.isNew?'拖动此处添加折点':`折点 ${h.index+1} · 拖动微调`}</title></g>`).join('')+(wireDrag?.invalidPoint?`<circle cx="${wireDrag.invalidPoint.x}" cy="${wireDrag.invalidPoint.y}" r="9" fill="#fff4ef" stroke="#b85442" stroke-width="2" stroke-dasharray="3 2" pointer-events="none"/>`:'');
  const summary=$('wireSelectionSummary');summary.hidden=!w||legacyWire(w)||benchView!=='circuit';
  const text=w?`已选导线：${endpointName(w.from)} ↔ ${endpointName(w.to)} · ${w.waypoints?.length?`手动布局，${w.waypoints.length} 个折点`:'自动布线'}。圆环是实际连接端点。`:'';
  if($('wireSelectionText').textContent!==text)$('wireSelectionText').textContent=text;
  $('addWireBendBtn').disabled=!handles.some(h=>h.isNew);
  $('autoWireBtn').disabled=!w?.waypoints?.length;
  $('removeWireBendBtn').disabled=!w||activeWireBend?.wireId!==w.id||!w.waypoints?.[activeWireBend.index];
  const warning=wireDrag?.blocked||(w?wireGeometry(w).reason:'')||'';
  $('wireLayoutWarning').hidden=!warning;if($('wireLayoutWarning').textContent!==warning)$('wireLayoutWarning').textContent=warning;
  $('optimizeWiresBtn').disabled=!supportsWireWaypoints()||!project.wires.length;
}
function renderCircuit(){
  const focused=$('circuitSvg').contains(document.activeElement)?document.activeElement:null;
  const focusedEndpoint=focused?.closest('[data-endpoint]')?.dataset.endpoint,focusedWire=focused?.closest('[data-wire]')?.dataset.wire;
  const focusedHandle=focused?.closest('[data-wire-handle]')?.dataset;
  syncRoverSensor();result=circuit.evaluate();mechanismWorld.step(0,result);$('boardLayer').innerHTML=themeApply(boardSVG());
  $('cameraLayer').innerHTML=cameraConnectionSVG(project);
  prepareWireRoutes();
  $('wireLayer').innerHTML=project.wires.map(w=>{const {path}=wireRoutingCache.get(w.id),label=escapeHTML(endpointName(w.from)+' — '+endpointName(w.to));return `<g data-wire="${w.id}" tabindex="0" role="button" aria-label="查看导线：${label}"><path class="wire-visible ${selection?.type==='wire'&&selection.id===w.id?'wire-selected':''}" d="${path}" stroke="${w.color}"/><path class="wire-hit" d="${path}"><title>${label}</title></path></g>`;}).join('');
  $('componentLayer').innerHTML=themeApply(project.components.map(componentSVG).join(''));
  if(selection?.type==='wire'&&selectedWire()&&legacyWire(selectedWire()))requestAnimationFrame(placeBendHandle);
  const piTerminals=PINS.map(meta=>{const p=boardPinInfo(project.board,meta);const pos=pinPoint(p.physical),v=result.pins?.[p.physical],selected=selection?.type==='pin'&&selection.id===p.physical;
    if(simpleView&&!simplePinList().some(x=>x.p===p.physical))return '';
    if(isPiBoard(project.board)){const label=p.physical;return `<g class="terminal" data-endpoint="pi:${p.physical}" transform="translate(${pos.x} ${pos.y})" tabindex="0" role="button" aria-describedby="pinTooltip" aria-label="${p.internal?'图号':'物理'} ${p.physical}，${p.label}${p.functions.length?'，'+p.functions.join('，'):''}"><rect x="-9" y="${p.physical%2?-10:-25}" width="18" height="${p.physical%2?43:36}" fill="transparent"/><circle r="8" fill="transparent" stroke="${selected?'#fff':'transparent'}" stroke-width="2"/><rect x="-4" y="-4" width="8" height="8" rx="${p.physical===1?0:1}" fill="${COLORS[p.kind]}" stroke="${v?.level?'#dbffe9':'#bdcba9'}" stroke-width="${v?.level?2:1}"/>${simpleView?'':`<text y="${p.physical%2?26:-13}" text-anchor="middle" font-size="9" fill="${p.physical%2?'#c1d9c5':'#789380'}" font-family="monospace">${label}</text>`}<title>${escapeHTML(endpointName('pi:'+p.physical))}</title></g>`;}
    const side=pinLayout(project.board)[p.physical-1]?.side||'right',tx=side==='left'?-14:14;
    return `<g class="terminal" data-endpoint="pi:${p.physical}" transform="translate(${pos.x} ${pos.y})" tabindex="0" role="button" aria-label="${p.internal?'图号':'物理'} ${p.physical}，${p.label}${p.functions.length?'，'+p.functions.join('，'):''}"><rect x="-12" y="-12" width="24" height="24" fill="transparent"/><circle r="9" fill="transparent" stroke="${selected?'#fff':'transparent'}" stroke-width="2"/><rect x="-4" y="-4" width="8" height="8" rx="1" fill="${COLORS[p.kind]}" stroke="${v?.level?'#dbffe9':'#bdcba9'}" stroke-width="${v?.level?2:1}"/>${simpleView&&project.board!=='xiao_s3'?'':`<text x="${tx}" y="4" text-anchor="${side==='left'?'end':'start'}" font-size="10" fill="${v?.level?'#d8e9dd':'#9fb4a6'}" font-family="monospace">${escapeHTML(p.label)}</text>`}<title>${escapeHTML(endpointName('pi:'+p.physical))}</title></g>`;}).join('');
  const terminals=project.components.flatMap(c=>COMPONENTS[c.type].terminals.map(t=>componentTerminalSVG(c,t))).join('');
  $('terminalLayer').innerHTML=themeApply(piTerminals+terminals);
  renderWireFocus();
  if(focusedHandle)focusWireBend(focusedHandle.wireHandle,wireDrag?.moved&&wireDrag.wireId===focusedHandle.wireHandle?wireDrag.descriptor.index:focusedHandle.bendKey);
  else if(focusedEndpoint)$('terminalLayer').querySelector(`[data-endpoint="${CSS.escape(focusedEndpoint)}"]`)?.focus({preventScroll:true});
  else if(focusedWire)$('wireLayer').querySelector(`[data-wire="${CSS.escape(focusedWire)}"]`)?.focus({preventScroll:true});
  renderPendingWire();
  const cameraCount=cameraConnections(project).connections.length;
  $('projectCounts').textContent=`${project.components.length} 个元件 · ${project.wires.length} 根导线${cameraCount?' · '+cameraCount+' 个相机接口设计':''}`;
  renderDiagnostics();renderConnections();updateRunControls();renderRover();renderPractice();renderCamera(result);
  const builtin=$('boardLayer').querySelector('[data-builtin-led]');
  if(builtin){const num=Number(builtin.dataset.builtinLed),activeLow=builtin.dataset.activeLow==='1',pinState=result.pins?.[pinByNumber(num)?.physical],on=activeLow?!pinState?.duty:!!pinState?.duty;builtin.querySelector('circle').setAttribute('fill',on?'#ffd97a':theme==='dark'?'#2b4d3f':'#12302a');builtin.querySelector('circle').setAttribute('stroke',on?'#e9b64d':theme==='dark'?'#1c382e':'#0e241f');}
}

function updateRunControls(){
  const error=programState==='error';
  $('runBtn').innerHTML=runtimeMode!=='program'?'<span>▶</span> 运行程序':runner.running&&source!==startedSource?'<span>▶</span> 重新运行':runner.running&&!runner.paused?'<span>Ⅱ</span> 暂停':runner.running?'<span>▶</span> 继续':'<span>▶</span> 运行';
  $('runStatus').textContent=error?'程序错误':result?.fault?'接线异常':runner.running?runner.paused?'已暂停':runtimeMode==='manual'?'正在试车':runtimeMode==='mechanism'?'正在试动':'正在运行':programState==='completed'?runtimeMode==='mechanism'?'动作完成 · 保持输出':'已完成':'就绪';
  $('runStatus').className=`run-status ${error||result?.fault?'error':runner.running&&!runner.paused?'running':''}`;
  $('elapsed').textContent=`仿真时间 ${Number(runner.time||0).toFixed(2)} s`;
  $('stopBtn').disabled=programState==='idle';
}
function renderLogs(){
  logsDirty=false;
  $('logCount').textContent=logs.length;
  $('consoleOutput').innerHTML=logs.length?logs.map(l=>`<div class="log-line log-${l.type}"><span class="log-time">${l.time.toFixed(2).padStart(6,'0')} s</span><span>${escapeHTML(l.message)}</span></div>`).join(''):'<div class="console-empty">程序的 print() 输出会出现在这里。<br>点击「运行」，开始你的实验。</div>';
  $('consoleOutput').scrollTop=$('consoleOutput').scrollHeight;
}
function renderDiagnostics(){
  const bindingError=roverBindingError()||mechanismBindingError(),diagnostics=[...(result?.diagnostics||[]),...(bindingError?[{severity:'error',code:roverWorld.enabled?'ROVER_BINDING':'MECHANISM_BINDING',message:bindingError}]:[])];$('diagnosticCount').textContent=diagnostics.length;
  const key=JSON.stringify(diagnostics);if(key===lastDiagnosticKey)return;lastDiagnosticKey=key;
  $('diagnosticsOutput').innerHTML=diagnostics.length?diagnostics.map(d=>`<div class="diagnostic ${d.severity}"><span class="diagnostic-icon">${d.severity==='error'?'!':d.severity==='warning'?'△':'i'}</span><span>${escapeHTML(d.message)}</span></div>`).join(''):'<div class="diagnostic info"><span class="diagnostic-icon">✓</span><span>当前模型未发现接线问题。真实硬件的供电能力与模块参数仍需单独核对。</span></div>';
}
function renderConnections(){
  const focused=$('connectionsOutput').contains(document.activeElement)?document.activeElement:null;
  const focusedWire=focused?.dataset.selectWire,focusedDelete=focused?.dataset.deleteWire;
  const cameras=cameraConnections(project).connections;
  const wires=project.wires.map(w=>{const pins=[w.from,w.to].filter(endpoint=>isPiBoard(project.board)&&endpoint.startsWith('pi:')).map(endpoint=>pinNumberingInfo(Number(endpoint.slice(3))));return `<div class="connection-row ${selection?.type==='wire'&&selection.id===w.id?'is-selected':''}"><span class="connection-color" style="background:${w.color}"></span><button class="connection-select" data-select-wire="${w.id}" aria-label="查看导线：${escapeHTML(endpointName(w.from)+' 到 '+endpointName(w.to))}">${escapeHTML(endpointName(w.from))} <small>连接</small> ${escapeHTML(endpointName(w.to))}${pins.length?`<small class="connection-code">${pins.map(p=>escapeHTML(p.isGpio?`${p.label} 的代码参数：${p.bcm}`:`${p.label}：电源 / 地，不填写 GPIO 编号`)).join('；')}</small>`:''}</button><button class="connection-delete" data-delete-wire="${w.id}" aria-label="删除 ${escapeHTML(endpointName(w.from)+' 到 '+endpointName(w.to))} 的导线">×</button></div>`;}).join('');
  const interfaces=cameras.map(connection=>`<div class="camera-connection-row ${connection.status}"><button data-camera-open="${escapeHTML(connection.componentId)}">${escapeHTML(connection.componentId)} · ${escapeHTML(connection.portLabel||'未分配接口')}</button><strong>${cameraStatusLabel(connection.status)}</strong><small>${escapeHTML(connection.cable)}</small></div>`).join('');
  $('connectionsOutput').innerHTML=wires+interfaces||'<div class="console-empty">还没有连接。GPIO 器件点击端子接线；摄像头在观察面板选择专用接口。</div>';
  if(focusedWire)$('connectionsOutput').querySelector(`[data-select-wire="${CSS.escape(focusedWire)}"]`)?.focus({preventScroll:true});
  else if(focusedDelete)$('connectionsOutput').querySelector(`[data-delete-wire="${CSS.escape(focusedDelete)}"]`)?.focus({preventScroll:true});
}
function cameraStatusLabel(status){return {assigned:'设计已连接',unassigned:'未分配',conflict:'接口占用冲突',incompatible:'接口不兼容'}[status]||'检查接口';}
function selectCamera(id){selection={type:'component',id};pendingEndpoint=null;wirePointer=null;setBenchView('circuit');renderCircuit();renderInspector();scrollWorkspaceTo($('inspectorBody'),{block:'nearest'});}
function showConsole(tab){currentConsole=tab;['log','diagnostics','connections'].forEach(t=>{$(t==='log'?'consoleOutput':`${t}Output`).hidden=t!==tab;$(`${t}Tab`).classList.toggle('active',t===tab);});$('clearLogBtn').hidden=tab!=='log';}
function renderPinout(){
  const board=getBoardProfile(project.board),pins=PINS.map(p=>boardPinInfo(board.id,p));
  const pi=isPiBoard(board.id);
  $('pinoutPanel').innerHTML=`<div class="pinout-header"><strong>${escapeHTML(board.shortName)} · ${board.pinModel||PINS.length+' 针排针'}</strong><span>${pi?'左奇数 / 右偶数 · ':''}${escapeHTML(board.ioController)}</span></div><div class="pinout-table">${pins.map(p=>`<button class="pinout-cell ${selection?.type==='pin'&&selection.id===p.physical?'selected':''}" data-pin="${p.physical}" style="--pin-color:${COLORS[p.kind]}" title="${escapeHTML(p.note)}"><span class="physical">${p.physical}</span><span class="pin-kind"></span><strong>${p.label}</strong><span class="pin-func">${pi?p.kind==='gpio'?`代码参数 ${p.num}${p.functions.length?' · ':''}`:'电源 / 地 · 无代码 GPIO':''}${escapeHTML(p.functions.join(' / '))}</span></button>`).join('')}</div>${pi?`<p class="observation-copy" style="margin-top:15px">两代沿用相同 BCM / 逻辑 GPIO 编号与物理针位。复用标签按当前主板显示；本实验的 PWM 行为不表示启用了硬件 PWM。SPI / UART 仅标注，完整复用配置以主板手册为准。</p>${board.id==='pi5'?'<p class="pinout-board-note">Pi 5 的 GPIO 由 RP1 管理；默认 /dev/serial0 在独立调试口。物理 8 / 10（GPIO14 / 15）用于串口时需配置 RP1 UART。</p>':''}`:`<p class="observation-copy" style="margin-top:15px">${board.id==='xiao_s3'?escapeHTML(board.headerNote):'代码使用 '+escapeHTML(pinNumberLabel(board.id))+'，特殊针脚不作为普通 GPIO 使用。'}</p>`}`;
}
function property(label,value,id=''){return `<div class="property"><span>${label}</span><strong ${id?`id="${id}"`:''}>${escapeHTML(value)}</strong></div>`;}
function pinNumberingCardHTML(physical){
  if(!isPiBoard(project.board))return '';
  const pin=pinNumberingInfo(physical);
  return `<div class="pin-numbering-card"><div class="inspector-grid">${property('排针物理位置',`第 ${pin.physical} 针`)}${property('代码编号（BCM）',pin.isGpio?pin.bcm:'无 · 电源 / 地')}</div><p>${escapeHTML(pin.explanation)}</p>${pin.isGpio?`<p class="pin-code-example">gpiozero 写法示例：<code>${escapeHTML(pin.codeExample)}</code><small>这是编号写法，须按实际器件选用对应类。</small></p>`:''}</div>`;
}
function projectPinNumberingHTML(){
  const numbers=[...new Set(project.wires.flatMap(w=>[w.from,w.to]).filter(endpoint=>endpoint.startsWith('pi:')).map(endpoint=>Number(endpoint.slice(3))))].sort((a,b)=>a-b);
  const pins=(numbers.length?numbers:[11,12,13,17]).map(pinNumberingInfo);
  return `<h3>${numbers.length?'当前接线的针脚与代码编号':'常用针脚编号示例'}</h3><div class="pin-numbering-table-wrap"><table class="pin-numbering-table"><thead><tr><th>物理位置</th><th>GPIO / 电源功能</th><th>gpiozero 整数参数</th></tr></thead><tbody>${pins.map(pin=>`<tr><td>第 ${pin.physical} 针</td><td>${escapeHTML(pin.label)}</td><td>${pin.isGpio?`<code>${pin.bcm}</code>`:'无 · 电源 / 地'}</td></tr>`).join('')}</tbody></table></div>${numbers.length?'<p class="observation-copy">按当前导线生成；不表示源码已使用这些 GPIO，也不代替接线检查。</p>':'<p class="observation-copy">当前没有接到排针的导线，上表仅为编号示例。</p>'}`;
}
function pinNumberingGuideHTML(){
  return `<section class="pin-numbering-guide"><h3>排针位置和代码编号怎样对应？</h3><p><strong>物理编号</strong>是排针上的第 1–40 个位置；<strong>BCM / GPIO 编号</strong>是程序控制的 GPIO 名称。两代主板的这组对应关系相同。</p><div class="pin-numbering-example">物理第 11 针 <span>→</span> GPIO17 <span>→</span> <code>LED(17)</code></div><p>本实验常用的 <code>gpiozero</code> 在传入整数时使用 BCM 编号。因此 <code>LED(11)</code> 指的是 GPIO11（物理第 23 针）。物理第 17 针则是 3.3V 电源，并不是 GPIO17。</p>${projectPinNumberingHTML()}<details class="pin-numbering-alternatives"><summary>RPi.GPIO 的 BCM / BOARD 模式</summary><p>编号由 <code>GPIO.setmode(...)</code> 决定。以下是同一个物理第 11 针的两种独立写法：</p><pre>GPIO.setmode(GPIO.BCM)\nGPIO.setup(17, GPIO.OUT)</pre><pre>GPIO.setmode(GPIO.BOARD)\nGPIO.setup(11, GPIO.OUT)</pre><p>不要在一段程序中混用两种模式。GPIO Zero 也支持显式的 <code>"BOARD11"</code> 名称；课程统一使用 BCM 整数，便于对照。模式说明不代表原 RPi.GPIO 支持 Pi 5 实机。</p></details><p class="pin-numbering-sources">依据：${PIN_NUMBERING_SOURCES.map(item=>`<a href="${escapeHTML(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(item.title||item.label)}</a>`).join(' · ')}</p></section>`;
}
function showPinNumbering(){if(!isPiBoard(project.board)){setBenchView('pinout');return;}openDialog('针脚与代码编号',pinNumberingGuideHTML(),'接线与 Python 对照');}
function showPinTooltip(terminal){
  const endpoint=terminal?.dataset.endpoint;if(!isPiBoard(project.board)||!endpoint?.startsWith('pi:')){$('pinTooltip').hidden=true;return;}
  const pin=pinNumberingInfo(Number(endpoint.slice(3))),tooltip=$('pinTooltip');
  tooltip.innerHTML=`<strong>物理第 ${pin.physical} 针 · ${escapeHTML(pin.label)}</strong><br>${pin.isGpio?`代码 BCM <strong>${pin.bcm}</strong> · <code>${escapeHTML(pin.codeExample)}</code>`:'电源 / 地针脚，没有代码 GPIO 编号'}`;
  tooltip.hidden=false;
  const wrap=$('canvasWrap'),canvas=wrap.getBoundingClientRect(),anchor=terminal.getBoundingClientRect();
  tooltip.style.left=wrap.scrollLeft+Math.max(8,Math.min(wrap.clientWidth-tooltip.offsetWidth-8,anchor.left-canvas.left-12))+'px';
  tooltip.style.top=wrap.scrollTop+Math.max(8,Math.min(wrap.clientHeight-tooltip.offsetHeight-8,anchor.top-canvas.top-tooltip.offsetHeight-10))+'px';
}
function renderInspector(){
  syncWirePalette();
  if(!selection){$('inspectorTitle').textContent='实验观察';$('selectionKind').textContent='GUIDE';$('inspectorBody').innerHTML=`<p class="observation-lead">${escapeHTML(lesson.goals[0])}</p><p class="observation-copy">${escapeHTML(lesson.explanation)}</p>${isPiBoard(project.board)?`<div class="pin-numbering-reminder">物理第 11 针 → GPIO17 → 代码参数 17<button data-pin-numbering>查看当前项目编号对照</button></div>`:''}<div class="mini-tags">${lesson.concept.split(' · ').map(c=>`<span class="mini-tag">${escapeHTML(c)}</span>`).join('')}</div>`;return;}
  if(selection.type==='pin'){
    const p=boardPinInfo(project.board,PINS[selection.id-1]);$('inspectorTitle').textContent=`${p.label} · ${p.internal?'网络图号':'物理针脚'} ${p.physical}`;$('selectionKind').textContent='PIN INSPECTOR';
    const desc=p.senseNet?'请按板卡丝印和接口名称连接':p.kind==='gnd'?'GND 为电路公共参考地。':p.kind==='power5'?'5V 电源针脚。GPIO 输入不耐 5V，请勿直接连接。':p.kind==='power3'?'3.3V 电源针脚，用于适配的低功耗外设。':p.kind==='adc'?`模拟输入针脚，可用 ${p.num} 在代码中做数字输入；模拟读取见 ${boardLanguages(project.board).includes('python')?'machine.ADC':'analogRead'}。`:p.kind==='special'?'这是复位 / 使能 / 基准等专用针脚，只展示位置，不参与实验接线。':p.num===null?`参考针脚，代码中不使用编号。`:`代码使用 ${pinNumberLabel(project.board)} ${p.num}${p.note&&p.note.includes('低电平')?'（低电平点亮）':''}。`;
    $('inspectorBody').innerHTML=`${pinNumberingCardHTML(p.physical)}<div class="inspector-grid">${property('实时电压','—','liveVoltage')}${property('引脚模式','—','liveMode')}</div><p class="observation-copy" style="margin-top:9px">${escapeHTML(desc)}</p><p class="observation-copy">${escapeHTML(p.controller+" · "+p.note)}</p>${p.functions.length?`<div class="mini-tags">${p.functions.map(f=>`<span class="mini-tag">${escapeHTML(f)}</span>`).join('')}</div>`:''}`;updateInspectorLive();return;
  }
  if(selection.type==='wire'){
    if(legacyWire(selectedWire())){
      const w=project.wires.find(w=>w.id===selection.id);if(!w){selection=null;renderInspector();return;}$('inspectorTitle').textContent='导线连接';$('selectionKind').textContent='WIRE';$('inspectorBody').innerHTML=`<p class="observation-lead">${escapeHTML(endpointName(w.from))}</p><p class="observation-copy">连接到 ${escapeHTML(endpointName(w.to))}</p><div class="property-input"><label for="wireColorInput">导线颜色</label><input id="wireColorInput" type="color" value="${w.color}" data-wire-color></div><div class="mini-tags"><span class="mini-tag">理想导线 · 双向导通</span><span class="mini-tag">拖动线上圆点调整走线</span></div><button class="delete-component" data-delete-wire="${w.id}">删除这根导线</button>`;return;
    }
    const w=project.wires.find(w=>w.id===selection.id);if(!w){selection=null;renderInspector();return;}const route=wireGeometry(w);$('inspectorTitle').textContent='导线连接';$('selectionKind').textContent='WIRE';$('inspectorBody').innerHTML=`<p class="observation-lead">${escapeHTML(endpointName(w.from))}</p><p class="observation-copy">连接到 ${escapeHTML(endpointName(w.to))}</p><div class="wire-layout-card"><strong>${w.waypoints?.length?`手动布局 · ${w.waypoints.length} 个折点`:'自动布线'}</strong><p>拖动绿色 ＋ 添加折点，拖动实心方块调整位置。圆环标记两个实际接线端点。</p><p>方向键每次移动 5；Shift + 方向键微调 1。Delete 删除当前折点，Esc 取消当前拖动。</p><p>移动元件时，手动折点留在原位；可用「恢复自动布线」重新整理这一根线。</p></div>${[w.from,w.to].filter(endpoint=>endpoint.startsWith('pi:')).map(endpoint=>pinNumberingCardHTML(Number(endpoint.slice(3)))).join('')}<p class="observation-copy">导线在图上交叉不会自动接通。布线调整只影响显示路径。</p>${route.clear?'':`<p class="wire-layout-note">${escapeHTML(route.reason)}</p>`}<div class="property-input"><label for="wireColorInput">导线颜色</label><input id="wireColorInput" type="color" value="${w.color}" data-wire-color></div><div class="mini-tags"><span class="mini-tag">理想导线 · 双向导通</span></div><button class="delete-component" data-delete-wire="${w.id}">删除这根导线</button>`;return;
  }
  const c=project.components.find(c=>c.id===selection.id);if(!c){selection=null;renderInspector();return;}const m=COMPONENTS[c.type],s=result?.components?.[c.id]||{};$('inspectorTitle').textContent=`${componentName(c)} · ${c.id}`;$('selectionKind').textContent='COMPONENT';
  let content=`<p class="observation-copy">${escapeHTML(m.description)}</p><div class="property-input"><label for="componentLabelInput">元件名称</label><input id="componentLabelInput" data-component-label type="text" maxlength="48" value="${escapeHTML(c.label||'')}" placeholder="${escapeHTML(catalogById.get(c.catalogId)?.name||m.label)}"></div>`;
  if(m.capability==='digital-input')content+=`<button id="sensorTriggerButton" class="press-component ${c.props.triggered?'pressed':''}" data-sensor-toggle="${c.id}" aria-pressed="${!!c.props.triggered}">${escapeHTML(m.interaction.label)}：${c.props.triggered?'已触发，点击取消':'未触发，点击触发'}</button><div class="inspector-grid">${property('供电',m.power.voltage+' V')}${property('实际输出','—','liveSensorOutput')}${property('输入连接','—','liveSensorConnection')}${property('传感器状态','—','liveSensorState')}</div><label class="sensor-polarity"><input type="checkbox" data-prop="activeLow" ${c.props.activeLow?'checked':''}>低电平表示触发</label><p class="observation-copy">手动输入仅改变感应器状态；程序还需要 VCC、GND 和 OUT 正确接线。${c.props.activeLow?'低有效通常配合 DigitalInputDevice(pin, pull_up=True)。':'高有效通常配合 DigitalInputDevice(pin, pull_up=False)。'} 切换极性后请同步修改代码。</p>`;
  if(m.interfaceKind){
    const connection=cameraConnections(project).connections.find(item=>item.componentId===c.id);
    const ports=(isPiBoard(project.board)?cameraPorts(project.board):[]).filter(port=>port.kind===m.interfaceKind),current=c.props.port||'auto';
    const choices=[{id:'auto',label:'自动分配可用接口'},{id:'none',label:'暂不连接'},...ports];
    if(!choices.some(port=>port.id===current))choices.push({id:current,label:current+'（当前主板不可用）'});
    content+=`<div class="property-input"><label for="cameraPortSelect">主板专用接口</label><select id="cameraPortSelect" data-camera-port>${choices.map(port=>`<option value="${escapeHTML(port.id)}" ${port.id===current?'selected':''}>${escapeHTML(port.label)}</option>`).join('')}</select></div><div class="inspector-grid">${property('分配结果',cameraStatusLabel(connection?.status))}${property('连接位置',connection?.portLabel||'—')}</div><div class="model-scope-note camera-scope"><strong>接口与排线设计</strong><p>${escapeHTML(connection?.cable||'请选择兼容接口。')}</p><p>${escapeHTML(connection?.note||'接口设计不检测实物；图像输入请打开视觉感知。')}</p><button type="button" class="button small" data-open-vision>打开视觉感知</button></div>`;
  }
  if(c.type==='led')content+=`<div class="lead-legend"><span class="lead-chip positive"><strong>左脚 ＋</strong>阳极 A</span><span class="lead-chip negative"><strong>右脚 −</strong>阴极 K</span></div><p class="observation-copy">本图固定左 A、右 K；实物请按长短脚、外壳标记或数据手册确认。</p><div class="inspector-grid" style="margin-top:10px">${property('平均电流','—','liveCurrent')}${property('亮度 / 状态','—','liveComponentState')}</div><div class="property-input"><label for="ledColorInput">发光颜色</label><input id="ledColorInput" type="color" value="${c.props.color||m.color}" data-prop="color"></div>`;
  if(c.type==='npn')content+=`<div class="lead-legend three"><span class="lead-chip emitter"><strong>左 E</strong>发射极</span><span class="lead-chip base"><strong>中 B</strong>基极</span><span class="lead-chip collector"><strong>右 C</strong>集电极</span></div><p class="observation-copy">E 接公共地，B 经限流电阻接 GPIO，C 接负载。E-B-C 是本模型的教学脚序，实物以具体型号为准。</p><div class="inspector-grid" style="margin-top:10px">${property('开关状态','—','liveComponentState')}${property('基极电流 IB','—','liveBaseCurrent')}${property('集电极电流 IC','—','liveCollectorCurrent')}${property('集射电压 VCE','—','liveVce')}</div><p class="observation-copy" style="margin-top:8px">仅模拟 NPN 低侧数字开关，不验证模拟放大、高频响应或实际负载能力。</p>`;
  if(c.type==='rgb_led')content+=`<div class="lead-legend"><span class="lead-chip positive"><strong>R / G / B</strong>三个独立阳极</span><span class="lead-chip negative"><strong>K 公共阴极</strong>接 GND</span></div><p class="observation-copy">每个颜色各串联一只限流电阻，再接各自的 GPIO。可用三个 LED 或 PWMLED 控制；这是共阴型。</p><div class="inspector-grid" style="margin-top:10px">${property('各通道电流','—','liveRgb')}${property('总电流','—','liveCurrent')}</div>`;
  if(c.type==='diode')content+=`<div class="lead-legend"><span class="lead-chip positive"><strong>左 A</strong>阳极</span><span class="lead-chip negative"><strong>右 K</strong>阴极 / 色环端</span></div><div class="inspector-grid">${property('电流','—','liveCurrent')}${property('状态','—','liveComponentState')}</div>`;
  if(c.type==='switch')content+=`<button class="press-component" data-toggle="${c.id}">${c.props.closed?'已闭合，点击断开':'已断开，点击闭合'}</button><p class="observation-copy">两端保持式开关，无正负极。也可以点击画布上的拨杆。</p>`;
  if(c.type==='potentiometer')content+=`<div class="property-input"><label for="positionInput">滑动位置（0 靠 B / 1 靠 A）</label><input id="positionInput" type="range" min="0" max="1" step="0.01" value="${c.props.position??.5}" data-prop="position"></div><div class="property-input"><label for="potOhmsInput">总电阻（Ω）</label><input id="potOhmsInput" type="number" min="1" max="1000000" step="100" value="${c.props.ohms||10000}" data-prop="ohms"></div><div class="inspector-grid">${property('W 对地电压','—','liveWiper')}</div><p class="observation-copy">W 是中间滑动端。树莓派 GPIO 只读数字电平；本版没有内建或外接 ADC。</p>`;
  if(c.type==='ldr')content+=`<div class="property-input"><label for="lightInput">教学光照（暗 → 亮）</label><input id="lightInput" type="range" min="0" max="1" step="0.01" value="${c.props.light??.5}" data-prop="light"></div><div class="inspector-grid">${property('当前电阻','—','liveResistance')}</div><p class="observation-copy">1kΩ～100kΩ 的教学映射，不代表照度单位或真实光敏器件的校准。</p>`;
  if(m.capability==='wiring')content+=`<div class="model-scope-note"><strong>接线学习 · 驱动未实现</strong><p>${m.protocol?'可以练习供电和协议线；没有传感测量值、单总线时序或 I²C 地址应答。':'可以练习端子与供电连接。本元件不会显示程序图像、解码总线或响应地址扫描。'}</p></div><div class="inspector-grid">${property('教学供电',m.power.voltage+' V')}${property('供电状态','—','liveComponentState')}</div><p class="observation-copy">端子排列是本图教学约定，实物以具体模块说明为准。</p>`;
  if(c.type==='resistor')content+=`<div class="property-input"><label for="resistanceInput">电阻值（Ω）</label><input id="resistanceInput" type="number" min="1" max="1000000" step="10" value="${c.props.ohms||330}" data-prop="ohms"></div><p class="observation-copy">无正负极。可试试 330Ω、1kΩ，比较 LED 电流。</p>`;
  if(c.type==='button')content+=`<button class="press-component ${c.props.pressed?'pressed':''}" id="inspectorPress" data-press="${c.id}">按住按钮</button><p class="observation-copy">按住持续导通 A / B；单击相当于短按一下。程序运行时按住，LED 会亮。</p>`;
  if(c.type==='servo')content+=`<div class="inspector-grid" style="margin-top:10px">${property('示意角度','—','liveAngle')}${property('连接状态','—','liveComponentState')}</div><p class="observation-copy" style="margin-top:8px">实物舵机需核对独立供电、共地和脉宽校准。</p>`;
  if(c.type==='buzzer')content+=`<div class="inspector-grid" style="margin-top:10px">${property('状态','—','liveComponentState')}</div><p class="observation-copy">声音用图形状态表示，浏览器不播放音频。</p>`;
  if(c.type==='bme280')content+=`<div class="inspector-grid" style="margin-top:10px">${property('I²C 地址','0x76')}${property('连接状态','—','liveComponentState')}</div><p class="observation-copy" style="margin-top:8px">本版读取芯片 ID（0xD0 → 0x60），未实现温湿度测量与补偿驱动。</p>`;
  if(c.type==='oled')content+=`<div class="inspector-grid" style="margin-top:10px">${property('I²C 地址','0x3C')}${property('连接状态','—','liveComponentState')}</div><p class="observation-copy" style="margin-top:8px">支持接线识别和地址探测。本版未实现屏幕绘图指令。</p>`;
  if(['cam_module','usb_drive','sd_card','usb_power','lipo_battery'].includes(c.type)){
    const props={...m.defaults,...c.props};
    const checks={present:'已插入 U 盘',host:'Host 已启动，PHY 可用',enumerated:'设备已枚举',msc:'MSC 驱动已绑定',fat:'FAT 分区已挂载',writable:'可写入',enabled:'升压输出开启',protected:c.type==='usb_power'?'限流及防反灌有效':'电芯保护有效',isolated:'板端 VBUS 已隔离',overcurrent:'模拟过流'};
    content+=`<div class="inspector-grid">${property('模拟状态','—','liveComponentState')}${property('实时观察','—','liveSense')}</div>`;
    content+=`<p id="senseIssue" class="observation-copy">${escapeHTML(s.error||"")}</p>`;
    if('freeMb' in props)content+=`<div class="property-input"><label>设置剩余 MB<input type="number" min="0" max="32768" step="0.01" data-prop="freeMb" value="${(s.freeMb??0).toFixed(2)}"></label></div>`;
    if('level' in props)content+=`<div class="property-input"><label>设置电量 %<input type="number" min="0" max="100" step="1" data-prop="level" value="${Math.round(s.level??0)}"></label></div>`;
    if(c.type!=='cam_module')content+='<p class="observation-copy">以下为模拟条件。可取消选中测试故障。</p>';
    for(const [key,label] of Object.entries(checks))if(key in props)
      content+=`<label style="display:block;margin:8px 0"><input type="checkbox" data-prop="${key}" ${props[key]===true?'checked':''}> ${label}</label>`;
    content+='<p class="observation-copy">容量估算按 0.45 MB/张、0.45 MB/秒计算。实机须测连续写入和供电压降。</p>';
  }
  if(c.type==='supply_5v')content+=`<div class="lead-legend"><span class="lead-chip positive"><strong>P +5V</strong>接舵机 VCC</span><span class="lead-chip negative"><strong>N GND</strong>与 Pi / 舵机共地</span></div><div class="inspector-grid">${property('模型电压','5 V')}${property('连接状态','—','liveComponentState')}</div><p class="observation-copy">独立供电，不将正极并接 Pi 电源针。模型只检查连接与电压，不验证电源电流容量、舵机堵转电流或电压跌落。</p>`;
  if(c.type==='battery')content+=`<div class="lead-legend"><span class="lead-chip positive"><strong>P 正极</strong>接驱动器 VM</span><span class="lead-chip negative"><strong>N 负极</strong>与 Pi / 驱动器共地</span></div><div class="inspector-grid">${property('模型电压','6 V')}${property('连接状态','—','liveComponentState')}</div><p class="observation-copy">本课的电机电源固定为 6V。树莓派自身用独立稳压电源；不计算电池剩余电量与电机电流。</p>`;
  if(c.type==='tb6612')content+=`<div class="inspector-grid" style="margin-top:10px">${property('驱动状态','—','liveComponentState')}${property('A / B 归一化速度','—','liveDrive')}</div><p class="observation-copy">VCC=3.3V、VM=独立 6V；GND 共地且 STBY 为高才能驱动。课程将 PWMA/PWMB 接 3.3V，Motor 在 IN 方向脚输出 PWM。端子分组是教学示意，以实物模块丝印确认。</p>`;
  if(c.type==='dc_motor')content+=`<div class="inspector-grid" style="margin-top:10px">${property('速度指令','—','liveMotorSpeed')}${property('驱动连接','—','liveComponentState')}</div><p class="observation-copy">M1→O1、M2→O2 为正向；交换两线会反向。这个百分比不是转速测量，也不能据此推算真实电流或转矩。</p>`;
  if(c.type==='hc_sr04')content+=`<div class="inspector-grid" style="margin-top:10px">${property('前方距离','—','liveDistance')}${property('ECHO 分压高电平','—','liveEcho')}</div><p class="observation-copy">5V 供电；ECHO → 330Ω → GPIO24 → 470Ω → GND，分压高电平约 2.94V。${roverWorld.enabled?'小车场景根据障碍位置提供距离。':'没有小车场景时，下方距离是手动教学输入。'}</p>${!roverWorld.enabled?`<div class="property-input"><label for="distanceInput">模拟距离（cm）</label><input id="distanceInput" type="number" min="0" max="200" step="1" value="${Number(c.props.distanceCm??100)}" data-prop="distanceCm"></div>`:''}`;
  content+=`<button class="delete-component" data-delete-component="${c.id}">移除元件及其连线</button>`;$('inspectorBody').innerHTML=content;updateInspectorLive();
}
function updateInspectorLive(){
  if(selection?.type==='pin'){
    const v=result?.pins?.[selection.id];
    if($('liveVoltage'))$('liveVoltage').textContent=Number.isFinite(v?.voltage)?`${v.voltage.toFixed(2)} V`:'悬空 / 未定义';
    if($('liveMode'))$('liveMode').textContent={in:'输入',out:'输出',power:'电源',gnd:'接地',unconfigured:'未配置'}[v?.mode]||v?.mode||'未配置';
  }
  if(selection?.type==='component'){
    const c=project.components.find(c=>c.id===selection.id),s=result?.components?.[selection.id];if(!c||!s)return;
    if($('liveSensorOutput'))$('liveSensorOutput').textContent=s.outputLevel===null||s.outputLevel===undefined?'高阻 / 无有效输出':s.outputLevel?'高电平 · 3.3 V':'低电平 · 0 V';
    if($('liveSensorConnection'))$('liveSensorConnection').textContent=s.connected?'已连接输入 GPIO':'检查接线与输入配置';
    if($('liveSensorState'))$('liveSensorState').textContent=result?.fault?'接线异常':!s.powered?'未正确供电':s.triggered?'已触发':'未触发';
    if($('liveCurrent'))$('liveCurrent').textContent=s.currentValid===false?'过流，已截断':`${(Number(s.currentMa)||0).toFixed(2)} mA`;
    if($('liveAngle'))$('liveAngle').textContent=s.connected?`${Math.round(s.angle??90)}°`:'—';
    if($('liveComponentState'))$('liveComponentState').textContent=c.type==='led'?`${Math.round((s.brightness||0)*100)}% · ${s.on?'亮':'灭'}`:c.type==='npn'?npnStateLabel(s.state):c.type==='diode'?s.on?'导通':'截止':COMPONENTS[c.type].capability==='wiring'?s.powered?'供电已连接':'未正确供电':c.type==='buzzer'?s.on?'响':'静音':s.connected?'已连接':'未连接';
    if($('senseIssue'))$('senseIssue').textContent=s.error||'';
    if($('liveSense')){
      $('liveComponentState').textContent=s.error?s.stage||'检查接线':s.mounted?'模拟挂载':s.ready?(glassesState.recording?'录像中':'就绪'):s.on?'供电中':'关闭';
      $('liveSense').textContent=Number.isFinite(s.freeMb)?s.freeMb.toFixed(2)+' MB':Number.isFinite(s.level)?s.level.toFixed(1)+'%':c.type==='cam_module'?glassesState.photos+' 张 · '+glassesState.recordSeconds.toFixed(1)+' s':s.on?'5 V':'断开';
    }
    if($('liveBaseCurrent'))$('liveBaseCurrent').textContent=Number.isFinite(s.baseCurrentMa)?`${s.baseCurrentMa.toFixed(2)} mA`:'—';
    if($('liveCollectorCurrent'))$('liveCollectorCurrent').textContent=Number.isFinite(s.collectorCurrentMa)?`${s.collectorCurrentMa.toFixed(2)} mA`:'—';
    if($('liveVce'))$('liveVce').textContent=Number.isFinite(s.vce)?`${s.vce.toFixed(2)} V`:'—';
    if($('liveRgb'))$('liveRgb').textContent=['R','G','B'].map(k=>`${k} ${(Number(s.channels?.[k]?.currentMa)||0).toFixed(1)}`).join(' / ')+' mA';
    if($('liveWiper'))$('liveWiper').textContent=Number.isFinite(s.wiperVoltage)?`${s.wiperVoltage.toFixed(2)} V`:'悬空 / 未定义';
    if($('liveResistance'))$('liveResistance').textContent=`${Math.round(Number(s.resistance)||0).toLocaleString()} Ω`;
    if($('liveMotorSpeed'))$('liveMotorSpeed').textContent=`${Math.round((s.speed||0)*100)}%`;
    if($('liveDrive'))$('liveDrive').textContent=`${Math.round((s.channels?.A?.speed||0)*100)}% / ${Math.round((s.channels?.B?.speed||0)*100)}%`;
    if($('liveDistance'))$('liveDistance').textContent=s.connected?`${Number(s.distanceCm).toFixed(1)} cm`:'检查接线 / 程序配置';
    if($('liveEcho'))$('liveEcho').textContent=Number.isFinite(s.echoVoltage)?`${s.echoVoltage.toFixed(2)} V`:'未连接';
    if($('liveComponentState')&&['tb6612','dc_motor','battery','supply_5v'].includes(c.type))$('liveComponentState').textContent=s.error?'检查接线':c.type==='tb6612'?s.enabled?'已使能':'待机 / 未供电':s.connected?'已连接':'未连接';
    if($('inspectorPress'))$('inspectorPress').classList.toggle('pressed',!!c.props.pressed);
  }
}

function renderAll(){setBenchView(benchView);renderSidebar();renderHeader();renderCustomDesignBar();renderCircuit();renderPinout();renderInspector();renderLogs();renderCode();if(benchView==='board')renderBoardPanel();updateHistoryButtons();}

function chooseEndpoint(endpoint){
  if(endpoint.startsWith('pi:'))selection={type:'pin',id:Number(endpoint.split(':')[1])};else selection={type:'component',id:endpoint.split(':')[0]};
  if(!pendingEndpoint){pendingEndpoint=endpoint;wirePointer=endpointPoint(endpoint);$('wireHint').textContent=`起点：${endpointName(endpoint)} · 点击另一个引脚连接 · Esc 取消`;}
  else if(pendingEndpoint===endpoint){pendingEndpoint=null;wirePointer=null;$('wireHint').textContent='已取消接线 · 点击引脚重新开始';}
  else{
    const from=pendingEndpoint;pendingEndpoint=null;wirePointer=null;
    if(project.wires.some(w=>w.from===from&&w.to===endpoint||w.to===from&&w.from===endpoint))toast('这两个端子已经连接。');
    else mutate(()=>project.wires.push({id:`w_${Date.now()}_${Math.random().toString(36).slice(2,6)}`,from,to:endpoint,color:wireColor}));
    $('wireHint').textContent='已连接 · 点击任一引脚继续接线';
  }
  renderCircuit();renderPinout();renderInspector();
}
function addComponent(type,point=null,catalogId=null){
  const meta=COMPONENTS[type],entry=catalogById.get(catalogId);if(!meta)return;
  if(project.components.length>=60){toast('本教学实验台最多支持 60 个元件。');return;}
  const i=project.components.length;let id=`${type}${i+1}`;while(project.components.some(c=>c.id===id))id+='a';
  const x=Math.max(15,Math.min(1050-meta.width,point?point.x-meta.width/2:630+(i%2)*190));
  const y=Math.max(60,Math.min(590-meta.height,point?point.y-meta.height/2:110+(i%3)*145));
  mutate(()=>project.components.push({id,type,...(entry?{catalogId:entry.id}:{}),x,y,props:{...clone(meta.defaults),...(entry?.props||{})}}));
  selection={type:'component',id};pendingEndpoint=null;wirePointer=null;setBenchView('circuit');renderCircuit();renderInspector();if(!point)scrollWorkspaceTo($('circuitSvg'),{block:'center'});
  toast(`已添加${entry?.name||meta.label}，${meta.interfaceKind?'在下方观察面板选择主板接口。':'点击引脚即可接线。'}`);
}
function toggleSwitch(id){const c=project.components.find(c=>c.id===id&&c.type==='switch');if(!c)return;mutate(()=>c.props.closed=!c.props.closed);selection={type:'component',id};renderInspector();}
function toggleSensor(id){const c=project.components.find(c=>c.id===id&&COMPONENTS[c.type].capability==='digital-input');if(!c)return;selection={type:'component',id};mutate(()=>c.props.triggered=!c.props.triggered);}

function removeWire(id){mutate(()=>project.wires=project.wires.filter(w=>w.id!==id));if(selection?.type==='wire'&&selection.id===id){selection=null;renderInspector();}}
function removeComponent(id){mutate(()=>{project.components=project.components.filter(c=>c.id!==id);project.wires=project.wires.filter(w=>!w.from.startsWith(id+':')&&!w.to.startsWith(id+':'));});selection=null;renderInspector();}
function setTool(value){finishWireDrag(true);tool=value;pendingEndpoint=null;wirePointer=null;if(tool==='wire'&&selection?.type==='wire')selection=null;$('selectTool').classList.toggle('active',tool==='select');$('wireTool').classList.toggle('active',tool==='wire');$('wireHint').textContent=tool==='wire'?'依次点击两个端子创建导线 · 0–9 换色 · Esc 取消':'拖动元件移动 · 点击引脚直接接线';renderCircuit();renderInspector();}
function svgPoint(event){const pt=$('circuitSvg').createSVGPoint();pt.x=event.clientX;pt.y=event.clientY;return pt.matrixTransform($('circuitSvg').getScreenCTM().inverse());}
function overCircuit(event){const r=$('circuitSvg').getBoundingClientRect();return !$('canvasWrap').hidden&&event.clientX>=r.left&&event.clientX<=r.right&&event.clientY>=r.top&&event.clientY<=r.bottom;}
function moveCatalogDrag(event){
  const d=catalogDrag;if(!d||event.pointerId!==d.pointerId)return;
  if(!d.moved&&Math.hypot(event.clientX-d.startX,event.clientY-d.startY)<6)return;
  event.preventDefault();
  if(!d.moved){
    d.moved=true;pendingEndpoint=null;wirePointer=null;d.button.classList.add('dragging');$('circuitTab').click();scrollWorkspaceTo($('circuitSvg'),{block:'center'});
    const entry=catalogById.get(d.id);d.ghost=document.createElement('div');d.ghost.className='catalog-drag-preview';d.ghost.setAttribute('aria-hidden','true');d.ghost.innerHTML=`${partIcon(entry.type,entry.props,COMPONENTS[entry.type])}<span>${escapeHTML(entry.name)}</span>`;document.body.append(d.ghost);
  }
  d.ghost.style.left=`${event.clientX+14}px`;d.ghost.style.top=`${event.clientY+14}px`;
  $('canvasWrap').classList.toggle('is-dropping',overCircuit(event));
}
function finishCatalogDrag(event,commit=false){
  const d=catalogDrag;if(!d||(event?.pointerId!==undefined&&event.pointerId!==d.pointerId))return;
  catalogDrag=null;d.ghost?.remove();d.button.classList.remove('dragging');$('canvasWrap').classList.remove('is-dropping');
  if(d.button.hasPointerCapture(d.pointerId))d.button.releasePointerCapture(d.pointerId);
  if(d.moved){suppressCatalogClickUntil=performance.now()+400;if(commit&&overCircuit(event)){const entry=catalogById.get(d.id);addComponent(entry.type,svgPoint(event),entry.id);}}
}
function press(id,value,sampledAt=performance.now()){
  const c=project.components.find(c=>c.id===id&&c.type==='button');
  if(!c)return;
  if(value){clearTimeout(pressTimers.get(id));pressTimers.delete(id);}
  const edge=cameraActive()&&id==='button1'&&!!c.props.pressed!==value;
  c.props.pressed=value;circuit.setProject(project);
  // Sample both edges at event time. Waiting for the next animation frame
  // can turn a 2000 ms press into 1980 ms on a variable-rate display.
  // Only wake the stock program's 10 ms poll. User programs keep their sleeps.
  if(edge&&runner.running&&!runner.paused&&startedSource===lesson.code){
    const now=Math.max(lastFrame,sampledAt);
    const elapsed=Math.min((now-lastFrame)/1000,.25);
    lastFrame=now;
    if(runner.wait?.kind==='sleep')runner.wait=null;
    try{advanceSimulation(elapsed);}catch(error){handleRuntimeError(error);}
  }
  if(edge&&value)cameraDownAt=runner.time;
  dirty=true;renderCircuit();updateInspectorLive();
}

function openDialog(title,body,eyebrow='PI LAB'){$('dialogTitle').textContent=title;$('dialogEyebrow').textContent=eyebrow;$('dialogBody').innerHTML=body;$('infoDialog').showModal();}
function showGuide(){openDialog(lesson.title,`<p>${escapeHTML(lesson.subtitle)}</p><h3>这一课学什么</h3><ul>${lesson.goals.map(g=>`<li>${escapeHTML(g)}</li>`).join('')}</ul>${isPiBoard(project.board)?pinNumberingGuideHTML():''}<h3>动手做一遍</h3><ol class="guide-steps">${lesson.steps.map(s=>`<li>${escapeHTML(s)}</li>`).join('')}</ol><h3>它为什么这样工作</h3><p>${escapeHTML(lesson.explanation)}</p><h3>迁移到真实树莓派</h3><div class="note">${escapeHTML(lesson.realWorld)}</div>`,lesson.concept);}
function showHelp(){openDialog('这台实验室能模拟什么',`<p>从「我的设计」新建独立设计，连接摄像头和数字感应器，在「视觉感知」检查取景与识别结果。编码器反馈导航通过测距和轮速模拟定位，不能代替实机验证。</p><p>Pi Lab 是 <strong>树莓派 4B / Pi 5、Arduino UNO、ESP32、STM32 Blue Pill 与 Raspberry Pi Pico · GPIO 学习实验台</strong>。你可以切换主板、修改接线和代码，观察引脚电平、元件状态与错误诊断。</p><table><thead><tr><th>已实现</th><th>范围</th></tr></thead><tbody><tr><td>多主板排针</td><td>树莓派 40 针 BCM 编号；Uno D0–D13 / A0–A5；ESP32 GPIO；Pico GP；Blue Pill PA/PB/PC 编号，含电源、地、模拟与专用针脚</td></tr><tr><td>Python 教学运行器</td><td>直接解释当前代码，支持所列的 gpiozero、RPi.GPIO、smbus2 与 machine（ESP32 / Pico 的 MicroPython）子集</td></tr><tr><td>C / C++ 教学运行器</td><td>wiringPi 风格 GPIO（pinMode、digitalWrite、softPwmWrite、wiringPiI2CReadReg8 等）与 printf / cout 输出；Arduino 风格 setup()/loop()、analogWrite/analogRead、LED_BUILTIN；代码区右上角切换语言，核心 GPIO 课程提供多语言示例</td></tr><tr><td>电路模型</td><td>数字 GPIO、LED / RGB LED、电阻 / 二极管、按钮 / 开关、电位器 / 光敏电阻、PWM 平均效果、舵机与 NPN 低侧开关</td></tr><tr><td>眼镜相机供电</td><td>第 24 课模拟 5 V Type-C 接入、CC 下拉、单节锂电池充放电和保护。电流、续航、20% 停录与保护联锁均需实机验证。</td></tr><tr><td>小车与寻路</td><td>TB6612、电池、直流电机、超声波测距；差速控制、反应避障、Python A* 已知地图导航</td></tr><tr><td>机械与生活应用</td><td>独立 5V 供电、机械夹爪、按钮夹爪、感应道闸、双轴云台、光控夜灯、门磁报警、RGB 混色</td></tr><tr><td>视觉巡线</td><td>车载虚拟相机 pi_lab.camera：画面、黑线位置、色块与二维码读数，配合差速控制完成巡线</td></tr><tr><td>I²C 入门</td><td>BME280 芯片 ID、设备接线与地址探测；OLED 接线与地址识别</td></tr></tbody></table><h3>如何切换主板</h3><p>顶部“主板版本”可选 Raspberry Pi 4B / Pi 5、Arduino UNO、ESP32、STM32 Blue Pill 或 Raspberry Pi Pico。切换会停止运行、复位 GPIO 并取消未完成接线，保留元件、导线、代码与参数；可撤销 / 重做。Pi 两代共用标准 40 针位置；其他开发板的排针、编号与电平互不相同，切换后请重新核对接线。</p><p>打开“主板与实机”查看差异、当前实际直连导线、源码迁移提示和终端命令，也可下载操作说明。4GB 只标注树莓派的目标 RAM 配置，不分配或模拟内存。</p><h3>元件库与接线</h3><p>打开元件库可搜索名称、型号和引脚，按类别筛选。拖入画布可按落点摆放，点击卡片也能添加。直接点击一个引脚开始拉线，再点击另一个引脚完成；Esc 取消。</p><p>画布左下角是 10 种导线颜色（数字键 0–9 快捷切换），点击「线」接线时即可换色；点选已连接的导线后，可以改它的颜色，也可以左右拖动线上的圆点手柄调整走线路径，改动随实验自动保存。</p><p>“功能模拟”表示有对应教学行为；“接线与识别”仅实现所述身份读取；“接线学习”提供端子和供电练习，显示屏和 NeoPixel 类的新模型尚未实现图像或数据驱动。</p><h3>元件引脚怎么看</h3><p>LED 固定左脚为 ＋ 阳极 A、右脚为 − 阴极 K。NPN 三极管显示左 E 发射极、中 B 基极、右 C 集电极；E 接公共地、B 经电阻接控制信号、C 接负载。三极管不能简单按正负两极理解，实物的排列需要按具体型号数据手册确认。</p><h3>模型边界</h3><p>本版不启动任何真实 CPU、操作系统或固件；没有终端 Shell、pip、USB 枚举、HDMI 输出或完整 SPI / UART 仿真。车载摄像头是教学虚拟相机（pi_lab.camera），渲染小车前方的场景并给出简化读数，不模拟真实光学、图像传感器或二维码硬件。Python 是明确列出能力的教学子集，不是完整 CPython / MicroPython；C / C++ 同样是教学子集（wiringPi 的 main() 或 Arduino 的 setup()/loop()，不支持指针、数组与宏），用于学习 GPIO 控制思路，不等价于真实编译环境。小车、机械与应用场景课程依赖 pi_lab 教学接口，暂只提供 Python。电路采用简化模型，不能验证实物的启动电流、功率、温升或精确时序。NPN 本版只支持低侧数字开关，不模拟 PNP、线性放大和高频特性。</p><p>蜂鸣器以图形显示状态。BME280 仅用于识别芯片，OLED 仅用于接线 / 地址实验，不会假装完成未实现的测量或绘图指令。</p><h3>小车场景的边界</h3><p>小车的位置只随实际接线后的电机输出改变。前方测距由场景生成，再通过正确接线的超声波接口读取。A* 代码运行在编辑器中；pi_lab.arena 提供已知地图与理想位置，不代表真实硬件已经具备定位、SLAM 或相机识别。视觉巡线课的 pi_lab.camera 画面同样来自教学渲染，不是摄像头驱动。场景未模拟惯性、轮胎打滑、供电衰减与精确超声脉冲时序。</p><h3>机械与应用场景的边界</h3><p>机构姿态只随实际接线的舵机输出变化。试动通过生成的 Python 控制 GPIO；完成后保持目标，点击停止释放输出。0–180° 是教学映射，真实舵机需校准。夹爪物块只作几何参照，不反馈阻挡、夹紧力或抓取成功；断电保留图上姿态不表示实物可保持负载。光照滑块不代表 lux 或 ADC，云台不模拟摄像头画面。</p><h3>你的项目保存在什么地方</h3><p>主板版本、代码、接线、地图、参数和手动学习进度自动保存在<strong>当前浏览器</strong>。每门课程保留自己的草稿，Python / C / C++ 三份代码分别保存。点击「保存实验」可以把当前接线与代码存为自定义实验（最多 30 个），从侧边栏「我的实验」载入或删除。导出项目会下载 JSON，导入可在另一台电脑继续；「下载 .py / .c / .cpp」只包含当前语言代码。应用的源代码已独立保存，实验数据不会自动同步到其他浏览器。</p><p>左侧导航可以点顶部的「◀」收起、再点「☰」展开；右侧代码区拖动边缘可以调整宽度，点「≫」整体收起，方便专心接线或写代码，此时工具栏会出现「展开代码区」按钮一键恢复。界面布局偏好同样保存在此浏览器。</p><h3>实物接线需要核对</h3><p>树莓派 GPIO 使用 3.3V 逻辑，不耐 5V；Uno 为 5V 逻辑；ESP32 / Pico / Blue Pill 为 3.3V。跨板连接电平不同的器件前先查数据手册。给电机和较大负载选择独立驱动与合适电源，并共地。</p><h3>下载与自行运行</h3><p><a href="https://github.com/apple1day/pi_study" target="_blank" rel="noopener noreferrer">GitHub 源码仓库</a>包含完整网页源码、${LESSONS.length} 个课程、测试和中文文档。可以<a href="https://github.com/apple1day/pi_study/archive/refs/heads/main.zip" target="_blank" rel="noopener noreferrer">下载 main 分支源码 ZIP</a>，解压后按 README 启动本地 HTTP 服务。</p><h3>官方参考</h3><ul>${SOURCES.map(s=>`<li><a href="${escapeHTML(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(s.title||s.label||s.name)}</a></li>`).join('')}</ul>`,'范围与原理');}
function showAPI(){
  if(language==='c'||language==='cpp'){
    const label=language==='c'?'C':'C++';
    const arduino=language==='cpp'&&['uno','stm32f103c8','esp32'].includes(project.board);
    const example=arduino
      ?`void setup() {
    pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
    digitalWrite(LED_BUILTIN, HIGH);
    delay(500);
    digitalWrite(LED_BUILTIN, LOW);
    delay(500);
}`
      :language==='c'
      ?`#include &lt;wiringPi.h&gt;
int main(void) {
    wiringPiSetupGpio();
    pinMode(17, OUTPUT);
    digitalWrite(17, HIGH);
    delay(500);
    digitalWrite(17, LOW);
    return 0;
}`
      :`#include &lt;iostream&gt;
#include &lt;wiringPi.h&gt;
using namespace std;
int main() {
    pinMode(17, OUTPUT);
    digitalWrite(17, HIGH);
    delay(500);
    digitalWrite(17, LOW);
    cout &lt;&lt; "点亮完成" &lt;&lt; endl;
    return 0;
}`;
    openDialog(`${label} 教学子集`,`<p>本实验台内置 ${label} 教学解释器（${arduino?'Arduino setup()/loop() 风格':'wiringPi 风格'}），直接解释编辑器里的 ${label} 代码，错误会标注行号。${arduino?`引脚使用 ${escapeHTML(pinNumberLabel(project.board))}：例如 ${getBoardProfile(project.board).builtinLed?getBoardProfile(project.board).builtinLed.num+' 就是板载 LED':'D13 是板载 LED'}。`:'引脚使用 <strong>BCM 编号</strong>：代码中的 17 就是 GPIO17 = 物理针脚 11。'}</p><ul>${(arduino?ARDUINO_HELP:C_SUBSET_HELP).map(s=>`<li>${escapeHTML(s)}</li>`).join('')}</ul><h3>编号示例</h3><pre>${example}</pre><p>运行时编辑代码，按钮会变成「重新运行」。点击后，新代码从头执行。暂停和继续会保留原程序进度。</p>`,'运行器说明');
    return;
  }
  const sections=[['syntax','语法'],['gpiozero','gpiozero'],['gpio','RPi.GPIO'],['i2c','smbus2 / I²C'],['math','math 数学函数'],['arena','pi_lab 小车场景（模拟专用）'],['navigation','编码器反馈导航（模拟专用）'],['machine','machine（ESP32 / Pico 的 MicroPython）'],['unsupported','暂不支持']];
  openDialog('Python 教学子集',`<p>${escapeHTML(API_SUPPORTED.description||'本运行器支持下列教学语法。未支持的语法和库会给出带行号的错误。')}</p>${sections.map(([key,title])=>`<h3>${title}</h3><ul>${(Array.isArray(API_SUPPORTED[key])?API_SUPPORTED[key]:[]).map(s=>`<li>${escapeHTML(s)}</li>`).join('')}</ul>`).join('')}<h3>编号示例</h3><pre>from gpiozero import LED\nled = LED(17)   # BCM 17，也就是物理针脚 11\nled.on()</pre><p>运行时编辑代码，按钮会变成「重新运行」。点击后，新代码从头执行。暂停和继续会保留原程序进度。</p>`,'运行器说明');
}
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}

// DOM controls. No inline script handlers are used in imported project data.
$('lessonList').addEventListener('click',e=>{const b=e.target.closest('[data-lesson]');if(b)loadLesson(b.dataset.lesson);});
$('partsList').addEventListener('click',e=>{const b=e.target.closest('[data-catalog-id]');if(!b||performance.now()<suppressCatalogClickUntil)return;const p=catalogById.get(b.dataset.catalogId);if(p)addComponent(p.type,null,p.id);});
$('partSearch').addEventListener('input',e=>{catalogQuery=e.target.value;renderPartCatalog();});
$('partCategory').innerHTML='<option value="all">全部分类</option>'+PART_CATEGORIES.map(c=>`<option value="${c.id}">${escapeHTML(c.label)}</option>`).join('');
$('partCategory').onchange=e=>{catalogCategory=e.target.value;renderPartCatalog();};
$('openPartsBtn').onclick=()=>{showParts();$('partSearch').focus({preventScroll:true});};
$('partsList').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-catalog-id]');if(!b||e.button!==0||!e.isPrimary)return;e.preventDefault();b.focus({preventScroll:true});catalogDrag={id:b.dataset.catalogId,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,moved:false,button:b,ghost:null};b.setPointerCapture(e.pointerId);});
document.addEventListener('pointermove',moveCatalogDrag);
window.addEventListener('pointerup',e=>finishCatalogDrag(e,true));
window.addEventListener('pointercancel',e=>finishCatalogDrag(e));
window.addEventListener('blur',()=>finishCatalogDrag());
$('circuitSvg').addEventListener('pointermove',e=>{
  if(bendDrag&&e.pointerId===bendDrag.pointerId){
    const dx=e.clientX-bendDrag.startX;
    if(Math.abs(dx)>3)bendDrag.moved=true;
    if(!bendDrag.moved)return;
    const w=project.wires.find(w=>w.id===bendDrag.id);
    if(w){w.bend=Math.max(-180,Math.min(180,Math.round(bendDrag.bend0+dx)));dirty=true;renderCircuit();}
    return;
  }
  if(pendingEndpoint&&!drag){wirePointer=svgPoint(e);renderPendingWire();}
});
$('lessonsTab').onclick=()=>showSidebarPanel('lessons');
$('partsTab').onclick=showParts;
$('experimentsTab').onclick=()=>showSidebarPanel('experiments');
$('saveExperimentBtn').onclick=showSaveExperimentDialog;
$('saveExperimentHeaderBtn').onclick=showSaveExperimentDialog;
$('experimentsPanel').addEventListener('click',e=>{const load=e.target.closest('[data-load-experiment]');if(load){loadExperiment(load.dataset.loadExperiment);return;}const del=e.target.closest('[data-delete-experiment]');if(del)confirmDeleteExperiment(del.dataset.deleteExperiment);});
$('sidebarToggle').onclick=()=>{stored.ui.sidebarCollapsed=!document.body.classList.contains('sidebar-collapsed');applySidebarState();saveNow();};
$('codeCollapseBtn').onclick=()=>{const lab=document.querySelector('.lab');const collapsed=!lab.classList.contains('code-collapsed');lab.classList.toggle('code-collapsed',collapsed);stored.ui.codePaneCollapsed=collapsed;applyCodePaneState();saveNow();};
$('codeExpandBtn').onclick=()=>{stored.ui.codePaneCollapsed=false;applyCodePaneState();saveNow();toast('已展开代码区');};
let splitterDrag=null;
$('codeSplitter').addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;e.preventDefault();
  const lab=document.querySelector('.lab');
  splitterDrag={startX:e.clientX,width:parseFloat(getComputedStyle(lab).getPropertyValue('--code-w'))||360};
  document.body.classList.add('resizing-code');
  $('codeSplitter').setPointerCapture(e.pointerId);
});
$('codeSplitter').addEventListener('pointermove',e=>{
  if(!splitterDrag)return;
  const width=Math.max(280,Math.min(760,Math.round(splitterDrag.width-(e.clientX-splitterDrag.startX))));
  document.querySelector('.lab').style.setProperty('--code-w',`${width}px`);
});
$('codeSplitter').addEventListener('pointerup',e=>{
  if(!splitterDrag)return;splitterDrag=null;document.body.classList.remove('resizing-code');
  if($('codeSplitter').hasPointerCapture(e.pointerId))$('codeSplitter').releasePointerCapture(e.pointerId);
  const lab=document.querySelector('.lab'),width=Math.round(parseFloat(getComputedStyle(lab).getPropertyValue('--code-w')));
  if(Number.isFinite(width)){stored.ui.codePaneWidth=width;saveNow();}
});
$('codeSplitter').addEventListener('pointercancel',()=>{splitterDrag=null;document.body.classList.remove('resizing-code');});
$('completeBtn').onclick=()=>{if(activeCustomId)return;const index=stored.completed.indexOf(lesson.id);if(index<0)stored.completed.push(lesson.id);else stored.completed.splice(index,1);pendingCompletions[lesson.id]=index<0;saveNow();renderSidebar();};
$('newProjectBtn').onclick=showDesignDialog;
$('myDesignsBtn').onclick=showDesignDialog;
$('closeDesignDialog').onclick=()=>$('customDesignDialog').close();
$('customDesignDialog').addEventListener('click',e=>{if(e.target!==$('customDesignDialog'))return;const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();});
$('designTemplateSelect').innerHTML=DESIGN_TEMPLATES.map(item=>`<option value="${item.id}">${escapeHTML(item.label)}</option>`).join('');
$('designTemplateSelect').onchange=updateTemplateDescription;
$('createDesignForm').onsubmit=e=>{
  e.preventDefault();
  try{const document=createDesignDocument({title:$('designNameInput').value,board:$('designBoardSelect').value,template:$('designTemplateSelect').value});createAndOpenDesign(document);toast(customLoadError||customSaveError?'设计已建立，请导出备份。':'已建立独立设计，可以继续添加器件。');}
  catch(error){$('designFormError').textContent=error.message;$('designFormError').hidden=false;}
};
$('customDesignList').onclick=e=>{const button=e.target.closest('[data-custom-open]');if(!button)return;try{openCustomDesign(button.dataset.customOpen);}catch(error){toast(error.message);}};
$('copyCurrentDesignBtn').onclick=copyCurrentDesign;
$('duplicateDesignBtn').onclick=copyCurrentDesign;
$('renameDesignForm').onsubmit=e=>{e.preventDefault();if(!activeCustomId)return;const title=$('customNameInput').value.trim().replace(/\s+/g,' ');if(!title){toast('请输入设计名称。');return;}lesson={...lesson,title:title.slice(0,80)};const saved=saveNow();renderHeader();renderCustomDesignBar();toast(saved?'设计名称已保存。':'名称已更新，请导出备份。');};
$('customDesignBar').addEventListener('click',e=>{const button=e.target.closest('[data-design-category]');if(button)showDesignParts(button.dataset.designCategory);});
$('runBtn').onclick=run;
$('stopBtn').onclick=()=>{resetRuntime(true);renderCircuit();renderCode();updateInspectorLive();};
$('stepBtn').onclick=()=>{if(!runner.running){run();if(!runner.running)return;}runner.paused=false;try{advanceSimulation(.1);}catch(e){handleRuntimeError(e);}runner.paused=true;dirty=true;renderCircuit();renderCode();updateInspectorLive();};
$('speedSelect').onchange=e=>speed=Number(e.target.value);
$('undoBtn').onclick=()=>restoreHistory('undo');$('redoBtn').onclick=()=>restoreHistory('redo');
$('simpleViewBtn').onclick=()=>{simpleView=!simpleView;stored.ui.simpleView=simpleView;$('simpleViewBtn').classList.toggle('active',simpleView);saveNow();renderCircuit();};
if(simpleView)$('simpleViewBtn').classList.add('active');
$('optimizeWiresBtn').onclick=optimizeWireLayout;
$('addWireBendBtn').onclick=addWireBend;
$('autoWireBtn').onclick=()=>{const w=selectedWire();if(w)restoreAutomaticWire(w.id);};
$('removeWireBendBtn').onclick=()=>{if(activeWireBend)removeWireBend(activeWireBend.wireId,activeWireBend.index);};
$('selectTool').onclick=()=>setTool('select');$('wireTool').onclick=()=>setTool('wire');
$('resetBtn').onclick=()=>{if(activeCustomId){showDesignDialog();return;}openDialog('重置本课','<p>恢复这门课程的初始接线与代码？当前草稿将被替换。</p><div class="dialog-actions"><button id="lessonResetCancel" class="button subtle">取消</button><button id="lessonResetConfirm" class="button delete-confirm">重置</button></div>','我的学习进度');$('lessonResetConfirm').onclick=()=>{$('infoDialog').close();loadLesson(lesson.id,{reset:true});toast('已恢复本课初始接线与代码。');};$('lessonResetCancel').onclick=()=>$('infoDialog').close();};
$('cameraShortcut').onclick=()=>cameraActive()?setBenchView('camera'):loadLesson(CAMERA_ID);
$('cameraTab').onclick=()=>setBenchView('camera');
$('localTab').onclick=()=>{
  if(glassesState.recording){toast('请先按快门保存模拟录像。');return;}
  if(runner.running)resetRuntime(true);
  setBenchView('local');
};
$('circuitTab').onclick=()=>{setBenchView('circuit');renderCircuit();};
$('pinoutTab').onclick=()=>setBenchView('pinout');
$('boardTab').onclick=()=>setBenchView('board');
$('boardCompareBtn').onclick=()=>{setBenchView('board');scrollWorkspaceTo($('boardPanel'));};
$('boardSelectBtn').addEventListener('click',()=>toggleBoardMenu($('boardSelectMenu').hidden));
$('boardSelectMenu').addEventListener('click',e=>{const item=e.target.closest('[data-board-option]');if(!item)return;closeBoardMenu();$('boardSelectBtn').focus();if(item.dataset.boardOption!==project.board)switchBoard(item.dataset.boardOption);});
$('boardSelectBtn').addEventListener('keydown',e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();toggleBoardMenu(true);}});
$('boardSelectWrap').addEventListener('keydown',e=>{
  const open=!$('boardSelectMenu').hidden;if(!open)return;
  const items=[...$('boardSelectMenu').querySelectorAll('[data-board-option]')];
  const idx=items.indexOf(document.activeElement);
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();const next=items[(idx+(e.key==='ArrowDown'?1:-1)+items.length)%items.length];next.focus();return;}
  if(e.key==='Home'||e.key==='End'){e.preventDefault();e.stopPropagation();items[e.key==='Home'?0:items.length-1].focus();return;}
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeBoardMenu();$('boardSelectBtn').focus();return;}
});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#boardSelectWrap'))closeBoardMenu();});
$('boardPanel').addEventListener('click',e=>{
  const endpoint=e.target.closest('[data-board-endpoint]');if(endpoint){openWiringEndpoint(endpoint.dataset.boardEndpoint);return;}
  const archive=e.target.closest('[data-legacy-sense]')?.dataset.legacySense;
  if(archive){download(archive+'.json',JSON.stringify(stored.legacyGlasses[archive],null,2),'application/json');return;}
  const button=e.target.closest('[data-download-hardware]');if(button){download(`pi-lab-${lesson.id}-${project.board}-hardware.md`,boardGuideMarkdown({project,code:source,lessonTitle:lesson.title}),'text/markdown');toast('已下载当前主板、实际接线与实机操作说明。');}
});
$('roverTab').onclick=()=>setBenchView('rover');
$('practiceTab').onclick=()=>setBenchView('practice');
$('visionTab').onclick=()=>setBenchView('vision');
$('inspectorBody').addEventListener('click',e=>{if(e.target.closest('[data-open-vision]')){setBenchView('vision');scrollWorkspaceTo($('visionPanel'));}});
$('practiceEditCircuit').onclick=()=>{resetRuntime();setBenchView('circuit');selection=project.mechanism?{type:'component',id:project.mechanism.servoId}:null;renderCircuit();renderCode();renderInspector();};
document.querySelector('.practice-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-practice-pane]');if(b){practicePane=b.dataset.practicePane;renderPractice();}});
$('practiceInputs').addEventListener('input',updatePracticeInput);
$('practiceInputs').addEventListener('change',e=>{if(e.target.matches('[data-scene-input]'))commitPracticeInput();});
$('mechanismControlForm').addEventListener('submit',e=>e.preventDefault());
$('mechanismControlForm').addEventListener('input',()=>{if(runner.running||programState==='completed'){resetRuntime();renderCircuit();renderCode();}refreshMechanismCommand();});
$('mechanismControlForm').addEventListener('change',()=>{try{saveMechanismControls();renderCircuit();renderCode();}catch(error){mechanismFormError(error);}});
$('mechanismControls').addEventListener('click',e=>{const b=e.target.closest('[data-mechanism-command]');if(b)runMechanismCommand(b.dataset.mechanismCommand);});
$('mechanismPreviewAction').onchange=refreshMechanismCommand;
$('mechanismWriteCode').onclick=writeMechanismCode;
$('mechanismRestoreCode').onclick=()=>{if(generatedCodeBackup===null)return;resetRuntime();const original=generatedCodeBackup;generatedCodeBackup=null;setEditor(original);saveNow();refreshMechanismCommand();renderCircuit();toast('已恢复最近一次写入前的原代码。');};
$('practiceWiringPane').addEventListener('click',e=>{const endpoint=e.target.closest('[data-practice-endpoint]');if(endpoint){openWiringEndpoint(endpoint.dataset.practiceEndpoint);return;}const locate=e.target.closest('[data-practice-locate]');if(locate)locatePracticeWire(Number(locate.dataset.practiceLocate));});
$('practiceWiringSvg').addEventListener('keydown',e=>{const endpoint=e.target.closest('[data-practice-endpoint]');if(endpoint&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openWiringEndpoint(endpoint.dataset.practiceEndpoint);}});
$('roverReset').onclick=()=>{resetRuntime();roverWorld.reset();syncNavigationForms();syncRoverSensor();renderCircuit();renderCode();};
document.querySelector('.rover-workspace-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-rover-pane]');if(b){roverPane=b.dataset.roverPane;renderRover();}});
$('navigationForm').addEventListener('submit',applyNavigationParameters);
$('navigationAddObstacle').onclick=()=>{
  if(!roverWorld.sensors)return;
  try{
    const readCell=key=>{const input=document.querySelector(`[data-navigation-param="${key}"]`);return input.value.trim()===''?NaN:Number(input.value)-1;};
    const row=readCell('obstacleRow'),col=readCell('obstacleCol'),c=roverWorld.config;
    if(!Number.isInteger(row)||!Number.isInteger(col)||row<0||row>=c.map.length||col<0||col>=c.map[0].length)throw new Error(`障碍行列应为整数：行 1–${c.map.length}，列 1–${c.map[0].length}。`);
    roverWorld.setDynamicObstacle(row,col,true);
    roverWorld.obstacleNotice=`当前环境已加入障碍：第 ${row+1} 行、第 ${col+1} 列；等待测距发现`;syncRoverSensor();dirty=true;renderRover();
  }catch(error){toast(error.message);}
};
$('navigationFault').onchange=()=>{
  if(!roverWorld.sensors)return;
  if($('navigationFault').value==='gyro'&&!roverWorld.config.navigation.useImu){$('navigationFault').value='none';toast('先应用启用 IMU 的参数，再注入 IMU 故障。');return;}
  roverWorld.sensors.setFault($('navigationFault').value);
  const message=$('navigationFault').value==='none'?'已恢复反馈；已停车的程序需重新运行':$('navigationFault').selectedOptions[0].text+'已注入；等待程序检测';
  roverWorld.obstacleNotice=message;dirty=true;renderRover();
};
$('roverControlForm').addEventListener('submit',e=>e.preventDefault());
$('roverControlForm').addEventListener('input',()=>{if(runner.running){resetRuntime();roverWorld.setStatus('正在修改控制参数，已停止当前动作。');renderCircuit();renderCode();}refreshRoverCommand();});
$('roverControlForm').addEventListener('change',()=>{try{saveRoverControls();renderCircuit();renderCode();}catch(error){roverFormError(error);}});
document.querySelector('.rover-controls').addEventListener('click',e=>{const b=e.target.closest('[data-rover-command]');if(b)runRoverCommand(b.dataset.roverCommand);});
$('roverPreviewAction').onchange=refreshRoverCommand;
$('roverWriteCode').onclick=writeRoverCode;
$('roverRestoreCode').onclick=()=>{if(generatedCodeBackup===null)return;resetRuntime();const original=generatedCodeBackup;generatedCodeBackup=null;setEditor(original);saveNow();refreshRoverCommand();renderCircuit();toast('已恢复最近一次写入前的原代码。');};
$('roverPhysicsForm').addEventListener('submit',applyRoverPhysics);
$('roverEditCircuit').onclick=()=>{resetRuntime();setBenchView('circuit');renderCircuit();renderCode();};
$('roverWiringPane').addEventListener('click',e=>{
  const group=e.target.closest('[data-wiring-group]');if(group){wiringGroup=group.dataset.wiringGroup;wiringSelectedRow=null;renderRoverWiring();return;}
  const endpoint=e.target.closest('[data-wiring-endpoint],[data-wiring-start]');if(endpoint){openWiringEndpoint(endpoint.dataset.wiringEndpoint||endpoint.dataset.wiringStart);return;}
  const locate=e.target.closest('[data-wiring-locate]');if(locate){locateWiringRow(locate.dataset.wiringLocate);return;}
  const row=e.target.closest('[data-wiring-row]');if(row){wiringSelectedRow=row.dataset.wiringRow;renderRoverWiring();}
});
$('roverWiringSvg').addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const group=e.target.closest('[data-wiring-group]');if(group){e.preventDefault();wiringGroup=group.dataset.wiringGroup;wiringSelectedRow=null;renderRoverWiring();return;}const endpoint=e.target.closest('[data-wiring-endpoint]');if(endpoint){e.preventDefault();openWiringEndpoint(endpoint.dataset.wiringEndpoint);return;}const row=e.target.closest('[data-wiring-row]');if(row){e.preventDefault();wiringSelectedRow=row.dataset.wiringRow;renderRoverWiring();}});
document.querySelector('.rover-tools').addEventListener('click',e=>{const b=e.target.closest('[data-rover-mode]');if(!b)return;if(!['observe','dynamic'].includes(b.dataset.roverMode))resetRuntime();roverEditMode=b.dataset.roverMode;renderRover();updateRunControls();});
$('roverSvg').addEventListener('click',e=>{const cell=e.target.closest('[data-rover-cell]');if(cell)editRoverCell(...cell.dataset.roverCell.split(',').map(Number));});
$('roverSvg').addEventListener('keydown',e=>{const cell=e.target.closest('[data-rover-cell]');if(cell&&(e.key==='Enter'||e.key===' ')){e.preventDefault();editRoverCell(...cell.dataset.roverCell.split(',').map(Number));}});
$('pinoutPanel').addEventListener('click',e=>{const b=e.target.closest('[data-pin]');if(b){selection={type:'pin',id:Number(b.dataset.pin)};renderCircuit();renderInspector();renderPinout();}});
for(const tab of ['log','diagnostics','connections'])$(`${tab}Tab`).onclick=()=>showConsole(tab);
$('clearLogBtn').onclick=()=>{logs=[];renderLogs();};
$('lessonGuideBtn').onclick=showGuide;$('helpBtn').onclick=showHelp;$('aboutBtn').onclick=showHelp;$('apiHelpBtn').onclick=showAPI;$('pinNumberingBtn').onclick=showPinNumbering;
$('closeDialog').onclick=()=>$('infoDialog').close();$('infoDialog').addEventListener('click',e=>{if(e.target===$('infoDialog')){const r=$('infoDialog').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('infoDialog').close();}});
$('exportBtn').onclick=()=>{saveNow();download(`pi-lab-${activeCustomId?'custom-'+activeCustomId:lesson.id}.json`,JSON.stringify(snapshot(),null,2),'application/json');toast('项目已导出，包含主板、元件名称、代码、接线和接口选择。');};
$('downloadCodeBtn').onclick=()=>{const info=LANGUAGE_INFO[language]||LANGUAGE_INFO.python;download(info.file,$('codeEditor').value,info.mime);};
$('importBtn').onclick=()=>$('importFile').click();
$('importFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>500000)throw new Error('请选择小于 500 KB 的教学项目 JSON。');const raw=JSON.parse(await file.text()),d=validateDocument(raw);createAndOpenDesign({...d,lessonId:'blank'});toast(customLoadError||customSaveError?'已导入，请导出备份未保存的编辑。':'已导入为独立设计，现有设计与课程草稿保留。');}catch(error){toast(error.message||'无法导入此项目。');}finally{e.target.value='';}};
$('codeEditor').addEventListener('input',()=>{source=$('codeEditor').value;codeByLang[language]=source;renderCode();updateRunControls();scheduleSave();if(benchView==='board')renderBoardPanel();});
$('codeEditor').addEventListener('scroll',syncCodeScroll);
$('codeEditor').addEventListener('keydown',e=>{if(e.key==='Tab'){e.preventDefault();const t=e.target,start=t.selectionStart,end=t.selectionEnd;t.setRangeText('    ',start,end,'end');source=t.value;codeByLang[language]=source;renderCode();scheduleSave();}});
$('languageSelect').addEventListener('change',()=>setLanguage($('languageSelect').value));
function syncWirePalette(){
  const active=selection?.type==='wire'?project.wires.find(w=>w.id===selection.id)?.color:wireColor;
  document.querySelectorAll('.wire-colors [data-color]').forEach(x=>x.classList.toggle('selected',x.dataset.color===active));
}
document.querySelector('.wire-colors').addEventListener('click',e=>{
  const b=e.target.closest('[data-color]');if(!b)return;
  if(selection?.type==='wire'){
    const w=project.wires.find(w=>w.id===selection.id);
    if(w){mutate(()=>w.color=b.dataset.color);renderConnections();syncWirePalette();return;}
  }
  wireColor=b.dataset.color;syncWirePalette();
});
document.addEventListener('click',e=>{if(e.target.closest('[data-pin-numbering]')){showPinNumbering();return;}const wire=e.target.closest('[data-select-wire]');if(wire){selectWire(wire.dataset.selectWire);return;}const camera=e.target.closest('[data-camera-open]');if(camera){selectCamera(camera.dataset.cameraOpen);return;}const delWire=e.target.closest('[data-delete-wire]');if(delWire)removeWire(delWire.dataset.deleteWire);const delComponent=e.target.closest('[data-delete-component]');if(delComponent)removeComponent(delComponent.dataset.deleteComponent);});
$('inspectorBody').addEventListener('change',e=>{
  const wireColorInput=e.target.closest('[data-wire-color]');
  if(wireColorInput&&selection?.type==='wire'&&/^#[0-9a-fA-F]{6}$/.test(wireColorInput.value)){
    const w=project.wires.find(w=>w.id===selection.id);
    if(w){mutate(()=>w.color=wireColorInput.value);renderConnections();syncWirePalette();}
    return;
  }
  if(selection?.type!=='component')return;const c=project.components.find(c=>c.id===selection.id);if(!c)return;
  if(e.target.matches('[data-component-label]')){const label=e.target.value.trim().slice(0,48);mutate(()=>{if(label)c.label=label;else delete c.label;});return;}
  if(e.target.matches('[data-camera-port]')){mutate(()=>c.props.port=e.target.value);return;}
  const input=e.target.closest('[data-prop]');if(!input)return;
  const v=input.type==='checkbox'?input.checked:['number','range'].includes(input.type)?Math.max(Number(input.min)||0,Math.min(input.max?Number(input.max):1000000,Number(input.value)||0)):input.value;
  mutate(()=>c.props[input.dataset.prop]=v);
});
$('circuitSvg').addEventListener('pointerdown',e=>{
  const handle=e.target.closest('[data-wire-handle]');if(handle){startWireDrag(e,handle);return;}
  const camera=e.target.closest('[data-camera-open]');if(camera){e.preventDefault();selectCamera(camera.dataset.cameraOpen);return;}
  if(drag?.moved||e.target.closest('[data-press],[data-toggle],[data-sensor-toggle]'))return;
  const bendHandle=e.target.closest('[data-bend-handle]');
  if(bendHandle&&e.isPrimary&&e.button===0){
    const w=project.wires.find(w=>w.id===bendHandle.dataset.bendHandle);
    if(w){e.preventDefault();$('circuitSvg').setPointerCapture(e.pointerId);bendDrag={id:w.id,pointerId:e.pointerId,startX:e.clientX,bend0:w.bend||0,moved:false,snapshot:clone(project)};}
    return;
  }
  const terminal=e.target.closest('[data-endpoint]');if(terminal){chooseEndpoint(terminal.dataset.endpoint);return;}
  const wire=e.target.closest('[data-wire]');if(wire){selectWire(wire.dataset.wire);$('wireHint').textContent=legacyWire(selectedWire())?'选中导线 · 拖动圆点调整走线 · 0–9 或下方色点换色':'选中导线 · 拖动绿色 ＋ 添加折点 · 0–9 或下方色点换色';return;}
  const component=e.target.closest('[data-component]');if(component){selection={type:'component',id:component.dataset.component};renderCircuit();renderInspector();return;}
  const part=e.target.closest('[data-board-part]');if(part){showBoardPart(part.dataset.boardPart);return;}
  selection=null;renderCircuit();renderInspector();
});
$('circuitSvg').addEventListener('pointerover',e=>{const terminal=e.target.closest('[data-endpoint]');if(terminal)showPinTooltip(terminal);});
$('circuitSvg').addEventListener('pointerout',e=>{if(e.target.closest('[data-endpoint]')!==e.relatedTarget?.closest?.('[data-endpoint]'))$('pinTooltip').hidden=true;});
$('circuitSvg').addEventListener('pointerleave',()=>$('pinTooltip').hidden=true);
$('circuitSvg').addEventListener('focusin',e=>{
  const terminal=e.target.closest('[data-endpoint]');if(terminal)showPinTooltip(terminal);
  const handle=e.target.closest('[data-wire-handle]');if(handle){
    activeWireBend=handle.dataset.bendKey==='new'?null:{wireId:handle.dataset.wireHandle,index:Number(handle.dataset.bendKey)};
    $('wireHandleLayer').querySelectorAll('.wire-bend-handle').forEach(node=>node.classList.toggle('is-active',node===handle&&!!activeWireBend));
    $('removeWireBendBtn').disabled=!activeWireBend;
  }
});
$('circuitSvg').addEventListener('focusout',()=>$('pinTooltip').hidden=true);
$('canvasWrap').addEventListener('scroll',()=>$('pinTooltip').hidden=true);
document.addEventListener('pointerdown',e=>{
  const sensor=e.target.closest('[data-sensor-toggle]');if(sensor){if(e.button!==0)return;e.preventDefault();toggleSensor(sensor.dataset.sensorToggle);return;}
  const toggleTarget=e.target.closest('[data-toggle]');if(toggleTarget){e.preventDefault();toggleSwitch(toggleTarget.dataset.toggle);return;}
  const pressTarget=e.target.closest('[data-press]');
  if(pressTarget){
    if(e.button!==0)return;
    e.preventDefault();
    const id=pressTarget.dataset.press, sampledAt=performance.now();
    if(!startShutter(id))return;
    if(pressTarget===$('cameraShutter')&&e.isTrusted)pressTarget.setPointerCapture?.(e.pointerId);
    const previous=pressedPointers.get(e.pointerId);
    pressedPointers.set(e.pointerId,{id,t:Date.now()});
    if(previous&&previous.id!==id)updateHeldButton(previous.id);
    selection={type:'component',id};press(id,true,sampledAt);renderInspector();return;
  }
  const component=e.target.closest('[data-component]');if(!component||e.target.closest('[data-endpoint]')||tool==='wire')return;
  const c=project.components.find(c=>c.id===component.dataset.component);if(!c)return;e.preventDefault();const p=svgPoint(e);drag={id:c.id,startX:p.x,startY:p.y,x:c.x,y:c.y,moved:false,snapshot:clone(project)};selection={type:'component',id:c.id};renderInspector();
});
window.addEventListener('pointermove',e=>{
  if(wireDrag){moveWireDrag(e);return;}
  if(!drag)return;const p=svgPoint(e),c=project.components.find(c=>c.id===drag.id);if(!c)return;
  if(Math.abs(p.x-drag.startX)+Math.abs(p.y-drag.startY)>4)drag.moved=true;if(!drag.moved)return;
  const m=COMPONENTS[c.type];c.x=Math.max(15,Math.min(1050-m.width,Math.round(drag.x+p.x-drag.startX)));c.y=Math.max(60,Math.min(590-m.height,Math.round(drag.y+p.y-drag.startY)));dirty=true;renderCircuit();
});
function updateHeldButton(id){press(id,keyboardPressed===id||[...pressedPointers.values()].some(v=>v.id===id));}
function releasePointer(e){
  if(wireDrag&&(!e||e.type==='blur'||e.pointerId===wireDrag.pointerId))finishWireDrag(!e||e.type!=='pointerup');
  if(!e||e.type==='blur'){
    const held=new Set([...pressedPointers.values()].map(v=>v.id).concat(keyboardPressed,...pressTimers.keys()).filter(Boolean));
    pressedPointers.clear();keyboardPressed=null;
    for(const t of pressTimers.values())clearTimeout(t);
    pressTimers.clear();
    for(const id of held)press(id,false);
  }else if(pressedPointers.has(e.pointerId)){
    const {id,t}=pressedPointers.get(e.pointerId);
    pressedPointers.delete(e.pointerId);
    const heldFor=Date.now()-t;
    const minHold=cameraActive()&&id==='button1'?80:220;
    if(heldFor<minHold){
      clearTimeout(pressTimers.get(id));
      pressTimers.set(id,setTimeout(()=>{pressTimers.delete(id);updateHeldButton(id);},minHold-heldFor));
    }else updateHeldButton(id);
  }
  if(drag){if(drag.moved){undoStack.push(drag.snapshot);redoStack=[];scheduleSave();updateHistoryButtons();}setTimeout(()=>drag=null,0);}if(bendDrag){if(bendDrag.moved){undoStack.push(bendDrag.snapshot);redoStack=[];scheduleSave();updateHistoryButtons();}bendDrag=null;}}
window.addEventListener('pointerup',releasePointer);window.addEventListener('pointercancel',releasePointer);window.addEventListener('blur',releasePointer);
document.addEventListener('click',e=>{const p=e.target.closest('[data-press]');if(!p||e.detail!==0)return;const id=p.dataset.press;if(!startShutter(id))return;press(id,true);pressTimers.set(id,setTimeout(()=>{pressTimers.delete(id);if(![...pressedPointers.values()].some(v=>v.id===id)&&keyboardPressed!==id)press(id,false);},300));renderInspector();});
document.addEventListener('keydown',e=>{
  if($('infoDialog').open||$('customDesignDialog').open || benchView==='local')return;
  const typing=e.target.matches('textarea,input,select');
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();run();return;}
  if(e.key==='Escape'){if(wireDrag){e.preventDefault();finishWireDrag(true);toast('已取消这次折点调整。');return;}if(runtimeMode!=='program'&&(runner.running||programState==='completed'))resetRuntime(true);finishCatalogDrag();pendingEndpoint=null;setTool('select');return;}
  if(typing)return;
  if(/^[0-9]$/.test(e.key)){const btn=document.querySelectorAll('.wire-colors [data-color]')[Number(e.key)];if(btn){e.preventDefault();btn.click();}return;}
  const handle=e.target.closest('[data-wire-handle]');if(handle&&wireBendKeydown(e,handle))return;
  const sensor=e.target.closest('[data-sensor-toggle]');if(sensor&&(e.key==='Enter'||e.key===' ')){e.preventDefault();if(!e.repeat)toggleSensor(sensor.dataset.sensorToggle);return;}
  const camera=e.target.closest('[data-camera-open]');if(camera&&(e.key==='Enter'||e.key===' ')){e.preventDefault();selectCamera(camera.dataset.cameraOpen);return;}
  const wire=e.target.closest('[data-wire]');if(wire&&(e.key==='Enter'||e.key===' ')){e.preventDefault();selectWire(wire.dataset.wire);return;}
  const boardPart=e.target.closest('[data-board-part]');if(boardPart&&(e.key==='Enter'||e.key===' ')){e.preventDefault();showBoardPart(boardPart.dataset.boardPart);return;}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();restoreHistory(e.shiftKey?'redo':'undo');return;}
  if((e.key==='Backspace'||e.key==='Delete')&&selection){e.preventDefault();if(e.repeat)return;if(selection.type==='wire')removeWire(selection.id);if(selection.type==='component')removeComponent(selection.id);return;}
  const toggle=e.target.closest('[data-toggle]');if(toggle&&(e.key==='Enter'||e.key===' ')){e.preventDefault();toggleSwitch(toggle.dataset.toggle);return;}
  const terminal=e.target.closest('[data-endpoint]');if(terminal&&(e.key==='Enter'||e.key===' ')){e.preventDefault();chooseEndpoint(terminal.dataset.endpoint);}
  const button=e.target.closest('[data-press]');
  if(button&&e.key===' '){
    e.preventDefault();
    const sampledAt=performance.now();
    if(e.repeat||!startShutter(button.dataset.press))return;
    const previous=keyboardPressed;keyboardPressed=button.dataset.press;
    if(previous&&previous!==keyboardPressed)updateHeldButton(previous);
    press(keyboardPressed,true,sampledAt);
  }
});
document.addEventListener('keyup',e=>{if(e.key===' '&&keyboardPressed){const id=keyboardPressed;keyboardPressed=null;updateHeldButton(id);}});
window.addEventListener('pagehide',()=>{finishWireDrag(true);saveNow();});
function stopManualOnLeave(){if(runtimeMode!=='program'&&(runner.running||programState==='completed')){resetRuntime(true);renderCircuit();renderCode();}}
window.addEventListener('blur',stopManualOnLeave);
document.addEventListener('visibilitychange',()=>{if(document.hidden){releasePointer();stopManualOnLeave();}});

let lastFrame=performance.now(),idleTime=0;
function frame(now){
  // A queued rAF timestamp can precede a just-handled pointer event.
  now=Math.max(now,lastFrame);
  const dt=Math.min((now-lastFrame)/1000,cameraActive() ? .25 : .08);lastFrame=now;
  if(runner.running&&!runner.paused){try{advanceSimulation(cameraActive()?dt:dt*speed);}catch(error){handleRuntimeError(error);}dirty=true;}
  // Before the program starts the virtual pack can already power the board
  // or charge. The local webcam tab and paused programs never run this clock.
  if(!runner.running && benchView==='camera' && cameraActive() && !document.hidden){
    idleTime+=dt;
    if(idleTime>=.1){
      glassesState.tick(idleTime);
      idleTime=0;
      dirty=true;
    }
  }else idleTime=0;
  if((dirty||(runner.running&&!runner.paused))&&now-renderTime>90){
    renderTime=now;
    if(benchView==='camera'){
      result=circuit.evaluate();renderCamera(result);renderDiagnostics();updateRunControls();
    }else renderCircuit();
    updateInspectorLive();renderCode();if(logsDirty)renderLogs();dirty=false;
    if(result?.fault&&runner.running&&!runner.paused){runner.paused=true;addLog('接线检查发现电气冲突，仿真已暂停。请查看接线检查。','error');showConsole('diagnostics');updateRunControls();}
  }
  requestAnimationFrame(frame);
}
function applyTheme(){
  document.documentElement.dataset.theme=theme;
  const btn=$('themeToggle');if(btn){btn.textContent=theme==='dark'?'☀️':'🌙';btn.title=theme==='dark'?'切换亮色模式':'切换暗色模式';btn.setAttribute('aria-label',btn.title);}
  renderCircuit();
}
$('themeToggle').onclick=()=>{theme=theme==='dark'?'light':'dark';stored.ui.theme=theme;saveNow();applyTheme();renderBoardPanel();renderPinout();};
renderBoardSelect();
applyTheme();
applySidebarState();applyCodePaneState();
syncLanguageUI();setEditor(languageCode(language));syncRoverForms();syncMechanismForms();renderAll();retainedCourseSnapshot=activeCustomId?null:JSON.stringify(snapshot());saveNow();requestAnimationFrame(frame);
if(activeCustomId)showParts();
if(requestedLesson&&examples.has(requestedLesson)&&new URL(location.href).searchParams.has('lesson')){
  showSidebarPanel('lessons');
  const entryUrl=new URL(location.href);entryUrl.searchParams.delete('lesson');window.history.replaceState(null,'',entryUrl);
}
if(new URLSearchParams(location.search).get('lab')==='vision')setBenchView('vision');
