import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Pause, Play, Upload, Volume2 } from 'lucide-react';
import { formatBytes, saveBlobToDownloadsDirect } from '../lib/zipEngine';

interface AudioEditorProps {
  fileName: string;
  bytes: Uint8Array;
  onReplace: (newBytes: Uint8Array, mimeType: string, note: string) => void;
}

export const AudioEditor: React.FC<AudioEditorProps> = ({ fileName, bytes, onReplace }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [decodeErr, setDecodeErr] = useState(false);

  const mime = useMemo(() => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    if (ext === 'mp3') return 'audio/mpeg';
    if (ext === 'ogg') return 'audio/ogg';
    if (ext === 'm4a' || ext === 'aac') return 'audio/mp4';
    if (ext === 'flac') return 'audio/flac';
    return 'audio/wav';
  }, [fileName]);

  const objectUrl = useMemo(() => {
    const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
    return URL.createObjectURL(blob);
  }, [bytes, mime]);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDecodeErr(false);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  // Lightweight deterministic waveform bar heights computed from raw bytes
  const waveformBars = useMemo(() => {
    const bars = 64;
    const step = Math.max(1, Math.floor(bytes.byteLength / bars));
    const result: number[] = [];
    for (let i = 0; i < bars; i++) {
      let sum = 0;
      const start = Math.min(bytes.byteLength - 1, 44 + i * step);
      const count = Math.min(24, Math.max(1, bytes.byteLength - start));
      for (let j = 0; j < count; j++) {
        sum += Math.abs(bytes[start + j] - 128);
      }
      const norm = Math.min(1, sum / (count * 90));
      result.push(Math.max(0.12, norm));
    }
    return result;
  }, [bytes]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      el.play().catch(() => setDecodeErr(true));
    }
  };

  const progress = duration > 0 ? currentTime / duration : 0;

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-4 py-2.5 dark:border-neutral-800">
        <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
          <span className="font-medium text-neutral-900 dark:text-neutral-100">{fileName}</span>
          <span aria-hidden="true">·</span>
          <span>{mime}</span>
          <span aria-hidden="true">·</span>
          <span>{formatBytes(bytes.byteLength)}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Replace Audio
          </button>
          <button
            type="button"
            onClick={() => {
              const b = new Blob([bytes as unknown as BlobPart], { type: mime });
              saveBlobToDownloadsDirect(b, fileName).catch(() => {});
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <input
            ref={uploadRef}
            type="file"
            accept="*/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                const buf = new Uint8Array(await f.arrayBuffer());
                onReplace(buf, f.type || 'audio/wav', `Replaced audio with ${f.name}`);
              }
              e.target.value = '';
            }}
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center p-8">
        <div className="w-full max-w-xl rounded-xl border border-neutral-200 bg-neutral-50/70 p-6 dark:border-neutral-800 dark:bg-neutral-900/50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                disabled={decodeErr}
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-neutral-950 text-white hover:bg-neutral-800 disabled:opacity-40 dark:bg-white dark:text-neutral-950"
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <div>
                <p className="text-sm font-medium text-neutral-950 dark:text-white">{fileName}</p>
                <p className="text-xs text-neutral-500 tabular-nums">
                  {currentTime.toFixed(2)}s / {duration > 0 ? duration.toFixed(2) : '—'}s
                </p>
              </div>
            </div>
            <Volume2 className="h-4 w-4 text-neutral-400" />
          </div>

          <div className="mt-6 flex h-24 items-end gap-[3px]">
            {waveformBars.map((h, i) => {
              const active = i / waveformBars.length <= progress;
              return (
                <div
                  key={i}
                  onClick={() => {
                    if (audioRef.current && duration > 0) {
                      audioRef.current.currentTime = (i / waveformBars.length) * duration;
                    }
                  }}
                  style={{ height: `${Math.round(h * 100)}%` }}
                  className={`flex-1 cursor-pointer rounded-sm transition-colors ${
                    active ? 'bg-blue-600 dark:bg-blue-500' : 'bg-neutral-300 dark:bg-neutral-700'
                  }`}
                />
              );
            })}
          </div>

          {decodeErr && (
            <p className="mt-4 text-xs text-amber-700 dark:text-amber-400">
              Engine-proprietary audio container (.fsb/.bank) or unsupported codec. You can still replace this entry directly with any file.
            </p>
          )}

          <audio
            ref={audioRef}
            src={objectUrl}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onError={() => setDecodeErr(true)}
          />
        </div>
      </div>
    </div>
  );
};
