import React, { useState } from 'react';
import { Box, Car, Check, Home, Layers, Play, Plus, Sliders, User } from 'lucide-react';
import { TEMPLATE_LIBRARY } from '../lib/templatesCatalog';
import { FilePatch, TemplateItem } from '../types/workspace';
import { classifyFilePath } from '../lib/zipEngine';

interface TemplatesWorkspaceProps {
  onApplyPatch: (patch: FilePatch) => void;
  onPreviewIn3D: (item: TemplateItem) => void;
}

const FILTERS = [
  { id: 'all', label: 'All Packs' },
  { id: 'vehicle', label: 'Vehicles' },
  { id: 'character', label: 'Characters' },
  { id: 'interior', label: 'Interiors' },
  { id: 'animation', label: 'Animations' },
  { id: 'shader', label: 'Shaders' },
  { id: 'config', label: 'Configs' },
] as const;

function iconFor(cat: TemplateItem['category']) {
  switch (cat) {
    case 'vehicle':
      return <Car className="h-5 w-5 text-blue-600 dark:text-blue-400" />;
    case 'character':
      return <User className="h-5 w-5 text-blue-600 dark:text-blue-400" />;
    case 'interior':
      return <Home className="h-5 w-5 text-blue-600 dark:text-blue-400" />;
    case 'animation':
      return <Play className="h-5 w-5 text-blue-600 dark:text-blue-400" />;
    case 'shader':
      return <Layers className="h-5 w-5 text-blue-600 dark:text-blue-400" />;
    default:
      return <Sliders className="h-5 w-5 text-blue-600 dark:text-blue-400" />;
  }
}

export const TemplatesWorkspace: React.FC<TemplatesWorkspaceProps> = ({
  onApplyPatch,
  onPreviewIn3D,
}) => {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());

  const items = TEMPLATE_LIBRARY.filter((it) => filter === 'all' || it.category === filter);

  const handleAdd = (item: TemplateItem) => {
    const payload = item.buildPayload();
    onApplyPatch({
      path: payload.path,
      kind: 'added',
      data: payload.data,
      mimeType: payload.mimeType,
      note: payload.note,
      updatedAt: Date.now(),
      newSize: payload.data.byteLength,
      category: classifyFilePath(payload.path),
    });
    setAddedIds((prev) => new Set(prev).add(item.id));
  };

  return (
    <div className="flex-1 overflow-y-auto bg-white dark:bg-neutral-950">
      <div className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-200 pb-6 dark:border-neutral-800">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
              Templates &amp; Game Assets
            </h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              Inject ready-made vehicle setups, character rigs, interior layouts, animation clips, and GLSL shaders directly into your APK.
            </p>
          </div>

          <div className="flex flex-wrap gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === f.id
                    ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-800 dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const added = addedIds.has(item.id);
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-5 transition-colors hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/40 dark:hover:border-neutral-700"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    {iconFor(item.category)}
                    <span className="text-xs capitalize text-neutral-500 dark:text-neutral-400">
                      {item.category}
                    </span>
                  </div>
                  <h2 className="mt-3 text-sm font-semibold text-neutral-950 dark:text-white">
                    {item.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                    {item.summary}
                  </p>
                  <p className="mt-3 truncate font-mono text-[11px] text-neutral-400 dark:text-neutral-500">
                    {item.targetPath}
                  </p>
                </div>

                <div className="mt-5 flex items-center gap-2 border-t border-neutral-100 pt-4 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => handleAdd(item)}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      added
                        ? 'bg-green-600 text-white hover:bg-green-700'
                        : 'bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200'
                    }`}
                  >
                    {added ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    {added ? 'Added to APK' : 'Add to APK'}
                  </button>

                  {item.studioPreset && (
                    <button
                      type="button"
                      onClick={() => onPreviewIn3D(item)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-md border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800 whitespace-nowrap"
                    >
                      <Box className="h-3.5 w-3.5" />
                      3D
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
