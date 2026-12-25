import React, { useState } from 'react';
import {
  Copy,
  Download,
  FolderOpen,
  Monitor,
  Save,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AspectRatioMode,
  StudioPreset,
  StudioProject,
  TimelineBreakdown,
} from '../types/studio';
import { triggerDownload, type ExportProgress } from '../engine/videoExporter';
import { ANDROID_ENGINE_FILES } from '../data/androidEngineFiles';

interface ExportViewProps {
  project: StudioProject;
  breakdown: TimelineBreakdown;
  presets: StudioPreset[];
  exportProgress: ExportProgress | null;
  onStartExport: (aspect: AspectRatioMode) => void;
  onCancelExport: () => void;
  onApplyPreset: (preset: StudioPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onSaveBundle: (includeAssets: boolean) => void;
  onOpenBundle: (file: File | null) => void;
}

export const ExportView: React.FC<ExportViewProps> = ({
  project,
  breakdown,
  presets,
  exportProgress,
  onStartExport,
  onCancelExport,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  onSaveBundle,
  onOpenBundle,
}) => {
  const [presetName, setPresetName] = useState('');
  const [includeAssets, setIncludeAssets] = useState(true);
  const [selectedAndroidFileId, setSelectedAndroidFileId] = useState(ANDROID_ENGINE_FILES[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedAndroidFile =
    ANDROID_ENGINE_FILES.find((f) => f.id === selectedAndroidFileId) ?? ANDROID_ENGINE_FILES[0];

  const handleCopyAndroidFile = async () => {
    try {
      await navigator.clipboard.writeText(selectedAndroidFile.content);
      setCopiedId(selectedAndroidFile.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API may be restricted in headless contexts
    }
  };

  const isRendering =
    exportProgress !== null &&
    (exportProgress.phase === 'preparing' ||
      exportProgress.phase === 'rendering' ||
      exportProgress.phase === 'finalizing');

  return (
    <main className="flex-1 overflow-y-auto bg-[#0D0F12] p-5 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="border-b border-[#252A33] pb-5">
          <h1 className="text-xl font-semibold text-[#F5F7FA] tracking-tight">
            Export, Presets &amp; Portable Project Bundle
          </h1>
          <p className="text-sm text-[#9AA6B8] mt-1">
            Rendered locally inside your browser with zero cloud uploads. Verify exact timing breakdown before exporting.
          </p>
        </div>

        {/* Dedicated 9:16 and 16:9 Export Buttons */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="p-6 rounded-lg bg-[#14171C] border border-[#252A33] flex flex-col justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-md bg-[#1A1E25] border border-[#252A33] flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5 text-[#E07A3F]" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#F5F7FA]">
                  Vertical Video (9:16)
                </h2>
                <p className="text-xs text-[#9AA6B8] mt-1 tabular-nums">
                  1080 × 1920 · {project.timing.exportFps} fps · {breakdown.totalDuration.toFixed(2)} s
                </p>
                <p className="text-xs text-[#6C7789] mt-1.5">
                  Formatted for mobile reels, shorts, and portrait course lessons.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isRendering}
              onClick={() => onStartExport('9:16')}
              className="w-full py-2.5 px-4 rounded-md bg-[#E07A3F] hover:bg-[#EB8B52] disabled:opacity-50 text-[#0D0F12] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export Vertical (9:16)</span>
            </button>
          </div>

          <div className="p-6 rounded-lg bg-[#14171C] border border-[#252A33] flex flex-col justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-md bg-[#1A1E25] border border-[#252A33] flex items-center justify-center shrink-0">
                <Monitor className="w-5 h-5 text-[#3E9B95]" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#F5F7FA]">
                  Widescreen Video (16:9)
                </h2>
                <p className="text-xs text-[#9AA6B8] mt-1 tabular-nums">
                  1920 × 1080 · {project.timing.exportFps} fps · {breakdown.totalDuration.toFixed(2)} s
                </p>
                <p className="text-xs text-[#6C7789] mt-1.5">
                  Formatted for course modules, desktop presentations, and landscape video.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isRendering}
              onClick={() => onStartExport('16:9')}
              className="w-full py-2.5 px-4 rounded-md bg-[#E8ECF1] hover:bg-white disabled:opacity-50 text-[#0D0F12] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export Widescreen (16:9)</span>
            </button>
          </div>
        </div>

        {/* Live Render Progress */}
        {exportProgress && (
          <div
            aria-live="polite"
            className="p-5 rounded-lg bg-[#14171C] border border-[#323945] space-y-3"
          >
            <div className="flex items-center justify-between gap-4 text-xs">
              <span className="font-medium text-[#F5F7FA]">{exportProgress.message}</span>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono tabular-nums text-[#E07A3F]">
                  {Math.round(exportProgress.progress * 100)}%
                </span>
                {isRendering && (
                  <button
                    type="button"
                    onClick={onCancelExport}
                    className="px-2.5 py-1 rounded border border-[#39414F] text-[#E8ECF1] hover:bg-[#1F242C] flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Cancel</span>
                  </button>
                )}
              </div>
            </div>
            <div className="h-2 w-full rounded-full bg-[#0D0F12] overflow-hidden">
              <div
                style={{ width: `${Math.round(exportProgress.progress * 100)}%` }}
                className="h-full bg-[#E07A3F] transition-all duration-150"
              />
            </div>
          </div>
        )}

        {/* Exact Pre-Export Timing Verification */}
        <section className="p-6 rounded-lg bg-[#14171C] border border-[#252A33] space-y-4">
          <h2 className="text-sm font-semibold text-[#F5F7FA]">
            Pre-Export Timing Verification
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div className="space-y-1">
              <p className="text-[#9AA6B8]">Primary Audio</p>
              <p className="text-lg font-mono tabular-nums text-[#F5F7FA]">
                {breakdown.audioDuration.toFixed(2)}s
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[#9AA6B8]">Total Duration</p>
              <p className="text-lg font-mono tabular-nums text-[#E07A3F]">
                {breakdown.totalDuration.toFixed(2)}s
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[#9AA6B8]">Crossfade Overlap</p>
              <p className="text-lg font-mono tabular-nums text-[#F5F7FA]">
                {breakdown.overlap.toFixed(2)}s
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[#9AA6B8]">Base Slide Duration</p>
              <p className="text-lg font-mono tabular-nums text-[#F5F7FA]">
                {breakdown.defaultSlideDuration.toFixed(2)}s
              </p>
            </div>
          </div>
          <p className="text-xs text-[#6C7789] font-mono tabular-nums">
            Formula: totalDuration = audioDuration ({breakdown.audioDuration.toFixed(2)}) + tailSeconds ({breakdown.tailSeconds.toFixed(2)}) = {breakdown.totalDuration.toFixed(2)}s · fade-to-black starts at {breakdown.fadeToBlackStart.toFixed(2)}s ({project.audioSettings.fadeCurve})
          </p>
        </section>

        {/* Bottom 2-column: Presets + Portable Project Bundle */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="p-6 rounded-lg bg-[#14171C] border border-[#252A33] space-y-4 text-xs">
            <h2 className="text-sm font-semibold text-[#F5F7FA]">Reusable Presets</h2>
            <p className="text-[#9AA6B8]">
              Saves logo placement, padding, scale, opacity, logo window, tail buffer, crossfade, fade-to-black, fps, fade curve, music volume, loudness target, overlay, and title style.
            </p>
            <div className="flex gap-2">
              <label htmlFor="export-preset-name" className="sr-only">
                Preset name
              </label>
              <input
                id="export-preset-name"
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Name this preset…"
                className="flex-1 px-3 py-2 rounded bg-[#0D0F12] border border-[#252A33] text-[#F5F7FA] placeholder:text-[#6C7789]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!presetName.trim()) return;
                  onSavePreset(presetName.trim());
                  setPresetName('');
                }}
                className="px-3.5 py-2 rounded bg-[#252A33] hover:bg-[#323945] text-[#F5F7FA] font-medium cursor-pointer"
              >
                Save Current
              </button>
            </div>
            <div className="divide-y divide-[#1F242C]">
              {presets.map((preset) => (
                <div
                  key={preset.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[#E8ECF1] font-medium truncate">{preset.name}</p>
                    <p className="text-[11px] text-[#6C7789] font-mono tabular-nums">
                      {preset.timing.exportFps}fps · tail {preset.timing.tailSeconds}s · {preset.audioSettings.fadeCurve}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onApplyPreset(preset)}
                      className="px-2.5 py-1 rounded bg-[#1A1E25] hover:bg-[#232833] text-[#E8ECF1] cursor-pointer"
                    >
                      Apply
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete preset ${preset.name}`}
                      onClick={() => onDeletePreset(preset.id)}
                      className="p-1.5 rounded hover:bg-[#2A1919] text-[#9AA6B8] hover:text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="p-6 rounded-lg bg-[#14171C] border border-[#252A33] space-y-4 text-xs">
            <h2 className="text-sm font-semibold text-[#F5F7FA]">
              Portable Project Bundle
            </h2>
            <p className="text-[#9AA6B8]">
              Archive and restore all settings, slide timing locks, callouts, captions, and optionally embedded media assets as a single offline JSON bundle file.
            </p>
            <label className="flex items-center gap-2 text-[#E8ECF1] cursor-pointer">
              <input
                type="checkbox"
                checked={includeAssets}
                onChange={(e) => setIncludeAssets(e.target.checked)}
                className="accent-[#E07A3F] w-4 h-4"
              />
              <span>Embed slide, logo, and audio data inside bundle</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => onSaveBundle(includeAssets)}
                className="py-2.5 px-4 rounded bg-[#1A1E25] hover:bg-[#232833] border border-[#252A33] text-[#F5F7FA] font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4 text-[#E07A3F]" />
                <span>Save Project Bundle</span>
              </button>
              <label className="py-2.5 px-4 rounded bg-[#1A1E25] hover:bg-[#232833] border border-[#252A33] text-[#F5F7FA] font-medium flex items-center justify-center gap-2 cursor-pointer">
                <FolderOpen className="w-4 h-4 text-[#3E9B95]" />
                <span>Open Project Bundle</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => {
                    onOpenBundle(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>
            </div>
          </section>
        </div>

        {/* Native Android Media3 Transformer + MediaCodec + Foreground Service Module */}
        <section className="p-6 rounded-lg bg-[#14171C] border border-[#252A33] space-y-5 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1F242C] pb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#F5F7FA]">
                Android Media3 Rendering Engine (Kotlin)
              </h2>
              <p className="text-[#9AA6B8] mt-1">
                Drop-in native H.264 / AAC MP4 export module using Media3 Transformer, MediaCodec, SAF output streaming, and an Android 15 mediaProcessing Foreground Service. Zero internet permission.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  JSON.stringify(
                    ANDROID_ENGINE_FILES.map(({ path, content }) => ({ path, content })),
                    null,
                    2
                  ),
                  'cadence-android-media3-engine.json',
                  'application/json'
                )
              }
              className="px-3.5 py-2 rounded-md bg-[#252A33] hover:bg-[#323945] text-[#F5F7FA] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Module JSON</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="space-y-1.5">
              {ANDROID_ENGINE_FILES.map((file) => {
                const active = file.id === selectedAndroidFile.id;
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => setSelectedAndroidFileId(file.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-md border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1A1E25] border-[#E07A3F] text-[#F5F7FA]'
                        : 'bg-[#0D0F12] border-[#252A33] text-[#9AA6B8] hover:text-[#E8ECF1] hover:border-[#39414F]'
                    }`}
                  >
                    <p className="font-mono text-[11px] font-medium truncate">{file.filename}</p>
                    <p className="text-[11px] text-[#6C7789] mt-0.5 line-clamp-2">{file.summary}</p>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-2 flex flex-col rounded-md bg-[#0A0C0F] border border-[#252A33] overflow-hidden min-h-[360px]">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2 border-b border-[#1F242C] bg-[#111419]">
                <span className="font-mono text-[11px] text-[#9AA6B8] truncate">
                  {selectedAndroidFile.path}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyAndroidFile()}
                    className="px-2.5 py-1 rounded bg-[#1A1E25] hover:bg-[#232833] text-[#E8ECF1] flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedId === selectedAndroidFile.id ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        selectedAndroidFile.content,
                        selectedAndroidFile.filename,
                        'text/plain;charset=utf-8'
                      )
                    }
                    className="px-2.5 py-1 rounded bg-[#E07A3F] hover:bg-[#EB8B52] text-[#0D0F12] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download</span>
                  </button>
                </div>
              </div>
              <pre className="p-4 font-mono text-[11px] leading-relaxed text-[#CBD5E1] overflow-auto max-h-[680px] flex-1">
                {selectedAndroidFile.content}
              </pre>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};
