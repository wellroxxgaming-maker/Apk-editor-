import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, RotateCcw, Save, Search, Share2, Upload } from 'lucide-react';
import { parseBinaryHeader, scanEmbeddedMedia } from '../lib/formatInspectors';
import { parseAndroidStringPool, rebuildAndroidStringPool } from '../lib/axmlCodec';
import {
  formatBytes,
  saveBlobWithPickerOrDownload,
  shareBlobToDeviceStorage,
  triggerBlobDownload,
} from '../lib/zipEngine';

interface BinaryInspectorProps {
  fileName: string;
  filePath: string;
  bytes: Uint8Array;
  totalSize: number;
  isPartial: boolean;
  onReplace: (newBytes: Uint8Array, mimeType: string, note: string) => void;
  onDownloadFull?: () => void;
  onRequestFullBytes?: () => void;
}

export const BinaryInspector: React.FC<BinaryInspectorProps> = ({
  fileName,
  filePath,
  bytes,
  totalSize,
  isPartial,
  onReplace,
  onDownloadFull,
  onRequestFullBytes,
}) => {
  const uploadRef = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<'structure' | 'strings' | 'hex'>('structure');
  const [hexPage, setHexPage] = useState(0);
  const [stringSearch, setStringSearch] = useState('');
  const [editedStrings, setEditedStrings] = useState<Map<number, string>>(() => new Map());
  const [editedBytes, setEditedBytes] = useState<Map<number, number>>(() => new Map());
  const [selectedHexOffset, setSelectedHexOffset] = useState<number | null>(null);
  const [hexInputVal, setHexInputVal] = useState('');
  const [offsetJump, setOffsetJump] = useState('');
  const [hexSearch, setHexSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const pageSize = 256; // 16 rows × 16 bytes per editable hex page

  const parsed = useMemo(
    () => parseBinaryHeader(bytes, fileName, totalSize),
    [bytes, fileName, totalSize],
  );

  // Full editable string pool when entire AXML / resources.arsc file is loaded
  const stringPool = useMemo(() => {
    if (isPartial) return null;
    return parseAndroidStringPool(bytes);
  }, [bytes, isPartial]);

  const embeddedScan = useMemo(() => {
    if (bytes.byteLength > 16 * 1024 * 1024) return { images: [], assetPaths: [] };
    return scanEmbeddedMedia(bytes, 24);
  }, [bytes]);

  const embeddedImageUrls = useMemo(() => {
    return embeddedScan.images.map((hit) => ({
      ...hit,
      url: URL.createObjectURL(new Blob([hit.bytes as unknown as BlobPart], { type: hit.mime })),
    }));
  }, [embeddedScan]);

  useEffect(() => {
    return () => {
      embeddedImageUrls.forEach((it) => URL.revokeObjectURL(it.url));
    };
  }, [embeddedImageUrls]);

  useEffect(() => {
    setEditedStrings(new Map());
    setEditedBytes(new Map());
    setSelectedHexOffset(null);
    setHexInputVal('');
    setHexPage(0);
    setStringSearch('');
    setOffsetJump('');
    setHexSearch('');
    setNotice(null);
    if (!isPartial && parseAndroidStringPool(bytes)) {
      setView('strings');
    } else {
      setView('structure');
    }
  }, [filePath, bytes, isPartial]);

  const totalPages = Math.max(1, Math.ceil(bytes.byteLength / pageSize));
  const safePage = Math.min(hexPage, totalPages - 1);
  const pageStart = safePage * pageSize;
  const pageEnd = Math.min(bytes.byteLength, pageStart + pageSize);

  const filteredStringIndices = useMemo(() => {
    if (!stringPool) return [];
    const q = stringSearch.trim().toLowerCase();
    const out: number[] = [];
    for (let i = 0; i < stringPool.strings.length; i++) {
      const val = editedStrings.has(i) ? editedStrings.get(i)! : stringPool.strings[i];
      if (!q || val.toLowerCase().includes(q) || String(i).includes(q)) {
        out.push(i);
      }
      if (out.length >= 400) break;
    }
    return out;
  }, [stringPool, stringSearch, editedStrings]);

  const handleSaveStrings = () => {
    if (!stringPool || editedStrings.size === 0) return;
    const nextStrings = stringPool.strings.map((s, idx) =>
      editedStrings.has(idx) ? editedStrings.get(idx)! : s,
    );
    const rebuilt = rebuildAndroidStringPool(stringPool, nextStrings);
    onReplace(
      rebuilt,
      'application/octet-stream',
      `Edited ${editedStrings.size} string(s) in ${fileName}`,
    );
    setEditedStrings(new Map());
    setNotice(`Saved ${editedStrings.size} string edit(s)`);
    setTimeout(() => setNotice(null), 2200);
  };

  const handleApplyHexEdits = () => {
    if (editedBytes.size === 0) return;
    const copy = new Uint8Array(bytes);
    editedBytes.forEach((val, offset) => {
      if (offset >= 0 && offset < copy.byteLength) {
        copy[offset] = val & 0xff;
      }
    });
    onReplace(
      copy,
      'application/octet-stream',
      `Patched ${editedBytes.size} byte(s) in ${fileName}`,
    );
    setEditedBytes(new Map());
    setNotice(`Applied ${editedBytes.size} byte patch(es)`);
    setTimeout(() => setNotice(null), 2200);
  };

  const commitHexByte = () => {
    if (selectedHexOffset === null) return;
    const cleaned = hexInputVal.trim().replace(/^0x/i, '');
    if (!/^[0-9a-fA-F]{1,2}$/.test(cleaned)) return;
    const num = parseInt(cleaned, 16);
    setEditedBytes((prev) => {
      const next = new Map(prev);
      next.set(selectedHexOffset, num);
      return next;
    });
  };

  const currentByteAt = (offset: number): number =>
    editedBytes.has(offset) ? editedBytes.get(offset)! : bytes[offset];

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2400);
  };

  const handleJumpOffset = () => {
    const raw = offsetJump.trim();
    if (!raw) return;
    const target = /^0x/i.test(raw) || /[a-f]/i.test(raw)
      ? parseInt(raw.replace(/^0x/i, ''), 16)
      : parseInt(raw, 10);
    if (!Number.isFinite(target) || target < 0 || target >= bytes.byteLength) {
      showTempNotice(`Offset out of range (0..0x${(bytes.byteLength - 1).toString(16).toUpperCase()})`);
      return;
    }
    setHexPage(Math.floor(target / pageSize));
    setSelectedHexOffset(target);
    setHexInputVal(currentByteAt(target).toString(16).padStart(2, '0').toUpperCase());
    showTempNotice(`Jumped to 0x${target.toString(16).padStart(6, '0').toUpperCase()}`);
  };

  const handleHexSearch = () => {
    const q = hexSearch.trim();
    if (!q || bytes.byteLength === 0) return;

    // Detect hex pattern (e.g. "4D 5A", "0x504B", "50 4B 03 04") vs ASCII text
    let needle: number[] = [];
    const hexClean = q.replace(/^0x/i, '').replace(/\s+/g, '');
    if (
      (/^([0-9a-fA-F]{2}\s+)+[0-9a-fA-F]{2}$/.test(q) || /^0x[0-9a-fA-F]{2,}$/i.test(q)) &&
      hexClean.length >= 2 &&
      hexClean.length % 2 === 0
    ) {
      for (let i = 0; i < hexClean.length; i += 2) {
        needle.push(parseInt(hexClean.slice(i, i + 2), 16));
      }
    } else {
      const encoded = new TextEncoder().encode(q);
      needle = Array.from(encoded);
    }

    if (needle.length === 0 || needle.length > bytes.byteLength) {
      showTempNotice('Pattern not found');
      return;
    }

    const startIdx = selectedHexOffset !== null ? (selectedHexOffset + 1) % bytes.byteLength : 0;
    const findFrom = (from: number, to: number): number => {
      const last = Math.min(to, bytes.byteLength - needle.length);
      for (let i = from; i <= last; i++) {
        let match = true;
        for (let j = 0; j < needle.length; j++) {
          if (currentByteAt(i + j) !== needle[j]) {
            match = false;
            break;
          }
        }
        if (match) return i;
      }
      return -1;
    };

    let found = findFrom(startIdx, bytes.byteLength - needle.length);
    if (found === -1 && startIdx > 0) {
      found = findFrom(0, startIdx - 1);
    }

    if (found === -1) {
      showTempNotice(`No match for "${q}"`);
      return;
    }
    setHexPage(Math.floor(found / pageSize));
    setSelectedHexOffset(found);
    setHexInputVal(currentByteAt(found).toString(16).padStart(2, '0').toUpperCase());
    showTempNotice(`Found at 0x${found.toString(16).padStart(6, '0').toUpperCase()}`);
  };

  const isCompiledXmlOrArsc =
    filePath.toLowerCase().endsWith('.xml') || filePath.toLowerCase().endsWith('resources.arsc');

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-4 py-2.5 dark:border-neutral-800">
        <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
          <span className="font-medium text-neutral-900 dark:text-neutral-100">{fileName}</span>
          <span aria-hidden="true">·</span>
          <span>
            {stringPool
              ? stringPool.containerType === 'arsc'
                ? 'Android Resource Table'
                : 'Android Binary XML'
              : parsed?.format || 'Binary File'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatBytes(totalSize)}</span>
          {notice && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-blue-600 dark:text-blue-400">{notice}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex items-center rounded-md border border-neutral-200 bg-neutral-100 p-0.5 dark:border-neutral-700 dark:bg-neutral-900">
            <button
              type="button"
              onClick={() => setView('structure')}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                view === 'structure'
                  ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-800 dark:text-white'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              Structure
            </button>
            {stringPool && (
              <button
                type="button"
                onClick={() => setView('strings')}
                className={`rounded px-2.5 py-1 text-xs font-medium ${
                  view === 'strings'
                    ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-800 dark:text-white'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Strings ({stringPool.stringCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => setView('hex')}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                view === 'hex'
                  ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-800 dark:text-white'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              Hex Editor
            </button>
          </div>

          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Replace from Storage
          </button>

          <button
            type="button"
            onClick={() => {
              if (onDownloadFull) {
                onDownloadFull();
              } else {
                saveBlobWithPickerOrDownload(
                  new Blob([bytes as unknown as BlobPart]),
                  fileName,
                ).catch(() => {});
              }
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>

          <button
            type="button"
            title="Save or share directly to phone Internal Storage / Files"
            onClick={async () => {
              const b = new Blob([bytes as unknown as BlobPart]);
              const ok = await shareBlobToDeviceStorage(b, fileName);
              if (!ok) {
                triggerBlobDownload(b, fileName);
              }
              showTempNotice(`Saved / exported ${fileName}`);
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800 whitespace-nowrap"
          >
            <Share2 className="h-3.5 w-3.5" />
            Save / Share
          </button>

          <input
            ref={uploadRef}
            type="file"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                const buf = new Uint8Array(await f.arrayBuffer());
                onReplace(buf, f.type || 'application/octet-stream', `Replaced ${fileName} with ${f.name}`);
                showTempNotice(`Replaced ${fileName} with ${f.name}`);
              }
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {isPartial && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
            <span>
              Previewing the first {formatBytes(bytes.byteLength)} of {formatBytes(totalSize)} for fast low-memory inspection.
            </span>
            {onRequestFullBytes && totalSize <= 32 * 1024 * 1024 && (
              <button
                type="button"
                onClick={onRequestFullBytes}
                className="font-medium text-blue-600 hover:underline dark:text-blue-400 whitespace-nowrap"
              >
                {isCompiledXmlOrArsc ? 'Load Full File to Edit Strings' : 'Load Full File to Edit Hex'}
              </button>
            )}
          </div>
        )}

        {view === 'strings' && stringPool ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative w-full max-w-sm">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-neutral-400" />
                <input
                  type="text"
                  value={stringSearch}
                  onChange={(e) => setStringSearch(e.target.value)}
                  placeholder="Search app name, label, URL, package…"
                  className="w-full rounded-md border border-neutral-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-neutral-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div className="flex items-center gap-2">
                {editedStrings.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setEditedStrings(new Map())}
                    className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2.5 py-1.5 text-xs text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset ({editedStrings.size})
                  </button>
                )}
                <button
                  type="button"
                  disabled={editedStrings.size === 0}
                  onClick={handleSaveStrings}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" />
                  Apply Strings to APK
                </button>
              </div>
            </div>

            <p className="text-[11px] text-neutral-500">
              Encoding: {stringPool.isUtf8 ? 'UTF-8' : 'UTF-16LE'} · Rebuilds ResStringPool offsets and 4-byte alignment automatically inside the APK.
            </p>

            <div className="overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800">
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {filteredStringIndices.map((idx) => {
                  const orig = stringPool.strings[idx];
                  const val = editedStrings.has(idx) ? editedStrings.get(idx)! : orig;
                  const changed = editedStrings.has(idx) && val !== orig;
                  return (
                    <div
                      key={idx}
                      className={`flex items-center gap-3 px-3 py-1.5 ${
                        changed ? 'bg-blue-50/70 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      <span className="w-12 shrink-0 font-mono text-[11px] text-neutral-400 tabular-nums">
                        #{idx}
                      </span>
                      <input
                        type="text"
                        value={val}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setEditedStrings((prev) => {
                            const next = new Map(prev);
                            if (nextVal === orig) next.delete(idx);
                            else next.set(idx, nextVal);
                            return next;
                          });
                        }}
                        className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-2 py-1 font-mono text-xs text-neutral-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:text-neutral-100 dark:focus:bg-neutral-900"
                      />
                      {changed && (
                        <button
                          type="button"
                          title="Revert string"
                          onClick={() =>
                            setEditedStrings((prev) => {
                              const next = new Map(prev);
                              next.delete(idx);
                              return next;
                            })
                          }
                          className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : view === 'structure' && parsed ? (
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">{parsed.format}</h3>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{parsed.summary}</p>

              <div className="mt-4 overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800">
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {parsed.fields.map((f) => (
                      <tr key={f.label} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                        <td className="w-48 px-4 py-2.5 font-medium text-neutral-600 dark:text-neutral-400">
                          {f.label}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-neutral-950 dark:text-neutral-100 tabular-nums">
                          {f.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {parsed.jsonPreview && (
              <div>
                <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  GLB Scene JSON Chunk
                </h4>
                <pre className="mt-2 max-h-96 overflow-auto rounded-lg border border-neutral-200 bg-neutral-50 p-3 font-mono text-xs leading-relaxed text-neutral-800 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200">
                  {parsed.jsonPreview}
                </pre>
              </div>
            )}

            {/* Embedded Photo Scan (PNG / JPEG / WebP found inside binary or Unity bundle) */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  Embedded Photos Found ({embeddedImageUrls.length})
                </h4>
                {isPartial && onRequestFullBytes && totalSize <= 32 * 1024 * 1024 && (
                  <button
                    type="button"
                    onClick={onRequestFullBytes}
                    className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    Load Full Bundle to Scan All Photos
                  </button>
                )}
              </div>

              {embeddedImageUrls.length > 0 ? (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {embeddedImageUrls.map((img, idx) => (
                    <div
                      key={`${img.offset}-${idx}`}
                      className="flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900"
                    >
                      <div className="checkerboard-bg flex h-28 items-center justify-center p-2">
                        <img
                          src={img.url}
                          alt={`Embedded asset ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-neutral-200 px-2.5 py-1.5 text-[11px] dark:border-neutral-800">
                        <span className="truncate font-mono text-neutral-500 tabular-nums">
                          .{img.ext} · {formatBytes(img.bytes.byteLength)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            triggerBlobDownload(
                              new Blob([img.bytes as unknown as BlobPart], { type: img.mime }),
                              `${fileName.replace(/\.[^.]+$/, '')}_img_${idx + 1}.${img.ext}`,
                            )
                          }
                          className="font-medium text-blue-600 hover:underline dark:text-blue-400 whitespace-nowrap"
                        >
                          Extract
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                  {parsed.format === 'Unity AssetBundle'
                    ? 'No uncompressed PNG/JPEG/WebP blocks at bundle header (assets inside compressed LZ4/LZMA blocks). Use the Texture Photos tab in Files for decoded APK images or Replace from Storage to swap this bundle.'
                    : 'No raw embedded PNG/JPEG/WebP images found inside the loaded bytes.'}
                </p>
              )}
            </div>

            {embeddedScan.assetPaths.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  Asset References Detected ({embeddedScan.assetPaths.length})
                </h4>
                <div className="mt-2 max-h-52 overflow-y-auto rounded-lg border border-neutral-200 bg-neutral-50 p-3 font-mono text-[11px] leading-5 text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
                  {embeddedScan.assetPaths.map((p) => (
                    <div key={p} className="truncate">
                      {p}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {/* Search & Jump Controls */}
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50/70 p-2.5 dark:border-neutral-800 dark:bg-neutral-900/50">
              <div className="flex min-w-[170px] flex-1 items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-neutral-400" />
                  <input
                    type="text"
                    value={hexSearch}
                    onChange={(e) => setHexSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleHexSearch();
                    }}
                    placeholder="Find ASCII or hex (e.g. 50 4B)"
                    className="w-full rounded-md border border-neutral-200 bg-white py-1.5 pl-8 pr-2 text-xs text-neutral-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleHexSearch}
                  className="rounded-md bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 whitespace-nowrap"
                >
                  Find
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={offsetJump}
                  onChange={(e) => setOffsetJump(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleJumpOffset();
                  }}
                  placeholder="Offset 0x100"
                  className="w-28 rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 font-mono text-xs text-neutral-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                />
                <button
                  type="button"
                  onClick={handleJumpOffset}
                  className="rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800 whitespace-nowrap"
                >
                  Go
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
              <span className="tabular-nums">
                Offset 0x{pageStart.toString(16).padStart(6, '0').toUpperCase()} — page {safePage + 1} of {totalPages}
              </span>

              <div className="flex flex-wrap items-center gap-2">
                {selectedHexOffset !== null && (
                  <div className="flex flex-wrap items-center gap-2 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 dark:border-neutral-700 dark:bg-neutral-900">
                    <span className="font-mono text-[11px] text-neutral-600 dark:text-neutral-300 tabular-nums">
                      0x{selectedHexOffset.toString(16).padStart(6, '0').toUpperCase()}
                      <span className="mx-1.5 text-neutral-300 dark:text-neutral-700">·</span>
                      Dec {currentByteAt(selectedHexOffset)}
                      <span className="mx-1.5 text-neutral-300 dark:text-neutral-700">·</span>
                      &apos;{currentByteAt(selectedHexOffset) >= 32 && currentByteAt(selectedHexOffset) <= 126
                        ? String.fromCharCode(currentByteAt(selectedHexOffset))
                        : '.'}&apos;
                    </span>
                    {!isPartial && (
                      <>
                        <input
                          type="text"
                          maxLength={2}
                          value={hexInputVal}
                          onChange={(e) => setHexInputVal(e.target.value.toUpperCase())}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitHexByte();
                          }}
                          className="h-7 w-10 rounded border border-neutral-300 bg-white px-1 text-center font-mono text-xs text-neutral-950 focus:border-blue-600 focus:outline-none dark:border-neutral-600 dark:bg-neutral-950 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={commitHexByte}
                          className="rounded bg-neutral-950 px-2.5 py-1 text-[11px] font-medium text-white dark:bg-white dark:text-neutral-950"
                        >
                          Set
                        </button>
                      </>
                    )}
                  </div>
                )}

                {!isPartial && editedBytes.size > 0 && (
                  <button
                    type="button"
                    onClick={handleApplyHexEdits}
                    className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Apply {editedBytes.size} Byte(s)
                  </button>
                )}

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage === 0}
                    onClick={() => setHexPage((p) => Math.max(0, p - 1))}
                    className="rounded border border-neutral-200 px-3 py-1.5 text-neutral-700 disabled:opacity-40 dark:border-neutral-700 dark:text-neutral-300"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages - 1}
                    onClick={() => setHexPage((p) => Math.min(totalPages - 1, p + 1))}
                    className="rounded border border-neutral-200 px-3 py-1.5 text-neutral-700 disabled:opacity-40 dark:border-neutral-700 dark:text-neutral-300"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-neutral-50 p-3 font-mono text-[12px] dark:border-neutral-800 dark:bg-neutral-900">
              {Array.from({ length: Math.ceil((pageEnd - pageStart) / 16) }).map((_, rowIdx) => {
                const rowStart = pageStart + rowIdx * 16;
                const rowLen = Math.min(16, pageEnd - rowStart);
                return (
                  <div key={rowStart} className="mb-1 flex items-center gap-3 whitespace-nowrap">
                    <span className="w-20 shrink-0 text-neutral-400 tabular-nums">
                      {rowStart.toString(16).padStart(8, '0').toUpperCase()}
                    </span>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 16 }).map((__, colIdx) => {
                        if (colIdx >= rowLen) {
                          return (
                            <span key={colIdx} className={`inline-flex h-7 min-w-[26px] items-center justify-center ${colIdx === 7 ? 'mr-2' : ''}`}>
                              &nbsp;
                            </span>
                          );
                        }
                        const absOffset = rowStart + colIdx;
                        const val = currentByteAt(absOffset);
                        const isMod = editedBytes.has(absOffset);
                        const isSel = selectedHexOffset === absOffset;
                        return (
                          <button
                            key={colIdx}
                            type="button"
                            onClick={() => {
                              setSelectedHexOffset(absOffset);
                              setHexInputVal(val.toString(16).padStart(2, '0').toUpperCase());
                            }}
                            className={`inline-flex h-7 min-w-[26px] items-center justify-center rounded px-1 text-center text-[11px] transition-colors ${colIdx === 7 ? 'mr-2' : ''} ${
                              isSel
                                ? 'bg-blue-600 text-white'
                                : isMod
                                  ? 'bg-blue-100 font-semibold text-blue-700 dark:bg-blue-900/50 dark:text-blue-200'
                                  : 'text-neutral-800 hover:bg-neutral-200 dark:text-neutral-200 dark:hover:bg-neutral-800'
                            }`}
                          >
                            {val.toString(16).padStart(2, '0').toUpperCase()}
                          </button>
                        );
                      })}
                    </div>
                    <span className="ml-2 text-neutral-500">
                      {Array.from({ length: rowLen })
                        .map((__, c) => {
                          const b = currentByteAt(rowStart + c);
                          return b >= 32 && b <= 126 ? String.fromCharCode(b) : '.';
                        })
                        .join('')}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
