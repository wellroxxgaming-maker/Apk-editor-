/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Box,
  FolderArchive,
  Hammer,
  LayoutTemplate,
  Moon,
  Package,
  Settings,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import {
  FilePatch,
  LoadedArchive,
  StudioSceneObject,
  TemplateItem,
  WorkspaceTab,
} from './types/workspace';
import { isAndroidNativeApp, parseZipArchive } from './lib/zipEngine';
import { detectEngine } from './lib/formatInspectors';
import { createSampleUnityApk } from './lib/sampleApk';
import { createInitialSceneObjects } from './lib/studioModels';
import { WelcomeScreen } from './components/WelcomeScreen';
import { FilesWorkspace } from './components/FilesWorkspace';
import { Studio3DWorkspace } from './components/Studio3DWorkspace';
import { TemplatesWorkspace } from './components/TemplatesWorkspace';
import { BuildWorkspace } from './components/BuildWorkspace';
import { GuideWorkspace } from './components/GuideWorkspace';

const THEME_KEY = 'apkforge_theme';
const HINTS_KEY = 'apkforge_show_hints';
const DL_FOLDER_KEY = 'apkforge_download_folder';

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [showHints, setShowHints] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(HINTS_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [downloadFolder, setDownloadFolder] = useState<string>(() => {
    try {
      return localStorage.getItem(DL_FOLDER_KEY) || 'ApkForge';
    } catch {
      return 'ApkForge';
    }
  });

  const [showSettings, setShowSettings] = useState(false);

  const [archive, setArchive] = useState<LoadedArchive | null>(null);
  const [loadingArchive, setLoadingArchive] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('files');
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [patches, setPatches] = useState<Map<string, FilePatch>>(() => new Map());
  const [sceneObjects, setSceneObjects] = useState<StudioSceneObject[]>(() =>
    createInitialSceneObjects(),
  );

  // Sync Tailwind v4 .dark class on root element
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(HINTS_KEY, showHints ? 'true' : 'false');
    } catch {
      // ignore
    }
  }, [showHints]);

  useEffect(() => {
    try {
      const clean = downloadFolder.replace(/[^a-zA-Z0-9_-]/g, '') || 'ApkForge';
      localStorage.setItem(DL_FOLDER_KEY, clean);
    } catch {
      // ignore
    }
  }, [downloadFolder]);

  const handleImportFile = async (file: File) => {
    setLoadingArchive(true);
    setImportError(null);
    try {
      const { entries, zipComment } = await parseZipArchive(file);
      const entryMap = new Map(entries.map((e) => [e.path, e]));
      const engineInfo = detectEngine(entries);

      setArchive({
        file,
        fileName: file.name,
        fileSize: file.size,
        entries,
        entryMap,
        engineInfo,
        zipComment,
        loadedAt: Date.now(),
      });
      setPatches(new Map());
      setSelectedPath(null);
      setActiveTab('files');
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Unable to parse archive. Make sure it is a valid APK or ZIP file.',
      );
    } finally {
      setLoadingArchive(false);
    }
  };

  const handleLoadSample = async () => {
    setLoadingArchive(true);
    setImportError(null);
    try {
      const sampleFile = await createSampleUnityApk();
      const { entries, zipComment } = await parseZipArchive(sampleFile);
      const entryMap = new Map(entries.map((e) => [e.path, e]));
      const engineInfo = detectEngine(entries);

      setArchive({
        file: sampleFile,
        fileName: sampleFile.name,
        fileSize: sampleFile.size,
        entries,
        entryMap,
        engineInfo,
        zipComment,
        loadedAt: Date.now(),
        isSample: true,
      });
      setPatches(new Map());
      setSelectedPath('assets/config/vehicles.json');
      setActiveTab('files');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to create sample APK.');
    } finally {
      setLoadingArchive(false);
    }
  };

  const handleApplyPatch = (patch: FilePatch) => {
    setPatches((prev) => {
      const next = new Map(prev);
      next.set(patch.path, patch);
      return next;
    });
  };

  const handleRevertPatch = (path: string) => {
    setPatches((prev) => {
      const next = new Map(prev);
      next.delete(path);
      return next;
    });
  };

  const handleClearAllPatches = () => {
    setPatches(new Map());
  };

  const handlePreviewTemplateIn3D = (item: TemplateItem) => {
    if (!item.studioPreset) return;
    const preset = item.studioPreset;
    const newId = `obj-${preset.presetId}-${Date.now().toString(36).slice(-4)}`;
    const newObj: StudioSceneObject = {
      id: newId,
      name: item.title,
      category: preset.category,
      presetId: preset.presetId,
      position: preset.category === 'interior' ? [0, 0, -0.3] : [0, 0, 0.35],
      rotation: [0, 22, 0],
      scale: 1,
      primaryColor: preset.primaryColor,
      secondaryColor: preset.secondaryColor,
      roughness: 0.3,
      metalness: preset.category === 'vehicle' ? 0.78 : 0.3,
      emissiveIntensity: 0.8,
      animation: preset.animation || 'idle',
      animationSpeed: 1,
      animationAmplitude: 1,
      visible: true,
    };

    setSceneObjects((prev) => {
      if (preset.category === 'interior') {
        return [newObj, ...prev.filter((o) => o.category !== 'interior')];
      }
      return [...prev, newObj];
    });
    setActiveTab('studio3d');
  };

  const patchCount = patches.size;

  const navItems: Array<{ id: WorkspaceTab; label: string; icon: React.ReactNode }> = [
    { id: 'files', label: 'Files', icon: <FolderArchive className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'studio3d', label: '3D Studio', icon: <Box className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'assets', label: 'Templates', icon: <LayoutTemplate className="h-3.5 w-3.5 shrink-0" /> },
    {
      id: 'build',
      label: patchCount > 0 ? `Build (${patchCount})` : 'Build',
      icon: <Hammer className="h-3.5 w-3.5 shrink-0" />,
    },
    { id: 'guide', label: 'Guide', icon: <BookOpen className="h-3.5 w-3.5 shrink-0" /> },
  ];

  // Contextual next-step guide bar info (toggleable in Settings)
  const hintInfo = (() => {
    if (!archive) {
      return {
        text: 'Step 1: Tap Import APK (or load Sample) to open game files, textures & 3D scene.',
        nextTab: 'studio3d' as WorkspaceTab,
        nextLabel: 'Open 3D Studio',
      };
    }
    if (activeTab === 'files') {
      return {
        text: 'Edit / Replace files or inspect Texture Photos · All edits auto-queue for Build.',
        nextTab: (patchCount > 0 ? 'build' : 'studio3d') as WorkspaceTab,
        nextLabel: patchCount > 0 ? `Build APK (${patchCount})` : '3D Studio',
      };
    }
    if (activeTab === 'studio3d') {
      return {
        text: 'Customize truck, driver enter/exit animation & cargo weight · Auto-syncs to APK.',
        nextTab: 'build' as WorkspaceTab,
        nextLabel: `Go to Build (${patchCount})`,
      };
    }
    if (activeTab === 'assets') {
      return {
        text: 'Add WebView dashboard, Google Play config, or HD maps directly into APK.',
        nextTab: 'build' as WorkspaceTab,
        nextLabel: `Build APK (${patchCount})`,
      };
    }
    if (activeTab === 'build') {
      return {
        text: `Exports save straight to Internal Storage / Download / ${downloadFolder || 'ApkForge'}.`,
        nextTab: 'files' as WorkspaceTab,
        nextLabel: 'Back to Files',
      };
    }
    return {
      text: 'Quick guide ready · Toggle hints anytime using the Settings icon.',
      nextTab: 'files' as WorkspaceTab,
      nextLabel: 'Open Files',
    };
  })();

  return (
    <div className="safe-area-shell flex h-screen flex-col overflow-hidden bg-white text-neutral-950 dark:bg-neutral-950 dark:text-neutral-100">
      {/* Strict 3-Zone Top Bar with Icons (Notch-Safe) */}
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-neutral-200 bg-white px-2.5 dark:border-neutral-800 dark:bg-neutral-950 sm:h-12 sm:px-4 md:gap-6">
        {/* Zone 1: APK Icon + Wordmark */}
        <button
          type="button"
          onClick={() => {
            if (archive) setActiveTab('files');
          }}
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap sm:text-base"
        >
          <Package className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <span>ApkForge</span>
        </button>

        {/* Zone 2: Clean Single-Line Nav Links with Icons */}
        <nav className="flex min-w-0 items-center gap-2.5 overflow-x-auto text-xs font-medium sm:gap-4 sm:text-sm md:gap-5">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative inline-flex shrink-0 items-center gap-1 py-1 transition-colors whitespace-nowrap ${
                  isActive
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-[9px] h-[2px] bg-blue-600 dark:bg-blue-500 sm:-bottom-[11px]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Settings + Theme + Import APK */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            title="Settings (Download folder & hints)"
            aria-label="Open settings"
            onClick={() => setShowSettings(true)}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-neutral-200 text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:border-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-white sm:h-8 sm:w-8"
          >
            <Settings className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          <button
            type="button"
            aria-label="Toggle color theme"
            onClick={() => setDarkMode((d) => !d)}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-neutral-200 text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:border-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-white sm:h-8 sm:w-8"
          >
            {darkMode ? <Sun className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <Moon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-neutral-950 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 whitespace-nowrap sm:px-3 sm:py-1.5"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Import APK</span>
            <span className="sm:hidden">APK</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="*/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportFile(f);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      {/* Optional Next-Step Workflow Guide Bar (On/Off in Settings) */}
      {showHints && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-blue-100 bg-blue-50/70 px-3 py-1 text-[11px] text-blue-900 dark:border-blue-900/40 dark:bg-blue-950/25 dark:text-blue-200">
          <span className="min-w-0 truncate">{hintInfo.text}</span>
          <button
            type="button"
            onClick={() => setActiveTab(hintInfo.nextTab)}
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-blue-700 hover:underline dark:text-blue-300 whitespace-nowrap"
          >
            {hintInfo.nextLabel}
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Main Workspace Area */}
      {!archive && (activeTab === 'files' || activeTab === 'build') ? (
        <WelcomeScreen
          isLoading={loadingArchive}
          error={importError}
          onImportFile={handleImportFile}
          onLoadSample={handleLoadSample}
        />
      ) : activeTab === 'files' && archive ? (
        <FilesWorkspace
          archive={archive}
          patches={patches}
          selectedPath={selectedPath}
          onSelectPath={setSelectedPath}
          onApplyPatch={handleApplyPatch}
          onRevertPatch={handleRevertPatch}
          onOpenIn3D={() => setActiveTab('studio3d')}
        />
      ) : activeTab === 'studio3d' ? (
        <Studio3DWorkspace
          objects={sceneObjects}
          onChangeObjects={setSceneObjects}
          onInjectPatch={handleApplyPatch}
          darkMode={darkMode}
          archive={archive}
          patches={patches}
          onOpenFileInEditor={(path) => {
            setSelectedPath(path);
            setActiveTab('files');
          }}
        />
      ) : activeTab === 'assets' ? (
        <TemplatesWorkspace
          onApplyPatch={handleApplyPatch}
          onPreviewIn3D={handlePreviewTemplateIn3D}
        />
      ) : activeTab === 'build' && archive ? (
        <BuildWorkspace
          archive={archive}
          patches={patches}
          onRevertPatch={handleRevertPatch}
          onClearAllPatches={handleClearAllPatches}
        />
      ) : activeTab === 'guide' ? (
        <GuideWorkspace onNavigate={setActiveTab} />
      ) : null}

      {/* Settings Modal (Hints Toggle, Android Download Folder, GitHub Update Info) */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-5 shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3 dark:border-neutral-800">
              <div className="flex items-center gap-2 text-sm font-semibold text-neutral-950 dark:text-white">
                <Settings className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                ApkForge Settings
              </div>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="rounded p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-950">
                <div>
                  <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                    Next-Step Guide Hints
                  </div>
                  <div className="mt-0.5 text-[11px] text-neutral-500">
                    Shows the compact workflow bar telling you what to do next.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={showHints}
                  onChange={(e) => setShowHints(e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
              </label>

              <div className="space-y-1.5">
                <label className="block font-semibold text-neutral-900 dark:text-neutral-100">
                  Android Downloads Subfolder
                </label>
                <p className="text-[11px] text-neutral-500">
                  Exports &amp; Extract All save into organized real subfolders under{' '}
                  <span className="font-mono">Internal Storage/Download/{downloadFolder || 'ApkForge'}/&lt;GameName&gt;_extracted/</span>.
                </p>
                <input
                  type="text"
                  value={downloadFolder}
                  onChange={(e) => setDownloadFolder(e.target.value)}
                  placeholder="ApkForge"
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 font-mono text-xs text-neutral-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-[11px] leading-relaxed text-neutral-600 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-400">
                <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                  Storage Mode: {isAndroidNativeApp() ? 'Android Native Downloads Active' : 'Web Browser Mode'}
                </div>
                <p className="mt-1">
                  If you installed an older APK before this update, rebuild via GitHub Actions and install the new APK to activate direct Downloads folder saving and Xiaomi notch safe-area padding.
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="rounded-md bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
