import { FileCategory, FilePatch, ZipEntryMeta } from '../types/workspace';

// Precomputed IEEE 802.3 CRC-32 lookup table
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

export function crc32(bytes: Uint8Array, seed = 0): number {
  let crc = seed ^ 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const textDecoder = new TextDecoder('utf-8', { fatal: false });
const textEncoder = new TextEncoder();

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let val = bytes / 1024;
  let u = 0;
  while (val >= 1024 && u < units.length - 1) {
    val /= 1024;
    u++;
  }
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[u]}`;
}

export function classifyFilePath(path: string): FileCategory {
  const lower = path.toLowerCase();
  const base = lower.split('/').pop() || '';
  const ext = base.includes('.') ? base.split('.').pop() || '' : '';

  if (
    ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tga', 'svg', 'ico', 'ktx', 'ktx2', 'dds', 'astc'].includes(ext)
  ) {
    return 'texture';
  }
  if (['wav', 'mp3', 'ogg', 'm4a', 'aac', 'flac', 'fsb', 'bank'].includes(ext)) {
    return 'audio';
  }
  if (
    ['assets', 'bundle', 'unity3d', 'ress', 'resource', 'split0', 'split1', 'split2', 'sharedassets'].includes(ext) ||
    lower.includes('assets/bin/data/') ||
    base.startsWith('sharedassets') ||
    (base.startsWith('level') && !ext)
  ) {
    return 'unity';
  }
  if (['glb', 'gltf', 'obj', 'fbx', 'dae', 'stl'].includes(ext)) {
    return 'model';
  }
  if (lower.endsWith('androidmanifest.xml') && !lower.endsWith('.txt')) {
    return 'xml-bin';
  }
  if (lower.endsWith('resources.arsc')) {
    return 'xml-bin';
  }
  if (
    [
      'json',
      'txt',
      'md',
      'csv',
      'yaml',
      'yml',
      'toml',
      'ini',
      'cfg',
      'properties',
      'glsl',
      'hlsl',
      'shader',
      'cginc',
      'meta',
      'anim',
      'scene',
      'prefab',
      'html',
      'css',
      'js',
      'ts',
    ].includes(ext) ||
    (lower.includes('res/values/') && ext === 'xml')
  ) {
    return 'text';
  }
  if (ext === 'xml') {
    return 'xml-bin';
  }
  if (['dex', 'so', 'smali', 'java', 'kt', 'cs', 'dll', 'jar', 'arsc', 'bin'].includes(ext)) {
    return 'code';
  }
  return 'binary';
}

export function getExtension(path: string): string {
  const base = path.split('/').pop() || '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

export function getDirectory(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(0, idx) : '';
}

export function getFileName(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(idx + 1) : path;
}

function readUint64AsNumber(view: DataView, offset: number): number {
  const lo = view.getUint32(offset, true);
  const hi = view.getUint32(offset + 4, true);
  return hi * 4294967296 + lo;
}

function writeUint64(view: DataView, offset: number, value: number): void {
  const lo = value >>> 0;
  const hi = Math.floor(value / 4294967296) >>> 0;
  view.setUint32(offset, lo, true);
  view.setUint32(offset + 4, hi, true);
}

/**
 * Streaming, range-sliced APK/ZIP Central Directory parser.
 * Reads only the EOCD tail and Central Directory records via File.slice(),
 * so multi-GB APK files open instantaneously without loading into RAM.
 */
export async function parseZipArchive(file: File | Blob): Promise<{
  entries: ZipEntryMeta[];
  zipComment: string;
}> {
  const size = file.size;
  if (size < 22) {
    throw new Error('File is too small to be a valid APK archive.');
  }

  const tailLen = Math.min(size, 65557 + 20);
  const tailStart = size - tailLen;
  const tailBuf = new Uint8Array(await file.slice(tailStart, size).arrayBuffer());
  const tailView = new DataView(tailBuf.buffer, tailBuf.byteOffset, tailBuf.byteLength);

  let eocdPos = -1;
  for (let i = tailBuf.length - 22; i >= 0; i--) {
    if (
      tailBuf[i] === 0x50 &&
      tailBuf[i + 1] === 0x4b &&
      tailBuf[i + 2] === 0x05 &&
      tailBuf[i + 3] === 0x06
    ) {
      const commentLen = tailView.getUint16(i + 20, true);
      if (i + 22 + commentLen === tailBuf.length) {
        eocdPos = i;
        break;
      }
    }
  }

  if (eocdPos === -1) {
    throw new Error('Could not locate APK End of Central Directory. Make sure this is a valid .apk file.');
  }

  let totalEntries = tailView.getUint16(eocdPos + 10, true);
  let cdSize = tailView.getUint32(eocdPos + 12, true);
  let cdOffset = tailView.getUint32(eocdPos + 16, true);
  const commentLen = tailView.getUint16(eocdPos + 20, true);
  const zipComment =
    commentLen > 0
      ? textDecoder.decode(tailBuf.subarray(eocdPos + 22, eocdPos + 22 + commentLen))
      : '';

  // Handle ZIP64 End of Central Directory Locator
  if (
    eocdPos >= 20 &&
    tailBuf[eocdPos - 20] === 0x50 &&
    tailBuf[eocdPos - 19] === 0x4b &&
    tailBuf[eocdPos - 18] === 0x06 &&
    tailBuf[eocdPos - 17] === 0x07
  ) {
    const zip64EocdOffset = readUint64AsNumber(tailView, eocdPos - 12);
    if (zip64EocdOffset >= 0 && zip64EocdOffset + 56 <= size) {
      const z64Buf = new Uint8Array(await file.slice(zip64EocdOffset, zip64EocdOffset + 56).arrayBuffer());
      const z64View = new DataView(z64Buf.buffer, z64Buf.byteOffset, z64Buf.byteLength);
      if (z64View.getUint32(0, true) === 0x06064b50) {
        totalEntries = readUint64AsNumber(z64View, 32);
        cdSize = readUint64AsNumber(z64View, 40);
        cdOffset = readUint64AsNumber(z64View, 48);
      }
    }
  }

  if (cdOffset + cdSize > size || (cdSize === 0 && totalEntries > 0)) {
    throw new Error('APK Central Directory bounds appear corrupted or truncated.');
  }

  const cdBuf = new Uint8Array(await file.slice(cdOffset, cdOffset + cdSize).arrayBuffer());
  const cdView = new DataView(cdBuf.buffer, cdBuf.byteOffset, cdBuf.byteLength);

  const entries: ZipEntryMeta[] = [];
  let ptr = 0;

  while (ptr + 46 <= cdBuf.length && entries.length < totalEntries) {
    if (cdView.getUint32(ptr, true) !== 0x02014b50) {
      break;
    }

    const gpFlag = cdView.getUint16(ptr + 8, true);
    const method = cdView.getUint16(ptr + 10, true);
    const modTime = cdView.getUint16(ptr + 12, true);
    const modDate = cdView.getUint16(ptr + 14, true);
    const entryCrc = cdView.getUint32(ptr + 16, true);
    let compSize = cdView.getUint32(ptr + 20, true);
    let uncompSize = cdView.getUint32(ptr + 24, true);
    const nameLen = cdView.getUint16(ptr + 28, true);
    const extraLen = cdView.getUint16(ptr + 30, true);
    const entryCommentLen = cdView.getUint16(ptr + 32, true);
    const externalAttrs = cdView.getUint32(ptr + 38, true);
    let localOffset = cdView.getUint32(ptr + 42, true);

    const nameStart = ptr + 46;
    const nameBytes = cdBuf.subarray(nameStart, nameStart + nameLen);
    const rawPath = textDecoder.decode(nameBytes).replace(/\\/g, '/');
    const extraStart = nameStart + nameLen;
    const extraField = cdBuf.slice(extraStart, extraStart + extraLen);

    let isZip64 = false;
    if (
      uncompSize === 0xffffffff ||
      compSize === 0xffffffff ||
      localOffset === 0xffffffff
    ) {
      const eView = new DataView(extraField.buffer, extraField.byteOffset, extraField.byteLength);
      let ep = 0;
      while (ep + 4 <= extraField.length) {
        const headerId = eView.getUint16(ep, true);
        const dataSize = eView.getUint16(ep + 2, true);
        ep += 4;
        if (headerId === 0x0001) {
          isZip64 = true;
          let fieldPtr = ep;
          if (uncompSize === 0xffffffff && fieldPtr + 8 <= ep + dataSize) {
            uncompSize = readUint64AsNumber(eView, fieldPtr);
            fieldPtr += 8;
          }
          if (compSize === 0xffffffff && fieldPtr + 8 <= ep + dataSize) {
            compSize = readUint64AsNumber(eView, fieldPtr);
            fieldPtr += 8;
          }
          if (localOffset === 0xffffffff && fieldPtr + 8 <= ep + dataSize) {
            localOffset = readUint64AsNumber(eView, fieldPtr);
          }
          break;
        }
        ep += dataSize;
      }
    }

    const isDirectory = rawPath.endsWith('/');
    if (!isDirectory && rawPath.length > 0) {
      entries.push({
        path: rawPath,
        fileName: getFileName(rawPath),
        directory: getDirectory(rawPath),
        extension: getExtension(rawPath),
        category: classifyFilePath(rawPath),
        compressionMethod: method,
        crc32: entryCrc,
        compressedSize: compSize,
        uncompressedSize: uncompSize,
        localHeaderOffset: localOffset,
        externalAttrs,
        generalPurposeFlag: gpFlag,
        modTime,
        modDate,
        extraField,
        isDirectory,
        isEncrypted: (gpFlag & 1) !== 0,
        isZip64,
      });
    }

    ptr = extraStart + extraLen + entryCommentLen;
  }

  entries.sort((a, b) => a.path.localeCompare(b.path));
  return { entries, zipComment };
}

async function getEntryDataOffset(file: File | Blob, entry: ZipEntryMeta): Promise<number> {
  const hdrBuf = new Uint8Array(
    await file.slice(entry.localHeaderOffset, entry.localHeaderOffset + 30).arrayBuffer(),
  );
  if (hdrBuf.length < 30) {
    throw new Error(`Truncated local file header for ${entry.path}`);
  }
  const view = new DataView(hdrBuf.buffer, hdrBuf.byteOffset, hdrBuf.byteLength);
  if (view.getUint32(0, true) !== 0x04034b50) {
    throw new Error(`Invalid local file header signature for ${entry.path}`);
  }
  const nameLen = view.getUint16(26, true);
  const extraLen = view.getUint16(28, true);
  return entry.localHeaderOffset + 30 + nameLen + extraLen;
}

/**
 * Reads an arbitrary byte slice from a stored entry (or beginning bytes of a deflated entry)
 * safely even for multi-GB APK files.
 */
export async function readEntryPreviewBytes(
  file: File,
  entry: ZipEntryMeta,
  maxBytes = 65536,
  byteOffset = 0,
): Promise<{ bytes: Uint8Array; isPartial: boolean }> {
  if (entry.isEncrypted) {
    throw new Error('This entry is password-encrypted inside the APK.');
  }
  if (entry.compressedSize === 0 || entry.uncompressedSize === 0) {
    return { bytes: new Uint8Array(0), isPartial: false };
  }

  const dataOffset = await getEntryDataOffset(file, entry);

  if (entry.compressionMethod === 0) {
    const safeStart = Math.min(byteOffset, entry.compressedSize);
    const readLen = Math.min(entry.compressedSize - safeStart, maxBytes);
    const buf = new Uint8Array(
      await file.slice(dataOffset + safeStart, dataOffset + safeStart + readLen).arrayBuffer(),
    );
    return { bytes: buf, isPartial: entry.compressedSize > readLen || safeStart > 0 };
  }

  if (entry.compressionMethod === 8) {
    const compStream = file.slice(dataOffset, dataOffset + entry.compressedSize).stream();
    const ds = new DecompressionStream('deflate-raw');
    const reader = compStream.pipeThrough(ds).getReader();
    const chunks: Uint8Array[] = [];
    let collected = 0;
    let isPartial = false;

    try {
      while (collected < maxBytes) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          const remaining = maxBytes - collected;
          if (value.byteLength > remaining) {
            chunks.push(value.subarray(0, remaining));
            collected += remaining;
            isPartial = true;
            await reader.cancel();
            break;
          }
          chunks.push(value);
          collected += value.byteLength;
        }
      }
      if (collected >= maxBytes && entry.uncompressedSize > maxBytes) {
        isPartial = true;
      }
    } finally {
      reader.releaseLock();
    }

    const out = new Uint8Array(collected);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.byteLength;
    }
    return { bytes: out, isPartial };
  }

  throw new Error(`Unsupported compression method (${entry.compressionMethod}) for ${entry.path}.`);
}

/**
 * Fully extracts a single APK entry into a Uint8Array.
 */
export async function extractEntryBytes(
  file: File,
  entry: ZipEntryMeta,
  maxAllowedBytes = 192 * 1024 * 1024,
): Promise<Uint8Array> {
  if (entry.isEncrypted) {
    throw new Error('This entry is password-encrypted.');
  }
  if (entry.uncompressedSize === 0 || entry.compressedSize === 0) {
    return new Uint8Array(0);
  }
  if (entry.uncompressedSize > maxAllowedBytes) {
    throw new Error(
      `Entry is ${formatBytes(entry.uncompressedSize)}. Use Preview header or Replace File to keep memory usage safe.`,
    );
  }

  const dataOffset = await getEntryDataOffset(file, entry);
  const rawBlob = file.slice(dataOffset, dataOffset + entry.compressedSize);

  if (entry.compressionMethod === 0) {
    return new Uint8Array(await rawBlob.arrayBuffer());
  }

  if (entry.compressionMethod === 8) {
    const ds = new DecompressionStream('deflate-raw');
    const decompressed = await new Response(rawBlob.stream().pipeThrough(ds)).arrayBuffer();
    return new Uint8Array(decompressed);
  }

  throw new Error(`Unsupported compression method: ${entry.compressionMethod}`);
}

/**
 * Non-deadlocking deflate-raw compression via native Web Streams.
 * Reading the readable side concurrently while writing avoids backpressure stalls on >64KB inputs.
 */
async function deflateRawBytes(input: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined' || input.byteLength < 64) {
    return input;
  }
  const cs = new CompressionStream('deflate-raw');
  const outPromise = new Response(cs.readable).arrayBuffer();
  const writer = cs.writable.getWriter();
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  await writer.write(copy);
  await writer.close();
  return new Uint8Array(await outPromise);
}

function getDosDateTime(date = new Date()): { modTime: number; modDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const modDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const modTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  return { modTime, modDate };
}

/**
 * Computes Android-compatible local header alignment padding bytes.
 * Android requires stored resources.arsc & uncompressed assets to be 4-byte aligned,
 * and stored native libraries (.so) to be 4096-byte page aligned.
 */
function buildAlignedExtraField(
  baseExtra: Uint8Array,
  currentOffset: number,
  nameLen: number,
  alignment: number,
): Uint8Array {
  if (alignment <= 1) return baseExtra;
  const headerBaseEnd = currentOffset + 30 + nameLen + baseExtra.byteLength;
  const rem = headerBaseEnd % alignment;
  if (rem === 0) return baseExtra;
  const padBytes = alignment - rem;
  const merged = new Uint8Array(baseExtra.byteLength + padBytes);
  merged.set(baseExtra, 0);
  // Zero-filled padding matches zipalign behavior (id 0x0000 trailing pad)
  return merged;
}

function shouldKeepStored(path: string, category: FileCategory, origMethod?: number): boolean {
  const lower = path.toLowerCase();
  if (lower === 'resources.arsc' || lower.endsWith('.so')) return true;
  if (origMethod === 0) return true;
  if (category === 'texture' || category === 'audio') return true;
  return false;
}

function getRequiredAlignment(path: string, method: number): number {
  if (method !== 0) return 1;
  const lower = path.toLowerCase();
  if (lower.endsWith('.so')) return 4096;
  return 4;
}

function buildLocalHeader(params: {
  nameBytes: Uint8Array;
  gpFlag: number;
  method: number;
  modTime: number;
  modDate: number;
  crc: number;
  compSize: number;
  uncompSize: number;
  extra: Uint8Array;
}): Uint8Array {
  const buf = new Uint8Array(30 + params.nameBytes.length + params.extra.length);
  const v = new DataView(buf.buffer);
  v.setUint32(0, 0x04034b50, true);
  v.setUint16(4, params.extra.length >= 20 ? 45 : 20, true);
  v.setUint16(6, params.gpFlag, true);
  v.setUint16(8, params.method, true);
  v.setUint16(10, params.modTime, true);
  v.setUint16(12, params.modDate, true);
  v.setUint32(14, params.crc >>> 0, true);
  v.setUint32(18, Math.min(params.compSize, 0xffffffff), true);
  v.setUint32(22, Math.min(params.uncompSize, 0xffffffff), true);
  v.setUint16(26, params.nameBytes.length, true);
  v.setUint16(28, params.extra.length, true);
  buf.set(params.nameBytes, 30);
  if (params.extra.length > 0) {
    buf.set(params.extra, 30 + params.nameBytes.length);
  }
  return buf;
}

function buildCentralHeader(params: {
  nameBytes: Uint8Array;
  gpFlag: number;
  method: number;
  modTime: number;
  modDate: number;
  crc: number;
  compSize: number;
  uncompSize: number;
  localOffset: number;
  externalAttrs: number;
  useZip64: boolean;
}): Uint8Array {
  const z64Fields: number[] = [];
  if (params.uncompSize >= 0xffffffff) z64Fields.push(params.uncompSize);
  if (params.compSize >= 0xffffffff) z64Fields.push(params.compSize);
  if (params.localOffset >= 0xffffffff) z64Fields.push(params.localOffset);

  let extraLen = 0;
  if (z64Fields.length > 0) {
    extraLen = 4 + z64Fields.length * 8;
  }

  const buf = new Uint8Array(46 + params.nameBytes.length + extraLen);
  const v = new DataView(buf.buffer);
  v.setUint32(0, 0x02014b50, true);
  v.setUint16(4, 20, true);
  v.setUint16(6, params.useZip64 || extraLen > 0 ? 45 : 20, true);
  v.setUint16(8, params.gpFlag, true);
  v.setUint16(10, params.method, true);
  v.setUint16(12, params.modTime, true);
  v.setUint16(14, params.modDate, true);
  v.setUint32(16, params.crc >>> 0, true);
  v.setUint32(20, params.compSize >= 0xffffffff ? 0xffffffff : params.compSize, true);
  v.setUint32(24, params.uncompSize >= 0xffffffff ? 0xffffffff : params.uncompSize, true);
  v.setUint16(28, params.nameBytes.length, true);
  v.setUint16(30, extraLen, true);
  v.setUint16(32, 0, true);
  v.setUint16(34, 0, true);
  v.setUint16(36, 0, true);
  v.setUint32(38, params.externalAttrs, true);
  v.setUint32(42, params.localOffset >= 0xffffffff ? 0xffffffff : params.localOffset, true);
  buf.set(params.nameBytes, 46);

  if (extraLen > 0) {
    const ep = 46 + params.nameBytes.length;
    v.setUint16(ep, 0x0001, true);
    v.setUint16(ep + 2, z64Fields.length * 8, true);
    z64Fields.forEach((val, idx) => {
      writeUint64(v, ep + 4 + idx * 8, val);
    });
  }

  return buf;
}

function toBlobPart(bytes: Uint8Array): BlobPart {
  return bytes as unknown as BlobPart;
}

export interface BuildProgress {
  phase: 'preparing' | 'packing' | 'finalizing' | 'verifying' | 'done';
  processed: number;
  total: number;
  currentPath: string;
}

/**
 * Rebuilds a real, zipaligned, Android-compatible APK archive as a Blob.
 * Unchanged entries copy raw compressed bytes verbatim from the source File,
 * while modified/added assets are CRC32-checksummed and 4-byte/4096-byte aligned.
 */
export async function rebuildApkArchive(params: {
  sourceFile: File | null;
  sourceEntries: ZipEntryMeta[];
  patches: Map<string, FilePatch>;
  compressNewEntries?: boolean;
  stripOldSignatures?: boolean;
  alignEntries?: boolean;
  onProgress?: (progress: BuildProgress) => void;
}): Promise<{
  blob: Blob;
  entryCount: number;
  outputSize: number;
  alignedCount: number;
  verified: boolean;
}> {
  const {
    sourceFile,
    sourceEntries,
    patches,
    compressNewEntries = true,
    stripOldSignatures = true,
    alignEntries = true,
    onProgress,
  } = params;

  const parts: BlobPart[] = [];
  const centralDir: Uint8Array[] = [];
  let offset = 0;
  let entryCount = 0;
  let alignedCount = 0;

  const keptSource = sourceEntries.filter((entry) => {
    const patch = patches.get(entry.path);
    if (patch?.kind === 'deleted') return false;
    if (stripOldSignatures) {
      const upper = entry.path.toUpperCase();
      if (
        upper.startsWith('META-INF/') &&
        (upper.endsWith('.RSA') ||
          upper.endsWith('.DSA') ||
          upper.endsWith('.EC') ||
          upper.endsWith('.SF') ||
          upper === 'META-INF/MANIFEST.MF')
      ) {
        return false;
      }
    }
    return true;
  });

  const addedPatches = Array.from(patches.values()).filter(
    (p) => p.kind === 'added' && p.data && !sourceEntries.some((s) => s.path === p.path),
  );

  const totalItems = keptSource.length + addedPatches.length;
  let processed = 0;
  const { modTime: nowTime, modDate: nowDate } = getDosDateTime();

  const pushNewEntry = async (
    path: string,
    rawData: Uint8Array,
    category: FileCategory,
    externalAttrs: number,
    origMethod?: number,
  ) => {
    const nameBytes = textEncoder.encode(path);
    const localOffset = offset;
    const entryCrc = crc32(rawData);

    const forceStore =
      !compressNewEntries ||
      rawData.byteLength < 64 ||
      shouldKeepStored(path, category, origMethod);

    let payload = rawData;
    let method = 0;
    if (!forceStore) {
      try {
        const compressed = await deflateRawBytes(rawData);
        if (compressed.byteLength < rawData.byteLength) {
          payload = compressed;
          method = 8;
        }
      } catch {
        payload = rawData;
        method = 0;
      }
    }

    const gpFlag = 0x0800; // UTF-8
    const useZ64 = payload.byteLength >= 0xffffffff || rawData.byteLength >= 0xffffffff;
    const baseExtra = useZ64
      ? (() => {
          const ex = new Uint8Array(20);
          const ev = new DataView(ex.buffer);
          ev.setUint16(0, 0x0001, true);
          ev.setUint16(2, 16, true);
          writeUint64(ev, 4, rawData.byteLength);
          writeUint64(ev, 12, payload.byteLength);
          return ex;
        })()
      : new Uint8Array(0);

    const alignment = alignEntries ? getRequiredAlignment(path, method) : 1;
    const localExtra = buildAlignedExtraField(baseExtra, localOffset, nameBytes.length, alignment);
    if (method === 0 && alignment > 1) alignedCount++;

    const lh = buildLocalHeader({
      nameBytes,
      gpFlag,
      method,
      modTime: nowTime,
      modDate: nowDate,
      crc: entryCrc,
      compSize: payload.byteLength,
      uncompSize: rawData.byteLength,
      extra: localExtra,
    });

    parts.push(toBlobPart(lh));
    parts.push(toBlobPart(payload));
    offset += lh.byteLength + payload.byteLength;

    centralDir.push(
      buildCentralHeader({
        nameBytes,
        gpFlag,
        method,
        modTime: nowTime,
        modDate: nowDate,
        crc: entryCrc,
        compSize: payload.byteLength,
        uncompSize: rawData.byteLength,
        localOffset,
        externalAttrs,
        useZip64: useZ64 || localOffset >= 0xffffffff,
      }),
    );
    entryCount++;
  };

  for (const entry of keptSource) {
    processed++;
    onProgress?.({
      phase: 'packing',
      processed,
      total: totalItems,
      currentPath: entry.path,
    });

    const patch = patches.get(entry.path);
    if (patch && patch.data && (patch.kind === 'modified' || patch.kind === 'replaced' || patch.kind === 'added')) {
      await pushNewEntry(entry.path, patch.data, entry.category, entry.externalAttrs, entry.compressionMethod);
    } else if (sourceFile) {
      const nameBytes = textEncoder.encode(entry.path);
      const localOffset = offset;
      const dataStart = await getEntryDataOffset(sourceFile, entry);
      const rawSlice = sourceFile.slice(dataStart, dataStart + entry.compressedSize);
      const gpFlag = (entry.generalPurposeFlag & ~0x0008) | 0x0800;
      const useZ64 = entry.compressedSize >= 0xffffffff || entry.uncompressedSize >= 0xffffffff;
      const baseExtra = useZ64
        ? (() => {
            const ex = new Uint8Array(20);
            const ev = new DataView(ex.buffer);
            ev.setUint16(0, 0x0001, true);
            ev.setUint16(2, 16, true);
            writeUint64(ev, 4, entry.uncompressedSize);
            writeUint64(ev, 12, entry.compressedSize);
            return ex;
          })()
        : new Uint8Array(0);

      const alignment = alignEntries ? getRequiredAlignment(entry.path, entry.compressionMethod) : 1;
      const localExtra = buildAlignedExtraField(baseExtra, localOffset, nameBytes.length, alignment);
      if (entry.compressionMethod === 0 && alignment > 1) alignedCount++;

      const lh = buildLocalHeader({
        nameBytes,
        gpFlag,
        method: entry.compressionMethod,
        modTime: entry.modTime,
        modDate: entry.modDate,
        crc: entry.crc32,
        compSize: entry.compressedSize,
        uncompSize: entry.uncompressedSize,
        extra: localExtra,
      });

      parts.push(toBlobPart(lh));
      parts.push(rawSlice);
      offset += lh.byteLength + entry.compressedSize;

      centralDir.push(
        buildCentralHeader({
          nameBytes,
          gpFlag,
          method: entry.compressionMethod,
          modTime: entry.modTime,
          modDate: entry.modDate,
          crc: entry.crc32,
          compSize: entry.compressedSize,
          uncompSize: entry.uncompressedSize,
          localOffset,
          externalAttrs: entry.externalAttrs,
          useZip64: useZ64 || localOffset >= 0xffffffff,
        }),
      );
      entryCount++;
    }

    if (processed % 60 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  for (const patch of addedPatches) {
    processed++;
    onProgress?.({
      phase: 'packing',
      processed,
      total: totalItems,
      currentPath: patch.path,
    });
    await pushNewEntry(patch.path, patch.data!, patch.category, 0);
  }

  onProgress?.({
    phase: 'finalizing',
    processed: totalItems,
    total: totalItems,
    currentPath: 'Writing Central Directory',
  });

  const cdStart = offset;
  let cdSize = 0;
  for (const ch of centralDir) {
    parts.push(toBlobPart(ch));
    cdSize += ch.byteLength;
  }
  offset += cdSize;

  const needsZip64 = entryCount >= 0xffff || cdSize >= 0xffffffff || cdStart >= 0xffffffff;
  if (needsZip64) {
    const z64Offset = offset;
    const z64 = new Uint8Array(56);
    const zv = new DataView(z64.buffer);
    zv.setUint32(0, 0x06064b50, true);
    writeUint64(zv, 4, 44);
    zv.setUint16(12, 45, true);
    zv.setUint16(14, 45, true);
    zv.setUint32(16, 0, true);
    zv.setUint32(20, 0, true);
    writeUint64(zv, 24, entryCount);
    writeUint64(zv, 32, entryCount);
    writeUint64(zv, 40, cdSize);
    writeUint64(zv, 48, cdStart);
    parts.push(toBlobPart(z64));
    offset += 56;

    const loc = new Uint8Array(20);
    const lv = new DataView(loc.buffer);
    lv.setUint32(0, 0x07064b50, true);
    lv.setUint32(4, 0, true);
    writeUint64(lv, 8, z64Offset);
    lv.setUint32(16, 1, true);
    parts.push(toBlobPart(loc));
    offset += 20;
  }

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, Math.min(entryCount, 0xffff), true);
  ev.setUint16(10, Math.min(entryCount, 0xffff), true);
  ev.setUint32(12, Math.min(cdSize, 0xffffffff), true);
  ev.setUint32(16, Math.min(cdStart, 0xffffffff), true);
  ev.setUint16(20, 0, true);
  parts.push(toBlobPart(eocd));

  const blob = new Blob(parts, { type: 'application/vnd.android.package-archive' });

  // Self-verify rebuilt APK Central Directory structure before handing to user
  onProgress?.({
    phase: 'verifying',
    processed: totalItems,
    total: totalItems,
    currentPath: 'Verifying APK integrity',
  });

  let verified = false;
  try {
    const check = await parseZipArchive(blob);
    verified = check.entries.length === entryCount;
  } catch {
    verified = false;
  }

  onProgress?.({
    phase: 'done',
    processed: totalItems,
    total: totalItems,
    currentPath: verified ? 'Verified & Ready' : 'Complete',
  });

  return { blob, entryCount, outputSize: blob.size, alignedCount, verified };
}

export async function buildPatchPackZip(patches: Map<string, FilePatch>): Promise<Blob> {
  const onlyActive = new Map<string, FilePatch>();
  patches.forEach((p, k) => {
    if (p.kind !== 'deleted' && p.data) {
      onlyActive.set(k, { ...p, kind: 'added' });
    }
  });
  const { blob } = await rebuildApkArchive({
    sourceFile: null,
    sourceEntries: [],
    patches: onlyActive,
    compressNewEntries: true,
    stripOldSignatures: false,
    alignEntries: false,
  });
  return new Blob([blob], { type: 'application/zip' });
}

/**
 * Exports all entries (or a specific prefix like "assets/" or "res/") from the APK
 * including any pending edits/additions into a clean downloadable .zip archive.
 */
export async function extractFilteredZip(params: {
  sourceFile: File;
  sourceEntries: ZipEntryMeta[];
  patches: Map<string, FilePatch>;
  prefix?: string;
  onProgress?: (progress: BuildProgress) => void;
}): Promise<{ blob: Blob; entryCount: number }> {
  const { sourceFile, sourceEntries, patches, prefix = '', onProgress } = params;
  const lowerPrefix = prefix.toLowerCase();

  const filteredSource = lowerPrefix
    ? sourceEntries.filter((e) => e.path.toLowerCase().startsWith(lowerPrefix))
    : sourceEntries;

  const filteredPatches = new Map<string, FilePatch>();
  patches.forEach((p, k) => {
    if (!lowerPrefix || k.toLowerCase().startsWith(lowerPrefix)) {
      filteredPatches.set(k, p);
    }
  });

  const { blob, entryCount } = await rebuildApkArchive({
    sourceFile,
    sourceEntries: filteredSource,
    patches: filteredPatches,
    compressNewEntries: false,
    stripOldSignatures: false,
    alignEntries: false,
    onProgress,
  });

  return { blob: new Blob([blob], { type: 'application/zip' }), entryCount };
}

export async function createZipFile(
  fileName: string,
  files: Array<{ path: string; data: Uint8Array }>,
): Promise<File> {
  const patchMap = new Map<string, FilePatch>();
  for (const f of files) {
    patchMap.set(f.path, {
      path: f.path,
      kind: 'added',
      data: f.data,
      updatedAt: Date.now(),
      newSize: f.data.byteLength,
      category: classifyFilePath(f.path),
    });
  }
  const { blob } = await rebuildApkArchive({
    sourceFile: null,
    sourceEntries: [],
    patches: patchMap,
    compressNewEntries: true,
    stripOldSignatures: false,
    alignEntries: true,
  });
  return new File([blob], fileName, {
    type: 'application/vnd.android.package-archive',
  });
}

interface ApkForgeNativeBridge {
  isNative: () => boolean;
  beginDownloadSave: (fileName: string, mimeType: string, subFolder: string) => string;
  beginDownloadSaveAtPath?: (relativeEntryPath: string, mimeType: string, rootFolder: string) => string;
  requestCustomFolderSave: (id: string, fileName: string, mimeType: string) => void;
  writeChunk: (id: string, base64Data: string) => boolean;
  finishSave: (id: string) => string;
  finishSaveQuiet?: (id: string) => string;
  cancelSave: (id: string) => void;
  showNativeToast?: (message: string) => void;
}

function getNativeBridge(): ApkForgeNativeBridge | null {
  const win = window as unknown as {
    ApkForgeNative?: ApkForgeNativeBridge;
    __apkForgePickerCallback?: (id: string, ok: boolean, info: string) => void;
  };
  if (win.ApkForgeNative && typeof win.ApkForgeNative.beginDownloadSave === 'function') {
    return win.ApkForgeNative;
  }
  return null;
}

export function isAndroidNativeApp(): boolean {
  return Boolean(getNativeBridge());
}

export function getDownloadSubfolder(): string {
  try {
    const val = localStorage.getItem('apkforge_download_folder');
    const clean = (val || 'ApkForge').replace(/[^a-zA-Z0-9_-]/g, '');
    return clean || 'ApkForge';
  } catch {
    return 'ApkForge';
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + step, bytes.length)));
  }
  return btoa(binary);
}

async function streamBlobToNativeSession(
  bridge: ApkForgeNativeBridge,
  saveId: string,
  blob: Blob,
  quiet = false,
): Promise<string> {
  const CHUNK_SIZE = 512 * 1024; // 512 KB chunks keep Android WebView memory low
  for (let offset = 0; offset < blob.size; offset += CHUNK_SIZE) {
    const slice = blob.slice(offset, Math.min(offset + CHUNK_SIZE, blob.size));
    const buf = new Uint8Array(await slice.arrayBuffer());
    const ok = bridge.writeChunk(saveId, bytesToBase64(buf));
    if (!ok) {
      bridge.cancelSave(saveId);
      throw new Error('Failed writing chunk to Android storage');
    }
    if (offset % (2 * 1024 * 1024) === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  const finished =
    quiet && typeof bridge.finishSaveQuiet === 'function'
      ? bridge.finishSaveQuiet(saveId)
      : bridge.finishSave(saveId);
  if (finished.startsWith('ERR:')) {
    throw new Error(finished.slice(4));
  }
  return finished.startsWith('OK:') ? finished.slice(3) : finished;
}

export interface FolderExtractProgress {
  current: number;
  total: number;
  currentPath: string;
  bytesWritten: number;
  failed: number;
}

export interface FolderExtractResult {
  mode: 'native-folders' | 'dir-picker' | 'zip-fallback';
  extractedCount: number;
  failedCount: number;
  cancelled: boolean;
  location: string;
  fallbackBlob?: Blob;
  fallbackZipName?: string;
}

/**
 * Extracts every APK entry (or entries under `prefix`) into REAL nested subfolders —
 * never flattened — inside Internal Storage/Download/<ApkForge>/<ApkName>_extracted/...
 * Streams one file at a time so multi-GB Unity APKs do not run out of phone RAM.
 */
export async function extractEntriesToDeviceFolders(params: {
  sourceFile: File;
  sourceEntries: ZipEntryMeta[];
  patches: Map<string, FilePatch>;
  archiveName: string;
  prefix?: string;
  onProgress?: (progress: FolderExtractProgress) => void;
  shouldCancel?: () => boolean;
}): Promise<FolderExtractResult> {
  const {
    sourceFile,
    sourceEntries,
    patches,
    archiveName,
    prefix = '',
    onProgress,
    shouldCancel,
  } = params;

  const lowerPrefix = prefix.toLowerCase();
  const stem = archiveName.replace(/\.(apk|zip)$/i, '').replace(/[^a-zA-Z0-9_-]+/g, '_') || 'game';
  const suffix = prefix
    ? prefix.replace(/\/+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_')
    : 'extracted';
  const extractFolderName = `${stem}_${suffix}`;
  const baseSubFolder = getDownloadSubfolder();
  const rootFolder = `${baseSubFolder}/${extractFolderName}`;

  // Build deduplicated ordered list of live (non-deleted) entries matching prefix
  const entryPaths: string[] = [];
  const seen = new Set<string>();
  for (const e of sourceEntries) {
    if (e.isDirectory) continue;
    const patch = patches.get(e.path);
    if (patch?.kind === 'deleted') continue;
    if (lowerPrefix && !e.path.toLowerCase().startsWith(lowerPrefix)) continue;
    if (!seen.has(e.path)) {
      seen.add(e.path);
      entryPaths.push(e.path);
    }
  }
  patches.forEach((p, key) => {
    if (p.kind === 'deleted' || !p.data) return;
    if (lowerPrefix && !key.toLowerCase().startsWith(lowerPrefix)) return;
    if (!seen.has(key)) {
      seen.add(key);
      entryPaths.push(key);
    }
  });
  entryPaths.sort((a, b) => a.localeCompare(b));

  const sourceMap = new Map(sourceEntries.map((e) => [e.path, e]));
  const total = entryPaths.length;

  const bridge = getNativeBridge();
  // Path 1: Android Capacitor Native Bridge with nested subfolder support
  if (bridge && typeof bridge.beginDownloadSaveAtPath === 'function') {
    let extractedCount = 0;
    let failedCount = 0;
    let bytesWritten = 0;
    let cancelled = false;

    for (let i = 0; i < total; i++) {
      if (shouldCancel?.()) {
        cancelled = true;
        break;
      }
      const relPath = entryPaths[i];
      onProgress?.({ current: i + 1, total, currentPath: relPath, bytesWritten, failed: failedCount });

      try {
        const patch = patches.get(relPath);
        let bytes: Uint8Array;
        let mime = 'application/octet-stream';
        if (patch?.data) {
          bytes = patch.data;
          mime = patch.mimeType || 'application/octet-stream';
        } else {
          const meta = sourceMap.get(relPath);
          if (!meta) continue;
          bytes = await extractEntryBytes(sourceFile, meta);
        }

        const saveId = bridge.beginDownloadSaveAtPath(relPath, mime, rootFolder);
        if (saveId.startsWith('ERR:')) {
          failedCount++;
          continue;
        }
        await streamBlobToNativeSession(
          bridge,
          saveId,
          new Blob([bytes as unknown as BlobPart], { type: mime }),
          true,
        );
        extractedCount++;
        bytesWritten += bytes.byteLength;
      } catch {
        failedCount++;
      }

      if (i % 6 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    const summary = cancelled
      ? `Cancelled: ${extractedCount}/${total} saved to Downloads/${rootFolder}`
      : `Extracted ${extractedCount}/${total} files → Downloads/${rootFolder}/`;
    bridge.showNativeToast?.(summary);

    return {
      mode: 'native-folders',
      extractedCount,
      failedCount,
      cancelled,
      location: `Downloads/${rootFolder}/`,
    };
  }

  // Path 2: Browser File System Access API (real nested folder picker on Chromium)
  const win = window as unknown as {
    showDirectoryPicker?: (opts?: { mode?: 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
  };
  if (typeof win.showDirectoryPicker === 'function') {
    const pickedRoot = await win.showDirectoryPicker({ mode: 'readwrite' });
    const appDir = await pickedRoot.getDirectoryHandle(baseSubFolder, { create: true });
    const targetRoot = await appDir.getDirectoryHandle(extractFolderName, { create: true });

    let extractedCount = 0;
    let failedCount = 0;
    let bytesWritten = 0;
    let cancelled = false;

    for (let i = 0; i < total; i++) {
      if (shouldCancel?.()) {
        cancelled = true;
        break;
      }
      const relPath = entryPaths[i];
      onProgress?.({ current: i + 1, total, currentPath: relPath, bytesWritten, failed: failedCount });
      try {
        const patch = patches.get(relPath);
        let bytes: Uint8Array;
        if (patch?.data) {
          bytes = patch.data;
        } else {
          const meta = sourceMap.get(relPath);
          if (!meta) continue;
          bytes = await extractEntryBytes(sourceFile, meta);
        }

        const segments = relPath
          .replace(/\\/g, '/')
          .split('/')
          .filter((s) => s && s !== '.' && s !== '..');
        const fname = segments.pop();
        if (!fname) continue;
        let dirHandle = targetRoot;
        for (const seg of segments) {
          dirHandle = await dirHandle.getDirectoryHandle(seg, { create: true });
        }
        const fileHandle = await dirHandle.getFileHandle(fname, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(new Blob([bytes as unknown as BlobPart]));
        await writable.close();
        extractedCount++;
        bytesWritten += bytes.byteLength;
      } catch {
        failedCount++;
      }
    }

    return {
      mode: 'dir-picker',
      extractedCount,
      failedCount,
      cancelled,
      location: `${pickedRoot.name}/${baseSubFolder}/${extractFolderName}/`,
    };
  }

  // Path 3: Organized structured ZIP fallback (keeps every nested folder intact!)
  const { blob, entryCount } = await extractFilteredZip({
    sourceFile,
    sourceEntries,
    patches,
    prefix,
  });
  const outName = `${extractFolderName}.zip`;
  await saveBlobToDownloadsDirect(blob, outName);
  return {
    mode: 'zip-fallback',
    extractedCount: entryCount,
    failedCount: 0,
    cancelled: false,
    location: `Downloads/${baseSubFolder}/${outName}`,
    fallbackBlob: blob,
    fallbackZipName: outName,
  };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const bridge = getNativeBridge();
  if (bridge) {
    const subFolder = getDownloadSubfolder();
    const id = bridge.beginDownloadSave(
      fileName,
      blob.type || 'application/octet-stream',
      subFolder,
    );
    if (!id.startsWith('ERR:')) {
      streamBlobToNativeSession(bridge, id, blob).catch(() => {});
      return;
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 20000);
}

/**
 * Saves directly into Internal Storage/Download/<subFolder>/<fileName> inside the Android APK
 * (via MediaStore.Downloads), or uses File System Access / standard browser download on web.
 */
export async function saveBlobToDownloadsDirect(
  blob: Blob,
  fileName: string,
): Promise<{ mode: 'native-downloads' | 'picker' | 'download'; location: string }> {
  const bridge = getNativeBridge();
  if (bridge) {
    const subFolder = getDownloadSubfolder();
    const id = bridge.beginDownloadSave(
      fileName,
      blob.type || 'application/octet-stream',
      subFolder,
    );
    if (id.startsWith('ERR:')) {
      throw new Error(id.slice(4));
    }
    const location = await streamBlobToNativeSession(bridge, id, blob);
    return { mode: 'native-downloads', location };
  }

  const mode = await saveBlobWithPickerOrDownload(blob, fileName);
  return {
    mode,
    location: mode === 'picker' ? fileName : `Downloads/${fileName}`,
  };
}

/**
 * Lets the user pick ANY folder/location in phone Internal Storage (Android SAF ACTION_CREATE_DOCUMENT)
 * or via showSaveFilePicker in browsers.
 */
export async function saveBlobToChosenFolder(
  blob: Blob,
  fileName: string,
): Promise<boolean> {
  const bridge = getNativeBridge();
  if (bridge) {
    const win = window as unknown as {
      __apkForgePickerCallback?: (id: string, ok: boolean, info: string) => void;
    };
    const id = `saf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const accepted = await new Promise<boolean>((resolve) => {
      win.__apkForgePickerCallback = (cbId, ok) => {
        if (cbId === id) {
          win.__apkForgePickerCallback = undefined;
          resolve(ok);
        }
      };
      bridge.requestCustomFolderSave(id, fileName, blob.type || '*/*');
    });
    if (!accepted) return false;
    await streamBlobToNativeSession(bridge, id, blob);
    return true;
  }

  const mode = await saveBlobWithPickerOrDownload(blob, fileName);
  return mode === 'picker' || mode === 'download';
}

export async function saveBlobWithPickerOrDownload(
  blob: Blob,
  fileName: string,
): Promise<'picker' | 'download'> {
  const bridge = getNativeBridge();
  if (bridge) {
    await saveBlobToDownloadsDirect(blob, fileName);
    return 'picker';
  }

  const win = window as unknown as {
    showSaveFilePicker?: (opts: {
      suggestedName?: string;
    }) => Promise<{
      createWritable: () => Promise<{
        write: (data: Blob) => Promise<void>;
        close: () => Promise<void>;
      }>;
    }>;
  };
  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({ suggestedName: fileName });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return 'picker';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
    }
  }
  triggerBlobDownload(blob, fileName);
  return 'download';
}

export async function shareBlobToDeviceStorage(blob: Blob, fileName: string): Promise<boolean> {
  const bridge = getNativeBridge();
  if (bridge) {
    await saveBlobToDownloadsDirect(blob, fileName);
    return true;
  }

  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  try {
    const file = new File([blob], fileName, {
      type: blob.type || 'application/octet-stream',
    });
    if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
      return false;
    }
    await navigator.share({
      title: fileName,
      files: [file],
    });
    return true;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return true;
    }
    return false;
  }
}
