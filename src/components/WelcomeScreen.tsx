import React, { useRef, useState } from 'react';
import { ArrowRight, Box, FileArchive, Layers, Upload } from 'lucide-react';

interface WelcomeScreenProps {
  isLoading: boolean;
  error: string | null;
  onImportFile: (file: File) => void;
  onLoadSample: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  isLoading,
  error,
  onImportFile,
  onLoadSample,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onImportFile(file);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-white dark:bg-neutral-950">
      <div className="mx-auto max-w-5xl px-6 py-16 lg:py-24">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-medium tracking-wide text-blue-600 dark:text-blue-400">
              Android APK &amp; Unity Asset Editor
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-neutral-950 dark:text-white lg:text-5xl [text-wrap:balance]">
              Import any APK. Edit real assets. Rebuild aligned packages.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-neutral-600 dark:text-neutral-400">
              Open real `.apk` files directly from disk using streaming Central Directory indexing. Edit binary AndroidManifest.xml and resources.arsc strings, Unity bundles, textures, audio, configs, and 3D vehicles, characters, and interiors—then rebuild a verified, zipaligned `.apk`.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 whitespace-nowrap shrink-0"
              >
                <Upload className="h-4 w-4" />
                {isLoading ? 'Reading APK…' : 'Import APK File'}
              </button>

              <button
                type="button"
                disabled={isLoading}
                onClick={onLoadSample}
                className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 bg-white px-5 py-2.5 text-sm font-medium text-neutral-900 transition-colors hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
              >
                Open Unity Sample APK
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </p>
            )}
          </div>

          <div className="lg:col-span-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => !isLoading && inputRef.current?.click()}
              className={`group flex min-h-[280px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-8 text-center transition-colors ${
                dragging
                  ? 'border-blue-600 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
                  : 'border-neutral-300 bg-neutral-50/70 hover:border-neutral-400 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900/50 dark:hover:border-neutral-500'
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100">
                <FileArchive className="h-6 w-6" />
              </div>
              <p className="mt-4 text-sm font-medium text-neutral-900 dark:text-neutral-100">
                Drop your .apk file here
              </p>
              <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                Processed locally in your browser · No server upload required
              </p>
              <p className="mt-4 text-xs text-neutral-500 dark:text-neutral-500">
                ZIP64 streaming support for large Android game APKs
              </p>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".apk"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportFile(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        <div className="mt-16 grid gap-8 border-t border-neutral-200 pt-10 dark:border-neutral-800 md:grid-cols-3">
          <div>
            <Layers className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h2 className="mt-3 text-sm font-semibold text-neutral-950 dark:text-white">
              Real AXML, ARSC &amp; Hex Editing
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              Edit compiled strings inside AndroidManifest.xml and resources.arsc, inspect UnityFS and DEX headers, patch binary hex bytes directly, and rename, duplicate, or replace any entry.
            </p>
          </div>
          <div>
            <Box className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h2 className="mt-3 text-sm font-semibold text-neutral-950 dark:text-white">
              3D Vehicle, Character &amp; Interior Studio
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              Import real .glb/.gltf models or assemble procedural vehicles, characters, and garages. Animate parts and export GLB models, textures, and scene JSON straight into your APK.
            </p>
          </div>
          <div>
            <FileArchive className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h2 className="mt-3 text-sm font-semibold text-neutral-950 dark:text-white">
              4-Byte / 4096-Byte Aligned Rebuild
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              Copies unchanged entries verbatim, aligns stored resources.arsc and .so libraries for Android compatibility, and verifies the rebuilt APK Central Directory before download.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
