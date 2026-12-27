import { DetectedEngineInfo, ParsedBinaryInfo, ZipEntryMeta } from '../types/workspace';
import { formatBytes } from './zipEngine';

const decoderUtf8 = new TextDecoder('utf-8', { fatal: false });
const decoderUtf16 = new TextDecoder('utf-16le', { fatal: false });

export function detectEngine(entries: ZipEntryMeta[]): DetectedEngineInfo {
  const indicators: string[] = [];
  const abiSet = new Set<string>();
  let hasUnityBundles = false;
  let hasIl2Cpp = false;
  let hasManifest = false;
  let hasSignatures = false;

  for (const e of entries) {
    const p = e.path;
    const lower = p.toLowerCase();

    if (lower === 'androidmanifest.xml') hasManifest = true;
    if (lower.startsWith('meta-inf/') && (lower.endsWith('.rsa') || lower.endsWith('.dsa') || lower.endsWith('.ec') || lower.endsWith('.sf'))) {
      hasSignatures = true;
    }

    if (p.startsWith('lib/')) {
      const seg = p.split('/')[1];
      if (seg) abiSet.add(seg);
    }

    if (lower.includes('libunity.so')) indicators.push('libunity.so');
    if (lower.includes('libil2cpp.so')) {
      hasIl2Cpp = true;
      indicators.push('libil2cpp.so');
    }
    if (
      lower.includes('assets/bin/data/') ||
      lower.endsWith('.unity3d') ||
      lower.endsWith('.bundle') ||
      lower.endsWith('.assets')
    ) {
      hasUnityBundles = true;
    }
    if (lower.includes('libue4.so') || lower.includes('libunreal.so') || lower.endsWith('.pak')) {
      indicators.push('Unreal Engine');
    }
    if (lower.includes('libgodot_android.so') || lower.endsWith('.pck')) {
      indicators.push('Godot Engine');
    }
    if (lower.includes('libflutter.so')) indicators.push('Flutter');
    if (lower.includes('libreactnativejni.so') || lower.endsWith('index.android.bundle')) {
      indicators.push('React Native');
    }
    if (lower.includes('libcocos')) indicators.push('Cocos2d');
  }

  const uniqueIndicators = Array.from(new Set(indicators));
  let engine = 'Native Android';
  if (uniqueIndicators.includes('libunity.so') || hasUnityBundles || hasIl2Cpp) {
    engine = hasIl2Cpp ? 'Unity (IL2CPP)' : 'Unity Engine';
  } else if (uniqueIndicators.includes('Unreal Engine')) {
    engine = 'Unreal Engine';
  } else if (uniqueIndicators.includes('Godot Engine')) {
    engine = 'Godot Engine';
  } else if (uniqueIndicators.includes('Flutter')) {
    engine = 'Flutter';
  } else if (uniqueIndicators.includes('React Native')) {
    engine = 'React Native';
  } else if (uniqueIndicators.includes('Cocos2d')) {
    engine = 'Cocos2d';
  }

  return {
    engine,
    indicators: uniqueIndicators,
    hasUnityBundles,
    hasIl2Cpp,
    hasManifest,
    hasSignatures,
    abis: Array.from(abiSet).sort(),
  };
}

function readCString(bytes: Uint8Array, start: number): { value: string; next: number } {
  let end = start;
  while (end < bytes.length && bytes[end] !== 0) end++;
  const value = decoderUtf8.decode(bytes.subarray(start, end));
  return { value, next: Math.min(end + 1, bytes.length) };
}

function decodeUnityFlags(flags: number): string {
  const mode = flags & 0x3f;
  const modes: Record<number, string> = {
    0: 'None (Uncompressed)',
    1: 'LZMA',
    2: 'LZ4',
    3: 'LZ4HC',
    4: 'LZHAM',
  };
  return modes[mode] || `Codec #${mode}`;
}

export function parseBinaryHeader(bytes: Uint8Array, fileName: string, totalSize: number): ParsedBinaryInfo | null {
  if (bytes.length < 8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // 1. UnityFS / UnityRaw / UnityWeb AssetBundle
  const sig8 = decoderUtf8.decode(bytes.subarray(0, 8));
  if (sig8.startsWith('UnityFS') || sig8.startsWith('UnityRaw') || sig8.startsWith('UnityWeb')) {
    const s = readCString(bytes, 0);
    let ptr = s.next;
    const formatVer = ptr + 4 <= bytes.length ? view.getUint32(ptr, false) : 0;
    ptr += 4;
    const playerVer = readCString(bytes, ptr);
    ptr = playerVer.next;
    const engineVer = readCString(bytes, ptr);
    ptr = engineVer.next;

    const fields = [
      { label: 'Signature', value: s.value },
      { label: 'Archive Version', value: String(formatVer) },
      { label: 'Unity Player', value: playerVer.value || 'Unknown' },
      { label: 'Engine Version', value: engineVer.value || 'Unknown' },
    ];

    if (s.value === 'UnityFS' && ptr + 20 <= bytes.length) {
      const hi = view.getUint32(ptr, false);
      const lo = view.getUint32(ptr + 4, false);
      const bundleSize = hi * 4294967296 + lo;
      const compBlockSize = view.getUint32(ptr + 8, false);
      const uncompBlockSize = view.getUint32(ptr + 12, false);
      const flags = view.getUint32(ptr + 16, false);

      fields.push(
        { label: 'Declared Bundle Size', value: formatBytes(bundleSize) },
        { label: 'Blocks Info (Comp)', value: formatBytes(compBlockSize) },
        { label: 'Blocks Info (Raw)', value: formatBytes(uncompBlockSize) },
        { label: 'Compression', value: decodeUnityFlags(flags) },
        { label: 'Archive Flags', value: `0x${flags.toString(16).padStart(8, '0')}` },
      );
    }

    return {
      format: 'Unity AssetBundle',
      summary: `${s.value} container (${engineVer.value || 'Unity'}) — ${formatBytes(totalSize)}`,
      fields,
    };
  }

  // 2. Android DEX
  if (bytes[0] === 0x64 && bytes[1] === 0x65 && bytes[2] === 0x78 && bytes[3] === 0x0a && bytes.length >= 112) {
    const version = decoderUtf8.decode(bytes.subarray(4, 7));
    const checksum = view.getUint32(8, true);
    const fileSize = view.getUint32(32, true);
    const headerSize = view.getUint32(36, true);
    const stringIds = view.getUint32(56, true);
    const typeIds = view.getUint32(64, true);
    const protoIds = view.getUint32(72, true);
    const fieldIds = view.getUint32(80, true);
    const methodIds = view.getUint32(88, true);
    const classDefs = view.getUint32(96, true);

    return {
      format: 'Dalvik Executable (DEX)',
      summary: `Android bytecode v${version} — ${classDefs.toLocaleString()} classes, ${methodIds.toLocaleString()} methods`,
      fields: [
        { label: 'DEX Version', value: version },
        { label: 'Adler32 Checksum', value: `0x${checksum.toString(16).padStart(8, '0')}` },
        { label: 'Declared Size', value: formatBytes(fileSize) },
        { label: 'Header Size', value: `${headerSize} B` },
        { label: 'Strings', value: stringIds.toLocaleString() },
        { label: 'Types', value: typeIds.toLocaleString() },
        { label: 'Prototypes', value: protoIds.toLocaleString() },
        { label: 'Fields', value: fieldIds.toLocaleString() },
        { label: 'Methods', value: methodIds.toLocaleString() },
        { label: 'Classes', value: classDefs.toLocaleString() },
      ],
    };
  }

  // 3. Android Binary XML (AXML)
  if (bytes.length >= 36 && view.getUint16(0, true) === 0x0003 && view.getUint16(2, true) === 0x0008) {
    const xmlFileSize = view.getUint32(4, true);
    const stringPoolType = view.getUint16(8, true);
    const strings: string[] = [];

    if (stringPoolType === 0x0001 && bytes.length >= 36) {
      const spHeaderSize = view.getUint16(10, true);
      const stringCount = Math.min(view.getUint32(16, true), 400);
      const flags = view.getUint32(24, true);
      const stringsStart = 8 + view.getUint32(28, true);
      const isUtf8 = (flags & 0x100) !== 0;

      for (let i = 0; i < stringCount; i++) {
        const offPos = 8 + spHeaderSize + i * 4;
        if (offPos + 4 > bytes.length) break;
        const sOffset = stringsStart + view.getUint32(offPos, true);
        if (sOffset >= bytes.length) continue;

        if (isUtf8) {
          let p = sOffset;
          // skip char len varint
          if (bytes[p] & 0x80) p += 2; else p += 1;
          // byte len varint
          let bLen = 0;
          if (p < bytes.length && bytes[p] & 0x80) {
            bLen = ((bytes[p] & 0x7f) << 8) | bytes[p + 1];
            p += 2;
          } else if (p < bytes.length) {
            bLen = bytes[p];
            p += 1;
          }
          if (p + bLen <= bytes.length) {
            const str = decoderUtf8.decode(bytes.subarray(p, p + bLen));
            if (str.trim()) strings.push(str);
          }
        } else if (sOffset + 2 <= bytes.length) {
          const charLen = view.getUint16(sOffset, true);
          const byteLen = charLen * 2;
          if (sOffset + 2 + byteLen <= bytes.length) {
            const str = decoderUtf16.decode(bytes.subarray(sOffset + 2, sOffset + 2 + byteLen));
            if (str.trim()) strings.push(str);
          }
        }
      }
    }

    return {
      format: 'Android Binary XML (AXML)',
      summary: `Compiled Android XML resource — ${strings.length} decoded strings`,
      fields: [
        { label: 'Format', value: 'ResXMLTree (Binary)' },
        { label: 'Declared Size', value: formatBytes(xmlFileSize) },
        { label: 'Previewed Strings', value: strings.length.toLocaleString() },
      ],
      stringsPreview: strings,
    };
  }

  // 4. GLB (glTF 2.0 Binary 3D Model)
  if (bytes.length >= 20 && view.getUint32(0, true) === 0x46546c67) {
    const version = view.getUint32(4, true);
    const length = view.getUint32(8, true);
    const chunk0Len = view.getUint32(12, true);
    const chunk0Type = view.getUint32(16, true);
    let jsonPreview: string | undefined;

    if (chunk0Type === 0x4e4f534a && 20 + Math.min(chunk0Len, bytes.length - 20) <= bytes.length) {
      const rawJson = decoderUtf8.decode(bytes.subarray(20, Math.min(20 + chunk0Len, bytes.length)));
      try {
        jsonPreview = JSON.stringify(JSON.parse(rawJson), null, 2).slice(0, 6000);
      } catch {
        jsonPreview = rawJson.slice(0, 6000);
      }
    }

    return {
      format: 'glTF 2.0 Binary (GLB)',
      summary: `3D model container v${version} — ${formatBytes(length)}`,
      fields: [
        { label: 'Magic', value: 'glTF' },
        { label: 'Version', value: String(version) },
        { label: 'Declared Length', value: formatBytes(length) },
        { label: 'JSON Chunk Size', value: formatBytes(chunk0Len) },
      ],
      jsonPreview,
    };
  }

  // 5. Unity SerializedFile heuristic (.assets / level0 / sharedassets)
  if (
    bytes.length >= 24 &&
    (fileName.toLowerCase().endsWith('.assets') || fileName.toLowerCase().startsWith('sharedassets'))
  ) {
    const metadataSize = view.getUint32(0, false);
    const fileSize = view.getUint32(4, false);
    const version = view.getUint32(8, false);
    const dataOffset = view.getUint32(12, false);
    const isBigEndian = bytes[16] === 1;

    if (version >= 5 && version <= 30 && fileSize > 0) {
      return {
        format: 'Unity SerializedFile',
        summary: `Serialized assets table v${version} — ${formatBytes(totalSize)}`,
        fields: [
          { label: 'Format Version', value: String(version) },
          { label: 'Metadata Size', value: formatBytes(metadataSize) },
          { label: 'Declared Size', value: formatBytes(fileSize) },
          { label: 'Data Offset', value: `0x${dataOffset.toString(16)}` },
          { label: 'Endianness', value: isBigEndian ? 'Big-Endian' : 'Little-Endian' },
        ],
      };
    }
  }

  // 6. ELF Native Library (.so)
  if (bytes.length >= 20 && bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) {
    const cls = bytes[4] === 2 ? '64-bit (ELF64)' : '32-bit (ELF32)';
    const endian = bytes[5] === 1 ? 'Little-Endian' : 'Big-Endian';
    const machine = view.getUint16(18, bytes[5] === 1);
    const archMap: Record<number, string> = {
      3: 'x86',
      40: 'ARM (armeabi-v7a)',
      62: 'x86_64',
      183: 'ARM64 (arm64-v8a)',
    };
    return {
      format: 'ELF Native Library (.so)',
      summary: `${cls} ${archMap[machine] || `Arch #${machine}`} — ${formatBytes(totalSize)}`,
      fields: [
        { label: 'Class', value: cls },
        { label: 'Architecture', value: archMap[machine] || `0x${machine.toString(16)}` },
        { label: 'Endianness', value: endian },
        { label: 'File Size', value: formatBytes(totalSize) },
      ],
    };
  }

  // 7. Generic binary fallback
  return {
    format: 'Binary Resource',
    summary: `${fileName} — ${formatBytes(totalSize)}`,
    fields: [
      { label: 'File Name', value: fileName },
      { label: 'Total Size', value: formatBytes(totalSize) },
      { label: 'First 4 Bytes', value: Array.from(bytes.subarray(0, 4)).map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ') },
    ],
  };
}

export function buildHexDump(bytes: Uint8Array, baseOffset = 0, maxBytes = 2048): string {
  const len = Math.min(bytes.length, maxBytes);
  const lines: string[] = [];

  for (let i = 0; i < len; i += 16) {
    const addr = (baseOffset + i).toString(16).padStart(8, '0').toUpperCase();
    const hexParts: string[] = [];
    let ascii = '';

    for (let j = 0; j < 16; j++) {
      if (i + j < len) {
        const b = bytes[i + j];
        hexParts.push(b.toString(16).padStart(2, '0').toUpperCase());
        ascii += b >= 32 && b <= 126 ? String.fromCharCode(b) : '.';
      } else {
        hexParts.push('  ');
        ascii += ' ';
      }
      if (j === 7) hexParts.push('');
    }

    lines.push(`${addr}  ${hexParts.join(' ')}  ${ascii}`);
  }

  return lines.join('\n');
}

export interface EmbeddedImageHit {
  offset: number;
  mime: 'image/png' | 'image/jpeg' | 'image/webp';
  ext: 'png' | 'jpg' | 'webp';
  bytes: Uint8Array;
}

export interface ScannedAssetReport {
  images: EmbeddedImageHit[];
  assetPaths: string[];
}

/**
 * Scans loaded binary bytes (such as UnityFS bundles, .assets, or data chunks)
 * for embedded uncompressed PNG/JPEG/WebP image blocks and readable asset paths.
 */
export function scanEmbeddedMedia(bytes: Uint8Array, maxImages = 24): ScannedAssetReport {
  const images: EmbeddedImageHit[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const len = bytes.byteLength;

  let i = 0;
  while (i + 16 < len && images.length < maxImages) {
    // PNG signature: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes[i] === 0x89 &&
      bytes[i + 1] === 0x50 &&
      bytes[i + 2] === 0x4e &&
      bytes[i + 3] === 0x47 &&
      bytes[i + 4] === 0x0d &&
      bytes[i + 5] === 0x0a &&
      bytes[i + 6] === 0x1a &&
      bytes[i + 7] === 0x0a
    ) {
      let ptr = i + 8;
      let validEnd = -1;
      while (ptr + 12 <= len) {
        const chunkLen = view.getUint32(ptr, false);
        const type =
          String.fromCharCode(bytes[ptr + 4], bytes[ptr + 5], bytes[ptr + 6], bytes[ptr + 7]);
        const nextPtr = ptr + 12 + chunkLen;
        if (nextPtr > len || chunkLen > 32 * 1024 * 1024) break;
        if (type === 'IEND') {
          validEnd = nextPtr;
          break;
        }
        ptr = nextPtr;
      }
      if (validEnd > i + 32) {
        images.push({
          offset: i,
          mime: 'image/png',
          ext: 'png',
          bytes: bytes.slice(i, validEnd),
        });
        i = validEnd;
        continue;
      }
    }

    // JPEG signature: FF D8 FF (E0/E1/DB/EE)
    if (
      bytes[i] === 0xff &&
      bytes[i + 1] === 0xd8 &&
      bytes[i + 2] === 0xff &&
      (bytes[i + 3] === 0xe0 || bytes[i + 3] === 0xe1 || bytes[i + 3] === 0xdb || bytes[i + 3] === 0xee)
    ) {
      let j = i + 4;
      const maxSearch = Math.min(len - 1, i + 8 * 1024 * 1024);
      let endPos = -1;
      while (j < maxSearch) {
        if (bytes[j] === 0xff && bytes[j + 1] === 0xd9) {
          endPos = j + 2;
          break;
        }
        j++;
      }
      if (endPos > i + 256) {
        images.push({
          offset: i,
          mime: 'image/jpeg',
          ext: 'jpg',
          bytes: bytes.slice(i, endPos),
        });
        i = endPos;
        continue;
      }
    }

    // WEBP signature: RIFF <len> WEBP
    if (
      bytes[i] === 0x52 &&
      bytes[i + 1] === 0x49 &&
      bytes[i + 2] === 0x46 &&
      bytes[i + 3] === 0x46 &&
      bytes[i + 8] === 0x57 &&
      bytes[i + 9] === 0x45 &&
      bytes[i + 10] === 0x42 &&
      bytes[i + 11] === 0x50
    ) {
      const riffSize = view.getUint32(i + 4, true) + 8;
      if (riffSize > 32 && i + riffSize <= len) {
        images.push({
          offset: i,
          mime: 'image/webp',
          ext: 'webp',
          bytes: bytes.slice(i, i + riffSize),
        });
        i += riffSize;
        continue;
      }
    }

    i++;
  }

  // Scan printable ASCII asset references (textures, prefabs, scenes, audio, materials)
  const pathSet = new Set<string>();
  const sampleLimit = Math.min(len, 4 * 1024 * 1024);
  let cur = '';
  for (let k = 0; k < sampleLimit; k++) {
    const ch = bytes[k];
    if (ch >= 32 && ch <= 126) {
      if (cur.length < 180) cur += String.fromCharCode(ch);
    } else {
      if (
        cur.length >= 6 &&
        /\.(png|jpg|jpeg|webp|tga|wav|ogg|mp3|prefab|mat|asset|unity|shader|glb|fbx|json|xml)$/i.test(cur)
      ) {
        const cleaned = cur.replace(/^[^a-zA-Z0-9_./-]+/, '');
        if (cleaned.length >= 5) pathSet.add(cleaned);
        if (pathSet.size >= 120) break;
      }
      cur = '';
    }
  }

  return {
    images,
    assetPaths: Array.from(pathSet),
  };
}
