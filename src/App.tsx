/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Moon, Sun, Upload } from 'lucide-react';
import {
  FilePatch,
  LoadedArchive,
  StudioSceneObject,
  TemplateItem,
  WorkspaceTab,
} from './types/workspace';
import { parseZipArchive } from './lib/zipEngine';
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

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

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

  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'files', label: 'Files' },
    { id: 'studio3d', label: '3D Studio' },
    { id: 'assets', label: 'Templates' },
    { id: 'build', label: patchCount > 0 ? `Build (${patchCount})` : 'Build' },
    { id: 'guide', label: 'Guide' },
  ];

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-white text-neutral-950 dark:bg-neutral-950 dark:text-neutral-100">
      {/* Strict 3-Zone Top Bar (Compact on Mobile Landscape) */}
      <header className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-neutral-200 bg-white px-3 dark:border-neutral-800 dark:bg-neutral-950 sm:h-12 md:gap-6 md:px-5">
        {/* Zone 1: Single-line Wordmark */}
        <button
          type="button"
          onClick={() => {
            if (archive) setActiveTab('files');
          }}
          className="text-sm font-bold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap shrink-0 sm:text-base"
        >
          ApkForge
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="flex min-w-0 items-center gap-3 overflow-x-auto text-xs font-medium sm:text-sm md:gap-6">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-neutral-950 dark:text-white'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-[9px] h-[2px] bg-blue-600 dark:bg-blue-500 sm:-bottom-[11px]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme Switch + Primary Import Action */}
        <div className="flex items-center gap-2 shrink-0">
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 whitespace-nowrap shrink-0 sm:px-3.5 sm:py-1.5"
          >
            <Upload className="h-3.5 w-3.5" />
            Import APK
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".apk"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportFile(f);
              e.target.value = '';
            }}
          />
        </div>
      </header>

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
    </div>
  );
}
