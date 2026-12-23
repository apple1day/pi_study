import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeLearningState, mergeLearningState} from '../dist/learning-storage.js';

const copy = value => structuredClone(value);
const documentFor = code => ({
  version: 1, lessonId: 'blink', title: 'LED 实验', code,
  project: {board: 'pi4b', components: [{id: 'led1', props: {color: '#ff0000'}}], wires: []},
});
const stateFor = () => ({
  current: 'blink', preferredBoard: 'pi4b',
  drafts: {blink: documentFor('# current blink'), button: documentFor('# current button')},
  completed: ['blink'], metadata: {versionLabel: 'keep me', extra: ['saved']},
});

test('normalization creates a fresh default only for null and defaults a missing current', () => {
  const first = normalizeLearningState(null), second = normalizeLearningState(null);
  assert.deepEqual(first, {current: 'blank', drafts: {}, completed: []});
  assert.notEqual(first.drafts, second.drafts);
  assert.notEqual(first.completed, second.completed);
  const old = {drafts: {}, completed: [], preferredBoard: 'pi5', futureMetadata: {enabled: true}};
  const normalized = normalizeLearningState(old);
  assert.equal(normalized.current, 'blank');
  assert.equal(normalized.preferredBoard, 'pi5');
  assert.deepEqual(normalized.futureMetadata, old.futureMetadata);
  assert.equal(Object.hasOwn(old, 'current'), false);
});

test('normalization rejects malformed state instead of making it overwriteable', () => {
  const valid = stateFor();
  const malformed = [
    undefined, false, 1, 'saved', [], {},
    {...valid, drafts: null}, {...valid, drafts: []}, {...valid, drafts: 'drafts'},
    {...valid, completed: {}}, {...valid, completed: null},
    {...valid, completed: ['blink', null]}, {...valid, completed: ['blink', 1]},
    {...valid, completed: new Array(1)},
    {...valid, current: undefined}, {...valid, current: null}, {...valid, current: false},
    {...valid, current: {toString: null}},
  ];
  for (const value of malformed) assert.throws(() => normalizeLearningState(value), /存储格式无效/);
});

test('normalization isolates nested drafts, progress and additional fields', () => {
  const original = stateFor(), before = copy(original);
  const normalized = normalizeLearningState(original);
  normalized.drafts.blink.project.components[0].props.color = '#000000';
  normalized.drafts.button.code = '# edited';
  normalized.completed.push('button');
  normalized.metadata.extra.push('another');
  assert.deepEqual(original, before);
});

test('a custom-design patch preserves courses and completion changes saved by another tab', () => {
  const startupState = stateFor();
  const latestFromOtherTab = mergeLearningState(startupState, {
    drafts: {blink: documentFor('# newer work from tab A')}, completions: {button: true},
  });
  const before = copy(latestFromOtherTab);
  const result = mergeLearningState(latestFromOtherTab, {
    current: 'custom:project_b', preferredBoard: 'pi5', drafts: {}, completions: {},
  });
  assert.equal(result.current, 'custom:project_b');
  assert.equal(result.preferredBoard, 'pi5');
  assert.equal(result.drafts.blink.code, '# newer work from tab A');
  assert.equal(result.drafts.button.code, '# current button');
  assert.deepEqual(result.completed, ['blink', 'button']);
  assert.deepEqual(result.metadata, before.metadata);
  assert.deepEqual(latestFromOtherTab, before);
});

test('pending edits to different courses merge without replaying a stale full draft collection', () => {
  const initial = stateFor();
  const patchA = {current: 'blink', drafts: {blink: documentFor('# tab A blink')}};
  const patchB = {current: 'button', drafts: {button: documentFor('# tab B button')}};
  const afterA = mergeLearningState(initial, patchA);
  const afterBoth = mergeLearningState(afterA, patchB);
  assert.equal(afterBoth.current, 'button');
  assert.equal(afterBoth.drafts.blink.code, '# tab A blink');
  assert.equal(afterBoth.drafts.button.code, '# tab B button');
  assert.equal(initial.drafts.blink.code, '# current blink');
  assert.equal(initial.drafts.button.code, '# current button');
  assert.equal(afterA.drafts.button.code, '# current button');
});

test('completion patches add or remove only named lessons and preserve latest progress', () => {
  const initial = stateFor();
  const afterA = mergeLearningState(initial, {completions: {button: true, servo: true}});
  const afterB = mergeLearningState(afterA, {completions: {blink: false, button: true, motor: true}});
  assert.deepEqual(afterB.completed, ['button', 'servo', 'motor']);
  assert.deepEqual(afterA.completed, ['blink', 'button', 'servo']);
  assert.deepEqual(initial.completed, ['blink']);
  const oldDuplicates = {...initial, completed: ['blink', 'blink', 'servo']};
  assert.deepEqual(mergeLearningState(oldDuplicates, {completions: {blink: false}}).completed, ['servo']);
  assert.deepEqual(mergeLearningState(afterB, {completions: {missing: false}}).completed, afterB.completed);
});

test('merging returns fully isolated state, including documents supplied by the patch', () => {
  const latest = stateFor();
  const patch = {drafts: {blink: documentFor('# new blink')}, completions: {button: true}};
  const latestBefore = copy(latest), patchBefore = copy(patch);
  const merged = mergeLearningState(latest, patch);
  merged.drafts.blink.project.components[0].props.color = '#000000';
  merged.drafts.button.project.components.length = 0;
  merged.completed.push('rover');
  merged.metadata.extra[0] = 'changed';
  assert.deepEqual(latest, latestBefore);
  assert.deepEqual(patch, patchBefore);
  patch.drafts.blink.code = '# changed outside';
  assert.equal(merged.drafts.blink.code, '# new blink');
});

test('optional patches preserve omitted fields and cannot replace progress wholesale', () => {
  const latest = stateFor();
  assert.deepEqual(mergeLearningState(latest), latest);
  assert.deepEqual(mergeLearningState(latest, {}), latest);
  const result = mergeLearningState(latest, {
    preferredBoard: 'pi5', completed: [], metadata: {extra: ['must not replace']},
  });
  assert.equal(result.current, 'blink');
  assert.equal(result.preferredBoard, 'pi5');
  assert.deepEqual(result.completed, ['blink']);
  assert.deepEqual(result.metadata, latest.metadata);
  assert.deepEqual(mergeLearningState(null, {current: 'custom:first'}), {current: 'custom:first', drafts: {}, completed: []});
});

test('invalid patches fail without changing latest data or the pending patch', () => {
  const latest = stateFor(), before = copy(latest);
  const badPatches = [
    null, [], 'patch',
    {current: null}, {current: {toString: null}}, {preferredBoard: 5},
    {drafts: undefined}, {drafts: null}, {drafts: []},
    {completions: null}, {completions: []}, {completions: {blink: 'true'}},
    {completions: {button: true, blink: 0}},
  ];
  for (const patch of badPatches) {
    const patchBefore = copy(patch);
    assert.throws(() => mergeLearningState(latest, patch));
    assert.deepEqual(latest, before);
    assert.deepEqual(patch, patchBefore);
  }
});

test('JSON round trips retain extra data and arbitrary draft keys as own data properties', () => {
  const latest = JSON.parse('{"current":"blink","drafts":{"__proto__":{"code":"retained"}},"completed":[],"future":{"flags":[1,2]}}');
  const patch = JSON.parse('{"drafts":{"constructor":{"code":"second"}}}');
  const merged = mergeLearningState(latest, patch);
  assert.equal(Object.getPrototypeOf(merged.drafts), Object.prototype);
  assert.equal(Object.hasOwn(merged.drafts, '__proto__'), true);
  assert.equal(merged.drafts.__proto__.code, 'retained');
  assert.equal(Object.hasOwn(merged.drafts, 'constructor'), true);
  assert.equal(merged.drafts.constructor.code, 'second');
  assert.deepEqual(normalizeLearningState(JSON.parse(JSON.stringify(merged))), merged);
  assert.deepEqual(merged.future, {flags: [1, 2]});
});
