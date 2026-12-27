import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Code2,
  Copy,
  Download,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  Image as ImageIcon,
  Layers,
  Music,
  PencilLine,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  FileCategory,
  FilePatch,
  LoadedArchive,
  ZipEntryMeta,
} from '../types/workspace';
import {
  classifyFilePath,
  extractEntryBytes,
  extractFilteredZip,
  formatBytes,
  getDirectory,
  getExtension,
  getFileName,
  readEntryPreviewBytes,
  triggerBlobDownload,
} from '../lib/zipEngine';
import { TextureEditor } from './TextureEditor';
import { AudioEditor } from './AudioEditor';
import { BinaryInspector } from './BinaryInspector';

interface FilesWorkspaceProps {
  archive: LoadedArchive;
  patches: Map<string, FilePatch>;
  selectedPath: string | null;
  onSelectPath: (path: string | null) => void;
  onApplyPatch: (patch: FilePatch) => void;
  onRevertPatch: (path: string) => void;
  onOpenIn3D: () => void;
}

const CATEGORY_FILTERS: Array<{ id: 'all' | FileCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'unity', label: 'Unity' },
  { id: 'texture', label: 'Textures' },
  { id: 'text', label: 'Configs' },
  { id: 'audio', label: 'Audio' },
  { id: 'model', label: 'Models' },
  { id: 'code', label: 'Code' },
];

const textDecoder = new TextDecoder('utf-8', { fatal: false });
const textEncoder = new TextEncoder();

function categoryIcon(cat: FileCategory) {
  switch (cat) {
    case 'texture':
      return <ImageIcon className="h-3.5 w-3.5 shrink-0 text-neutral-500" />;
    case 'audio':
      return <Music className="h-3.5 w-3.5 shrink-0 text-neutral-500" />;
    case 'unity':
      return <Layers className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />;
    case 'model':
      return <Box className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />;
    case 'text':
      return <FileText className="h-3.5 w-3.5 shrink-0 text-neutral-500" />;
    case 'code':
    case 'xml-bin':
      return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-neutral-500" />;
    default:
      return <Code2 className="h-3.5 w-3.5 shrink-0 text-neutral-500" />;
  }
}

export const FilesWorkspace: React.FC<FilesWorkspaceProps> = ({
  archive,
  patches,
  selectedPath,
  onSelectPath,
  onApplyPatch,
  onRevertPatch,
  onOpenIn3D,
}) => {
  const uploadAssetRef = useRef<HTMLInputElement>(null);
  const replaceActiveRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<'all' | FileCategory>('all');
  const [forceHex, setForceHex] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newFilePath, setNewFilePath] = useState('assets/config/custom_mod.json');
  const [newFileTemplate, setNewFileTemplate] = useState<'json' | 'glsl' | 'xml' | 'anim'>('json');
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renamePath, setRenamePath] = useState('');

  const [loadedBytes, setLoadedBytes] = useState<Uint8Array | null>(null);
  const [isPartial, setIsPartial] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [textDraft, setTextDraft] = useState('');
  const [textDirty, setTextDirty] = useState(false);
  const [textNotice, setTextNotice] = useState<string | null>(null);
  const [extractingZip, setExtractingZip] = useState(false);
  const [extractNotice, setExtractNotice] = useState<string | null>(null);

  const allEntries = useMemo(() => {
    const list: Array<ZipEntryMeta & { patchKind?: FilePatch['kind'] }> = [];
    const seen = new Set<string>();

    for (const e of archive.entries) {
      seen.add(e.path);
      const p = patches.get(e.path);
      list.push({
        ...e,
        uncompressedSize: p && p.kind !== 'deleted' ? p.newSize : e.uncompressedSize,
        patchKind: p?.kind,
      });
    }

    patches.forEach((p) => {
      if (!seen.has(p.path)) {
        list.push({
          path: p.path,
          fileName: getFileName(p.path),
          directory: getDirectory(p.path),
          extension: getExtension(p.path),
          category: p.category,
          compressionMethod: 0,
          crc32: 0,
          compressedSize: p.newSize,
          uncompressedSize: p.newSize,
          localHeaderOffset: 0,
          externalAttrs: 0,
          generalPurposeFlag: 0,
          modTime: 0,
          modDate: 0,
          extraField: new Uint8Array(0),
          isDirectory: false,
          isEncrypted: false,
          isZip64: false,
          patchKind: p.kind,
        });
      }
    });

    list.sort((a, b) => a.path.localeCompare(b.path));
    return list;
  }, [archive.entries, patches]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEntries.filter((e) => {
      if (filterCat !== 'all' && e.category !== filterCat) return false;
      if (q && !e.path.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allEntries, filterCat, search]);

  const activeEntry = useMemo(
    () => (selectedPath ? allEntries.find((e) => e.path === selectedPath) || null : null),
    [allEntries, selectedPath],
  );

  const activePatch = activeEntry ? patches.get(activeEntry.path) : undefined;

  useEffect(() => {
    if (!selectedPath && allEntries.length > 0) {
      const preferred =
        allEntries.find((e) => e.path.includes('vehicles.json')) ||
        allEntries.find((e) => e.path.toLowerCase() === 'androidmanifest.xml') ||
        allEntries.find((e) => e.category === 'unity') ||
        allEntries[0];
      if (preferred) onSelectPath(preferred.path);
    }
  }, [allEntries, selectedPath, onSelectPath]);

  useEffect(() => {
    setForceHex(false);
  }, [activeEntry?.path]);

  useEffect(() => {
    let cancelled = false;
    if (!activeEntry) {
      setLoadedBytes(null);
      setLoadError(null);
      setIsPartial(false);
      return;
    }

    if (activePatch?.kind === 'deleted') {
      setLoadedBytes(null);
      setLoadError(null);
      setIsPartial(false);
      return;
    }

    if (activePatch?.data) {
      setLoadedBytes(activePatch.data);
      setIsPartial(false);
      setLoadError(null);
      const isPlain =
        activeEntry.category === 'text' ||
        (activeEntry.category === 'xml-bin' &&
          activePatch.data.length > 0 &&
          (activePatch.data[0] === 0x3c || activePatch.data[0] === 0xef));
      if (isPlain) {
        setTextDraft(textDecoder.decode(activePatch.data));
        setTextDirty(false);
      }
      return;
    }

    const orig = archive.entryMap.get(activeEntry.path);
    if (!orig) return;

    setLoadingFile(true);
    setLoadError(null);
    setTextNotice(null);

    // Load full bytes for compiled AndroidManifest / resources.arsc / res XML <= 12MB so string pool editing works immediately
    const isEditableAndroidBinary =
      activeEntry.category === 'xml-bin' && orig.uncompressedSize <= 12 * 1024 * 1024;

    const isLargePreviewOnly =
      !isEditableAndroidBinary &&
      (activeEntry.category === 'unity' ||
        activeEntry.category === 'binary' ||
        activeEntry.category === 'code' ||
        activeEntry.category === 'model' ||
        activeEntry.category === 'xml-bin' ||
        orig.uncompressedSize > 16 * 1024 * 1024);

    const loader = isLargePreviewOnly
      ? readEntryPreviewBytes(archive.file, orig, 65536)
      : extractEntryBytes(archive.file, orig).then((bytes) => ({ bytes, isPartial: false }));

    loader
      .then(({ bytes, isPartial: partial }) => {
        if (cancelled) return;
        setLoadedBytes(bytes);
        setIsPartial(partial);

        const looksLikePlainText =
          activeEntry.category === 'text' ||
          (activeEntry.category === 'xml-bin' &&
            bytes.length > 0 &&
            (bytes[0] === 0x3c || bytes[0] === 0xef));

        if (looksLikePlainText) {
          setTextDraft(textDecoder.decode(bytes));
          setTextDirty(false);
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Unable to read APK entry.');
      })
      .finally(() => {
        if (!cancelled) setLoadingFile(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeEntry?.path, activePatch?.updatedAt, activePatch?.kind, archive]);

  const handleLoadFullBytes = async () => {
    if (!activeEntry) return;
    const orig = archive.entryMap.get(activeEntry.path);
    if (!orig) return;
    setLoadingFile(true);
    setLoadError(null);
    try {
      const full = await extractEntryBytes(archive.file, orig, 32 * 1024 * 1024);
      setLoadedBytes(full);
      setIsPartial(false);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load full file.');
    } finally {
      setLoadingFile(false);
    }
  };

  const showExtractNotice = (msg: string) => {
    setExtractNotice(msg);
    setTimeout(() => setExtractNotice(null), 3200);
  };

  const handleJumpToEntry = (targetLower: string, label: string) => {
    const found = allEntries.find((e) => e.path.toLowerCase() === targetLower);
    if (!found) {
      showExtractNotice(`${label} not found in this APK`);
      return;
    }
    setFilterCat('all');
    setSearch('');
    setForceHex(false);
    onSelectPath(found.path);
  };

  const handleExtractBundleZip = async (prefix: string, suffix: string) => {
    if (extractingZip) return;
    setExtractingZip(true);
    setExtractNotice(prefix ? `Packing ${prefix} folder…` : 'Packing full APK contents…');
    try {
      const { blob, entryCount } = await extractFilteredZip({
        sourceFile: archive.file,
        sourceEntries: archive.entries,
        patches,
        prefix,
      });
      if (entryCount === 0) {
        showExtractNotice(prefix ? `No files found under ${prefix}` : 'No entries to extract');
        return;
      }
      const stem = archive.fileName.replace(/\.apk$/i, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
      const outName = `${stem}-${suffix}.zip`;
      triggerBlobDownload(blob, outName);
      showExtractNotice(`Extracted ${entryCount.toLocaleString()} files → ${outName}`);
    } catch (err) {
      showExtractNotice(err instanceof Error ? err.message : 'ZIP extraction failed');
    } finally {
      setExtractingZip(false);
    }
  };

  const handleReplaceActiveFile = async (file: File) => {
    if (!activeEntry) return;
    const buf = new Uint8Array(await file.arrayBuffer());
    onApplyPatch({
      path: activeEntry.path,
      kind: archive.entryMap.has(activeEntry.path) ? 'replaced' : 'added',
      data: buf,
      mimeType: file.type || 'application/octet-stream',
      note: `Replaced ${activeEntry.fileName} with ${file.name}`,
      updatedAt: Date.now(),
      originalSize: archive.entryMap.get(activeEntry.path)?.uncompressedSize,
      newSize: buf.byteLength,
      category: activeEntry.category,
    });
    showExtractNotice(`Replaced ${activeEntry.fileName} (${formatBytes(buf.byteLength)})`);
  };

  const handleExportActiveEntry = async () => {
    if (!activeEntry) return;
    if (activePatch?.data) {
      triggerBlobDownload(new Blob([activePatch.data as unknown as BlobPart]), activeEntry.fileName);
      showExtractNotice(`Extracted ${activeEntry.fileName}`);
      return;
    }
    const orig = archive.entryMap.get(activeEntry.path);
    if (!orig) return;
    try {
      const full = await extractEntryBytes(archive.file, orig);
      triggerBlobDownload(new Blob([full as unknown as BlobPart]), activeEntry.fileName);
      showExtractNotice(`Extracted ${activeEntry.fileName} (${formatBytes(full.byteLength)})`);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to export file.');
    }
  };

  const handleSaveText = () => {
    if (!activeEntry) return;
    const encoded = textEncoder.encode(textDraft);
    const existing = archive.entryMap.get(activeEntry.path);
    onApplyPatch({
      path: activeEntry.path,
      kind: existing ? 'modified' : 'added',
      data: encoded,
      mimeType: activeEntry.extension === 'json' ? 'application/json' : 'text/plain',
      note: `Updated ${activeEntry.fileName}`,
      updatedAt: Date.now(),
      originalSize: existing?.uncompressedSize,
      newSize: encoded.byteLength,
      category: activeEntry.category,
    });
    setTextDirty(false);
    setTextNotice('Saved');
    setTimeout(() => setTextNotice(null), 1800);
  };

  const handleFormatJson = () => {
    try {
      const formatted = JSON.stringify(JSON.parse(textDraft), null, 2);
      setTextDraft(formatted);
      setTextDirty(true);
      setTextNotice('Formatted');
      setTimeout(() => setTextNotice(null), 1500);
    } catch {
      setTextNotice('Invalid JSON');
      setTimeout(() => setTextNotice(null), 2000);
    }
  };

  const handleUploadNewAssets = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const targetDir = activeEntry?.directory ? `${activeEntry.directory}/` : 'assets/';
    let lastAdded: string | null = null;
    for (const file of Array.from(files)) {
      const buf = new Uint8Array(await file.arrayBuffer());
      const cleanPath = `${targetDir}${file.name}`.replace(/\/+/g, '/');
      onApplyPatch({
        path: cleanPath,
        kind: archive.entryMap.has(cleanPath) ? 'replaced' : 'added',
        data: buf,
        mimeType: file.type || 'application/octet-stream',
        note: `Imported ${file.name}`,
        updatedAt: Date.now(),
        originalSize: archive.entryMap.get(cleanPath)?.uncompressedSize,
        newSize: buf.byteLength,
        category: classifyFilePath(cleanPath),
      });
      lastAdded = cleanPath;
    }
    if (lastAdded) onSelectPath(lastAdded);
  };

  const handleDuplicateEntry = async () => {
    if (!activeEntry) return;
    const orig = archive.entryMap.get(activeEntry.path);
    const data =
      activePatch?.data || (orig ? await extractEntryBytes(archive.file, orig) : loadedBytes);
    if (!data) return;

    const ext = activeEntry.extension ? `.${activeEntry.extension}` : '';
    const stem = activeEntry.extension
      ? activeEntry.fileName.slice(0, -(activeEntry.extension.length + 1))
      : activeEntry.fileName;
    const copyPath = `${activeEntry.directory ? `${activeEntry.directory}/` : ''}${stem}_copy${ext}`;
    onApplyPatch({
      path: copyPath,
      kind: 'added',
      data: new Uint8Array(data),
      note: `Duplicated from ${activeEntry.fileName}`,
      updatedAt: Date.now(),
      newSize: data.byteLength,
      category: classifyFilePath(copyPath),
    });
    onSelectPath(copyPath);
  };

  const handleRenameSubmit = async () => {
    if (!activeEntry) return;
    const dest = renamePath.trim().replace(/^\/+/, '');
    if (!dest || dest === activeEntry.path) {
      setShowRenameModal(false);
      return;
    }
    const orig = archive.entryMap.get(activeEntry.path);
    const data =
      activePatch?.data || (orig ? await extractEntryBytes(archive.file, orig) : loadedBytes);
    if (!data) return;

    onApplyPatch({
      path: dest,
      kind: archive.entryMap.has(dest) ? 'replaced' : 'added',
      data: new Uint8Array(data),
      note: `Moved from ${activeEntry.path}`,
      updatedAt: Date.now(),
      newSize: data.byteLength,
      category: classifyFilePath(dest),
    });
    onApplyPatch({
      path: activeEntry.path,
      kind: 'deleted',
      note: `Moved to ${dest}`,
      updatedAt: Date.now(),
      originalSize: activeEntry.uncompressedSize,
      newSize: 0,
      category: activeEntry.category,
    });
    setShowRenameModal(false);
    onSelectPath(dest);
  };

  const handleCreateNewFile = () => {
    const clean = newFilePath.trim().replace(/^\/+/, '');
    if (!clean) return;
    let content = '';
    if (newFileTemplate === 'json') {
      content = JSON.stringify({ id: 'custom_asset', enabled: true, properties: {} }, null, 2);
    } else if (newFileTemplate === 'glsl') {
      content = `uniform vec3 uColor;\nvoid main() {\n  gl_FragColor = vec4(uColor, 1.0);\n}\n`;
    } else if (newFileTemplate === 'xml') {
      content = `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <string name="custom_key">value</string>\n</resources>\n`;
    } else {
      content = JSON.stringify(
        {
          clipName: 'custom_clip',
          durationSeconds: 1.5,
          loop: true,
          tracks: [{ bone: 'Root', property: 'rotation.y', keyframes: [{ t: 0, v: 0 }, { t: 1.5, v: 6.28 }] }],
        },
        null,
        2,
      );
    }
    const bytes = textEncoder.encode(content);
    onApplyPatch({
      path: clean,
      kind: 'added',
      data: bytes,
      mimeType: newFileTemplate === 'json' || newFileTemplate === 'anim' ? 'application/json' : 'text/plain',
      note: `Created ${getFileName(clean)}`,
      updatedAt: Date.now(),
      newSize: bytes.byteLength,
      category: classifyFilePath(clean),
    });
    setShowNewModal(false);
    onSelectPath(clean);
  };

  const isPlainTextView = useMemo(() => {
    if (forceHex || !activeEntry || !loadedBytes) return false;
    if (activeEntry.category === 'text') return true;
    if (
      activeEntry.category === 'xml-bin' &&
      loadedBytes.length > 0 &&
      (loadedBytes[0] === 0x3c || loadedBytes[0] === 0xef)
    ) {
      return true;
    }
    return false;
  }, [activeEntry, loadedBytes, forceHex]);

  const lineCount = textDraft ? textDraft.split('\n').length : 1;

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      {/* File Explorer Sidebar */}
      <aside className="flex h-64 w-full shrink-0 flex-col border-b border-neutral-200 bg-neutral-50/70 dark:border-neutral-800 dark:bg-neutral-900/40 md:h-auto md:w-80 md:border-b-0 md:border-r">
        <div className="space-y-2.5 border-b border-neutral-200 p-3 dark:border-neutral-800">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
              {allEntries.length.toLocaleString()} entries
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="Create new config or shader"
                onClick={() => setShowNewModal(true)}
                className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                New
              </button>
              <button
                type="button"
                title="Add files into APK"
                onClick={() => uploadAssetRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <Upload className="h-3.5 w-3.5" />
                Add
              </button>
              <input
                ref={uploadAssetRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleUploadNewAssets(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search paths, bundles, textures…"
              className="w-full rounded-md border border-neutral-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => handleJumpToEntry('androidmanifest.xml', 'AndroidManifest.xml')}
              className="rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-[11px] font-medium text-neutral-800 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 whitespace-nowrap"
            >
              Manifest
            </button>
            <button
              type="button"
              onClick={() => handleJumpToEntry('resources.arsc', 'resources.arsc')}
              className="rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-[11px] font-medium text-neutral-800 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 whitespace-nowrap"
            >
              Resources
            </button>
            <button
              type="button"
              disabled={extractingZip}
              onClick={() => handleExtractBundleZip('', 'extracted')}
              className="inline-flex items-center justify-center gap-1 rounded-md bg-blue-600 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3 w-3" />
              Extract All
            </button>
            <button
              type="button"
              disabled={extractingZip}
              onClick={() => handleExtractBundleZip('assets/', 'assets')}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-[11px] font-medium text-neutral-800 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 whitespace-nowrap"
            >
              <Download className="h-3 w-3" />
              assets/
            </button>
          </div>

          <div className="flex flex-nowrap gap-1 overflow-x-auto pb-0.5">
            {CATEGORY_FILTERS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setFilterCat(cat.id)}
                className={`shrink-0 rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  filterCat === cat.id
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-400 dark:hover:bg-neutral-800'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto py-1">
          {filteredEntries.length === 0 ? (
            <div className="p-6 text-center text-xs text-neutral-500">
              No files match your filter.
            </div>
          ) : (
            filteredEntries.slice(0, 600).map((entry) => {
              const isSelected = entry.path === selectedPath;
              const isDeleted = entry.patchKind === 'deleted';
              return (
                <button
                  key={entry.path}
                  type="button"
                  onClick={() => onSelectPath(entry.path)}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors ${
                    isSelected
                      ? 'bg-blue-600/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200'
                      : 'text-neutral-700 hover:bg-neutral-200/60 dark:text-neutral-300 dark:hover:bg-neutral-800/70'
                  } ${isDeleted ? 'line-through opacity-50' : ''}`}
                >
                  {categoryIcon(entry.category)}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{entry.fileName}</div>
                    {entry.directory && (
                      <div className="truncate text-[10px] text-neutral-400 dark:text-neutral-500">
                        {entry.directory}
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    {entry.patchKind ? (
                      <span
                        className={`text-[10px] font-medium ${
                          entry.patchKind === 'added'
                            ? 'text-green-700 dark:text-green-400'
                            : entry.patchKind === 'deleted'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {entry.patchKind === 'added'
                          ? 'New'
                          : entry.patchKind === 'deleted'
                            ? 'Del'
                            : 'Mod'}
                      </span>
                    ) : (
                      <span className="font-mono text-[10px] text-neutral-400 tabular-nums">
                        {formatBytes(entry.uncompressedSize)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
          {filteredEntries.length > 600 && (
            <p className="px-3 py-2 text-[11px] text-neutral-500">
              Showing first 600 of {filteredEntries.length.toLocaleString()} matches. Narrow your search to inspect more.
            </p>
          )}
        </div>

        <div className="border-t border-neutral-200 px-3 py-2 text-[11px] text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-medium text-neutral-800 dark:text-neutral-200">
              {archive.engineInfo.engine}
            </span>
            <span className="font-mono tabular-nums">{formatBytes(archive.fileSize)}</span>
          </div>
          {archive.engineInfo.abis.length > 0 && (
            <div className="mt-0.5 truncate text-[10px]">
              ABIs: {archive.engineInfo.abis.join(', ')}
            </div>
          )}
        </div>
      </aside>

      {/* Main Editor Pane */}
      <main className="flex min-h-0 flex-1 flex-col bg-white dark:bg-neutral-950">
        {!activeEntry ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-sm text-neutral-500">
            <Folder className="h-8 w-8 text-neutral-300 dark:text-neutral-700" />
            <p className="mt-3">Select any file from the APK tree to inspect or edit.</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 bg-neutral-50/50 px-4 py-2 text-xs dark:border-neutral-800 dark:bg-neutral-900/30">
              <div className="min-w-0 truncate font-mono text-neutral-600 dark:text-neutral-400">
                {activeEntry.path}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {(activeEntry.category === 'model' ||
                  activeEntry.path.includes('vehicles') ||
                  activeEntry.path.includes('characters') ||
                  activeEntry.path.includes('interiors')) && (
                  <button
                    type="button"
                    onClick={onOpenIn3D}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40 whitespace-nowrap"
                  >
                    <Box className="h-3.5 w-3.5" />
                    3D
                  </button>
                )}

                {activePatch?.kind !== 'deleted' && (
                  <>
                    <button
                      type="button"
                      title="Toggle raw Hex editor"
                      onClick={() => setForceHex((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium whitespace-nowrap ${
                        forceHex
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                          : 'text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800'
                      }`}
                    >
                      Hex
                    </button>
                    <button
                      type="button"
                      title="Rename or move inside APK"
                      onClick={() => {
                        setRenamePath(activeEntry.path);
                        setShowRenameModal(true);
                      }}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800 whitespace-nowrap"
                    >
                      <PencilLine className="h-3.5 w-3.5" />
                      Rename
                    </button>
                    <button
                      type="button"
                      title="Duplicate entry"
                      onClick={handleDuplicateEntry}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800 whitespace-nowrap"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Duplicate
                    </button>
                    <button
                      type="button"
                      title="Replace this file in place inside the APK"
                      onClick={() => replaceActiveRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded bg-blue-600/10 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-600/20 dark:bg-blue-500/20 dark:text-blue-200 whitespace-nowrap"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Replace
                    </button>
                    <input
                      ref={replaceActiveRef}
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleReplaceActiveFile(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      title="Extract file from APK"
                      onClick={handleExportActiveEntry}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Extract
                    </button>
                  </>
                )}

                {activePatch && (
                  <button
                    type="button"
                    onClick={() => onRevertPatch(activeEntry.path)}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Revert
                  </button>
                )}

                {activePatch?.kind !== 'deleted' && (
                  <button
                    type="button"
                    onClick={() =>
                      onApplyPatch({
                        path: activeEntry.path,
                        kind: 'deleted',
                        note: `Marked ${activeEntry.fileName} for removal`,
                        updatedAt: Date.now(),
                        originalSize: activeEntry.uncompressedSize,
                        newSize: 0,
                        category: activeEntry.category,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                )}
              </div>
            </div>

            {extractNotice && (
              <div className="border-b border-blue-200 bg-blue-50 px-4 py-1.5 text-xs font-medium text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300">
                {extractNotice}
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-hidden">
              {activePatch?.kind === 'deleted' ? (
                <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                  <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    This entry is marked for deletion from the rebuilt APK.
                  </p>
                  <button
                    type="button"
                    onClick={() => onRevertPatch(activeEntry.path)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-neutral-300 px-3.5 py-2 text-xs font-medium text-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-900"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore Entry
                  </button>
                </div>
              ) : loadingFile ? (
                <div className="space-y-3 p-6">
                  <div className="h-4 w-48 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />
                  <div className="h-3 w-full animate-pulse rounded bg-neutral-100 dark:bg-neutral-900" />
                  <div className="h-3 w-5/6 animate-pulse rounded bg-neutral-100 dark:bg-neutral-900" />
                  <div className="h-3 w-2/3 animate-pulse rounded bg-neutral-100 dark:bg-neutral-900" />
                </div>
              ) : loadError ? (
                <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                  <p className="max-w-md text-sm text-red-600 dark:text-red-400">{loadError}</p>
                </div>
              ) : loadedBytes && !forceHex && activeEntry.category === 'texture' ? (
                <TextureEditor
                  fileName={activeEntry.fileName}
                  filePath={activeEntry.path}
                  bytes={loadedBytes}
                  onSave={(newBytes, mimeType, note) =>
                    onApplyPatch({
                      path: activeEntry.path,
                      kind: archive.entryMap.has(activeEntry.path) ? 'modified' : 'added',
                      data: newBytes,
                      mimeType,
                      note,
                      updatedAt: Date.now(),
                      originalSize: archive.entryMap.get(activeEntry.path)?.uncompressedSize,
                      newSize: newBytes.byteLength,
                      category: 'texture',
                    })
                  }
                />
              ) : loadedBytes && !forceHex && activeEntry.category === 'audio' ? (
                <AudioEditor
                  fileName={activeEntry.fileName}
                  bytes={loadedBytes}
                  onReplace={(newBytes, mimeType, note) =>
                    onApplyPatch({
                      path: activeEntry.path,
                      kind: archive.entryMap.has(activeEntry.path) ? 'replaced' : 'added',
                      data: newBytes,
                      mimeType,
                      note,
                      updatedAt: Date.now(),
                      originalSize: archive.entryMap.get(activeEntry.path)?.uncompressedSize,
                      newSize: newBytes.byteLength,
                      category: 'audio',
                    })
                  }
                />
              ) : loadedBytes && isPlainTextView ? (
                <div className="flex h-full flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-4 py-2 dark:border-neutral-800">
                    <div className="flex items-center gap-2 text-xs text-neutral-500 tabular-nums">
                      <span>{lineCount} lines</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(textEncoder.encode(textDraft).byteLength)}</span>
                      {textNotice && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-blue-600 dark:text-blue-400">{textNotice}</span>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {activeEntry.extension === 'json' && (
                        <button
                          type="button"
                          onClick={handleFormatJson}
                          className="rounded-md border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
                        >
                          Format JSON
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!textDirty}
                        onClick={handleSaveText}
                        className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Apply to APK
                      </button>
                    </div>
                  </div>
                  <div className="flex min-h-0 flex-1 overflow-auto font-mono text-[13px] leading-6">
                    <div className="select-none border-r border-neutral-200 bg-neutral-50 px-3 py-3 text-right text-neutral-400 dark:border-neutral-800 dark:bg-neutral-900/50 tabular-nums">
                      {Array.from({ length: lineCount }).map((_, idx) => (
                        <div key={idx}>{idx + 1}</div>
                      ))}
                    </div>
                    <textarea
                      value={textDraft}
                      onChange={(e) => {
                        setTextDraft(e.target.value);
                        setTextDirty(true);
                      }}
                      spellCheck={false}
                      className="min-h-full flex-1 resize-none bg-transparent p-3 text-neutral-900 focus:outline-none dark:text-neutral-100"
                    />
                  </div>
                </div>
              ) : loadedBytes ? (
                <BinaryInspector
                  fileName={activeEntry.fileName}
                  filePath={activeEntry.path}
                  bytes={loadedBytes}
                  totalSize={activeEntry.uncompressedSize}
                  isPartial={isPartial}
                  onReplace={(newBytes, mimeType, note) =>
                    onApplyPatch({
                      path: activeEntry.path,
                      kind: archive.entryMap.has(activeEntry.path) ? 'replaced' : 'added',
                      data: newBytes,
                      mimeType,
                      note,
                      updatedAt: Date.now(),
                      originalSize: archive.entryMap.get(activeEntry.path)?.uncompressedSize,
                      newSize: newBytes.byteLength,
                      category: activeEntry.category,
                    })
                  }
                  onDownloadFull={handleExportActiveEntry}
                  onRequestFullBytes={handleLoadFullBytes}
                />
              ) : null}
            </div>
          </>
        )}
      </main>

      {/* Create New Asset Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-5 shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                Create New Asset File
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-medium text-neutral-700 dark:text-neutral-300">
                  Template Type
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'json', label: 'JSON', path: 'assets/config/custom_mod.json' },
                      { id: 'anim', label: 'Anim', path: 'assets/animations/custom.anim.json' },
                      { id: 'glsl', label: 'Shader', path: 'assets/shaders/custom.glsl' },
                      { id: 'xml', label: 'XML', path: 'res/values/custom.xml' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setNewFileTemplate(t.id);
                        setNewFilePath(t.path);
                      }}
                      className={`rounded-md border px-2 py-1.5 font-medium ${
                        newFileTemplate === t.id
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-neutral-700 dark:text-neutral-300">
                  Path inside APK
                </label>
                <input
                  type="text"
                  value={newFilePath}
                  onChange={(e) => setNewFilePath(e.target.value)}
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 font-mono text-xs text-neutral-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-md border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateNewFile}
                className="rounded-md bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                Create File
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename / Move Modal */}
      {showRenameModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-5 shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                Rename / Move Entry
              </h3>
              <button
                type="button"
                onClick={() => setShowRenameModal(false)}
                className="rounded p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 text-xs">
              <label className="mb-1 block font-medium text-neutral-700 dark:text-neutral-300">
                New path inside APK
              </label>
              <input
                type="text"
                value={renamePath}
                onChange={(e) => setRenamePath(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleRenameSubmit();
                }}
                className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 font-mono text-xs text-neutral-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRenameModal(false)}
                className="rounded-md border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRenameSubmit}
                className="rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                Move Entry
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
