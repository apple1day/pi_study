import {isPiBoard, BOARD_PIN_SETS} from '../dist/board-pins.js';
import {migrateCameraDrafts, CAMERA_ID} from '../dist/camera-lesson.js';
import {normalizeVisionConfig} from '../dist/vision-model.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {PINS, COMPONENTS} from '../dist/simulator.js';
import {PART_CATALOG} from '../dist/catalog.js';
import {LESSONS} from '../dist/lessons.js';
import {normalizeBoardId} from '../dist/board-profiles.js';
import {validateRoverConfig} from '../dist/rover-world.js';
import {validateMechanismConfig} from '../dist/mechanism-world.js';
import {createDesignDocument} from '../dist/design-templates.js';
import {
  CUSTOM_PROJECTS_KEY, loadCustomProjects, saveCustomProjects,
  createCustomProject, saveCustomProject, duplicateCustomProject, touchCustomProject,
} from '../dist/custom-projects.js';
import {normalizeLearningState, mergeLearningState} from '../dist/learning-storage.js';
import {normalizeWireWaypoints, withWireWaypoints, resetWireWaypoints} from '../dist/wire-layout.js';

// Execute real app functions and handlers. These tests replace only storage,
// small status nodes, and installing a document into the rendered workspace;
// they do not claim to test browser layout or the complete application boot.
const app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
function between(start, end) {
  const from = app.indexOf(start), to = app.indexOf(end, from);
  if (from < 0 || to < from) throw new Error(`Cannot load app fixture section: ${start}`);
  return app.slice(from, to);
}
const saveFunctions = between('function validateDocument(', 'function scheduleSave(');
const statusFunction = between('function renderCustomStorageMessage(', 'function renderCustomDesignBar(');
const creationFunctions = between('function openCustomDesign(', 'function copyCurrentDesign(');
const copyFunction = between('function copyCurrentDesign(', 'function showDesignParts(');
const importHandler = between("$('importFile').onchange=", "$('codeEditor').addEventListener('input'");
const exportHandler = between("$('exportBtn').onclick=", "$('downloadCodeBtn').onclick=");
const STORAGE = 'pi-lab-learning-v1';
const clone = value => JSON.parse(JSON.stringify(value));
const lessonById = new Map(LESSONS.map(lesson => [lesson.id, lesson]));

function courseDocument(id, code = `# saved ${id}`) {
  const lesson = lessonById.get(id);
  return {version: 1, lessonId: id, title: lesson.title, code, project: {...clone(lesson.project), board: 'pi4b'}};
}
function learningState() {
  return {
    current: 'blink', preferredBoard: 'pi4b', completed: ['button'],
    drafts: {blink: courseDocument('blink'), button: courseDocument('button')},
    metadata: {keep: 'additional saved state'},
  };
}
function memoryStorage(initial = learningState()) {
  const values = new Map([
    [STORAGE, JSON.stringify(initial)],
    [CUSTOM_PROJECTS_KEY, JSON.stringify({version: 1, projects: [], legacyBlankId: null})],
  ]);
  return {
    writes: [], failKeys: new Set(),
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) {
      if (this.failKeys.has(key)) throw new Error('QuotaExceededError');
      values.set(key, String(value));
      this.writes.push({key, value: String(value)});
    },
    setExternal(key, value) { values.set(key, value); },
    learning() { return JSON.parse(this.getItem(STORAGE)); },
    custom() { return JSON.parse(this.getItem(CUSTOM_PROJECTS_KEY)); },
  };
}

function fixture(storage = memoryStorage(), {course = 'blink'} = {}) {
  let stored = normalizeLearningState(null), learningLoadError = '';
  try { stored = normalizeLearningState(JSON.parse(storage.getItem(STORAGE) || 'null')); }
  catch (error) { learningLoadError = `${error.message} 原存储已保留。`; }
  const nodes = new Map(), notices = [], downloads = [];
  const blank = {id: 'blank', title: '我的自由实验'};
  const c = {
    isPiBoard, BOARD_PIN_SETS, migrateCameraDrafts, CAMERA_ID,
    codeByLang: {python:'',c:'',cpp:''}, language:'python',
    PINS, COMPONENTS, normalizeBoardId, validateRoverConfig, validateMechanismConfig, normalizeVisionConfig,
    normalizeLearningState, mergeLearningState, loadCustomProjects, saveCustomProjects,
    createCustomProject, saveCustomProject, duplicateCustomProject, touchCustomProject,
    normalizeWireWaypoints,
    examples: new Map([...lessonById, ['blank', blank]]),
    catalogById: new Map(PART_CATALOG.map(part => [part.id, part])),
    clone, STORAGE, localStorage: storage, clearTimeout: () => {}, saveTimer: null,
    stored, pendingCourseDrafts: {}, pendingCompletions: {}, learningLoadError, learningSaveError: '',
    persistenceAvailable: true, customLoadError: '', customSaveError: '', customNotice: '',
    customRegistry: null, activeCustomId: null, lastSnapshotRetained: true,
    lesson: lessonById.get(course), project: null, source: '', retainedCourseSnapshot: null,
    $: id => {
      if (!nodes.has(id)) nodes.set(id, {
        textContent: '', title: '', hidden: true, value: '', open: false,
        close() { this.open = false; },
      });
      return nodes.get(id);
    },
    toast: message => notices.push(message), showParts: () => {},
    download: (name, contents, mime) => downloads.push({name, contents, mime}),
  };
  nodes.set('codeEditor', {get value(){ return c.source; },set value(value){ c.source=value; }});
  vm.createContext(c);
  vm.runInContext([saveFunctions, statusFunction, creationFunctions, copyFunction, importHandler, exportHandler].join('\n'), c);
  const initialDocument = c.validateDocument(stored.drafts[course] || courseDocument(course));
  c.project = clone(initialDocument.project);
  c.source = initialDocument.code;
  c.retainedCourseSnapshot = JSON.stringify(c.snapshot());
  c.customRegistry = loadCustomProjects(storage, c.validateDocument);
  // Only the rendering/runtime reset step is stubbed. Opening and creation
  // still call the actual app functions, validation, snapshots and saveNow.
  c.installDesignDocument = (document, customId = null) => {
    c.activeCustomId = customId;
    c.lesson = customId ? {...blank, title: document.title} : c.examples.get(document.lessonId);
    c.project = clone(document.project);
    c.source = document.code;
    c.retainedCourseSnapshot = customId ? null : JSON.stringify(c.snapshot());
    c.saveNow();
  };
  return {c, storage, nodes, notices, downloads};
}

test('an unchanged course tab saving before a switch cannot replace a newer draft from another tab', () => {
  const storage = memoryStorage(), tabA = fixture(storage), tabB = fixture(storage);
  const staleCode = tabB.c.source;
  tabA.c.source = '# changed and saved in tab A';
  assert.equal(tabA.c.saveNow(), true);
  assert.equal(storage.learning().drafts.blink.code, tabA.c.source);
  assert.equal(tabB.c.source, staleCode);
  assert.equal(tabB.c.retainCurrentForTransition(), true);
  assert.equal(storage.learning().drafts.blink.code, '# changed and saved in tab A');
  assert.equal(tabB.c.stored.drafts.blink.code, '# changed and saved in tab A');
  assert.deepEqual(Object.keys(tabB.c.pendingCourseDrafts), []);
  assert.equal(tabB.nodes.get('saveStatus').textContent, '已保存到此浏览器');
});

test('saving a custom design merges current selection without replacing newer courses or completion states', () => {
  const storage = memoryStorage(), courseTab = fixture(storage), designTab = fixture(storage);
  designTab.c.createAndOpenDesign(createDesignDocument({board: 'pi5', template: 'camera_motion', title: '门口设计'}));
  const id = designTab.c.activeCustomId;
  courseTab.c.source = '# latest course work';
  courseTab.c.pendingCompletions = {blink: true, button: false};
  assert.equal(courseTab.c.saveNow(), true);
  const latestCourse = clone(storage.learning().drafts);
  designTab.c.source += '\n# custom-only change\n';
  assert.equal(designTab.c.saveNow(), true);
  const saved = storage.learning();
  assert.equal(saved.current, `custom:${id}`);
  assert.equal(saved.preferredBoard, 'pi5');
  assert.deepEqual(saved.drafts, latestCourse);
  assert.deepEqual(saved.completed, ['blink']);
  assert.deepEqual(saved.metadata, {keep: 'additional saved state'});
  assert.equal(storage.custom().projects.find(entry => entry.id === id).document.code, designTab.c.source);
});

test('quota failures retain pending course edits across a switch to custom and retry them after recovery', () => {
  const storage = memoryStorage(), f = fixture(storage);
  const savedBefore = storage.getItem(STORAGE);
  storage.failKeys.add(STORAGE);
  f.c.source = '# course work awaiting storage recovery';
  f.c.pendingCompletions = {blink: true};
  assert.equal(f.c.saveNow(), false);
  assert.equal(f.c.lastSnapshotRetained, true);
  assert.equal(f.c.pendingCourseDrafts.blink.code, f.c.source);
  assert.equal(f.c.pendingCompletions.blink, true);
  assert.equal(storage.getItem(STORAGE), savedBefore);
  assert.equal(f.nodes.get('saveStatus').textContent, '未保存，请导出备份');
  f.c.createAndOpenDesign(createDesignDocument({board: 'pi5', template: 'camera_usb'}));
  const customId = f.c.activeCustomId;
  assert.ok(customId);
  assert.equal(f.c.pendingCourseDrafts.blink.code, '# course work awaiting storage recovery');
  assert.equal(f.c.pendingCompletions.blink, true);
  assert.equal(f.c.persistenceAvailable, false);
  assert.match(f.nodes.get('customStorageMessage').textContent, /QuotaExceededError/);
  storage.failKeys.clear();
  assert.equal(f.c.saveNow(), true);
  const recovered = storage.learning();
  assert.equal(recovered.current, `custom:${customId}`);
  assert.equal(recovered.drafts.blink.code, '# course work awaiting storage recovery');
  assert.equal(recovered.drafts.button.code, '# saved button');
  assert.deepEqual(recovered.completed, ['button', 'blink']);
  assert.deepEqual(Object.keys(f.c.pendingCourseDrafts), []);
  assert.deepEqual(Object.keys(f.c.pendingCompletions), []);
  assert.equal(f.c.persistenceAvailable, true);
  assert.equal(f.c.learningSaveError, '');
  assert.equal(f.nodes.get('saveStatus').textContent, '已保存到此浏览器');
  assert.equal(f.nodes.get('saveStatus').title, '');
  assert.equal(f.nodes.get('customStorageMessage').hidden, true);
});

test('invalid long code blocks transitions while the actual export handler keeps the current in-memory source', () => {
  for (const custom of [false, true]) {
    const f = fixture();
    if (custom) f.c.createAndOpenDesign(createDesignDocument({template: 'pir_led'}));
    const before = f.storage.getItem(custom ? CUSTOM_PROJECTS_KEY : STORAGE);
    const projectBefore = clone(f.c.project), activeIdBefore = f.c.activeCustomId;
    f.c.source = '#'.repeat(100001);
    assert.equal(f.c.saveNow(), false);
    assert.equal(f.c.lastSnapshotRetained, false);
    assert.equal(f.c.retainCurrentForTransition(), false);
    assert.match(f.c.customSaveError, /100 KB/);
    assert.equal(f.c.source.length, 100001);
    assert.deepEqual(f.c.project, projectBefore);
    assert.equal(f.c.activeCustomId, activeIdBefore);
    assert.deepEqual(Object.keys(f.c.pendingCourseDrafts), []);
    if (custom) assert.equal(f.storage.getItem(CUSTOM_PROJECTS_KEY), before);
    else assert.equal(f.storage.learning().drafts.blink.code, '# saved blink');
    f.nodes.get('exportBtn').onclick();
    assert.equal(f.downloads.length, 1);
    const exported = JSON.parse(f.downloads[0].contents);
    assert.equal(exported.code, f.c.source);
    assert.deepEqual(exported.project, projectBefore);
    assert.equal(f.downloads[0].mime, 'application/json');
    assert.equal(f.nodes.get('saveStatus').textContent, '未保存，请导出备份');
  }
});

test('malformed storage read during save stays intact and successful retry clears the failure message', () => {
  const storage = memoryStorage(), f = fixture(storage), latestValid = storage.learning();
  const badRaw = JSON.stringify({current: {toString: null}, drafts: [], completed: []});
  storage.setExternal(STORAGE, badRaw);
  f.c.source = '# retained while external storage is invalid';
  assert.equal(f.c.saveNow(), false);
  assert.equal(storage.getItem(STORAGE), badRaw);
  assert.equal(f.c.pendingCourseDrafts.blink.code, f.c.source);
  assert.equal(f.c.lastSnapshotRetained, true);
  assert.equal(f.nodes.get('customStorageMessage').hidden, false);
  assert.match(f.c.learningSaveError, /存储格式无效/);
  storage.setExternal(STORAGE, JSON.stringify(latestValid));
  assert.equal(f.c.saveNow(), true);
  assert.equal(storage.learning().drafts.blink.code, f.c.source);
  assert.equal(f.c.learningSaveError, '');
  assert.equal(f.nodes.get('saveStatus').title, '');
  assert.equal(f.nodes.get('customStorageMessage').hidden, true);
});

test('a pre-existing load error prevents saving over the corrupt legacy key', () => {
  const storage = memoryStorage();
  const badRaw = '{broken legacy JSON';
  storage.setExternal(STORAGE, badRaw);
  const f = fixture(storage);
  assert.ok(f.c.learningLoadError);
  f.c.source = '# still available in memory';
  assert.equal(f.c.saveNow(), false);
  assert.equal(storage.getItem(STORAGE), badRaw);
  assert.equal(storage.writes.some(write => write.key === STORAGE), false);
  assert.equal(f.c.pendingCourseDrafts.blink.code, f.c.source);
  assert.match(f.nodes.get('saveStatus').title, /原存储已保留/);
});

test('the actual file-import handler turns old course exports into separate saved designs', async () => {
  const f = fixture();
  f.c.createAndOpenDesign(createDesignDocument({template: 'camera_csi', title: '已有设计'}));
  const existingId = f.c.activeCustomId;
  const existingDocument = clone(f.storage.custom().projects.find(entry => entry.id === existingId).document);
  const coursesBefore = f.storage.learning();
  const imported = courseDocument('blink', '# old exported course, imported independently');
  const fileText = JSON.stringify(imported);
  const target = {files: [{size: Buffer.byteLength(fileText), text: async () => fileText}], value: 'old-course.json'};
  await f.nodes.get('importFile').onchange({target});
  assert.equal(target.value, '');
  assert.notEqual(f.c.activeCustomId, existingId);
  assert.equal(f.c.lesson.id, 'blank');
  assert.equal(f.c.source, imported.code);
  const entries = f.storage.custom().projects;
  assert.equal(entries.length, 2);
  assert.deepEqual(entries.find(entry => entry.id === existingId).document, existingDocument);
  assert.equal(entries.find(entry => entry.id === f.c.activeCustomId).document.lessonId, 'blank');
  assert.equal(entries.find(entry => entry.id === f.c.activeCustomId).document.code, imported.code);
  assert.deepEqual(f.storage.learning().drafts, coursesBefore.drafts);
  assert.deepEqual(f.storage.learning().completed, coursesBefore.completed);
  assert.equal(f.storage.learning().current, `custom:${f.c.activeCustomId}`);
  assert.ok(f.notices.some(message => /独立设计.*课程草稿保留/.test(message)));
});

test('manual wire layout survives actual course save and reload while component movement keeps absolute waypoints',()=>{
  const f=fixture(),points=[{x:440.25,y:120},{x:610,y:120},{x:610,y:320}];
  f.c.project.wires[0]=withWireWaypoints(f.c.project.wires[0],points);
  const endpoints={from:f.c.project.wires[0].from,to:f.c.project.wires[0].to};
  assert.equal(f.c.saveNow(),true);
  assert.deepEqual(f.storage.learning().drafts.blink.project.wires[0].waypoints,points);
  const reloaded=fixture(f.storage);
  assert.deepEqual(clone(reloaded.c.project.wires[0].waypoints),points);
  reloaded.c.project.components[0].x=700;
  reloaded.c.project.components[0].y=250;
  assert.equal(reloaded.c.saveNow(),true);
  const moved=fixture(f.storage);
  assert.equal(moved.c.project.components[0].x,700);
  assert.equal(moved.c.project.components[0].y,250);
  assert.deepEqual(clone(moved.c.project.wires[0].waypoints),points);
  assert.equal(moved.c.project.wires[0].from,endpoints.from);
  assert.equal(moved.c.project.wires[0].to,endpoints.to);
});

test('actual custom save, reload and copy retain layout independently and resetting only the copy removes it',()=>{
  const f=fixture(),document=createDesignDocument({template:'pir_led',board:'pi5',title:'手动布线'});
  document.project.wires[0]=withWireWaypoints(document.project.wires[0],[{x:430,y:90},{x:600,y:90}]);
  f.c.createAndOpenDesign(document);
  const originalId=f.c.activeCustomId,points=[{x:440,y:95},{x:620,y:95},{x:620,y:170}];
  f.c.project.wires[0]=withWireWaypoints(f.c.project.wires[0],points);
  assert.equal(f.c.saveNow(),true);
  const originalDocument=clone(f.storage.custom().projects.find(entry=>entry.id===originalId).document);
  assert.deepEqual(originalDocument.project.wires[0].waypoints,points);
  f.c.copyCurrentDesign();
  const copyId=f.c.activeCustomId;
  assert.notEqual(copyId,originalId);
  assert.deepEqual(clone(f.c.project.wires[0].waypoints),points);
  assert.equal(f.storage.custom().projects.length,2);

  const reloaded=fixture(f.storage);
  reloaded.c.openCustomDesign(copyId);
  const copiedWire=reloaded.c.project.wires[0];
  assert.equal(copiedWire.from,originalDocument.project.wires[0].from);
  assert.equal(copiedWire.to,originalDocument.project.wires[0].to);
  assert.deepEqual(clone(copiedWire.waypoints),points);
  reloaded.c.project.wires[0]=resetWireWaypoints(copiedWire);
  assert.equal(reloaded.c.saveNow(),true);
  const resetReload=fixture(f.storage);
  resetReload.c.openCustomDesign(copyId);
  assert.equal(Object.hasOwn(resetReload.c.project.wires[0],'waypoints'),false);
  assert.equal(resetReload.c.project.wires[0].from,copiedWire.from);
  assert.equal(resetReload.c.project.wires[0].to,copiedWire.to);
  assert.deepEqual(f.storage.custom().projects.find(entry=>entry.id===originalId).document,originalDocument);
});

test('real JSON export and import preserve manual course wiring in a new design without replacing existing work',async()=>{
  const f=fixture(),points=[{x:430,y:100},{x:600.5,y:100},{x:600.5,y:320}];
  f.c.project.wires[0]=withWireWaypoints(f.c.project.wires[0],points);
  f.nodes.get('exportBtn').onclick();
  assert.equal(f.downloads.length,1);
  const exported=JSON.parse(f.downloads[0].contents);
  assert.equal(exported.lessonId,'blink');
  assert.deepEqual(exported.project.wires[0].waypoints,points);
  f.c.createAndOpenDesign(createDesignDocument({template:'camera_usb',title:'原有设计'}));
  const existingId=f.c.activeCustomId,existing=clone(f.storage.custom().projects[0].document);
  const coursesBefore=clone(f.storage.learning().drafts),text=f.downloads[0].contents;
  const target={files:[{size:Buffer.byteLength(text),text:async()=>text}],value:'manual-wires.json'};
  await f.nodes.get('importFile').onchange({target});
  assert.equal(target.value,'');
  assert.notEqual(f.c.activeCustomId,existingId);
  assert.deepEqual(clone(f.c.project.wires[0].waypoints),points);
  assert.equal(f.c.project.wires[0].from,exported.project.wires[0].from);
  assert.equal(f.c.project.wires[0].to,exported.project.wires[0].to);
  assert.deepEqual(f.storage.custom().projects.find(entry=>entry.id===existingId).document,existing);
  assert.deepEqual(f.storage.learning().drafts,coursesBefore);
  const imported=f.storage.custom().projects.find(entry=>entry.id===f.c.activeCustomId).document;
  assert.equal(imported.lessonId,'blank');
  assert.deepEqual(imported.project.wires[0].waypoints,points);
});

test('invalid manual points in imported JSON are rejected without changing current or saved projects',async()=>{
  const f=fixture(),document=createDesignDocument({template:'pir_led',title:'保留原设计'});
  document.project.wires[0]=withWireWaypoints(document.project.wires[0],[{x:430,y:100}]);
  f.c.createAndOpenDesign(document);
  const active=f.c.activeCustomId,current=clone(f.c.snapshot());
  const coursesBefore=f.storage.getItem(STORAGE),customBefore=f.storage.getItem(CUSTOM_PROJECTS_KEY);
  for (const invalid of [null,{},[{x:'10',y:20}],[{x:10,y:null}],[{x:-1,y:20}],[{x:20,y:651}],Array.from({length:13},()=>({x:10,y:20}))]) {
    const imported=courseDocument('blink');
    imported.project.wires[0].waypoints=invalid;
    assert.throws(()=>f.c.validateDocument(imported),/折点/);
    const text=JSON.stringify(imported),target={files:[{size:Buffer.byteLength(text),text:async()=>text}],value:'bad-layout.json'};
    await f.nodes.get('importFile').onchange({target});
    assert.equal(target.value,'');
    assert.match(f.notices.at(-1),/折点/);
    assert.equal(f.c.activeCustomId,active);
    assert.deepEqual(clone(f.c.snapshot()),current);
    assert.equal(f.storage.getItem(STORAGE),coursesBefore);
    assert.equal(f.storage.getItem(CUSTOM_PROJECTS_KEY),customBefore);
  }
});

test('invalid in-memory layout cannot overwrite either a course draft or a custom design',()=>{
  for (const custom of [false,true]) {
    const f=fixture();
    if(custom)f.c.createAndOpenDesign(createDesignDocument({template:'pir_led'}));
    const id=f.c.activeCustomId;
    const savedBefore=custom?f.storage.custom().projects.find(entry=>entry.id===id).document:f.storage.learning().drafts.blink;
    const wireBefore=clone(f.c.project.wires[0]);
    f.c.project.wires[0].waypoints=[{x:1200,y:100}];
    assert.equal(f.c.saveNow(),false);
    assert.equal(f.c.lastSnapshotRetained,false);
    assert.match(f.c.customSaveError,/折点.*画布范围/);
    assert.deepEqual(custom?f.storage.custom().projects.find(entry=>entry.id===id).document:f.storage.learning().drafts.blink,savedBefore);
    assert.deepEqual(f.c.project.wires[0].waypoints,[{x:1200,y:100}],'the unsaved edit remains available for correction');
    f.c.project.wires[0]=withWireWaypoints(wireBefore,[{x:440,y:100}]);
    assert.equal(f.c.saveNow(),true);
    assert.equal(f.c.customSaveError,'');
  }
});

test('actual document validation keeps legacy routing automatic and omits explicitly empty layout fields',()=>{
  const f=fixture(),document=courseDocument('blink');
  const legacy=f.c.validateDocument(document);
  assert.ok(legacy.project.wires.every(wire=>!Object.hasOwn(wire,'waypoints')));
  document.project.wires[0].waypoints=[];
  const empty=f.c.validateDocument(document);
  assert.equal(Object.hasOwn(empty.project.wires[0],'waypoints'),false);
  assert.equal(empty.project.wires[0].from,document.project.wires[0].from);
  assert.equal(empty.project.wires[0].to,document.project.wires[0].to);
});


test('vision settings survive course save, custom copy and JSON round trip without altering older drafts',async()=>{
  const f=fixture(), olderDrafts=clone(f.storage.learning().drafts);
  f.c.project.vision=normalizeVisionConfig({mode:'line',roiTop:0.7,lineThreshold:75});
  assert.equal(f.c.saveNow(),true);
  assert.equal(f.storage.learning().drafts.blink.project.vision.roiTop,0.7);
  assert.deepEqual(f.storage.learning().drafts.button,olderDrafts.button);
  f.c.copyCurrentDesign();
  const copiedId=f.c.activeCustomId,expected=clone(f.c.project.vision);
  assert.equal(expected.mode,'line');
  f.nodes.get('exportBtn').onclick();
  const exported=f.downloads.at(-1), text=exported.contents;
  const target={files:[{size:Buffer.byteLength(text),text:async()=>text}],value:'vision.json'};
  await f.nodes.get('importFile').onchange({target});
  assert.notEqual(f.c.activeCustomId,copiedId);
  assert.deepEqual(clone(f.c.project.vision),expected);
  assert.deepEqual(f.storage.custom().projects.find(entry=>entry.id===copiedId).document.project.vision,expected);
  assert.deepEqual(f.storage.learning().drafts.button,olderDrafts.button);
});

test('invalid or media-bearing vision settings are rejected before replacing any saved project',async()=>{
  const f=fixture(),savedLearning=f.storage.getItem(STORAGE),savedCustom=f.storage.getItem(CUSTOM_PROJECTS_KEY),before=clone(f.c.snapshot());
  for(const vision of [null,{mode:'face'},{hueTolerance:-1},{roiTop:1},{source:'camera'},{image:'data:image/png;base64,abc'}]){
    const imported=courseDocument('blink');imported.project.vision=vision;
    const text=JSON.stringify(imported),target={files:[{size:Buffer.byteLength(text),text:async()=>text}],value:'invalid-vision.json'};
    await f.nodes.get('importFile').onchange({target});
    assert.deepEqual(clone(f.c.snapshot()),before);
    assert.equal(f.storage.getItem(STORAGE),savedLearning);
    assert.equal(f.storage.getItem(CUSTOM_PROJECTS_KEY),savedCustom);
    assert.match(f.notices.at(-1),/视觉/);
  }
});
