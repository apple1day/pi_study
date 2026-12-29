// Folder handles stay in the current page. The picker needs a direct user gesture.
export async function pickMediaFolder() {
  if (typeof globalThis.showDirectoryPicker !== 'function') {
    throw new Error('当前浏览器不支持选择保存目录。请用桌面版 Chrome 或 Edge 打开独立页面。');
  }
  try {
    return await globalThis.showDirectoryPicker({mode:'readwrite'});
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('无法选择目录。请在独立页面选择 U 盘内的文件夹并允许读写。', {cause:error});
  }
}

async function createMediaFile(folder, blob, filename) {
  if (folder.queryPermission && await folder.queryPermission({mode:'readwrite'}) !== 'granted') {
    throw new DOMException('Read/write permission required', 'NotAllowedError');
  }
  const dot = filename.lastIndexOf('.');
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  const ext = filename.slice(base.length);
  for (let n = 0; n < 1000; n++) {
    const name = n ? `${base}-${n}${ext}` : filename;
    // create:true also opens an existing file, including an empty one.
    try {
      await folder.getFileHandle(name);
      continue;
    } catch (error) {
      if (error.name === 'TypeMismatchError') continue; // Existing directory.
      if (error.name !== 'NotFoundError') throw error;
    }
    const handle = await folder.getFileHandle(name, {create:true});
    const stream = await handle.createWritable({mode:'exclusive'});
    try {
      // Recheck after locking in case a different app populated this name.
      if ((await handle.getFile()).size !== 0) {
        await stream.abort();
        continue;
      }
      await stream.write(blob);
      await stream.close();
    } catch (error) {
      try { await stream.abort(); } catch { /* A failed close may already have aborted. */ }
      throw error;
    }
    if ((await handle.getFile()).size !== blob.size) {
      throw new DOMException('Size mismatch', 'DataError');
    }
    return name;
  }
  throw new DOMException('No available filename', 'InvalidStateError');
}

const failures = {
  NotAllowedError:'目录没有写入权限，请重新选择 U 盘文件夹并允许读写。',
  SecurityError:'浏览器阻止了写入，请在独立页面重新授权目录。',
  NotFoundError:'找不到保存目录或文件，请检查 U 盘是否断开并重新选择目录。',
  QuotaExceededError:'保存空间不足，请清理空间或另选目录。',
  NoModificationAllowedError:'文件被占用或介质只读，请检查 U 盘后再试。',
  DataError:'写入后文件大小不符，请检查 U 盘和可用空间后重试。',
};

// Serialize filename allocation across tabs. No automatic fallback to another disk.
let pending = Promise.resolve();
export async function saveMediaFile(folder, blob, filename) {
  if (!folder?.getFileHandle) throw new Error('请先选择 U 盘内的保存文件夹。');
  if (!(blob instanceof Blob) || !blob.size) throw new Error('拍摄内容为空，未写入文件。');
  if (typeof filename !== 'string' || !filename.trim() || /[\\/\0]|^\.{1,2}$/.test(filename)) {
    throw new Error('保存文件名无效。');
  }
  const run = () => createMediaFile(folder, blob, filename);
  try {
    if (globalThis.navigator?.locks) return await navigator.locks.request('pi-lab-media-write', run);
    const result = pending.then(run);
    pending = result.catch(() => {});
    return await result;
  } catch (error) {
    throw new Error(failures[error.name] || '无法确认写入成功，请检查 U 盘连接、写入权限和剩余空间。', {cause:error});
  }
}
