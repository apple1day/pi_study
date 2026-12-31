import test from 'node:test';
import assert from 'node:assert/strict';
import { pickMediaFolder, saveMediaFile } from '../dist/local-media-store.js';

const photo = new Blob(['photo'], {type:'image/jpeg'});
const clip = new Blob(['video'], {type:'video/webm'});
const fail = name => { throw new DOMException(name, name); };

function mockFolder({permission='granted', failure, occupied} = {}) {
  const entries = new Map();
  const calls = [];
  return {
    entries, calls,
    async queryPermission(options) {
      assert.deepEqual(options, {mode:'readwrite'});
      return permission;
    },
    async getFileHandle(name, {create=false} = {}) {
      calls.push(create ? 'create' : 'lookup');
      if (entries.get(name) === 'folder') fail('TypeMismatchError');
      if (!entries.has(name)) {
        if (!create) fail('NotFoundError');
        entries.set(name, occupied && name === 'original.jpg' ? occupied : new Blob());
      }
      return {
        async getFile() {
          calls.push('read');
          if (failure === 'disconnect' && calls.includes('close')) fail('NotFoundError');
          return entries.get(name);
        },
        async createWritable(options) {
          assert.equal(options.mode,'exclusive');
          let next;
          return {
            async write(blob) {
              calls.push('write');
              if (failure === 'write') fail('QuotaExceededError');
              next = blob;
            },
            async close() {
              calls.push('close');
              if (failure === 'close') fail('UnknownError');
              entries.set(name, failure === 'short' ? next.slice(0,1) : next);
            },
            async abort() { calls.push('abort'); },
          };
        },
      };
    },
  };
}

test('directory picker requests read/write directly, preserving user cancellation', async t => {
  const original = globalThis.showDirectoryPicker;
  t.after(() => {
    if (original === undefined) delete globalThis.showDirectoryPicker;
    else globalThis.showDirectoryPicker = original;
  });
  const folder = mockFolder();
  globalThis.showDirectoryPicker = async options => {
    assert.deepEqual(options,{mode:'readwrite'});
    return folder;
  };
  assert.equal(await pickMediaFolder(),folder);
  globalThis.showDirectoryPicker = async () => fail('AbortError');
  await assert.rejects(pickMediaFolder(), {name:'AbortError'});
  globalThis.showDirectoryPicker = async () => fail('SecurityError');
  await assert.rejects(pickMediaFolder(), /独立页面/);
  delete globalThis.showDirectoryPicker;
  await assert.rejects(pickMediaFolder(), /不支持/);
});

test('write and close a video, then check committed size before returning its filename',async () => {
  const folder = mockFolder();
  assert.equal(await saveMediaFile(folder,clip,'clip.webm'),'clip.webm');
  assert.equal(folder.entries.get('clip.webm'),clip);
  assert.deepEqual(folder.calls,['lookup','create','read','write','close','read']);
});

test('collision handling skips nonempty files, empty files, folders and overlapping saves',async () => {
  const folder = mockFolder();
  const empty = new Blob();
  folder.entries.set('shot.jpg',clip);
  folder.entries.set('shot-1.jpg',empty);
  folder.entries.set('shot-2.jpg','folder');
  const names = await Promise.all([saveMediaFile(folder,photo,'shot.jpg'),saveMediaFile(folder,photo,'shot.jpg')]);
  assert.deepEqual(names.sort(),['shot-3.jpg','shot-4.jpg']);
  assert.deepEqual([...folder.entries.values()],[clip,empty,'folder',photo,photo]);
});

test('a file populated between lookup and opening the stream is not overwritten', async () => {
  const folder = mockFolder({occupied:clip});
  assert.equal(await saveMediaFile(folder,photo,'original.jpg'),'original-1.jpg');
  assert.equal(folder.entries.get('original.jpg'),clip);
  assert.ok(folder.calls.includes('abort'));
});

test('no destination, revoked permission, unsafe paths or empty data never create files', async () => {
  const folder = mockFolder({permission:'denied'});
  await assert.rejects(saveMediaFile(null,photo,'shot.jpg'),/选择/);
  await assert.rejects(saveMediaFile(folder,photo,'shot.jpg'),/权限/);
  await assert.rejects(saveMediaFile(folder,photo,'../shot.jpg'),/文件名/);
  await assert.rejects(saveMediaFile(folder,new Blob(),'shot.jpg'),/为空/);
  assert.deepEqual(folder.calls,[]);
});

for (const [failure,message] of [
  ['disconnect', /断开/], ['short', /大小不符/], ['write', /空间不足/], ['close', /无法确认写入/],
]) test('no success on '+failure+' and no redirection or removal', async () => {
  const folder = mockFolder({failure});
  await assert.rejects(saveMediaFile(folder,clip,'clip.webm'),message);
  assert.deepEqual([...folder.entries.keys()],['clip.webm']);
  if (failure === 'write' || failure === 'close') assert.equal(folder.calls.at(-1),'abort');
});
