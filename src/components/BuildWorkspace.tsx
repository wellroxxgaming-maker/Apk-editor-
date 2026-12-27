import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, Package, RotateCcw, Share2, Terminal, Trash2 } from 'lucide-react';
import { FilePatch, LoadedArchive } from '../types/workspace';
import {
  BuildProgress,
  buildPatchPackZip,
  formatBytes,
  rebuildApkArchive,
  saveBlobToChosenFolder,
  saveBlobToDownloadsDirect,
} from '../lib/zipEngine';

interface BuildWorkspaceProps {
  archive: LoadedArchive;
  patches: Map<string, FilePatch>;
  onRevertPatch: (path: string) => void;
  onClearAllPatches: () => void;
}

export const BuildWorkspace: React.FC<BuildWorkspaceProps> = ({
  archive,
  patches,
  onRevertPatch,
  onClearAllPatches,
}) => {
  const [stripSignatures, setStripSignatures] = useState(true);
  const [compressNew, setCompressNew] = useState(true);
  const [alignEntries, setAlignEntries] = useState(true);
  const [outputName, setOutputName] = useState(() =>
    archive.fileName.replace(/\.apk$/i, '') + '-edited.apk',
  );
  const [building, setBuilding] = useState(false);
  const [progress, setProgress] = useState<BuildProgress | null>(null);
  const [lastResult, setLastResult] = useState<{
    size: number;
    count: number;
    name: string;
    alignedCount: number;
    verified: boolean;
    savedLocation: string;
    blob: Blob;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const patchList = useMemo(
    () => Array.from(patches.values()).sort((a, b) => b.updatedAt - a.updatedAt),
    [patches],
  );

  const counts = useMemo(() => {
    let added = 0;
    let modified = 0;
    let deleted = 0;
    patchList.forEach((p) => {
      if (p.kind === 'added') added++;
      else if (p.kind === 'deleted') deleted++;
      else modified++;
    });
    return { added, modified, deleted };
  }, [patchList]);

  const handleRebuild = async () => {
    setBuilding(true);
    setError(null);
    setLastResult(null);
    try {
      const base = outputName.trim() || 'rebuilt-app.apk';
      const targetName = base.toLowerCase().endsWith('.apk') ? base : `${base}.apk`;
      const result = await rebuildApkArchive({
        sourceFile: archive.file,
        sourceEntries: archive.entries,
        patches,
        compressNewEntries: compressNew,
        stripOldSignatures: stripSignatures,
        alignEntries,
        onProgress: setProgress,
      });
      const saved = await saveBlobToDownloadsDirect(result.blob, targetName);
      setLastResult({
        size: result.outputSize,
        count: result.entryCount,
        name: targetName,
        alignedCount: result.alignedCount,
        verified: result.verified,
        savedLocation: saved.location,
        blob: result.blob,
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'APK rebuild failed.');
      }
    } finally {
      setBuilding(false);
    }
  };

  const handleExportPatchZip = async () => {
    if (patchList.length === 0) return;
    setBuilding(true);
    try {
      const blob = await buildPatchPackZip(patches);
      await saveBlobToDownloadsDirect(
        blob,
        `${archive.fileName.replace(/\.[^.]+$/, '')}-patch-pack.zip`,
      );
    } finally {
      setBuilding(false);
    }
  };

  const pct =
    progress && progress.total > 0 ? Math.round((progress.processed / progress.total) * 100) : 0;

  return (
    <div className="flex-1 overflow-y-auto bg-white dark:bg-neutral-950">
      <div className="mx-auto max-w-5xl px-6 py-8">
        <div className="border-b border-neutral-200 pb-6 dark:border-neutral-800">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            Rebuild &amp; Export APK
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Copies unchanged raw entries verbatim, aligns stored resources.arsc (4-byte) and .so libraries (4096-byte), and self-verifies the output Central Directory before download.
          </p>
        </div>

        {/* Summary Metrics Strip */}
        <div className="mt-6 grid gap-6 border-b border-neutral-200 pb-6 dark:border-neutral-800 sm:grid-cols-4">
          <div>
            <p className="text-xs text-neutral-500">Source APK</p>
            <p className="mt-1 truncate text-sm font-semibold text-neutral-950 dark:text-white">
              {archive.fileName}
            </p>
            <p className="mt-0.5 font-mono text-xs text-neutral-500 tabular-nums">
              {formatBytes(archive.fileSize)}
            </p>
          </div>
          <div>
            <p className="text-xs text-neutral-500">Detected Engine</p>
            <p className="mt-1 text-sm font-semibold text-neutral-950 dark:text-white">
              {archive.engineInfo.engine}
            </p>
            <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
              {archive.entries.length.toLocaleString()} entries
            </p>
          </div>
          <div>
            <p className="text-xs text-neutral-500">Queued Changes</p>
            <p className="mt-1 text-sm font-semibold text-neutral-950 dark:text-white tabular-nums">
              {patchList.length} total
            </p>
            <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
              {counts.added} added · {counts.modified} edited · {counts.deleted} deleted
            </p>
          </div>
          <div>
            <p className="text-xs text-neutral-500">Old Signature</p>
            <p className="mt-1 text-sm font-semibold text-neutral-950 dark:text-white">
              {archive.engineInfo.hasSignatures ? 'Present (will strip)' : 'Unsigned / clean'}
            </p>
            <p className="mt-0.5 text-xs text-neutral-500">
              Sign with apksigner to install
            </p>
          </div>
        </div>

        {/* Configuration & Manifest */}
        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Output Filename
              </label>
              <input
                type="text"
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs text-neutral-950 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-neutral-700 dark:text-neutral-300">
              <input
                type="checkbox"
                checked={alignEntries}
                onChange={(e) => setAlignEntries(e.target.checked)}
                className="mt-0.5 accent-blue-600"
              />
              <span>
                <strong className="font-medium text-neutral-950 dark:text-white">
                  Align stored APK entries (zipalign)
                </strong>
                <br />
                4-byte alignment for resources.arsc, textures, and audio; 4096-byte page alignment for stored .so libraries.
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-neutral-700 dark:text-neutral-300">
              <input
                type="checkbox"
                checked={stripSignatures}
                onChange={(e) => setStripSignatures(e.target.checked)}
                className="mt-0.5 accent-blue-600"
              />
              <span>
                <strong className="font-medium text-neutral-950 dark:text-white">
                  Strip old META-INF signatures
                </strong>
                <br />
                Removes stale .RSA/.SF/.MF entries so apksigner can apply a fresh v1/v2/v3 signature cleanly.
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-neutral-700 dark:text-neutral-300">
              <input
                type="checkbox"
                checked={compressNew}
                onChange={(e) => setCompressNew(e.target.checked)}
                className="mt-0.5 accent-blue-600"
              />
              <span>
                <strong className="font-medium text-neutral-950 dark:text-white">
                  Compress new config &amp; code files
                </strong>
                <br />
                Textures, audio, .so, and resources.arsc stay uncompressed as required by Android.
              </span>
            </label>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                disabled={building}
                onClick={handleRebuild}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {building ? 'Rebuilding APK…' : 'Rebuild & Download APK'}
              </button>

              <button
                type="button"
                disabled={building || patchList.length === 0}
                onClick={handleExportPatchZip}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
              >
                <Package className="h-3.5 w-3.5" />
                Export Patch Pack Only (.zip)
              </button>
            </div>

            {building && progress && (
              <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-xs dark:border-neutral-800 dark:bg-neutral-900">
                <div className="flex justify-between font-medium text-neutral-900 dark:text-neutral-100 tabular-nums">
                  <span className="capitalize">{progress.phase}…</span>
                  <span>{pct}%</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div
                    className="h-full bg-blue-600 transition-all duration-150"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="mt-1.5 truncate font-mono text-[11px] text-neutral-500">
                  {progress.currentPath}
                </p>
              </div>
            )}

            {lastResult && (
              <div className="space-y-2 rounded-lg border border-green-200 bg-green-50 p-3 text-xs text-green-800 dark:border-green-900/60 dark:bg-green-950/30 dark:text-green-300">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    Built <strong>{lastResult.name}</strong> ({lastResult.count.toLocaleString()} entries, {formatBytes(lastResult.size)}, {lastResult.alignedCount} aligned).{' '}
                    Saved to <strong>{lastResult.savedLocation}</strong>.
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => saveBlobToDownloadsDirect(lastResult.blob, lastResult.name)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-md bg-green-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Save to Downloads
                  </button>
                  <button
                    type="button"
                    onClick={() => saveBlobToChosenFolder(lastResult.blob, lastResult.name)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-md border border-green-700 bg-white px-3 py-1.5 text-xs font-medium text-green-800 hover:bg-green-100 dark:bg-neutral-900 dark:text-green-300"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Choose Folder
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                {error}
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
                Pending Changes ({patchList.length})
              </h2>
              {patchList.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAllPatches}
                  className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-red-600 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All
                </button>
              )}
            </div>

            <div className="mt-3 overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800">
              {patchList.length === 0 ? (
                <p className="p-6 text-center text-xs text-neutral-500">
                  No pending modifications yet. Edit any file, strings pool, hex byte, template, or export a 3D model to queue changes.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900">
                    <tr>
                      <th className="px-3 py-2 font-medium">Path</th>
                      <th className="px-3 py-2 font-medium">Action</th>
                      <th className="px-3 py-2 text-right font-medium">Size</th>
                      <th className="px-3 py-2 text-right font-medium"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {patchList.map((p) => (
                      <tr key={p.path} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40">
                        <td className="max-w-[260px] truncate px-3 py-2 font-mono text-neutral-900 dark:text-neutral-100">
                          {p.path}
                        </td>
                        <td className="px-3 py-2 capitalize">
                          <span
                            className={`font-medium ${
                              p.kind === 'added'
                                ? 'text-green-700 dark:text-green-400'
                                : p.kind === 'deleted'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {p.kind}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-neutral-600 dark:text-neutral-400 tabular-nums">
                          {p.kind === 'deleted' ? '—' : formatBytes(p.newSize)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            title="Revert"
                            onClick={() => onRevertPatch(p.path)}
                            className="inline-flex items-center rounded p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="mt-6 rounded-lg border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-neutral-900/60">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                <Terminal className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                Sign APK for Android Installation
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                Rebuilt APKs are already aligned in-browser. Sign with your own keystore before installing on an Android device (or use GitHub Actions workflow `.github/workflows/build.yml` to build the ApkForge Android app itself):
              </p>
              <pre className="mt-2.5 overflow-x-auto rounded-md border border-neutral-200 bg-white p-3 font-mono text-[11px] leading-relaxed text-neutral-800 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200">
{`keytool -genkey -v -keystore release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias app
zipalign -c -v 4 "${outputName}"
apksigner sign --ks release.jks --out signed.apk "${outputName}"`}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
