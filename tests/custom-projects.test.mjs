import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOM_PROJECTS_KEY, loadCustomProjects, saveCustomProjects, listCustomProjects,
  createCustomProject, saveCustomProject, renameCustomProject, duplicateCustomProject,
  touchCustomProject, migrateLegacyBlank,
} from '../dist/custom-projects.js';
import {normalizeBoardId} from '../dist/board-profiles.js';

const clone = value => JSON.parse(JSON.stringify(value));
const courseKey = 'pi-lab-learning-v1';
const makeStorage = (initial = {}) => {
  const values = new Map(Object.entries(initial));
  return {
    writes: [], fail: false,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) {
      if (this.fail) throw new Error('QuotaExceededError');
      this.writes.push({key, value});
      values.set(key, String(value));
    },
  };
};
const documentFor = (board = 'pi4b', title = '自己的接线') => ({
  version: 1, lessonId: 'blank', title, code: '# 添加元件、接线，再编写程序\n',
  project: {board, components: [{id: 'led1', type: 'led', x: 650, y: 160, props: {color: '#ff0000'}}], wires: []},
});
// The registry delegates circuit validation to the caller. This small validator
// tests that boundary without importing app.js (which owns the DOM).
const validate = value => {
  if (!value || typeof value.code !== 'string' || !value.project
      || !Array.isArray(value.project.components) || !Array.isArray(value.project.wires)) throw new Error('invalid document');
  if (value.code.length > 100000) throw new Error('code too long');
  return {...clone(value), version: 1, project: {...clone(value.project), board: normalizeBoardId(value.project.board)}};
};
const empty = () => loadCustomProjects(makeStorage(), validate);

test('custom registry uses a separate key and does not write during load', () => {
  const courses = JSON.stringify({current: 'blink', preferredBoard: 'pi5', drafts: {blink: documentFor()}, completed: ['blink']});
  const storage = makeStorage({[courseKey]: courses});
  const registry = loadCustomProjects(storage, validate);
  assert.deepEqual(registry, {version: 1, projects: [], legacyBlankId: null});
  assert.notEqual(CUSTOM_PROJECTS_KEY, courseKey);
  assert.equal(storage.getItem(courseKey), courses);
  assert.deepEqual(storage.writes, []);
});

test('creation preserves both boards and makes detached blank documents from templates or courses', () => {
  let registry = empty();
  for (const board of ['pi4b', 'pi5']) {
    const source = documentFor(board);
    source.lessonId = 'blink';
    const before = clone(source), previous = clone(registry);
    const created = createCustomProject(registry, source, validate, {id: board, now: 10});
    assert.deepEqual(source, before);
    assert.deepEqual(registry, previous);
    assert.equal(created.entry.document.lessonId, 'blank');
    assert.equal(created.entry.document.project.board, board);
    assert.equal(created.entry.createdAt, 10);
    created.entry.document.project.components[0].props.color = '#000000';
    source.project.components.length = 0;
    assert.equal(created.registry.projects.at(-1).document.project.components[0].props.color, '#ff0000');
    registry = created.registry;
  }
  assert.equal(registry.projects.length, 2);
});

test('generated IDs are independent even with identical names, documents and times', () => {
  let registry = empty();
  for (let i = 0; i < 30; i++) registry = createCustomProject(registry, documentFor(), validate, {now: 0}).registry;
  assert.equal(new Set(registry.projects.map(entry => entry.id)).size, 30);
  assert.ok(registry.projects.every(entry => entry.document.title === '自己的接线'));
});

test('explicit ID collisions, unknown saves and invalid documents do not alter existing projects', () => {
  const registry = createCustomProject(empty(), documentFor(), validate, {id: 'first', now: 1}).registry;
  const before = clone(registry);
  assert.throws(() => createCustomProject(registry, documentFor('pi5'), validate, {id: 'first'}), /ID 已存在/);
  assert.throws(() => saveCustomProject(registry, 'missing', documentFor(), validate), /未找到/);
  assert.throws(() => createCustomProject(registry, documentFor('pi5b'), validate), /主板版本/);
  assert.throws(() => createCustomProject(registry, {...documentFor(), version: 2}, validate), /有效/);
  assert.throws(() => createCustomProject(registry, {...documentFor(), code: 'x'.repeat(100001)}, validate), /too long/);
  assert.throws(() => createCustomProject(registry, documentFor(), undefined), /验证函数/);
  assert.throws(() => createCustomProject(registry, documentFor(), validate, {id: '__proto__'}), /ID 格式/);
  assert.deepEqual(registry, before);
});

test('saving one project retains creation time, other documents and all project fields', () => {
  let registry = createCustomProject(empty(), documentFor(), validate, {id: 'first', now: 1}).registry;
  registry = createCustomProject(registry, documentFor('pi5'), validate, {id: 'second', now: 2}).registry;
  const before = clone(registry), document = documentFor('pi5', '保存后的名称');
  document.code = 'print("hello")\n';
  document.project.wires.push({id: 'w1', from: 'pi:11', to: 'led1:a', color: '#ffffff'});
  document.project.connections = [{type: 'csi', componentId: 'camera1', boardPort: 'camera0'}];
  const saved = saveCustomProject(registry, 'first', document, validate, {now: 50});
  assert.deepEqual(registry, before);
  assert.deepEqual(saved.projects[1], before.projects[1]);
  assert.deepEqual(saved.projects[0].document, document);
  assert.equal(saved.projects[0].createdAt, 1);
  assert.equal(saved.projects[0].updatedAt, 50);
  assert.equal(saved.projects[0].lastOpenedAt, 50);
  document.project.wires.length = 0;
  assert.equal(saved.projects[0].document.project.wires.length, 1);
});

test('recent use ordering is detached and opening does not pretend the content was edited', () => {
  let registry = createCustomProject(empty(), documentFor(), validate, {id: 'first', now: 1}).registry;
  registry = createCustomProject(registry, documentFor(), validate, {id: 'second', now: 2}).registry;
  const touched = touchCustomProject(registry, 'first', {now: 20});
  assert.equal(registry.projects[0].lastOpenedAt, 1);
  assert.equal(touched.projects[0].updatedAt, 1);
  assert.equal(touched.projects[0].lastOpenedAt, 20);
  const list = listCustomProjects(touched);
  assert.deepEqual(list.map(entry => entry.id), ['first', 'second']);
  list[0].document.title = 'only this list';
  assert.equal(touched.projects[0].document.title, '自己的接线');
});

test('rename and duplicate keep wiring and board while retaining distinct IDs', () => {
  const original = createCustomProject(empty(), documentFor('pi5'), validate, {id: 'original', now: 1}).registry;
  const renamed = renameCustomProject(original, 'original', '  门口  摄像头\n与传感器 ', validate, {now: 4});
  assert.equal(renamed.projects[0].document.title, '门口 摄像头 与传感器');
  assert.equal(original.projects[0].document.title, '自己的接线');
  assert.deepEqual(renamed.projects[0].document.project, original.projects[0].document.project);
  const copied = duplicateCustomProject(renamed, 'original', validate, {id: 'copy', now: 6});
  assert.equal(copied.entry.document.title, '门口 摄像头 与传感器（副本）');
  assert.equal(copied.entry.document.project.board, 'pi5');
  assert.equal(copied.entry.createdAt, 6);
  assert.equal(copied.registry.projects.length, 2);
  assert.deepEqual(copied.registry.projects[0], renamed.projects[0]);
  copied.entry.document.project.components.length = 0;
  assert.equal(copied.registry.projects[0].document.project.components.length, 1);
  assert.equal(copied.registry.projects[1].document.project.components.length, 1);
  assert.throws(() => renameCustomProject(renamed, 'original', '   ', validate), /名称/);
});

test('titles have a safe length and duplicate suffix remains visible at the limit', () => {
  const document = documentFor();
  delete document.title;
  const created = createCustomProject(empty(), document, validate, {id: 'first', now: 1});
  assert.equal(created.entry.document.title, '我的自由实验');
  const renamed = renameCustomProject(created.registry, 'first', '名'.repeat(120), validate);
  assert.equal(renamed.projects[0].document.title.length, 80);
  const copied = duplicateCustomProject(renamed, 'first', validate);
  assert.equal(copied.entry.document.title.length, 80);
  assert.ok(copied.entry.document.title.endsWith('（副本）'));
});

test('save and reload round trip only the custom registry and invoke the app validator', () => {
  const courses = JSON.stringify({current: 'blink', drafts: {blink: documentFor()}, completed: []});
  const storage = makeStorage({[courseKey]: courses});
  let registry = loadCustomProjects(storage, validate);
  registry = createCustomProject(registry, documentFor('pi5'), validate, {id: 'one', now: 1}).registry;
  saveCustomProjects(storage, registry);
  let validations = 0;
  const restored = loadCustomProjects(storage, document => { validations++; return validate(document); });
  assert.equal(validations, 1);
  assert.deepEqual(restored, registry);
  assert.equal(storage.getItem(courseKey), courses);
  assert.ok(storage.writes.every(write => write.key === CUSTOM_PROJECTS_KEY));
  assert.deepEqual(Object.keys(JSON.parse(storage.getItem(CUSTOM_PROJECTS_KEY))).sort(), ['legacyBlankId', 'projects', 'version']);
});

test('legacy blank migrates once without altering course drafts, existing projects or edited migration', () => {
  const legacyBlank = documentFor('pi5', '原来的自由实验');
  const courses = JSON.stringify({current: 'blank', drafts: {blink: documentFor(), blank: legacyBlank}, completed: ['blink']});
  const storage = makeStorage({[courseKey]: courses});
  let registry = loadCustomProjects(storage, validate);
  registry = createCustomProject(registry, documentFor(), validate, {id: 'existing', now: 1}).registry;
  const existing = clone(registry.projects[0]), original = clone(legacyBlank);
  const migrated = migrateLegacyBlank(registry, legacyBlank, validate, {id: 'migrated', now: 2});
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.registry.legacyBlankId, 'migrated');
  assert.deepEqual(migrated.entry.document, original);
  assert.deepEqual(migrated.registry.projects[0], existing);
  assert.deepEqual(legacyBlank, original);
  registry = renameCustomProject(migrated.registry, 'migrated', '继续编辑后的项目', validate, {now: 3});
  saveCustomProjects(storage, registry);
  registry = loadCustomProjects(storage, validate);
  legacyBlank.code = '# old draft changed';
  const again = migrateLegacyBlank(registry, legacyBlank, validate, {id: 'must_not_create', now: 4});
  assert.equal(again.migrated, false);
  assert.equal(again.entry.id, 'migrated');
  assert.equal(again.entry.document.title, '继续编辑后的项目');
  assert.equal(again.entry.document.code, original.code);
  assert.equal(again.registry.projects.length, 2);
  assert.equal(storage.getItem(courseKey), courses);
});

test('absent or invalid legacy drafts cannot wipe valid custom projects', () => {
  const registry = createCustomProject(empty(), documentFor(), validate, {id: 'existing', now: 1}).registry;
  const before = clone(registry);
  for (const value of [null, undefined]) {
    const result = migrateLegacyBlank(registry, value, validate);
    assert.equal(result.migrated, false);
    assert.equal(result.entry, null);
    assert.deepEqual(result.registry, registry);
  }
  assert.throws(() => migrateLegacyBlank(registry, {...documentFor(), lessonId: 'blink'}, validate), /原草稿已保留/);
  assert.throws(() => migrateLegacyBlank(registry, {...documentFor(), project: null}, validate), /有效/);
  assert.deepEqual(registry, before);
});

test('corrupt, unsupported and partially invalid saved registries fail closed without writes', () => {
  const valid = createCustomProject(empty(), documentFor(), validate, {id: 'first', now: 1}).registry;
  const duplicate = clone(valid); duplicate.projects.push(clone(duplicate.projects[0]));
  const badBoard = clone(valid); badBoard.projects[0].document.project.board = 'pi6';
  const badTime = clone(valid); badTime.projects[0].updatedAt = -1;
  const badMigration = {...clone(valid), legacyBlankId: 'missing'};
  for (const raw of ['', '{', 'null', '{}', JSON.stringify({...valid, version: 2}), ...[duplicate, badBoard, badTime, badMigration].map(JSON.stringify)]) {
    const storage = makeStorage({[CUSTOM_PROJECTS_KEY]: raw});
    assert.throws(() => loadCustomProjects(storage, validate));
    assert.equal(storage.getItem(CUSTOM_PROJECTS_KEY), raw);
    assert.deepEqual(storage.writes, []);
    assert.throws(() => saveCustomProjects(storage, empty()), /现存项目未被覆盖/);
    assert.equal(storage.getItem(CUSTOM_PROJECTS_KEY), raw);
  }
});

test('older entry without lastOpenedAt loads with its update time', () => {
  const registry = createCustomProject(empty(), documentFor(), validate, {id: 'first', now: 5}).registry;
  delete registry.projects[0].lastOpenedAt;
  const storage = makeStorage({[CUSTOM_PROJECTS_KEY]: JSON.stringify(registry)});
  const restored = loadCustomProjects(storage, validate);
  assert.equal(restored.projects[0].lastOpenedAt, 5);
});

test('a quota failure preserves both stored data and the ability to retry the same changes', () => {
  const storage = makeStorage();
  let registry = loadCustomProjects(storage, validate);
  registry = createCustomProject(registry, documentFor(), validate, {id: 'first', now: 1}).registry;
  saveCustomProjects(storage, registry);
  const before = storage.getItem(CUSTOM_PROJECTS_KEY);
  registry = renameCustomProject(registry, 'first', '未写入的更改', validate, {now: 2});
  storage.fail = true;
  assert.throws(() => saveCustomProjects(storage, registry), /QuotaExceededError/);
  assert.equal(storage.getItem(CUSTOM_PROJECTS_KEY), before);
  storage.fail = false;
  saveCustomProjects(storage, registry);
  assert.equal(loadCustomProjects(storage, validate).projects[0].document.title, '未写入的更改');
});

test('a stale tab cannot overwrite projects saved by another tab', () => {
  const storage = makeStorage();
  let firstTab = loadCustomProjects(storage, validate), secondTab = loadCustomProjects(storage, validate);
  firstTab = createCustomProject(firstTab, documentFor(), validate, {id: 'first', now: 1}).registry;
  saveCustomProjects(storage, firstTab);
  const before = storage.getItem(CUSTOM_PROJECTS_KEY);
  secondTab = createCustomProject(secondTab, documentFor('pi5'), validate, {id: 'second', now: 2}).registry;
  assert.throws(() => saveCustomProjects(storage, secondTab), /其他页面更改/);
  assert.equal(storage.getItem(CUSTOM_PROJECTS_KEY), before);
  assert.equal(secondTab.projects[0].id, 'second', 'unsaved work remains available for export');
  secondTab = loadCustomProjects(storage, validate);
  secondTab = createCustomProject(secondTab, documentFor('pi5'), validate, {id: 'second', now: 2}).registry;
  saveCustomProjects(storage, secondTab);
  assert.deepEqual(loadCustomProjects(storage, validate).projects.map(entry => entry.id), ['first', 'second']);
});

test('clock rollback and invalid times cannot reorder a project into its own past', () => {
  const registry = createCustomProject(empty(), documentFor(), validate, {id: 'first', now: 100}).registry;
  const touched = touchCustomProject(registry, 'first', {now: 50});
  assert.equal(touched.projects[0].lastOpenedAt, 100);
  const saved = saveCustomProject(touched, 'first', documentFor(), validate, {now: 40});
  assert.equal(saved.projects[0].updatedAt, 100);
  for (const now of [-1, NaN, Infinity, '10', 0.5]) {
    assert.throws(() => touchCustomProject(registry, 'first', {now}), /时间戳/);
  }
});

test('validation receives a private copy and cannot mutate a template or existing registry', () => {
  const source = documentFor(), before = clone(source);
  const mutatingValidator = value => {
    value.project.components[0].x = 200;
    value.code = '# normalized';
    return validate(value);
  };
  const created = createCustomProject(empty(), source, mutatingValidator, {id: 'first', now: 1});
  assert.deepEqual(source, before);
  assert.equal(created.entry.document.project.components[0].x, 200);
  assert.equal(created.entry.document.code, '# normalized');
  const original = clone(created.registry);
  assert.throws(() => saveCustomProject(created.registry, 'first', source, value => {
    value.project.components.length = 0;
    throw new Error('invalid wiring');
  }), /invalid wiring/);
  assert.deepEqual(created.registry, original);
  assert.deepEqual(source, before);
});
