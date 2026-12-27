import React, { useEffect, useRef, useState } from 'react';
import { Download, FlipHorizontal, RotateCw, Save, Upload, RotateCcw } from 'lucide-react';
import { formatBytes, saveBlobToDownloadsDirect } from '../lib/zipEngine';

interface TextureEditorProps {
  fileName: string;
  filePath: string;
  bytes: Uint8Array;
  onSave: (newBytes: Uint8Array, mimeType: string, note: string) => void;
}

export const TextureEditor: React.FC<TextureEditorProps> = ({
  fileName,
  filePath,
  bytes,
  onSave,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [dimensions, setDimensions] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [hue, setHue] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [decalText, setDecalText] = useState('');
  const [decalColor, setDecalColor] = useState('#ffffff');
  const [zoom, setZoom] = useState(1);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const loadImageFromBytes = (srcBytes: Uint8Array) => {
    setError(null);
    const ext = fileName.split('.').pop()?.toLowerCase() || 'png';
    const mime =
      ext === 'jpg' || ext === 'jpeg'
        ? 'image/jpeg'
        : ext === 'webp'
          ? 'image/webp'
          : ext === 'svg'
            ? 'image/svg+xml'
            : 'image/png';
    const blob = new Blob([srcBytes as unknown as BlobPart], { type: mime });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setDimensions({ w: img.naturalWidth, h: img.naturalHeight });
      URL.revokeObjectURL(url);
      renderCanvas(img, brightness, contrast, saturation, hue, flipX, rotation, decalText, decalColor);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError('This texture format cannot be decoded natively in the browser. Use Replace File to swap it directly.');
    };
    img.src = url;
  };

  const renderCanvas = (
    img: HTMLImageElement,
    b: number,
    c: number,
    s: number,
    h: number,
    fX: boolean,
    rot: number,
    text: string,
    textCol: string,
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const swap = rot % 180 !== 0;
    const w = swap ? img.naturalHeight : img.naturalWidth;
    const ht = swap ? img.naturalWidth : img.naturalHeight;
    canvas.width = w;
    canvas.height = ht;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, ht);
    ctx.save();
    ctx.translate(w / 2, ht / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(fX ? -1 : 1, 1);
    ctx.filter = `brightness(${b}%) contrast(${c}%) saturate(${s}%) hue-rotate(${h}deg)`;
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    ctx.restore();

    if (text.trim()) {
      const fontSize = Math.max(20, Math.round(Math.min(w, ht) * 0.12));
      ctx.save();
      ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, fontSize * 0.1);
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.strokeText(text, w / 2, ht / 2);
      ctx.fillStyle = textCol;
      ctx.fillText(text, w / 2, ht / 2);
      ctx.restore();
    }
  };

  useEffect(() => {
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setHue(0);
    setFlipX(false);
    setRotation(0);
    setDecalText('');
    setDirty(false);
    setSavedNotice(false);
    loadImageFromBytes(bytes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filePath, bytes]);

  useEffect(() => {
    if (imgRef.current) {
      renderCanvas(imgRef.current, brightness, contrast, saturation, hue, flipX, rotation, decalText, decalColor);
    }
  }, [brightness, contrast, saturation, hue, flipX, rotation, decalText, decalColor]);

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const out = new Uint8Array(await blob.arrayBuffer());
      onSave(out, 'image/png', `Edited texture ${fileName}`);
      setDirty(false);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    }, 'image/png');
  };

  const handleReplace = async (file: File) => {
    const out = new Uint8Array(await file.arrayBuffer());
    onSave(out, file.type || 'image/png', `Replaced with ${file.name}`);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleReset = () => {
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setHue(0);
    setFlipX(false);
    setRotation(0);
    setDecalText('');
    setDirty(false);
  };

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-4 py-2.5 dark:border-neutral-800">
        <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
          <span className="font-medium text-neutral-900 dark:text-neutral-100">{fileName}</span>
          {dimensions.w > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{dimensions.w} × {dimensions.h} px</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{formatBytes(bytes.byteLength)}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Replace
          </button>
          <button
            type="button"
            onClick={() => {
              canvasRef.current?.toBlob((b) => {
                if (b) saveBlobToDownloadsDirect(b, fileName).catch(() => {});
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <button
            type="button"
            disabled={!dirty && !decalText}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            {savedNotice ? 'Saved' : 'Apply to APK'}
          </button>
          <input
            ref={uploadRef}
            type="file"
            accept="*/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleReplace(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Editor Body */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Canvas Viewport */}
        <div className="checkerboard-bg flex min-h-[260px] flex-1 items-center justify-center overflow-auto p-6">
          {error ? (
            <div className="max-w-sm rounded-lg border border-neutral-200 bg-white p-5 text-center text-sm text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => uploadRef.current?.click()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white dark:bg-white dark:text-neutral-950"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Replacement Image
              </button>
            </div>
          ) : (
            <canvas
              ref={canvasRef}
              style={{
                maxWidth: zoom === 1 ? '100%' : 'none',
                maxHeight: zoom === 1 ? '100%' : 'none',
                transform: zoom !== 1 ? `scale(${zoom})` : undefined,
              }}
              className="rounded border border-neutral-300/60 shadow-sm dark:border-neutral-700"
            />
          )}
        </div>

        {/* Adjustments Pane */}
        <div className="w-full shrink-0 overflow-y-auto border-t border-neutral-200 bg-neutral-50/70 p-4 dark:border-neutral-800 dark:bg-neutral-900/50 lg:w-64 lg:border-l lg:border-t-0">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              Texture Controls
            </h3>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>

          <div className="mt-4 space-y-3.5 text-xs">
            <label className="block">
              <div className="mb-1 flex justify-between text-neutral-600 dark:text-neutral-400">
                <span>Brightness</span>
                <span className="font-mono tabular-nums">{brightness}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={200}
                value={brightness}
                onChange={(e) => {
                  setBrightness(Number(e.target.value));
                  setDirty(true);
                }}
                className="w-full accent-blue-600"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between text-neutral-600 dark:text-neutral-400">
                <span>Contrast</span>
                <span className="font-mono tabular-nums">{contrast}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={200}
                value={contrast}
                onChange={(e) => {
                  setContrast(Number(e.target.value));
                  setDirty(true);
                }}
                className="w-full accent-blue-600"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between text-neutral-600 dark:text-neutral-400">
                <span>Saturation</span>
                <span className="font-mono tabular-nums">{saturation}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={220}
                value={saturation}
                onChange={(e) => {
                  setSaturation(Number(e.target.value));
                  setDirty(true);
                }}
                className="w-full accent-blue-600"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between text-neutral-600 dark:text-neutral-400">
                <span>Hue Shift</span>
                <span className="font-mono tabular-nums">{hue}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                value={hue}
                onChange={(e) => {
                  setHue(Number(e.target.value));
                  setDirty(true);
                }}
                className="w-full accent-blue-600"
              />
            </label>

            <div className="grid grid-cols-2 gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => {
                  setFlipX((v) => !v);
                  setDirty(true);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-xs font-medium ${
                  flipX
                    ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                    : 'border-neutral-200 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200'
                }`}
              >
                <FlipHorizontal className="h-3.5 w-3.5" />
                Flip
              </button>
              <button
                type="button"
                onClick={() => {
                  setRotation((r) => (r + 90) % 360);
                  setDirty(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Rotate
              </button>
            </div>

            <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
              <span className="block font-medium text-neutral-700 dark:text-neutral-300">
                Stamp Decal / Text
              </span>
              <input
                type="text"
                placeholder="e.g. GT-09 or logo text"
                value={decalText}
                onChange={(e) => {
                  setDecalText(e.target.value);
                  setDirty(true);
                }}
                className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
              <label className="flex items-center justify-between text-neutral-600 dark:text-neutral-400">
                <span>Stamp Color</span>
                <input
                  type="color"
                  value={decalColor}
                  onChange={(e) => {
                    setDecalColor(e.target.value);
                    setDirty(true);
                  }}
                  className="h-6 w-10 rounded border border-neutral-300 bg-transparent dark:border-neutral-700"
                />
              </label>
            </div>

            <div className="space-y-1.5 border-t border-neutral-200 pt-3 dark:border-neutral-800">
              <span className="block text-neutral-600 dark:text-neutral-400">Preview Zoom</span>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { label: 'Fit', val: 1 },
                  { label: '1.5×', val: 1.5 },
                  { label: '2×', val: 2 },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setZoom(opt.val)}
                    className={`rounded-md border px-2 py-1 text-xs font-medium ${
                      zoom === opt.val
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-neutral-200 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
