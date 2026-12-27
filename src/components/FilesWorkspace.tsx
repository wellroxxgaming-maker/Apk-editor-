import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  ChevronRight,
  Code2,
  Copy,
  Download,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderTree,
  Image as ImageIcon,
  Layers,
  Music,
  PencilLine,
  RotateCcw,
  Save,
  Search,
  Share2,
  Sparkles,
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
  FolderExtractProgress,
  classifyFilePath,
  extractEntriesToDeviceFolders,
  extractEntryBytes,
  extractFilteredZip,
  formatBytes,
  getDirectory,
  getExtension,
  getFileName,
  readEntryPreviewBytes,
  saveBlobToChosenFolder,
  saveBlobToDownloadsDirect,
} from '../lib/zipEngine';
import { EmbeddedImageHit, scanEmbeddedMedia } from '../lib/formatInspectors';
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

type MainViewMode = 'files' | 'photos' | 'structure' | 'editor';

const CATEGORY_FILTERS: Array<{ id: 'all' | FileCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'unity', label: 'Unity' },
  { id: 'texture', label: 'Textures' },
  { id: 'text', label: 'Configs' },
  { id: 'audio', label: 'Audio' },
  { id: 'model', label: 'Models' },
  { id: 'code', label: 'Code' },
];

const WEB_IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'svg']);

const textDecoder = new TextDecoder('utf-8', { fatal: false });
const textEncoder = new TextEncoder();

function guessImageMime(ext: string): string {
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'svg':
      return 'image/svg+xml';
    case 'bmp':
      return 'image/bmp';
    default:
      return 'image/png';
  }
}

function categoryIcon(cat: FileCategory) {
  switch (cat) {
    case 'texture':
      return <ImageIcon className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />;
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
  const replaceManifestRef = useRef<HTMLInputElement>(null);
  const replaceTextureCardRef = useRef<HTMLInputElement>(null);
  const [replaceTextureTargetPath, setReplaceTextureTargetPath] = useState<string | null>(null);

  const [mainMode, setMainMode] = useState<MainViewMode>('files');
  const [browseMode, setBrowseMode] = useState<'folders' | 'flat'>('folders');
  const [currentDir, setCurrentDir] = useState('');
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
  const [extractProgress, setExtractProgress] = useState<FolderExtractProgress | null>(null);
  const cancelExtractRef = useRef(false);
  const [extractNotice, setExtractNotice] = useState<string | null>(null);
  const [lastExportedBlob, setLastExportedBlob] = useState<{ blob: Blob; fileName: string } | null>(null);

  // Texture Photo Gallery state
  const [galleryLimit, setGalleryLimit] = useState(36);
  const [gallerySearch, setGallerySearch] = useState('');
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  const thumbUrlsRef = useRef<Record<string, string>>({});
  const [scanningBundles, setScanningBundles] = useState(false);
  const [bundlePhotos, setBundlePhotos] = useState<
    Array<EmbeddedImageHit & { sourcePath: string; name: string; url: string }>
  >([]);
  const bundlePhotosRef = useRef<Array<{ url: string }>>([]);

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

  // Real drill-down folder view for currentDir (groups subfolders & direct files cleanly)
  const folderView = useMemo(() => {
    const prefix = currentDir ? `${currentDir}/` : '';
    const subFolders = new Map<string, { name: string; fullPath: string; count: number; bytes: number }>();
    const directFiles: typeof filteredEntries = [];

    for (const e of filteredEntries) {
      if (prefix && !e.path.startsWith(prefix)) continue;
      const rest = prefix ? e.path.slice(prefix.length) : e.path;
      const slash = rest.indexOf('/');
      if (slash >= 0) {
        const name = rest.slice(0, slash);
        const fullPath = prefix + name;
        const cur = subFolders.get(name) || { name, fullPath, count: 0, bytes: 0 };
        if (e.patchKind !== 'deleted') {
          cur.count++;
          cur.bytes += e.uncompressedSize;
        }
        subFolders.set(name, cur);
      } else {
        directFiles.push(e);
      }
    }

    return {
      folders: Array.from(subFolders.values()).sort((a, b) => a.name.localeCompare(b.name)),
      files: directFiles,
    };
  }, [filteredEntries, currentDir]);

  const breadcrumbs = useMemo(() => {
    if (!currentDir) return [] as Array<{ label: string; path: string }>;
    const parts = currentDir.split('/').filter(Boolean);
    return parts.map((part, idx) => ({
      label: part,
      path: parts.slice(0, idx + 1).join('/'),
    }));
  }, [currentDir]);

  const textureEntries = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    return allEntries.filter((e) => {
      if (e.patchKind === 'deleted') return false;
      if (e.category !== 'texture') return false;
      if (q && !e.path.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allEntries, gallerySearch]);

  const activeEntry = useMemo(
    () => (selectedPath ? allEntries.find((e) => e.path === selectedPath) || null : null),
    [allEntries, selectedPath],
  );

  const activePatch = activeEntry ? patches.get(activeEntry.path) : undefined;

  const manifestEntry = useMemo(
    () => allEntries.find((e) => e.path.toLowerCase() === 'androidmanifest.xml') || null,
    [allEntries],
  );

  // Structure & Game Map breakdown
  const apkStructure = useMemo(() => {
    const catTotals: Record<FileCategory, { count: number; bytes: number }> = {
      text: { count: 0, bytes: 0 },
      texture: { count: 0, bytes: 0 },
      audio: { count: 0, bytes: 0 },
      unity: { count: 0, bytes: 0 },
      model: { count: 0, bytes: 0 },
      'xml-bin': { count: 0, bytes: 0 },
      code: { count: 0, bytes: 0 },
      binary: { count: 0, bytes: 0 },
    };
    const folderMap = new Map<string, { count: number; bytes: number }>();

    for (const e of allEntries) {
      if (e.patchKind === 'deleted') continue;
      catTotals[e.category].count++;
      catTotals[e.category].bytes += e.uncompressedSize;
      const top = e.path.includes('/') ? e.path.split('/')[0] + '/' : '(root)';
      const cur = folderMap.get(top) || { count: 0, bytes: 0 };
      cur.count++;
      cur.bytes += e.uncompressedSize;
      folderMap.set(top, cur);
    }

    const topFolders = Array.from(folderMap.entries())
      .map(([folder, stats]) => ({ folder, ...stats }))
      .sort((a, b) => b.bytes - a.bytes);

    return { catTotals, topFolders };
  }, [allEntries]);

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

  // Reset folder path when switching to a newly imported APK
  useEffect(() => {
    setCurrentDir('');
  }, [archive]);

  // Cleanup generated thumbnail object URLs on unmount / archive change
  useEffect(() => {
    return () => {
      Object.values(thumbUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      thumbUrlsRef.current = {};
      bundlePhotosRef.current.forEach((b) => URL.revokeObjectURL(b.url));
      bundlePhotosRef.current = [];
    };
  }, [archive]);

  // Decode visible image thumbnails when Texture Photos mode is active
  useEffect(() => {
    if (mainMode !== 'photos') return;
    let cancelled = false;
    const targets = textureEntries
      .slice(0, galleryLimit)
      .filter((e) => WEB_IMAGE_EXTS.has(e.extension) && e.uncompressedSize <= 8 * 1024 * 1024);

    const loadBatch = async () => {
      for (const entry of targets) {
        if (cancelled) return;
        const patch = patches.get(entry.path);
        const cacheKey = `${entry.path}@${patch?.updatedAt || 0}`;
        if (thumbUrlsRef.current[cacheKey]) continue;

        try {
          const bytes =
            patch?.data ||
            (() => {
              const orig = archive.entryMap.get(entry.path);
              return orig ? extractEntryBytes(archive.file, orig, 8 * 1024 * 1024) : null;
            })();
          const resolved = bytes instanceof Promise ? await bytes : bytes;
          if (!resolved || cancelled) continue;
          const url = URL.createObjectURL(
            new Blob([resolved as unknown as BlobPart], {
              type: patch?.mimeType || guessImageMime(entry.extension),
            }),
          );
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          thumbUrlsRef.current[cacheKey] = url;
          setThumbUrls((prev) => ({ ...prev, [cacheKey]: url }));
        } catch {
          // ignore unreadable/corrupt image thumbnails
        }
      }
    };

    loadBatch();
    return () => {
      cancelled = true;
    };
  }, [mainMode, textureEntries, galleryLimit, archive, patches]);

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

  const showExtractNotice = (msg: string, exported?: { blob: Blob; fileName: string }) => {
    setExtractNotice(msg);
    if (exported) setLastExportedBlob(exported);
    setTimeout(() => setExtractNotice(null), 6000);
  };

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

  const handleSelectEntryAndOpen = (path: string) => {
    onSelectPath(path);
    setMainMode('editor');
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
    handleSelectEntryAndOpen(found.path);
  };

  const handleExtractFolders = async (prefix = '') => {
    if (extractingZip) return;
    cancelExtractRef.current = false;
    setExtractingZip(true);
    setLastExportedBlob(null);
    setExtractProgress({ current: 0, total: 0, currentPath: prefix || 'Scanning APK…', bytesWritten: 0, failed: 0 });
    try {
      const result = await extractEntriesToDeviceFolders({
        sourceFile: archive.file,
        sourceEntries: archive.entries,
        patches,
        archiveName: archive.fileName,
        prefix,
        onProgress: (prog) => setExtractProgress(prog),
        shouldCancel: () => cancelExtractRef.current,
      });
      if (result.mode === 'zip-fallback' && result.fallbackBlob && result.fallbackZipName) {
        showExtractNotice(
          `Saved ${result.extractedCount.toLocaleString()} organized files (.zip keeps all folders) → ${result.location}`,
          { blob: result.fallbackBlob, fileName: result.fallbackZipName },
        );
      } else {
        const errNote = result.failedCount > 0 ? ` (${result.failedCount} skipped)` : '';
        const cancelNote = result.cancelled ? 'Cancelled · ' : '';
        showExtractNotice(
          `${cancelNote}Extracted ${result.extractedCount.toLocaleString()} files into folders${errNote} → ${result.location}`,
        );
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        showExtractNotice(err instanceof Error ? err.message : 'Folder extraction failed');
      }
    } finally {
      setExtractingZip(false);
      setExtractProgress(null);
    }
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
      const saved = await saveBlobToDownloadsDirect(blob, outName);
      showExtractNotice(
        `Saved ${entryCount.toLocaleString()} files → ${saved.location}`,
        { blob, fileName: outName },
      );
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        showExtractNotice(err instanceof Error ? err.message : 'ZIP extraction failed');
      }
    } finally {
      setExtractingZip(false);
    }
  };

  const handleReplacePathWithFile = async (targetPath: string, file: File) => {
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      if (buf.byteLength === 0) {
        showExtractNotice(`Selected file ${file.name} is empty — pick a valid file`);
        return;
      }
      const cat = classifyFilePath(targetPath);
      onApplyPatch({
        path: targetPath,
        kind: archive.entryMap.has(targetPath) ? 'replaced' : 'added',
        data: buf,
        mimeType: file.type || 'application/octet-stream',
        note: `Replaced ${getFileName(targetPath)} with ${file.name}`,
        updatedAt: Date.now(),
        originalSize: archive.entryMap.get(targetPath)?.uncompressedSize,
        newSize: buf.byteLength,
        category: cat,
      });
      showExtractNotice(`Replaced ${getFileName(targetPath)} with ${file.name} (${formatBytes(buf.byteLength)})`);
    } catch (err) {
      showExtractNotice(
        err instanceof Error ? `Replace failed: ${err.message}` : 'Unable to read selected file from storage',
      );
    }
  };

  const getEntryBlob = async (entryPath: string, mime = 'application/octet-stream'): Promise<Blob | null> => {
    const patch = patches.get(entryPath);
    if (patch?.data) {
      return new Blob([patch.data as unknown as BlobPart], { type: patch.mimeType || mime });
    }
    const orig = archive.entryMap.get(entryPath);
    if (!orig) return null;
    const full = await extractEntryBytes(archive.file, orig);
    return new Blob([full as unknown as BlobPart], { type: mime });
  };

  const handleExportPath = async (entryPath: string, chooseFolder = false) => {
    try {
      const ext = getExtension(entryPath);
      const mime = WEB_IMAGE_EXTS.has(ext) ? guessImageMime(ext) : 'application/octet-stream';
      const blob = await getEntryBlob(entryPath, mime);
      if (!blob) return;
      const fname = getFileName(entryPath);
      if (chooseFolder) {
        const ok = await saveBlobToChosenFolder(blob, fname);
        if (ok) {
          showExtractNotice(`Saved ${fname} to selected folder`, { blob, fileName: fname });
        }
      } else {
        const saved = await saveBlobToDownloadsDirect(blob, fname);
        showExtractNotice(
          `Saved ${fname} (${formatBytes(blob.size)}) → ${saved.location}`,
          { blob, fileName: fname },
        );
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        const msg = err instanceof Error ? err.message : 'Unable to save file to storage.';
        setLoadError(msg);
        showExtractNotice(msg);
      }
    }
  };

  const handleScanUnityBundlesForPhotos = async () => {
    if (scanningBundles) return;
    setScanningBundles(true);
    bundlePhotosRef.current.forEach((b) => URL.revokeObjectURL(b.url));
    bundlePhotosRef.current = [];
    const results: Array<EmbeddedImageHit & { sourcePath: string; name: string; url: string }> = [];

    try {
      const bundleCandidates = allEntries
        .filter((e) => (e.category === 'unity' || e.category === 'binary') && e.uncompressedSize <= 24 * 1024 * 1024)
        .slice(0, 10);

      for (const entry of bundleCandidates) {
        const orig = archive.entryMap.get(entry.path);
        const bytes =
          patches.get(entry.path)?.data ||
          (orig ? await extractEntryBytes(archive.file, orig, 16 * 1024 * 1024) : null);
        if (!bytes) continue;
        const report = scanEmbeddedMedia(bytes, 16);
        for (const img of report.images) {
          const url = URL.createObjectURL(
            new Blob([img.bytes as unknown as BlobPart], { type: img.mime }),
          );
          const item = {
            ...img,
            name: `${getFileName(entry.path).replace(/[^a-zA-Z0-9_-]/g, '_')}_${img.offset}.${img.ext}`,
            sourcePath: entry.path,
            url,
          };
          results.push(item);
          bundlePhotosRef.current.push({ url });
        }
      }
      setBundlePhotos(results);
      showExtractNotice(
        results.length > 0
          ? `Found ${results.length} embedded photo(s) inside Unity/binary bundles`
          : 'No uncompressed PNG/JPEG thumbnails found inside binary bundles (check Textures above)',
      );
    } finally {
      setScanningBundles(false);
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
    if (lastAdded) handleSelectEntryAndOpen(lastAdded);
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
    handleSelectEntryAndOpen(copyPath);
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
    handleSelectEntryAndOpen(dest);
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
    handleSelectEntryAndOpen(clean);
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

  // On desktop (>=1024px 'lg'), sidebar stays visible when in 'files' or 'editor' mode.
  // On mobile landscape / tablet (<1024px), only the active pane fills 100% height so lists scroll smoothly without squishing!
  const showSidebarDesktop = mainMode === 'files' || mainMode === 'editor';

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white dark:bg-neutral-950">
      {/* Compact Top Explorer Switcher + Manifest/Extract Quick Bar (Single Horizontal Scroll Row) */}
      <div className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-neutral-200 bg-neutral-50/80 px-3 py-1.5 text-xs dark:border-neutral-800 dark:bg-neutral-900/60">
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setMainMode('files')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium whitespace-nowrap ${
              mainMode === 'files'
                ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                : 'text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800'
            }`}
          >
            <Folder className="h-3.5 w-3.5" />
            Files ({allEntries.length})
          </button>
          <button
            type="button"
            onClick={() => setMainMode('photos')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium whitespace-nowrap ${
              mainMode === 'photos'
                ? 'bg-blue-600 text-white'
                : 'text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Texture Photos ({textureEntries.length})
          </button>
          <button
            type="button"
            onClick={() => setMainMode('structure')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium whitespace-nowrap ${
              mainMode === 'structure'
                ? 'bg-blue-600 text-white'
                : 'text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800'
            }`}
          >
            <FolderTree className="h-3.5 w-3.5" />
            APK Map
          </button>
          {activeEntry && (
            <button
              type="button"
              onClick={() => setMainMode('editor')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium whitespace-nowrap lg:hidden ${
                mainMode === 'editor'
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                  : 'text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800'
              }`}
            >
              Editor
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => handleJumpToEntry('androidmanifest.xml', 'AndroidManifest.xml')}
            className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 whitespace-nowrap"
          >
            Manifest
          </button>
          {manifestEntry && (
            <>
              <button
                type="button"
                title="Replace AndroidManifest.xml directly from phone Internal Storage"
                onClick={() => replaceManifestRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300 whitespace-nowrap"
              >
                <Upload className="h-3 w-3" />
                Replace Manifest
              </button>
              <input
                ref={replaceManifestRef}
                type="file"
                accept="*/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f && manifestEntry) {
                    handleReplacePathWithFile(manifestEntry.path, f);
                    handleSelectEntryAndOpen(manifestEntry.path);
                  }
                  e.target.value = '';
                }}
              />
            </>
          )}
          <button
            type="button"
            onClick={() => handleJumpToEntry('resources.arsc', 'resources.arsc')}
            className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 whitespace-nowrap"
          >
            Resources
          </button>
          <button
            type="button"
            disabled={extractingZip}
            title="Extract EVERY file into organized real subfolders under Download/ApkForge/"
            onClick={() => handleExtractFolders('')}
            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            Extract All Folders
          </button>
          <button
            type="button"
            disabled={extractingZip}
            title="Export full APK contents as one structured .zip archive"
            onClick={() => handleExtractBundleZip('', 'extracted')}
            className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            .zip
          </button>
          <button
            type="button"
            disabled={extractingZip}
            onClick={() => handleExtractFolders('assets/')}
            className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            assets/
          </button>
          <button
            type="button"
            title="Create new config or shader"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 whitespace-nowrap"
          >
            <FilePlus2 className="h-3 w-3" />
            New
          </button>
          <button
            type="button"
            title="Add files from Internal Storage into APK"
            onClick={() => uploadAssetRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 whitespace-nowrap"
          >
            <Upload className="h-3 w-3" />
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

      {/* Live Folder-by-Folder Extraction Progress Bar */}
      {extractProgress && (
        <div className="shrink-0 space-y-1 border-b border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate font-medium">
              Extracting {extractProgress.current.toLocaleString()} / {extractProgress.total.toLocaleString()} · {formatBytes(extractProgress.bytesWritten)}
              {extractProgress.currentPath ? ` · ${extractProgress.currentPath}` : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                cancelExtractRef.current = true;
              }}
              className="shrink-0 rounded border border-red-300 bg-white px-2 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-neutral-900 dark:text-red-300"
            >
              Cancel
            </button>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-blue-200/70 dark:bg-blue-900/50">
            <div
              className="h-full bg-blue-600 transition-all"
              style={{
                width: `${extractProgress.total > 0 ? Math.min(100, Math.round((extractProgress.current / extractProgress.total) * 100)) : 5}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Extract / Replace / Save-to-Downloads Notification Bar */}
      {extractNotice && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300">
          <span className="min-w-0 truncate">{extractNotice}</span>
          {lastExportedBlob && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  const saved = await saveBlobToDownloadsDirect(
                    lastExportedBlob.blob,
                    lastExportedBlob.fileName,
                  );
                  showExtractNotice(`Saved to ${saved.location}`, lastExportedBlob);
                }}
                className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-0.5 text-[11px] font-medium text-white hover:bg-blue-700 whitespace-nowrap"
              >
                <Download className="h-3 w-3" />
                Save to Downloads
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await saveBlobToChosenFolder(
                    lastExportedBlob.blob,
                    lastExportedBlob.fileName,
                  );
                  if (ok) showExtractNotice(`Saved ${lastExportedBlob.fileName} to chosen folder`, lastExportedBlob);
                }}
                className="inline-flex items-center gap-1 rounded border border-blue-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50 dark:border-blue-700 dark:bg-neutral-900 dark:text-blue-300 whitespace-nowrap"
              >
                <Share2 className="h-3 w-3" />
                Choose Folder
              </button>
            </div>
          )}
        </div>
      )}

      {/* Hidden input for replacing any Texture Photo card directly */}
      <input
        ref={replaceTextureCardRef}
        type="file"
        accept="*/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && replaceTextureTargetPath) {
            handleReplacePathWithFile(replaceTextureTargetPath, f);
          }
          setReplaceTextureTargetPath(null);
          e.target.value = '';
        }}
      />

      {/* Main Content Area: Full-Height Scrollable Views */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* File Explorer Sidebar: full screen on <lg when in 'files' mode, docked left on lg+ */}
        {showSidebarDesktop && (
          <aside
            className={`${
              mainMode === 'files' ? 'flex w-full' : 'hidden'
            } min-h-0 flex-col border-neutral-200 bg-neutral-50/70 dark:border-neutral-800 dark:bg-neutral-900/40 lg:flex lg:w-80 lg:shrink-0 lg:border-r`}
          >
            <div className="space-y-2 border-b border-neutral-200 p-2.5 dark:border-neutral-800">
              <div className="flex items-center gap-1.5">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-neutral-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search paths, bundles, textures…"
                    className="w-full rounded-md border border-neutral-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                  />
                </div>
                <div className="flex shrink-0 rounded-md border border-neutral-200 bg-white p-0.5 dark:border-neutral-700 dark:bg-neutral-950">
                  <button
                    type="button"
                    onClick={() => setBrowseMode('folders')}
                    className={`rounded px-1.5 py-1 text-[10px] font-medium ${
                      browseMode === 'folders'
                        ? 'bg-blue-600 text-white'
                        : 'text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    Folders
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrowseMode('flat')}
                    className={`rounded px-1.5 py-1 text-[10px] font-medium ${
                      browseMode === 'flat'
                        ? 'bg-blue-600 text-white'
                        : 'text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    All
                  </button>
                </div>
              </div>

              <div className="flex flex-nowrap gap-1 overflow-x-auto pb-0.5">
                {CATEGORY_FILTERS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setFilterCat(cat.id);
                      if (cat.id !== 'all') setBrowseMode('flat');
                    }}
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

              {browseMode === 'folders' && !search.trim() && (
                <div className="flex items-center justify-between gap-1 overflow-x-auto rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] dark:border-neutral-800 dark:bg-neutral-950">
                  <div className="flex min-w-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setCurrentDir('')}
                      className={`shrink-0 font-semibold ${
                        !currentDir
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400'
                      }`}
                    >
                      APK Root
                    </button>
                    {breadcrumbs.map((bc) => (
                      <React.Fragment key={bc.path}>
                        <ChevronRight className="h-3 w-3 shrink-0 text-neutral-400" />
                        <button
                          type="button"
                          onClick={() => setCurrentDir(bc.path)}
                          className={`truncate font-medium ${
                            bc.path === currentDir
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400'
                          }`}
                        >
                          {bc.label}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                  {currentDir && (
                    <button
                      type="button"
                      disabled={extractingZip}
                      onClick={() => handleExtractFolders(`${currentDir}/`)}
                      className="shrink-0 rounded bg-blue-600/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-600/20 dark:bg-blue-500/20 dark:text-blue-300"
                    >
                      Extract
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto py-1">
              {browseMode === 'folders' && !search.trim() ? (
                <>
                  {currentDir && (
                    <button
                      type="button"
                      onClick={() => {
                        const parent = currentDir.includes('/')
                          ? currentDir.slice(0, currentDir.lastIndexOf('/'))
                          : '';
                        setCurrentDir(parent);
                      }}
                      className="flex w-full items-center gap-2 border-b border-neutral-100 px-3 py-2 text-left text-xs font-medium text-neutral-600 hover:bg-neutral-200/60 dark:border-neutral-800/70 dark:text-neutral-300 dark:hover:bg-neutral-800/70"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Up one folder</span>
                    </button>
                  )}
                  {folderView.folders.map((folder) => (
                    <div
                      key={folder.fullPath}
                      className="flex items-center gap-1 pr-2 hover:bg-neutral-200/60 dark:hover:bg-neutral-800/70"
                    >
                      <button
                        type="button"
                        onClick={() => setCurrentDir(folder.fullPath)}
                        className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left text-xs text-neutral-800 dark:text-neutral-200"
                      >
                        <FolderOpen className="h-4 w-4 shrink-0 text-amber-500" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold">{folder.name}/</div>
                          <div className="text-[10px] text-neutral-400 tabular-nums">
                            {folder.count.toLocaleString()} files · {formatBytes(folder.bytes)}
                          </div>
                        </div>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                      </button>
                      <button
                        type="button"
                        disabled={extractingZip}
                        title={`Extract ${folder.fullPath}/ to Download/ApkForge/`}
                        onClick={() => handleExtractFolders(`${folder.fullPath}/`)}
                        className="shrink-0 rounded border border-neutral-300 bg-white px-2 py-1 text-[10px] font-medium text-neutral-700 hover:border-blue-500 hover:text-blue-600 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200"
                      >
                        Extract
                      </button>
                    </div>
                  ))}
                  {folderView.files.map((entry) => {
                    const isSelected = entry.path === selectedPath;
                    const isDeleted = entry.patchKind === 'deleted';
                    return (
                      <button
                        key={entry.path}
                        type="button"
                        onClick={() => handleSelectEntryAndOpen(entry.path)}
                        className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors ${
                          isSelected
                            ? 'bg-blue-600/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200'
                            : 'text-neutral-700 hover:bg-neutral-200/60 dark:text-neutral-300 dark:hover:bg-neutral-800/70'
                        } ${isDeleted ? 'line-through opacity-50' : ''}`}
                      >
                        {categoryIcon(entry.category)}
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">{entry.fileName}</div>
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
                  })}
                  {folderView.folders.length === 0 && folderView.files.length === 0 && (
                    <div className="p-6 text-center text-xs text-neutral-500">
                      This folder has no matching files.
                    </div>
                  )}
                </>
              ) : filteredEntries.length === 0 ? (
                <div className="p-6 text-center text-xs text-neutral-500">
                  No files match your filter.
                </div>
              ) : (
                filteredEntries.slice(0, 800).map((entry) => {
                  const isSelected = entry.path === selectedPath;
                  const isDeleted = entry.patchKind === 'deleted';
                  return (
                    <button
                      key={entry.path}
                      type="button"
                      onClick={() => handleSelectEntryAndOpen(entry.path)}
                      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors ${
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
              {(browseMode === 'flat' || search.trim()) && filteredEntries.length > 800 && (
                <p className="px-3 py-2 text-[11px] text-neutral-500">
                  Showing first 800 of {filteredEntries.length.toLocaleString()} matches. Narrow your search to inspect more.
                </p>
              )}
            </div>

            <div className="border-t border-neutral-200 px-3 py-1.5 text-[11px] text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-neutral-800 dark:text-neutral-200">
                  {archive.engineInfo.engine}
                </span>
                <span className="font-mono tabular-nums">{formatBytes(archive.fileSize)}</span>
              </div>
              {archive.engineInfo.abis.length > 0 && (
                <div className="truncate text-[10px]">
                  ABIs: {archive.engineInfo.abis.join(', ')}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Right / Full-Screen Main Pane */}
        {mainMode === 'photos' ? (
          <main className="min-h-0 flex-1 overflow-y-auto bg-white p-4 dark:bg-neutral-950">
            <div className="mx-auto max-w-6xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-3 dark:border-neutral-800">
                <div>
                  <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
                    Game Texture Photos ({textureEntries.length})
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Tap any photo to edit colors/decals, replace directly from Internal Storage, or save to your phone.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-neutral-400" />
                    <input
                      type="text"
                      value={gallerySearch}
                      onChange={(e) => setGallerySearch(e.target.value)}
                      placeholder="Filter textures…"
                      className="rounded-md border border-neutral-200 bg-white py-1 pl-8 pr-2.5 text-xs text-neutral-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={scanningBundles}
                    onClick={handleScanUnityBundlesForPhotos}
                    className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300 whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {scanningBundles ? 'Scanning Bundles…' : 'Scan Unity Bundles for Photos'}
                  </button>
                </div>
              </div>

              {textureEntries.length === 0 ? (
                <div className="rounded-lg border border-dashed border-neutral-300 p-8 text-center text-xs text-neutral-500 dark:border-neutral-800">
                  No loose PNG/JPG texture files matched. Try &ldquo;Scan Unity Bundles for Photos&rdquo; above if textures are packed inside Unity AssetBundles.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                  {textureEntries.slice(0, galleryLimit).map((entry) => {
                    const patch = patches.get(entry.path);
                    const cacheKey = `${entry.path}@${patch?.updatedAt || 0}`;
                    const url = thumbUrls[cacheKey];
                    const isWebImg = WEB_IMAGE_EXTS.has(entry.extension);

                    return (
                      <div
                        key={entry.path}
                        className="flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900/50"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectEntryAndOpen(entry.path)}
                          className="flex h-28 w-full items-center justify-center overflow-hidden bg-neutral-200/70 p-2 dark:bg-neutral-900"
                        >
                          {url ? (
                            <img
                              src={url}
                              alt={entry.fileName}
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <span className="text-[11px] font-mono text-neutral-500">
                              {isWebImg ? 'Loading…' : `.${entry.extension.toUpperCase()} GPU Tex`}
                            </span>
                          )}
                        </button>
                        <div className="flex flex-1 flex-col justify-between p-2 text-[11px]">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-neutral-900 dark:text-neutral-100">
                              {entry.fileName}
                            </p>
                            <p className="truncate text-[10px] text-neutral-500">
                              {entry.directory || '(root)'} · {formatBytes(entry.uncompressedSize)}
                            </p>
                          </div>
                          <div className="mt-2 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSelectEntryAndOpen(entry.path)}
                              className="flex-1 rounded bg-neutral-950 px-1.5 py-1 text-[10px] font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              title="Replace image from phone storage"
                              onClick={() => {
                                setReplaceTextureTargetPath(entry.path);
                                replaceTextureCardRef.current?.click();
                              }}
                              className="rounded border border-neutral-300 bg-white px-1.5 py-1 text-[10px] font-medium text-neutral-700 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200"
                            >
                              Replace
                            </button>
                            <button
                              type="button"
                              title="Save or share photo to Internal Storage"
                              onClick={() => handleExportPath(entry.path, true)}
                              className="rounded border border-blue-200 bg-blue-50 px-1.5 py-1 text-[10px] font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {textureEntries.length > galleryLimit && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setGalleryLimit((n) => n + 36)}
                    className="rounded-md border border-neutral-300 bg-white px-4 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
                  >
                    Load More Photos ({textureEntries.length - galleryLimit} remaining)
                  </button>
                </div>
              )}

              {bundlePhotos.length > 0 && (
                <div className="space-y-3 border-t border-neutral-200 pt-4 dark:border-neutral-800">
                  <h3 className="text-xs font-semibold text-neutral-950 dark:text-white">
                    Extracted Embedded Photos from Binary / Unity Bundles ({bundlePhotos.length})
                  </h3>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                    {bundlePhotos.map((hit, idx) => (
                      <div
                        key={`${hit.sourcePath}-${hit.offset}-${idx}`}
                        className="flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900/50"
                      >
                        <div className="flex h-28 items-center justify-center bg-neutral-200/70 p-2 dark:bg-neutral-900">
                          <img src={hit.url} alt={hit.name} className="max-h-full max-w-full object-contain" />
                        </div>
                        <div className="p-2 text-[11px]">
                          <p className="truncate font-semibold text-neutral-900 dark:text-neutral-100">
                            {hit.name}
                          </p>
                          <p className="truncate text-[10px] text-neutral-500">
                            {getFileName(hit.sourcePath)} · {formatBytes(hit.bytes.byteLength)}
                          </p>
                          <button
                            type="button"
                            onClick={async () => {
                              const blob = new Blob([hit.bytes as unknown as BlobPart], { type: hit.mime });
                              const saved = await saveBlobToDownloadsDirect(blob, hit.name);
                              showExtractNotice(`Saved to ${saved.location}`, { blob, fileName: hit.name });
                            }}
                            className="mt-1.5 w-full rounded bg-blue-600 px-2 py-1 text-[10px] font-medium text-white hover:bg-blue-700"
                          >
                            Save to Downloads
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </main>
        ) : mainMode === 'structure' ? (
          <main className="min-h-0 flex-1 overflow-y-auto bg-white p-4 dark:bg-neutral-950">
            <div className="mx-auto max-w-5xl space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 pb-3 dark:border-neutral-800">
                <div>
                  <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
                    APK &amp; Game Structure Map
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {archive.fileName} · {archive.engineInfo.engine} · {allEntries.length.toLocaleString()} entries · {formatBytes(archive.fileSize)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={extractingZip}
                    onClick={() => handleExtractFolders('')}
                    className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Extract All Folders
                  </button>
                  <button
                    type="button"
                    disabled={extractingZip}
                    onClick={() => handleExtractBundleZip('', 'full_game_structure')}
                    className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export All (.zip)
                  </button>
                  <button
                    type="button"
                    disabled={extractingZip}
                    onClick={() => handleExtractFolders('assets/')}
                    className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Extract assets/
                  </button>
                </div>
              </div>

              {/* Subsystems breakdown grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    {
                      cat: 'xml-bin',
                      title: 'Manifest & Android XML',
                      desc: 'App package, permissions, activities, resources.arsc',
                      action: () => handleJumpToEntry('androidmanifest.xml', 'AndroidManifest.xml'),
                      actionLabel: 'Open Manifest',
                    },
                    {
                      cat: 'unity',
                      title: 'Unity Engine & Data',
                      desc: 'UnityFS asset bundles, level scenes, sharedassets',
                      action: () => {
                        setFilterCat('unity');
                        setMainMode('files');
                      },
                      actionLabel: 'Inspect Unity Files',
                    },
                    {
                      cat: 'texture',
                      title: 'Textures & UI Photos',
                      desc: 'PNG, JPG, WebP graphics, icons, vehicle skins',
                      action: () => setMainMode('photos'),
                      actionLabel: 'Open Photo Gallery',
                    },
                    {
                      cat: 'text',
                      title: 'Configs, JSON & Shaders',
                      desc: 'Vehicles config, controls, HTML dashboards, GLSL',
                      action: () => {
                        setFilterCat('text');
                        setMainMode('files');
                      },
                      actionLabel: 'Edit Configs',
                    },
                    {
                      cat: 'audio',
                      title: 'Engine & Horn Audio',
                      desc: 'MP3, WAV, OGG sound effects & cabin music',
                      action: () => {
                        setFilterCat('audio');
                        setMainMode('files');
                      },
                      actionLabel: 'Open Audio',
                    },
                    {
                      cat: 'model',
                      title: '3D Models & Meshes',
                      desc: 'GLB, GLTF, OBJ trucks, trailers, world props',
                      action: () => onOpenIn3D(),
                      actionLabel: 'Open 3D Studio',
                    },
                    {
                      cat: 'code',
                      title: 'Compiled Code & Libs',
                      desc: `DEX bytecode & ${archive.engineInfo.abis.join(', ') || 'native'} .so libraries`,
                      action: () => {
                        setFilterCat('code');
                        setMainMode('files');
                      },
                      actionLabel: 'Inspect Binaries',
                    },
                    {
                      cat: 'binary',
                      title: 'Other Binary Assets',
                      desc: 'Data tables, fonts, packed game blobs',
                      action: () => {
                        setFilterCat('binary');
                        setMainMode('files');
                      },
                      actionLabel: 'View Files',
                    },
                  ] as const
                ).map((box) => {
                  const stat = apkStructure.catTotals[box.cat];
                  return (
                    <div
                      key={box.cat}
                      className="flex flex-col justify-between rounded-lg border border-neutral-200 bg-neutral-50/70 p-3 dark:border-neutral-800 dark:bg-neutral-900/40"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-neutral-950 dark:text-white">
                          <span>{box.title}</span>
                          <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400 tabular-nums">
                            {stat.count}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                          {box.desc}
                        </p>
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-neutral-200/70 pt-2 text-[11px] dark:border-neutral-800">
                        <span className="font-mono text-neutral-500 tabular-nums">
                          {formatBytes(stat.bytes)}
                        </span>
                        <button
                          type="button"
                          onClick={box.action}
                          className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {box.actionLabel}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Top Directories Tree Table */}
              <div className="overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800">
                <div className="border-b border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
                  Root Folder Directory Tree
                </div>
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {apkStructure.topFolders.map((f) => (
                    <div
                      key={f.folder}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-neutral-50 dark:hover:bg-neutral-900/40"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100">
                          {f.folder}
                        </span>
                        <span className="ml-2 text-[11px] text-neutral-500 tabular-nums">
                          {f.count.toLocaleString()} files · {formatBytes(f.bytes)}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setFilterCat('all');
                            setSearch('');
                            setBrowseMode('folders');
                            setCurrentDir(f.folder === '(root)' ? '' : f.folder.replace(/\/+$/, ''));
                            setMainMode('files');
                          }}
                          className="rounded border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-700 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200"
                        >
                          Open Folder
                        </button>
                        {f.folder !== '(root)' && (
                          <>
                            <button
                              type="button"
                              disabled={extractingZip}
                              onClick={() => handleExtractFolders(f.folder)}
                              className="rounded bg-blue-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              Extract Folder
                            </button>
                            <button
                              type="button"
                              disabled={extractingZip}
                              onClick={() =>
                                handleExtractBundleZip(f.folder, f.folder.replace(/\W+/g, ''))
                              }
                              className="rounded bg-blue-600/10 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-600/20 disabled:opacity-50 dark:bg-blue-500/20 dark:text-blue-300"
                            >
                              .zip
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </main>
        ) : (
          /* Editor Pane: fills screen on <lg when in 'editor' mode, right pane on lg+ */
          <main
            className={`${
              mainMode === 'editor' ? 'flex' : 'hidden lg:flex'
            } min-h-0 flex-1 flex-col bg-white dark:bg-neutral-950`}
          >
            {!activeEntry ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-sm text-neutral-500">
                <Folder className="h-8 w-8 text-neutral-300 dark:text-neutral-700" />
                <p className="mt-3">Select any file from Files or Texture Photos to inspect or edit.</p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 bg-neutral-50/50 px-3 py-1.5 text-xs dark:border-neutral-800 dark:bg-neutral-900/30">
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMainMode('files')}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-neutral-300 bg-white px-2 py-0.5 text-[11px] font-medium text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 lg:hidden"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      Files
                    </button>
                    <span className="min-w-0 truncate font-mono text-neutral-600 dark:text-neutral-400">
                      {activeEntry.path}
                    </span>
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
                          title="Replace this file in place inside the APK from Internal Storage"
                          onClick={() => replaceActiveRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded bg-blue-600/10 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-600/20 dark:bg-blue-500/20 dark:text-blue-200 whitespace-nowrap"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          Replace
                        </button>
                        <input
                          ref={replaceActiveRef}
                          type="file"
                          accept="*/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f && activeEntry) handleReplacePathWithFile(activeEntry.path, f);
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          title="Save directly to Android Downloads folder"
                          onClick={() => handleExportPath(activeEntry.path, false)}
                          className="inline-flex items-center gap-1 rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Downloads
                        </button>
                        <button
                          type="button"
                          title="Choose any folder in Internal Storage to save"
                          onClick={() => handleExportPath(activeEntry.path, true)}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800 whitespace-nowrap"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          Choose Folder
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
                      onDownloadFull={() => handleExportPath(activeEntry.path, false)}
                      onRequestFullBytes={handleLoadFullBytes}
                    />
                  ) : null}
                </div>
              </>
            )}
          </main>
        )}
      </div>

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
