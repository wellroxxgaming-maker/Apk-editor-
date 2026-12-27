/**
 * Real Android Binary XML (AXML) and resources.arsc StringPool parser & rebuilder.
 * Allows inspecting and editing compiled strings inside real APK files and
 * writing structurally valid binary chunks back into the rebuilt .apk.
 */

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: false });
const utf16Decoder = new TextDecoder('utf-16le', { fatal: false });

export interface ParsedStringPool {
  containerType: 'axml' | 'arsc';
  poolChunkOffset: number;
  poolChunkSize: number;
  headerSize: number;
  stringCount: number;
  styleCount: number;
  flags: number;
  isUtf8: boolean;
  stringsStart: number;
  stylesStart: number;
  strings: string[];
  originalBytes: Uint8Array;
}

function encodeUtf8StringEntry(str: string): Uint8Array {
  const utf8 = utf8Encoder.encode(str);
  const charLen = str.length;
  const byteLen = utf8.byteLength;

  const encodeLen = (n: number): number[] =>
    n > 0x7f ? [((n >> 8) & 0x7f) | 0x80, n & 0xff] : [n];

  const cHdr = encodeLen(charLen);
  const bHdr = encodeLen(byteLen);
  const out = new Uint8Array(cHdr.length + bHdr.length + byteLen + 1);
  let p = 0;
  for (const x of cHdr) out[p++] = x;
  for (const x of bHdr) out[p++] = x;
  out.set(utf8, p);
  p += byteLen;
  out[p] = 0; // null terminator
  return out;
}

function encodeUtf16StringEntry(str: string): Uint8Array {
  const len = str.length;
  const lenHeader = len > 0x7fff ? 4 : 2;
  const out = new Uint8Array(lenHeader + (len + 1) * 2);
  const view = new DataView(out.buffer);
  let p = 0;
  if (len > 0x7fff) {
    view.setUint16(p, ((len >> 16) & 0x7fff) | 0x8000, true);
    view.setUint16(p + 2, len & 0xffff, true);
    p += 4;
  } else {
    view.setUint16(p, len, true);
    p += 2;
  }
  for (let i = 0; i < len; i++) {
    view.setUint16(p + i * 2, str.charCodeAt(i), true);
  }
  view.setUint16(p + len * 2, 0, true); // null terminator
  return out;
}

function readUtf8VarLen(bytes: Uint8Array, pos: number, twoByteHighBitMask: number): { val: number; next: number } {
  const first = bytes[pos];
  if (first & 0x80) {
    return {
      val: ((first & twoByteHighBitMask) << 8) | bytes[pos + 1],
      next: pos + 2,
    };
  }
  return { val: first, next: pos + 1 };
}

/**
 * Attempts to parse the primary ResStringPool chunk from either:
 * - Android Binary XML (AXML, ResXMLTree magic 0x0003 / header 0x0008)
 * - Android Resource Table (resources.arsc, ResTable magic 0x0002 / header 0x000C)
 */
export function parseAndroidStringPool(bytes: Uint8Array): ParsedStringPool | null {
  if (bytes.byteLength < 36) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const rootType = view.getUint16(0, true);
  const rootHeaderSize = view.getUint16(2, true);
  let containerType: 'axml' | 'arsc' | null = null;
  let poolChunkOffset = 0;

  if (rootType === 0x0003 && rootHeaderSize === 0x0008) {
    containerType = 'axml';
    poolChunkOffset = 8;
  } else if (rootType === 0x0002 && rootHeaderSize >= 0x000c) {
    containerType = 'arsc';
    poolChunkOffset = rootHeaderSize;
  } else {
    return null;
  }

  if (poolChunkOffset + 28 > bytes.byteLength) return null;

  const spType = view.getUint16(poolChunkOffset, true);
  if (spType !== 0x0001) return null;

  const headerSize = view.getUint16(poolChunkOffset + 2, true);
  const poolChunkSize = view.getUint32(poolChunkOffset + 4, true);
  const stringCount = view.getUint32(poolChunkOffset + 8, true);
  const styleCount = view.getUint32(poolChunkOffset + 12, true);
  const flags = view.getUint32(poolChunkOffset + 16, true);
  const stringsStart = view.getUint32(poolChunkOffset + 20, true);
  const stylesStart = view.getUint32(poolChunkOffset + 24, true);
  const isUtf8 = (flags & 0x100) !== 0;

  if (poolChunkOffset + poolChunkSize > bytes.byteLength) return null;
  if (stringCount > 200000) return null; // safety guard

  const strings: string[] = [];
  const absStringsStart = poolChunkOffset + stringsStart;
  const offsetsBase = poolChunkOffset + headerSize;

  for (let i = 0; i < stringCount; i++) {
    const offPos = offsetsBase + i * 4;
    if (offPos + 4 > bytes.byteLength) break;
    const rel = view.getUint32(offPos, true);
    const sPos = absStringsStart + rel;
    if (sPos >= bytes.byteLength) {
      strings.push('');
      continue;
    }

    if (isUtf8) {
      const charInfo = readUtf8VarLen(bytes, sPos, 0x7f);
      if (charInfo.next + 1 > bytes.byteLength) {
        strings.push('');
        continue;
      }
      const byteInfo = readUtf8VarLen(bytes, charInfo.next, 0x7f);
      const end = Math.min(bytes.byteLength, byteInfo.next + byteInfo.val);
      strings.push(utf8Decoder.decode(bytes.subarray(byteInfo.next, end)));
    } else {
      if (sPos + 2 > bytes.byteLength) {
        strings.push('');
        continue;
      }
      let len = view.getUint16(sPos, true);
      let dataStart = sPos + 2;
      if (len & 0x8000) {
        if (sPos + 4 > bytes.byteLength) {
          strings.push('');
          continue;
        }
        len = ((len & 0x7fff) << 16) | view.getUint16(sPos + 2, true);
        dataStart = sPos + 4;
      }
      const end = Math.min(bytes.byteLength, dataStart + len * 2);
      strings.push(utf16Decoder.decode(bytes.subarray(dataStart, end)));
    }
  }

  return {
    containerType,
    poolChunkOffset,
    poolChunkSize,
    headerSize,
    stringCount,
    styleCount,
    flags,
    isUtf8,
    stringsStart,
    stylesStart,
    strings,
    originalBytes: bytes,
  };
}

/**
 * Rebuilds a valid Android AXML or resources.arsc binary file with updated string pool values.
 * Recomputes string offsets, chunk padding (4-byte aligned), style table offset, and outer file size.
 */
export function rebuildAndroidStringPool(
  pool: ParsedStringPool,
  updatedStrings: string[],
): Uint8Array {
  const {
    originalBytes,
    poolChunkOffset,
    poolChunkSize,
    headerSize,
    styleCount,
    flags,
    isUtf8,
    stylesStart,
  } = pool;

  const count = pool.stringCount;
  const encodedEntries: Uint8Array[] = [];
  const offsets: number[] = [];
  let rawStringsLen = 0;

  for (let i = 0; i < count; i++) {
    const val = updatedStrings[i] ?? pool.strings[i] ?? '';
    offsets.push(rawStringsLen);
    const enc = isUtf8 ? encodeUtf8StringEntry(val) : encodeUtf16StringEntry(val);
    encodedEntries.push(enc);
    rawStringsLen += enc.byteLength;
  }

  // Pad string data to 4-byte boundary (required by Android ResStringPool spec)
  const stringsPad = (4 - (rawStringsLen % 4)) % 4;
  const paddedStringsLen = rawStringsLen + stringsPad;

  // Preserve original styles array + style data bytes if present
  const offsetsTableSize = (count + styleCount) * 4;
  const styleOffsetsSrc = poolChunkOffset + headerSize + count * 4;
  const styleOffsetsBytes =
    styleCount > 0 ? originalBytes.subarray(styleOffsetsSrc, styleOffsetsSrc + styleCount * 4) : new Uint8Array(0);

  const stylesDataBytes =
    styleCount > 0 && stylesStart > 0
      ? originalBytes.subarray(poolChunkOffset + stylesStart, poolChunkOffset + poolChunkSize)
      : new Uint8Array(0);

  const newStringsStart = headerSize + offsetsTableSize;
  const newStylesStart = styleCount > 0 ? newStringsStart + paddedStringsLen : 0;
  const newPoolSize = newStringsStart + paddedStringsLen + stylesDataBytes.byteLength;

  // Build new ResStringPool chunk
  const poolBuf = new Uint8Array(newPoolSize);
  const pv = new DataView(poolBuf.buffer);
  pv.setUint16(0, 0x0001, true); // RES_STRING_POOL_TYPE
  pv.setUint16(2, headerSize, true);
  pv.setUint32(4, newPoolSize, true);
  pv.setUint32(8, count, true);
  pv.setUint32(12, styleCount, true);
  pv.setUint32(16, flags, true);
  pv.setUint32(20, newStringsStart, true);
  pv.setUint32(24, newStylesStart, true);

  for (let i = 0; i < count; i++) {
    pv.setUint32(headerSize + i * 4, offsets[i], true);
  }
  if (styleOffsetsBytes.byteLength > 0) {
    poolBuf.set(styleOffsetsBytes, headerSize + count * 4);
  }

  let writePtr = newStringsStart;
  for (const enc of encodedEntries) {
    poolBuf.set(enc, writePtr);
    writePtr += enc.byteLength;
  }

  if (stylesDataBytes.byteLength > 0) {
    poolBuf.set(stylesDataBytes, newStylesStart);
  }

  // Stitch prefix + newPool + suffix back into outer AXML / resources.arsc
  const prefix = originalBytes.subarray(0, poolChunkOffset);
  const suffix = originalBytes.subarray(poolChunkOffset + poolChunkSize);
  const totalNewSize = prefix.byteLength + poolBuf.byteLength + suffix.byteLength;

  const out = new Uint8Array(totalNewSize);
  out.set(prefix, 0);
  out.set(poolBuf, prefix.byteLength);
  out.set(suffix, prefix.byteLength + poolBuf.byteLength);

  // Update outer ResChunk_header.size (uint32 at offset 4)
  const ov = new DataView(out.buffer);
  ov.setUint32(4, totalNewSize, true);

  return out;
}
