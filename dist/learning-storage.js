/**
 * Pure helpers for the existing pi-lab-learning-v1 state. Storage I/O belongs
 * to the app: read the latest state, merge only this tab's pending changes,
 * write it, then clear pending changes only after a successful write.
 * Draft documents are validated by the app, not by this persistence layer.
 */
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.hasOwn(value, key);

/** Validate the envelope and detach all nested data without dropping fields. */
export function normalizeLearningState(value) {
  if (value === null) return {current: 'blank', drafts: {}, completed: []};
  if (!isRecord(value) || !own(value, 'drafts') || !isRecord(value.drafts)
      || !own(value, 'completed') || !Array.isArray(value.completed)
      || [...value.completed].some(item => typeof item !== 'string')
      || (own(value, 'current') && typeof value.current !== 'string')) {
    throw new Error('课程草稿存储格式无效；原存储应保留。');
  }
  const state = structuredClone(value);
  if (!own(value, 'current')) state.current = 'blank';
  return state;
}

/**
 * patch fields are optional:
 *   current / preferredBoard: string
 *   drafts: {lessonId: document} -- only drafts changed by this tab
 *   completions: {lessonId: boolean} -- individual completion changes
 * Other patch fields are ignored; other latest-state fields are preserved.
 * This function does not read storage, provide a lock, or clear pending edits.
 */
export function mergeLearningState(latest, patch = {}) {
  const state = normalizeLearningState(latest);
  if (!isRecord(patch)) throw new Error('课程保存补丁必须是对象。');
  for (const key of ['current', 'preferredBoard']) {
    if (!own(patch, key)) continue;
    if (typeof patch[key] !== 'string') throw new Error(`${key} 必须是文字。`);
    state[key] = patch[key];
  }
  if (own(patch, 'drafts')) {
    if (!isRecord(patch.drafts)) throw new Error('待保存的课程草稿必须是对象。');
    // Object spread preserves arbitrary JSON keys as data properties rather
    // than assigning them through an object's inherited property setters.
    state.drafts = {...state.drafts, ...structuredClone(patch.drafts)};
  }
  if (own(patch, 'completions')) {
    if (!isRecord(patch.completions)) throw new Error('待保存的完成状态必须是对象。');
    for (const [lessonId, completed] of Object.entries(patch.completions)) {
      if (typeof completed !== 'boolean') throw new Error('课程完成状态必须是布尔值。');
      if (completed) {
        if (!state.completed.includes(lessonId)) state.completed.push(lessonId);
      } else {
        state.completed = state.completed.filter(id => id !== lessonId);
      }
    }
  }
  return state;
}
