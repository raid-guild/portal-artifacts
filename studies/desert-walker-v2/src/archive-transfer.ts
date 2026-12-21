import { albumLimit, deleteAlbum, readAlbum, saveAlbum, type Photo, type PhotoCamera } from './photos';
import { listSaves, MAX_SAVE_BYTES, MAX_SAVES, parseSave, writeSave, type Slot } from './saves';

const kind = 'the-long-crossing.journey-archive';
const maxImageBytes = 2 * 1024 * 1024;
const enc = new TextEncoder();

export const MAX_ARCHIVE_BYTES = 24 * 1024 * 1024;

type AlbumPhoto = Omit<Photo, 'id' | 'slot'>;
type PackedPhoto = Omit<AlbumPhoto, 'image'> & { jpeg: string };

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid archive.');
  return value as Record<string, unknown>;
}

function range(value: unknown, lower: number, upper: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < lower || value > upper) {
    throw new Error('Invalid photograph metadata.');
  }
  return value;
}

function camera(value: unknown): PhotoCamera {
  switch (value) {
    case 'survey': case 'drone': case 'scope': case 'goggles': case 'graft': return value;
    default: throw new Error('Invalid photograph source.');
  }
}

// Field photographs come from a camera limited to 1920 pixels on its longest
// axis. Read the JPEG frame dimensions before asking the browser to decode it.
function checkJpeg(bytes: Uint8Array) {
  if (bytes.length < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8 ||
      bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) throw new Error('Invalid JPEG.');
  for (let index = 2; index + 8 < bytes.length;) {
    if (bytes[index++] !== 0xff) break;
    while (bytes[index] === 0xff) index++;
    const mark = bytes[index++];
    if (mark === 0xda) break;
    const length = bytes[index] * 256 + bytes[index + 1];
    if (length < 2 || index + length > bytes.length) break;
    if (mark === 0xc0 || mark === 0xc1 || mark === 0xc2) {
      const height = bytes[index + 3] * 256 + bytes[index + 4];
      const width = bytes[index + 5] * 256 + bytes[index + 6];
      if (length >= 8 && width > 0 && height > 0 && width <= 1920 && height <= 1920) return;
      break;
    }
    index += length;
  }
  throw new Error('Invalid photograph dimensions.');
}

function resolvePhoto(value: unknown): AlbumPhoto {
  const p = object(value);
  if ((p.basinVersion !== undefined && p.basinVersion !== 2) ||
      typeof p.caption !== 'string' || p.caption.length > 240 ||
      typeof p.jpeg !== 'string' || p.jpeg.length > Math.ceil(maxImageBytes / 3) * 4) {
    throw new Error('Invalid photograph.');
  }
  const bytes = decodeBase64(p.jpeg);
  if (bytes.byteLength > maxImageBytes) throw new Error('Photograph exceeds the size limit.');
  checkJpeg(bytes);
  return {
    basinVersion: 2,
    takenAt: range(p.takenAt, 0, 8.64e15),
    hour: range(p.hour, 0, 24),
    bearing: range(p.bearing, -360, 360),
    x: range(p.x, -1_000_000, 1_000_000),
    z: range(p.z, -1_000_000, 1_000_000),
    source: camera(p.source),
    caption: p.caption,
    image: new Blob([bytes], { type: 'image/jpeg' }),
  };
}

function decodeBase64(text: string) {
  const standard = Uint8Array as typeof Uint8Array & {
    fromBase64?: (input: string) => Uint8Array<ArrayBuffer>;
  };
  if (standard.fromBase64) return standard.fromBase64(text);
  const decoded = atob(text);
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index++) bytes[index] = decoded.charCodeAt(index);
  return bytes;
}

function encodeBase64(bytes: Uint8Array<ArrayBuffer>) {
  const standard = bytes as typeof bytes & { toBase64?: () => string };
  if (standard.toBase64) return Promise.resolve(standard.toBase64());
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Photograph could not be encoded.'));
    reader.readAsDataURL(new Blob([bytes], { type: 'image/jpeg' }));
  });
}

function photoCapacity(album: readonly Photo[], headerBytes: number) {
  // Allow room for the save, metadata and base64 padding. JPEGs below their
  // share retain their original bytes, leaving more room for larger frames.
  const sizes = album.map(({ image }) => Math.min(maxImageBytes, image.size)).sort((a, b) => a - b);
  const available = MAX_ARCHIVE_BYTES - headerBytes - 16 - sizes.length * 2048;
  let remaining = Math.floor(available / 4) * 3 - sizes.length * 2;
  for (const [index, size] of sizes.entries()) {
    const share = Math.floor(remaining / (sizes.length - index));
    if (size > share) return share;
    remaining -= size;
  }
  return maxImageBytes;
}

async function archiveImage(image: Blob, capacity: number) {
  if (image.type !== 'image/jpeg') throw new Error('One photograph cannot be packed.');
  const original = new Uint8Array(await image.arrayBuffer());
  checkJpeg(original);
  if (original.length <= capacity) return original;

  const decoded = await createImageBitmap(image);
  const offscreen = typeof OffscreenCanvas !== 'undefined' && typeof OffscreenCanvas.prototype.convertToBlob === 'function'
    ? new OffscreenCanvas(1, 1) : undefined;
  const offscreenContext = offscreen?.getContext('2d', { willReadFrequently: true });
  const fallback = offscreenContext ? undefined : document.createElement('canvas');
  const canvas = fallback ?? offscreen!;
  try {
    // Account for both resolution and a lower JPEG quality on the first pass.
    // Only the archive copy is compressed.
    let scale = Math.min(1, 1.2 * Math.sqrt(capacity / original.length));
    const drawing = offscreenContext ?? fallback?.getContext('2d', { willReadFrequently: true });
    if (!drawing) throw new Error('Photograph could not be drawn.');
    for (let attempt = 0; attempt < 5; attempt++) {
      canvas.width = Math.max(1, Math.round(decoded.width * scale));
      canvas.height = Math.max(1, Math.round(decoded.height * scale));
      drawing.drawImage(decoded, 0, 0, canvas.width, canvas.height);
      const encoded = fallback ? await new Promise<Blob>((resolve, reject) => {
        fallback.toBlob(result => result ? resolve(result) : reject(new Error('Photograph could not be encoded.')),
          'image/jpeg', .76);
      }) : await offscreen!.convertToBlob({ type: 'image/jpeg', quality: .76 });
      if (encoded.size <= capacity) return new Uint8Array(await encoded.arrayBuffer());
      scale *= Math.min(.85, .9 * Math.sqrt(capacity / encoded.size));
    }
    throw new Error('Photograph exceeds the size limit.');
  } finally {
    decoded.close();
    canvas.width = canvas.height = 1;
  }
}

async function packPhoto({ basinVersion, takenAt, hour, bearing, x, z, source, caption, image }: Photo,
  capacity: number): Promise<PackedPhoto> {
  const bytes = await archiveImage(image, capacity);
  return { basinVersion, takenAt, hour, bearing, x, z, source, caption, jpeg: await encodeBase64(bytes) };
}

export async function exportArchive(slot: Slot) {
  const album = await readAlbum(slot.id);
  const header = JSON.stringify({ format: kind, version: 1, slot });
  const parts: string[] = [header.slice(0, -1), ',"photos":['];
  const capacity = photoCapacity(album, enc.encode(header).byteLength);
  for (const [index, entry] of album.entries()) {
    parts.push(index ? ',' : '', JSON.stringify(await packPhoto(entry, capacity)));
  }
  parts.push(']}');
  const file = new Blob(parts, { type: 'application/json' });
  if (file.size > MAX_ARCHIVE_BYTES) throw new Error('Archive exceeds the size limit.');
  return file;
}

export function parseArchive(text: string) {
  if (text.length > MAX_ARCHIVE_BYTES) throw new Error('Archive exceeds the size limit.');
  const buffer = new Uint8Array(32 * 1024);
  let bytes = 0;
  for (let offset = 0; offset < text.length;) {
    let end = Math.min(text.length, offset + 8192);
    const code = text.charCodeAt(end - 1);
    if (end < text.length && code >= 0xd800 && code <= 0xdbff) end--;
    const result = enc.encodeInto(text.slice(offset, end), buffer);
    bytes += result.written;
    if (bytes > MAX_ARCHIVE_BYTES) throw new Error('Archive exceeds the size limit.');
    offset += result.read;
  }
  const record = object(JSON.parse(text));
  if (record.format !== kind || record.version !== 1 || !Array.isArray(record.photos) || record.photos.length > albumLimit) {
    throw new Error('Unsupported journey archive.');
  }
  const save = JSON.stringify(record.slot);
  if (!save || save.length > MAX_SAVE_BYTES) throw new Error('Invalid journey.');
  return { slot: parseSave(save), photos: record.photos.map(resolvePhoto) };
}

export async function importArchive(file: File, newId: () => string) {
  if (file.size > MAX_ARCHIVE_BYTES) throw new Error('Archive exceeds the size limit.');
  if (listSaves().length >= MAX_SAVES) throw new Error('The save list is full.');
  const { slot, photos } = parseArchive(await file.text());
  for (const photo of photos) {
    const decoded = await createImageBitmap(photo.image);
    decoded.close();
  }
  const existing = new Set(listSaves().map(save => save.id));
  if (existing.size >= MAX_SAVES) throw new Error('The save list is full.');
  let id = newId();
  while (existing.has(id) || id === slot.id) id = newId();
  const imported: Slot = { version: 1, name: slot.name, id, savedAt: Date.now(), journey: slot.journey };
  await saveAlbum(id, photos);
  try {
    writeSave(imported);
  } catch (error) {
    if (photos.length) await deleteAlbum(id);
    throw error;
  }
  return imported;
}
