/**
 * Custom projects live outside the course drafts in pi-lab-learning-v1.
 * Documents keep the existing version 1 / lessonId: 'blank' format. The app
 * stores `custom:${entry.id}` as its current selection, never as a lessonId.
 *
 * Mutation helpers return new registries and detached entries. Assign the new
 * registry before calling saveCustomProjects(storage, registry). A registry
 * loaded here retains its storage revision through these helpers; concurrent
 * changes fail without overwriting another tab's projects.
 * Templates and document validation belong to the app, not this storage module.
 */
export const CUSTOM_PROJECTS_KEY = 'pi-lab-custom-projects-v1';

const origins = new WeakMap();
const clone = value => JSON.parse(JSON.stringify(value));
const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value);
const validTime = value => Number.isSafeInteger(value) && value >= 0;
let fallbackSequence = 0;

function titleFor(value, fallback = '我的自由实验') {
  if (value === undefined) return fallback;
  if (typeof value !== 'string') throw new Error('项目名称必须是文字。');
  const title = value.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!title) throw new Error('请输入项目名称。');
  return title;
}

function timestamp(options = {}) {
  const now = options.now === undefined ? Date.now() : options.now;
  if (!validTime(now)) throw new Error('项目时间必须是有效的毫秒时间戳。');
  return now;
}

function checkDocument(document) {
  if (!isRecord(document) || document.version !== 1 || document.lessonId !== 'blank'
      || typeof document.title !== 'string' || !document.title.trim() || document.title.length > 80
      || typeof document.code !== 'string' || !isRecord(document.project)
      || !Array.isArray(document.project.components) || !Array.isArray(document.project.wires)) {
    throw new Error('自定义项目必须包含有效的名称、代码和接线文档。');
  }
}

function validatedDocument(value, validateDocument) {
  if (typeof validateDocument !== 'function') throw new TypeError('需要项目验证函数。');
  if (!isRecord(value) || (value.version !== undefined && value.version !== 1)
      || typeof value.code !== 'string' || !isRecord(value.project)) {
    throw new Error('请选择有效的 Pi Lab 项目文档。');
  }
  // Give even a mutating validator its own copy. A copied course becomes a
  // custom document without changing its original lesson or draft.
  const input = clone(value);
  input.version = 1;
  input.lessonId = 'blank';
  input.title = titleFor(value.title);
  const checked = validateDocument(input);
  if (!isRecord(checked)) throw new Error('项目验证没有返回有效文档。');
  const document = {
    version: 1, lessonId: 'blank', title: input.title,
    code: checked.code, project: clone(checked.project),
    ...(typeof checked.cCode === 'string' ? {cCode:checked.cCode} : {}),
    ...(typeof checked.cppCode === 'string' ? {cppCode:checked.cppCode} : {}),
    ...(['python','c','cpp'].includes(checked.language) ? {language:checked.language} : {}),
  };
  checkDocument(document);
  return document;
}

function copyRegistry(registry, validateDocument) {
  if (!isRecord(registry) || registry.version !== 1 || !Array.isArray(registry.projects)) {
    throw new Error('自定义项目列表格式或版本不受支持；现有内容已保留。');
  }
  const ids = new Set();
  const projects = registry.projects.map(entry => {
    if (!isRecord(entry) || !validId(entry.id) || ids.has(entry.id)
        || !validTime(entry.createdAt) || !validTime(entry.updatedAt)
        || entry.updatedAt < entry.createdAt) {
      throw new Error('自定义项目列表包含重复 ID 或无效记录；现有内容已保留。');
    }
    ids.add(entry.id);
    const lastOpenedAt = entry.lastOpenedAt === undefined ? entry.updatedAt : entry.lastOpenedAt;
    if (!validTime(lastOpenedAt) || lastOpenedAt < entry.createdAt) {
      throw new Error('自定义项目的最近使用时间无效；现有内容已保留。');
    }
    const document = validateDocument ? validatedDocument(entry.document, validateDocument) : clone(entry.document);
    checkDocument(document);
    return {id: entry.id, document, createdAt: entry.createdAt, updatedAt: entry.updatedAt, lastOpenedAt};
  });
  const legacyBlankId = registry.legacyBlankId === undefined ? null : registry.legacyBlankId;
  if (legacyBlankId !== null && (!validId(legacyBlankId) || !ids.has(legacyBlankId))) {
    throw new Error('旧自由实验的迁移记录无效；现有内容已保留。');
  }
  const next = {version: 1, projects, legacyBlankId};
  const origin = origins.get(registry);
  if (origin) origins.set(next, origin);
  return next;
}

function entryFor(registry, id) {
  const entry = registry.projects.find(project => project.id === id);
  if (!entry) throw new Error('未找到这个自定义项目，请重新选择项目。');
  return entry;
}

function newId(registry, options, now) {
  if (options.id !== undefined) {
    if (!validId(options.id)) throw new Error('项目 ID 格式无效。');
    if (registry.projects.some(entry => entry.id === options.id)) throw new Error('项目 ID 已存在，原项目已保留。');
    return options.id;
  }
  let id;
  do {
    // IDs are local identifiers, not credentials. The fallback also works
    // when the static app is served in a context without crypto.randomUUID.
    const suffix = globalThis.crypto?.randomUUID?.()
      || `${now.toString(36)}_${(++fallbackSequence).toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    id = `project_${suffix}`;
  } while (registry.projects.some(entry => entry.id === id));
  return id;
}

/** Load only the custom registry. Malformed existing data is never discarded. */
export function loadCustomProjects(storage, validateDocument) {
  if (!storage || typeof storage.getItem !== 'function') throw new TypeError('需要可读取的本地存储。');
  if (typeof validateDocument !== 'function') throw new TypeError('需要项目验证函数。');
  const raw = storage.getItem(CUSTOM_PROJECTS_KEY);
  let registry;
  if (raw === null) {
    registry = {version: 1, projects: [], legacyBlankId: null};
  } else {
    if (typeof raw !== 'string') throw new Error('无法读取自定义项目列表；现有内容已保留。');
    let parsed;
    try { parsed = JSON.parse(raw); }
    catch { throw new Error('自定义项目列表 JSON 已损坏；现有内容已保留。'); }
    registry = copyRegistry(parsed, validateDocument);
  }
  origins.set(registry, {storage, raw});
  return registry;
}

/** Persist one whole registry atomically with localStorage.setItem. */
export function saveCustomProjects(storage, registry) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
    throw new TypeError('需要可读写的本地存储。');
  }
  const serialized = JSON.stringify(copyRegistry(registry));
  const origin = origins.get(registry);
  const current = storage.getItem(CUSTOM_PROJECTS_KEY);
  if (origin?.storage === storage ? current !== origin.raw : current !== null) {
    throw new Error('自定义项目列表已在其他页面更改。请先导出当前项目，再刷新读取；现存项目未被覆盖。');
  }
  // Quota and access errors propagate. A failed write never marks the in-memory
  // state as saved, so callers can show an error and offer JSON export.
  storage.setItem(CUSTOM_PROJECTS_KEY, serialized);
  origins.set(registry, {storage, raw: serialized});
  return registry;
}

/** Detached entries, newest use first; opening does not alter edit timestamps. */
export function listCustomProjects(registry) {
  return copyRegistry(registry).projects.sort((a, b) =>
    Math.max(b.lastOpenedAt, b.updatedAt) - Math.max(a.lastOpenedAt, a.updatedAt)
    || b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}

/** Create a new independent project from a validated template/import document. */
export function createCustomProject(registry, document, validateDocument, options = {}) {
  const next = copyRegistry(registry);
  const now = timestamp(options);
  const entry = {
    id: newId(next, options, now), document: validatedDocument(document, validateDocument),
    createdAt: now, updatedAt: now, lastOpenedAt: now,
  };
  next.projects.push(entry);
  return {registry: next, entry: clone(entry)};
}

/** Save an existing ID only. Unknown IDs cannot silently create/replace one. */
export function saveCustomProject(registry, id, document, validateDocument, options = {}) {
  const next = copyRegistry(registry);
  const entry = entryFor(next, id);
  entry.document = validatedDocument(document, validateDocument);
  const now = Math.max(timestamp(options), entry.createdAt, entry.updatedAt, entry.lastOpenedAt);
  entry.updatedAt = now;
  entry.lastOpenedAt = now;
  return next;
}

export function renameCustomProject(registry, id, title, validateDocument, options = {}) {
  const document = clone(entryFor(registry, id).document);
  document.title = titleFor(title, '');
  if (!document.title) throw new Error('请输入项目名称。');
  return saveCustomProject(registry, id, document, validateDocument, options);
}

export function duplicateCustomProject(registry, id, validateDocument, options = {}) {
  const document = clone(entryFor(registry, id).document);
  const suffix = '（副本）';
  document.title = options.title === undefined
    ? `${document.title.slice(0, 80 - suffix.length)}${suffix}` : titleFor(options.title);
  return createCustomProject(registry, document, validateDocument, options);
}

export function touchCustomProject(registry, id, options = {}) {
  const next = copyRegistry(registry);
  const entry = entryFor(next, id);
  entry.lastOpenedAt = Math.max(timestamp(options), entry.createdAt, entry.updatedAt, entry.lastOpenedAt);
  return next;
}

/**
 * Copy stored.drafts.blank once. Persist the returned registry if migrated.
 * The old draft object and its storage key are never changed or removed.
 * Catch invalid-legacy errors separately from loading the custom registry.
 */
export function migrateLegacyBlank(registry, legacyBlank, validateDocument, options = {}) {
  const next = copyRegistry(registry);
  if (next.legacyBlankId !== null) {
    return {registry: next, entry: clone(entryFor(next, next.legacyBlankId)), migrated: false};
  }
  if (legacyBlank === undefined || legacyBlank === null) return {registry: next, entry: null, migrated: false};
  if (!isRecord(legacyBlank) || (legacyBlank.lessonId !== undefined && legacyBlank.lessonId !== 'blank')) {
    throw new Error('旧自由实验格式无效；原草稿已保留。');
  }
  const created = createCustomProject(next, legacyBlank, validateDocument, options);
  created.registry.legacyBlankId = created.entry.id;
  return {...created, migrated: true};
}
