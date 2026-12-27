// Requests that move a file between this computer and the MiSTer.
import { open, readFile, stat } from 'node:fs/promises';
import { basename, extname } from 'node:path';

const CHUNK = 4 * 1024 * 1024; // of a game file per request, so progress shows and a stop takes effect
const PIECE = 60 * 1024; // the API takes 64 KB per request everywhere but the upload route
const BOXART_LIMIT = 4 * 1024 * 1024;

export async function setBoxart(client, uid, path) {
  const bytes = await readFile(path);
  if (bytes.length > BOXART_LIMIT) throw new Error('The picture is larger than 4 MB.');
  const type = extname(path).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg';
  if (bytes.length <= PIECE) return client.raw.setBoxart(uid, { bytes, type });
  // A larger picture goes up in pieces first and is then named.
  const file = await client.raw.createFile(bytes.length);
  try {
    for (let offset = 0; offset < bytes.length; offset += PIECE) {
      await client.raw.addFilePiece(file.id, offset, bytes.subarray(offset, offset + PIECE));
    }
    return await client.raw.setBoxart(uid, { fileId: file.id });
  } catch (error) {
    await client.raw.deleteFile(file.id).catch(() => {});
    throw error;
  }
}

// Installs a game file (`target`: systemId, storageId, folder) or a BIOS file (`target`: kind "bios", biosId, …).
export async function installFile(client, target, path, onProgress, stopped) {
  const { size } = await stat(path);
  const name = basename(path);
  const request = target.kind === 'bios' ? { ...target, sizeBytes: size } : { ...target, name, sizeBytes: size };
  let upload = await client.createUpload(request);
  const file = await open(path, 'r');
  try {
    const buffer = Buffer.alloc(CHUNK);
    let offset = upload.offset ?? 0;
    while (offset < size) {
      if (stopped()) {
        await client.cancelUpload(upload.id);
        return { phase: 'cancelled' };
      }
      const { bytesRead } = await file.read(buffer, 0, CHUNK, offset);
      if (!bytesRead) throw new Error('The file became shorter while it was sent.');
      upload = await client.raw.sendUploadChunk(upload.id, offset, buffer.subarray(0, bytesRead));
      offset = upload.offset ?? offset + bytesRead;
      onProgress({ name, sent: offset, total: size });
    }
    if (upload.phase === 'failed') throw new Error(upload.detail || 'The MiSTer did not accept the file.');
    return upload;
  } catch (error) {
    await client.cancelUpload(upload.id).catch(() => {});
    throw error;
  } finally {
    await file.close();
  }
}
