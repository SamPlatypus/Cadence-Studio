import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ImagePlus,
  Lock,
  Music,
  Plus,
  SortAsc,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import type {
  CalloutType,
  ExportFps,
  FadeCurve,
  InspectorTab,
  KenBurnsDirection,
  LogoCorner,
  OverlayId,
  StudioPreset,
  StudioProject,
  TimelineBreakdown,
  TitlePosition,
  TitleStyle,
} from '../types/studio';
import { OVERLAY_REGISTRY } from '../engine/overlayRegistry';
import { generateChaptersText } from '../engine/timelineEngine';

interface InspectorPanelProps {
  project: StudioProject;
  breakdown: TimelineBreakdown;
  activeTab: InspectorTab;
  selectedSlideId: string | null;
  presets: StudioPreset[];
  onTabChange: (tab: InspectorTab) => void;
  onUpdateProject: (updater: (prev: StudioProject) => StudioProject) => void;
  onSelectSlide: (id: string) => void;
  onUploadSlides: (files: FileList | null) => void;
  onUploadPrimaryAudio: (file: File | null) => void;
  onUploadMusicAudio: (file: File | null) => void;
  onUploadLogo: (file: File | null) => void;
  onUploadOutro: (file: File | null) => void;
  onSortNatural: () => void;
  onMoveSlide: (from: number, to: number) => void;
  onDeleteSlide: (id: string) => void;
  onApplyPreset: (preset: StudioPreset) => void;
  onSavePreset: (name: string) => void;
  onNotify: (msg: string) => void;
}

const INSPECTOR_TABS: Array<{ id: InspectorTab; label: string }> = [
  { id: 'timing', label: 'Timing' },
  { id: 'media', label: 'Media' },
  { id: 'layers', label: 'Layers' },
  { id: 'audio', label: 'Audio' },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  project,
  breakdown,
  activeTab,
  selectedSlideId,
  presets,
  onTabChange,
  onUpdateProject,
  onSelectSlide,
  onUploadSlides,
  onUploadPrimaryAudio,
  onUploadMusicAudio,
  onUploadLogo,
  onUploadOutro,
  onSortNatural,
  onMoveSlide,
  onDeleteSlide,
  onApplyPreset,
  onSavePreset,
  onNotify,
}) => {
  const [newPresetName, setNewPresetName] = useState('');
  const selectedSlide =
    project.slides.find((s) => s.id === selectedSlideId) ?? project.slides[0] ?? null;

  const handleCopyChapters = async () => {
    const text = generateChaptersText(project.slides, breakdown, project.outroCard);
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Chapters copied to clipboard.');
    } catch {
      onNotify('Chapters generated — select and copy from the box.');
    }
  };

  return (
    <aside
      aria-label="Project inspector"
      className="w-full lg:w-[368px] xl:w-[388px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#252A33] bg-[#14171C] flex flex-col min-h-0"
    >
      {/* Inspector tabs */}
      <div
        role="tablist"
        aria-label="Inspector sections"
        className="flex border-b border-[#252A33] bg-[#111419] shrink-0"
      >
        {INSPECTOR_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              className={`flex-1 py-2.5 text-xs font-medium transition-colors border-b-2 cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'border-[#E07A3F] text-[#F5F7FA]'
                  : 'border-transparent text-[#9AA6B8] hover:text-[#E8ECF1]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
        {activeTab === 'timing' && (
          <>
            <div className="space-y-3.5">
              <h2 className="text-xs font-semibold text-[#E8ECF1]">Timing &amp; Export Controls</h2>

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <label htmlFor="tail-seconds" className="text-[#9AA6B8]">
                    Tail buffer after audio
                  </label>
                  <span className="font-mono tabular-nums text-[#F5F7FA]">
                    {project.timing.tailSeconds.toFixed(1)} s
                  </span>
                </div>
                <input
                  id="tail-seconds"
                  type="range"
                  min={0}
                  max={15}
                  step={0.5}
                  value={project.timing.tailSeconds}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      timing: { ...p.timing, tailSeconds: Number(e.target.value) },
                    }))
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <label htmlFor="crossfade-dur" className="text-[#9AA6B8]">
                    Crossfade duration
                  </label>
                  <span className="font-mono tabular-nums text-[#F5F7FA]">
                    {project.timing.fadeDuration.toFixed(1)} s
                  </span>
                </div>
                <input
                  id="crossfade-dur"
                  type="range"
                  min={0}
                  max={4}
                  step={0.1}
                  value={project.timing.fadeDuration}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      timing: { ...p.timing, fadeDuration: Number(e.target.value) },
                    }))
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <label htmlFor="fade-black-dur" className="text-[#9AA6B8]">
                    Fade-to-black &amp; audio out
                  </label>
                  <span className="font-mono tabular-nums text-[#F5F7FA]">
                    {project.timing.fadeToBlackDuration.toFixed(1)} s
                  </span>
                </div>
                <input
                  id="fade-black-dur"
                  type="range"
                  min={0}
                  max={6}
                  step={0.2}
                  value={project.timing.fadeToBlackDuration}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      timing: { ...p.timing, fadeToBlackDuration: Number(e.target.value) },
                    }))
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <label htmlFor="export-fps" className="text-[#9AA6B8] block">
                    Export frame rate
                  </label>
                  <select
                    id="export-fps"
                    value={project.timing.exportFps}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        timing: { ...p.timing, exportFps: Number(e.target.value) as ExportFps },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1] text-xs"
                  >
                    <option value={24}>24 fps</option>
                    <option value={25}>25 fps</option>
                    <option value={30}>30 fps</option>
                    <option value={60}>60 fps</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="fade-curve-timing" className="text-[#9AA6B8] block">
                    Audio fade curve
                  </label>
                  <select
                    id="fade-curve-timing"
                    value={project.audioSettings.fadeCurve}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        audioSettings: {
                          ...p.audioSettings,
                          fadeCurve: e.target.value as FadeCurve,
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1] text-xs"
                  >
                    <option value="s-curve">S-curve (Equal Power)</option>
                    <option value="exponential">Exponential</option>
                    <option value="linear">Linear</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Deterministic Timing Breakdown */}
            <div className="border-t border-[#252A33] pt-4 space-y-2">
              <h3 className="text-xs font-semibold text-[#E8ECF1]">Deterministic Breakdown</h3>
              <dl className="divide-y divide-[#1F242C] text-xs">
                <div className="flex justify-between py-1.5">
                  <dt className="text-[#9AA6B8]">Primary audio duration</dt>
                  <dd className="font-mono tabular-nums text-[#E8ECF1]">
                    {breakdown.audioDuration.toFixed(2)} s
                  </dd>
                </div>
                <div className="flex justify-between py-1.5">
                  <dt className="text-[#9AA6B8]">Tail buffer</dt>
                  <dd className="font-mono tabular-nums text-[#E8ECF1]">
                    +{breakdown.tailSeconds.toFixed(2)} s
                  </dd>
                </div>
                <div className="flex justify-between py-1.5">
                  <dt className="text-[#9AA6B8]">Total output duration</dt>
                  <dd
                    data-testid="total-duration-value"
                    className="font-mono tabular-nums font-semibold text-[#E07A3F]"
                  >
                    {breakdown.totalDuration.toFixed(2)} s
                  </dd>
                </div>
                <div className="flex justify-between py-1.5">
                  <dt className="text-[#9AA6B8]">Crossfade overlap</dt>
                  <dd
                    data-testid="overlap-value"
                    className="font-mono tabular-nums text-[#E8ECF1]"
                  >
                    {breakdown.overlap.toFixed(2)} s
                  </dd>
                </div>
                <div className="flex justify-between py-1.5">
                  <dt className="text-[#9AA6B8]">Base slide duration</dt>
                  <dd
                    data-testid="slide-duration-value"
                    className="font-mono tabular-nums text-[#E8ECF1]"
                  >
                    {breakdown.defaultSlideDuration.toFixed(2)} s
                  </dd>
                </div>
                {breakdown.outroDuration > 0 && (
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#9AA6B8]">Outro slot hold</dt>
                    <dd className="font-mono tabular-nums text-[#E8ECF1]">
                      {breakdown.outroDuration.toFixed(2)} s
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Quick Presets */}
            <div className="border-t border-[#252A33] pt-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-[#E8ECF1]">Presets</h3>
              <div className="space-y-1.5">
                {presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    className="w-full text-left px-3 py-2 rounded bg-[#1A1E25] hover:bg-[#232833] text-[#E8ECF1] flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="truncate pr-2">{preset.name}</span>
                    <span className="font-mono text-[10px] text-[#9AA6B8] tabular-nums shrink-0">
                      {preset.timing.exportFps}fps
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <label htmlFor="quick-preset-name" className="sr-only">
                  New preset name
                </label>
                <input
                  id="quick-preset-name"
                  type="text"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder="Preset name…"
                  className="flex-1 px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1] placeholder:text-[#6C7789] text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newPresetName.trim()) return;
                    onSavePreset(newPresetName.trim());
                    setNewPresetName('');
                  }}
                  className="px-3 py-1.5 rounded bg-[#252A33] hover:bg-[#323945] text-[#F5F7FA] font-medium whitespace-nowrap cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </>
        )}

        {activeTab === 'media' && (
          <>
            {/* Local file pickers */}
            <div className="space-y-2.5">
              <h2 className="text-xs font-semibold text-[#E8ECF1]">Local Media Inputs</h2>
              <div className="grid grid-cols-2 gap-2">
                <label className="px-2.5 py-2 rounded bg-[#1A1E25] hover:bg-[#232833] text-[#E8ECF1] flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                  <ImagePlus className="w-3.5 h-3.5 text-[#E07A3F]" />
                  <span>Add Slides</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    onChange={(e) => {
                      onUploadSlides(e.target.files);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
                <label className="px-2.5 py-2 rounded bg-[#1A1E25] hover:bg-[#232833] text-[#E8ECF1] flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                  <Music className="w-3.5 h-3.5 text-[#3E9B95]" />
                  <span>Voiceover</span>
                  <input
                    type="file"
                    accept="audio/wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/*"
                    onChange={(e) => {
                      onUploadPrimaryAudio(e.target.files?.[0] ?? null);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
              <div className="text-[11px] text-[#9AA6B8] flex justify-between px-0.5">
                <span className="truncate">{project.primaryAudio.name}</span>
                <span className="font-mono tabular-nums shrink-0 ml-2">
                  {project.primaryAudio.duration.toFixed(1)}s
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] hover:border-[#39414F] text-[#E8ECF1] flex items-center justify-center gap-1.5 cursor-pointer text-[11px]">
                  <Upload className="w-3 h-3" />
                  <span>Logo PNG</span>
                  <input
                    type="file"
                    accept="image/png,image/webp,image/svg+xml"
                    onChange={(e) => {
                      onUploadLogo(e.target.files?.[0] ?? null);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
                <label className="px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] hover:border-[#39414F] text-[#E8ECF1] flex items-center justify-center gap-1.5 cursor-pointer text-[11px]">
                  <Upload className="w-3 h-3" />
                  <span>Outro Card</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      onUploadOutro(e.target.files?.[0] ?? null);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {/* Slide Order */}
            <div className="border-t border-[#252A33] pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#E8ECF1]">
                  Slide Order ({project.slides.length})
                </h3>
                <button
                  type="button"
                  onClick={onSortNatural}
                  className="text-[11px] text-[#9AA6B8] hover:text-[#F5F7FA] flex items-center gap-1 cursor-pointer"
                >
                  <SortAsc className="w-3.5 h-3.5" />
                  <span>Natural Sort</span>
                </button>
              </div>

              <div className="space-y-1.5">
                {project.slides.map((slide, idx) => {
                  const seg = breakdown.segments[idx];
                  const active = selectedSlide?.id === slide.id;
                  return (
                    <div
                      key={slide.id}
                      className={`p-2 rounded flex items-center gap-2 border transition-colors ${
                        active
                          ? 'bg-[#1A1E25] border-[#E07A3F]'
                          : 'bg-[#0F1216] border-[#252A33] hover:border-[#39414F]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectSlide(slide.id)}
                        className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <img
                          src={slide.src}
                          alt={slide.name}
                          referrerPolicy="no-referrer"
                          className="w-11 h-7 rounded object-cover shrink-0 bg-[#1A1E25]"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-medium text-[#E8ECF1] truncate">
                            {slide.chapterLabel || slide.name}
                          </p>
                          <p className="text-[10px] font-mono tabular-nums text-[#9AA6B8]">
                            {seg ? `${seg.duration.toFixed(2)}s` : ''}
                            {slide.lockedDuration !== null ? ' · Locked' : ''}
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onMoveSlide(idx, idx - 1)}
                          disabled={idx === 0}
                          aria-label={`Move slide ${idx + 1} up`}
                          className="p-1 text-[#9AA6B8] hover:text-[#F5F7FA] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveSlide(idx, idx + 1)}
                          disabled={idx === project.slides.length - 1}
                          aria-label={`Move slide ${idx + 1} down`}
                          className="p-1 text-[#9AA6B8] hover:text-[#F5F7FA] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSlide(slide.id)}
                          disabled={project.slides.length <= 1}
                          aria-label={`Remove ${slide.name}`}
                          className="p-1 text-[#9AA6B8] hover:text-[#EF4444] disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Selected Slide Controls */}
            {selectedSlide && (
              <div className="border-t border-[#252A33] pt-4 space-y-3">
                <h3 className="text-xs font-semibold text-[#E8ECF1]">
                  Selected Slide: {selectedSlide.name}
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label htmlFor="insp-framing" className="text-[#9AA6B8] block">
                      Framing
                    </label>
                    <select
                      id="insp-framing"
                      value={selectedSlide.framing}
                      onChange={(e) =>
                        onUpdateProject((p) => ({
                          ...p,
                          slides: p.slides.map((s) =>
                            s.id === selectedSlide.id
                              ? { ...s, framing: e.target.value as 'fill' | 'fit' }
                              : s
                          ),
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1]"
                    >
                      <option value="fill">Fill (Center-crop)</option>
                      <option value="fit">Fit (Matte border)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="insp-matte" className="text-[#9AA6B8] block">
                      Matte color
                    </label>
                    <input
                      id="insp-matte"
                      type="color"
                      value={selectedSlide.matteColor}
                      onChange={(e) =>
                        onUpdateProject((p) => ({
                          ...p,
                          slides: p.slides.map((s) =>
                            s.id === selectedSlide.id ? { ...s, matteColor: e.target.value } : s
                          ),
                        }))
                      }
                      className="w-full h-[30px] rounded bg-[#0D0F12] border border-[#252A33] p-0.5 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="insp-kb" className="text-[#9AA6B8]">
                    Ken Burns slow motion
                  </label>
                  <input
                    id="insp-kb"
                    type="checkbox"
                    checked={selectedSlide.kenBurns}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        slides: p.slides.map((s) =>
                          s.id === selectedSlide.id ? { ...s, kenBurns: e.target.checked } : s
                        ),
                      }))
                    }
                    className="accent-[#E07A3F] w-4 h-4 cursor-pointer"
                  />
                </div>

                {selectedSlide.kenBurns && (
                  <div className="space-y-1">
                    <label htmlFor="insp-kb-dir" className="text-[#9AA6B8] block">
                      Motion direction
                    </label>
                    <select
                      id="insp-kb-dir"
                      value={selectedSlide.kenBurnsDir}
                      onChange={(e) =>
                        onUpdateProject((p) => ({
                          ...p,
                          slides: p.slides.map((s) =>
                            s.id === selectedSlide.id
                              ? { ...s, kenBurnsDir: e.target.value as KenBurnsDirection }
                              : s
                          ),
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1]"
                    >
                      <option value="in">Slow Zoom In</option>
                      <option value="out">Slow Zoom Out</option>
                      <option value="pan-left">Pan Left</option>
                      <option value="pan-right">Pan Right</option>
                    </select>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[#9AA6B8]">Duration lock</span>
                  <button
                    type="button"
                    onClick={() => {
                      const seg = breakdown.segments.find((s) => s.slideId === selectedSlide.id);
                      onUpdateProject((p) => ({
                        ...p,
                        slides: p.slides.map((s) =>
                          s.id === selectedSlide.id
                            ? {
                                ...s,
                                lockedDuration:
                                  s.lockedDuration === null
                                    ? Number((seg?.duration ?? 5).toFixed(2))
                                    : null,
                              }
                            : s
                        ),
                      }));
                    }}
                    className="px-2.5 py-1 rounded bg-[#1A1E25] hover:bg-[#232833] text-[#E8ECF1] flex items-center gap-1.5 cursor-pointer"
                  >
                    {selectedSlide.lockedDuration !== null ? (
                      <>
                        <Lock className="w-3 h-3 text-[#E07A3F]" />
                        <span>Locked ({selectedSlide.lockedDuration.toFixed(1)}s)</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3 h-3 text-[#9AA6B8]" />
                        <span>Auto</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'layers' && (
          <>
            {/* Logo Overlay */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#E8ECF1]">Logo Overlay</h2>
                <input
                  type="checkbox"
                  aria-label="Enable logo overlay"
                  checked={project.logo.enabled}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      logo: { ...p.logo, enabled: e.target.checked },
                    }))
                  }
                  className="accent-[#E07A3F] w-4 h-4 cursor-pointer"
                />
              </div>

              {project.logo.enabled && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label htmlFor="logo-corner" className="text-[#9AA6B8] block">
                        Corner
                      </label>
                      <select
                        id="logo-corner"
                        value={project.logo.corner}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            logo: { ...p.logo, corner: e.target.value as LogoCorner },
                          }))
                        }
                        className="w-full px-2 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1]"
                      >
                        <option value="bottom-right">Bottom right</option>
                        <option value="bottom-left">Bottom left</option>
                        <option value="top-right">Top right</option>
                        <option value="top-left">Top left</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="logo-scale" className="text-[#9AA6B8] block">
                        Scale ({Math.round(project.logo.scale * 100)}%)
                      </label>
                      <input
                        id="logo-scale"
                        type="range"
                        min={0.3}
                        max={1.8}
                        step={0.05}
                        value={project.logo.scale}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            logo: { ...p.logo, scale: Number(e.target.value) },
                          }))
                        }
                        className="studio-slider w-full mt-2"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label htmlFor="logo-pad-x" className="text-[#9AA6B8] block">
                        Pad X (px)
                      </label>
                      <input
                        id="logo-pad-x"
                        type="number"
                        min={0}
                        max={300}
                        value={project.logo.paddingX}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            logo: { ...p.logo, paddingX: Number(e.target.value) || 0 },
                          }))
                        }
                        className="w-full px-2 py-1 rounded bg-[#0D0F12] border border-[#252A33] font-mono tabular-nums text-[#E8ECF1]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="logo-pad-y" className="text-[#9AA6B8] block">
                        Pad Y (px)
                      </label>
                      <input
                        id="logo-pad-y"
                        type="number"
                        min={0}
                        max={300}
                        value={project.logo.paddingY}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            logo: { ...p.logo, paddingY: Number(e.target.value) || 0 },
                          }))
                        }
                        className="w-full px-2 py-1 rounded bg-[#0D0F12] border border-[#252A33] font-mono tabular-nums text-[#E8ECF1]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label htmlFor="logo-start" className="text-[#9AA6B8] block">
                        Start (s)
                      </label>
                      <input
                        id="logo-start"
                        type="number"
                        min={0}
                        step={0.5}
                        value={project.logo.startTime}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            logo: { ...p.logo, startTime: Math.max(0, Number(e.target.value) || 0) },
                          }))
                        }
                        className="w-full px-2 py-1 rounded bg-[#0D0F12] border border-[#252A33] font-mono tabular-nums text-[#E8ECF1]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="logo-dur" className="text-[#9AA6B8] block">
                        Duration (s)
                      </label>
                      <input
                        id="logo-dur"
                        type="number"
                        min={0.5}
                        step={0.5}
                        value={project.logo.duration}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            logo: { ...p.logo, duration: Math.max(0.5, Number(e.target.value) || 0.5) },
                          }))
                        }
                        className="w-full px-2 py-1 rounded bg-[#0D0F12] border border-[#252A33] font-mono tabular-nums text-[#E8ECF1]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <label htmlFor="logo-opacity" className="text-[#9AA6B8]">
                        Opacity
                      </label>
                      <span className="font-mono tabular-nums text-[#F5F7FA]">
                        {project.logo.opacity}%
                      </span>
                    </div>
                    <input
                      id="logo-opacity"
                      type="range"
                      min={10}
                      max={100}
                      value={project.logo.opacity}
                      onChange={(e) =>
                        onUpdateProject((p) => ({
                          ...p,
                          logo: { ...p.logo, opacity: Number(e.target.value) },
                        }))
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Modular Overlays Registry */}
            <div className="border-t border-[#252A33] pt-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-[#E8ECF1]">Modular Overlays</h3>
              <label htmlFor="overlay-select" className="sr-only">
                Choose visual overlay
              </label>
              <select
                id="overlay-select"
                value={project.overlay.id}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    overlay: { ...p.overlay, id: e.target.value as OverlayId },
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1]"
              >
                {OVERLAY_REGISTRY.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>

              {project.overlay.id !== 'none' && (
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <label htmlFor="overlay-intensity" className="text-[#9AA6B8]">
                      Intensity
                    </label>
                    <span className="font-mono tabular-nums text-[#F5F7FA]">
                      {project.overlay.intensity}%
                    </span>
                  </div>
                  <input
                    id="overlay-intensity"
                    type="range"
                    min={0}
                    max={100}
                    value={project.overlay.intensity}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        overlay: { ...p.overlay, intensity: Number(e.target.value) },
                      }))
                    }
                    className="studio-slider w-full"
                  />
                </div>
              )}
            </div>

            {/* Modular Title Card Layer */}
            <div className="border-t border-[#252A33] pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#E8ECF1]">Title Card Layer</h3>
                <input
                  type="checkbox"
                  aria-label="Enable title card"
                  checked={project.titleCard.enabled}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      titleCard: { ...p.titleCard, enabled: e.target.checked },
                    }))
                  }
                  className="accent-[#E07A3F] w-4 h-4 cursor-pointer"
                />
              </div>

              {project.titleCard.enabled && (
                <div className="space-y-2">
                  <input
                    type="text"
                    aria-label="Title card heading"
                    value={project.titleCard.title}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        titleCard: { ...p.titleCard, title: e.target.value },
                      }))
                    }
                    placeholder="Title"
                    className="w-full px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1]"
                  />
                  <input
                    type="text"
                    aria-label="Title card subtitle"
                    value={project.titleCard.subtitle}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        titleCard: { ...p.titleCard, subtitle: e.target.value },
                      }))
                    }
                    placeholder="Optional subtitle"
                    className="w-full px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Title card position"
                      value={project.titleCard.position}
                      onChange={(e) =>
                        onUpdateProject((p) => ({
                          ...p,
                          titleCard: { ...p.titleCard, position: e.target.value as TitlePosition },
                        }))
                      }
                      className="px-2 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1]"
                    >
                      <option value="bottom-left">Bottom left</option>
                      <option value="bottom-center">Bottom center</option>
                      <option value="bottom-right">Bottom right</option>
                      <option value="center">Center</option>
                      <option value="top-left">Top left</option>
                      <option value="top-center">Top center</option>
                      <option value="top-right">Top right</option>
                    </select>
                    <select
                      aria-label="Title card style"
                      value={project.titleCard.style}
                      onChange={(e) =>
                        onUpdateProject((p) => ({
                          ...p,
                          titleCard: { ...p.titleCard, style: e.target.value as TitleStyle },
                        }))
                      }
                      className="px-2 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1]"
                    >
                      <option value="modern-bar">Modern Bar</option>
                      <option value="editorial-serif">Editorial Serif</option>
                      <option value="lower-third">Lower Third</option>
                      <option value="frosted-card">Dark Card</option>
                      <option value="minimal-mono">Minimal Mono</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label htmlFor="tc-slide" className="text-[10px] text-[#9AA6B8] block">
                        Anchor
                      </label>
                      <select
                        id="tc-slide"
                        value={project.titleCard.slideIndex}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            titleCard: { ...p.titleCard, slideIndex: Number(e.target.value) },
                          }))
                        }
                        className="w-full px-1.5 py-1 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1]"
                      >
                        {project.slides.map((s, i) => (
                          <option key={s.id} value={i}>
                            Slide {i + 1}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="tc-start" className="text-[10px] text-[#9AA6B8] block">
                        Offset (s)
                      </label>
                      <input
                        id="tc-start"
                        type="number"
                        min={0}
                        step={0.2}
                        value={project.titleCard.startTime}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            titleCard: { ...p.titleCard, startTime: Number(e.target.value) || 0 },
                          }))
                        }
                        className="w-full px-1.5 py-1 rounded bg-[#0D0F12] border border-[#252A33] font-mono tabular-nums text-[#E8ECF1]"
                      />
                    </div>
                    <div>
                      <label htmlFor="tc-dur" className="text-[10px] text-[#9AA6B8] block">
                        Dur (s)
                      </label>
                      <input
                        id="tc-dur"
                        type="number"
                        min={0.5}
                        step={0.5}
                        value={project.titleCard.duration}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            titleCard: { ...p.titleCard, duration: Number(e.target.value) || 1 },
                          }))
                        }
                        className="w-full px-1.5 py-1 rounded bg-[#0D0F12] border border-[#252A33] font-mono tabular-nums text-[#E8ECF1]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Callout & Pointer Layer */}
            <div className="border-t border-[#252A33] pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#E8ECF1]">Callouts &amp; Pointers</h3>
                <input
                  type="checkbox"
                  aria-label="Enable callouts layer"
                  checked={project.callouts.enabled}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      callouts: { ...p.callouts, enabled: e.target.checked },
                    }))
                  }
                  className="accent-[#E07A3F] w-4 h-4 cursor-pointer"
                />
              </div>

              {project.callouts.enabled && (
                <div className="space-y-2">
                  {project.callouts.items.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded bg-[#0D0F12] border border-[#252A33] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <select
                          aria-label="Callout type"
                          value={item.type}
                          onChange={(e) =>
                            onUpdateProject((p) => ({
                              ...p,
                              callouts: {
                                ...p.callouts,
                                items: p.callouts.items.map((c) =>
                                  c.id === item.id
                                    ? { ...c, type: e.target.value as CalloutType }
                                    : c
                                ),
                              },
                            }))
                          }
                          className="px-2 py-1 rounded bg-[#14171C] border border-[#252A33] text-[#E8ECF1]"
                        >
                          <option value="circle">Circle highlight</option>
                          <option value="spotlight">Spotlight dim</option>
                          <option value="arrow">Pointer arrow</option>
                        </select>
                        <button
                          type="button"
                          aria-label="Delete callout"
                          onClick={() =>
                            onUpdateProject((p) => ({
                              ...p,
                              callouts: {
                                ...p.callouts,
                                items: p.callouts.items.filter((c) => c.id !== item.id),
                              },
                            }))
                          }
                          className="p-1 text-[#9AA6B8] hover:text-[#EF4444] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        aria-label="Callout label"
                        value={item.label}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            callouts: {
                              ...p.callouts,
                              items: p.callouts.items.map((c) =>
                                c.id === item.id ? { ...c, label: e.target.value } : c
                              ),
                            },
                          }))
                        }
                        placeholder="Optional label"
                        className="w-full px-2 py-1 rounded bg-[#14171C] border border-[#252A33] text-[#E8ECF1]"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          aria-label="Callout start time"
                          step={0.5}
                          min={0}
                          value={item.startTime}
                          onChange={(e) =>
                            onUpdateProject((p) => ({
                              ...p,
                              callouts: {
                                ...p.callouts,
                                items: p.callouts.items.map((c) =>
                                  c.id === item.id
                                    ? { ...c, startTime: Math.max(0, Number(e.target.value) || 0) }
                                    : c
                                ),
                              },
                            }))
                          }
                          className="px-2 py-1 rounded bg-[#14171C] border border-[#252A33] font-mono tabular-nums text-[#E8ECF1]"
                        />
                        <input
                          type="number"
                          aria-label="Callout end time"
                          step={0.5}
                          min={0.5}
                          value={item.endTime}
                          onChange={(e) =>
                            onUpdateProject((p) => ({
                              ...p,
                              callouts: {
                                ...p.callouts,
                                items: p.callouts.items.map((c) =>
                                  c.id === item.id
                                    ? { ...c, endTime: Math.max(0.5, Number(e.target.value) || 0.5) }
                                    : c
                                ),
                              },
                            }))
                          }
                          className="px-2 py-1 rounded bg-[#14171C] border border-[#252A33] font-mono tabular-nums text-[#E8ECF1]"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[10px] text-[#9AA6B8]">
                          X ({Math.round(item.x * 100)}%)
                          <input
                            type="range"
                            min={0.1}
                            max={0.9}
                            step={0.02}
                            value={item.x}
                            onChange={(e) =>
                              onUpdateProject((p) => ({
                                ...p,
                                callouts: {
                                  ...p.callouts,
                                  items: p.callouts.items.map((c) =>
                                    c.id === item.id ? { ...c, x: Number(e.target.value) } : c
                                  ),
                                },
                              }))
                            }
                            className="studio-slider w-full mt-1"
                          />
                        </label>
                        <label className="text-[10px] text-[#9AA6B8]">
                          Y ({Math.round(item.y * 100)}%)
                          <input
                            type="range"
                            min={0.1}
                            max={0.9}
                            step={0.02}
                            value={item.y}
                            onChange={(e) =>
                              onUpdateProject((p) => ({
                                ...p,
                                callouts: {
                                  ...p.callouts,
                                  items: p.callouts.items.map((c) =>
                                    c.id === item.id ? { ...c, y: Number(e.target.value) } : c
                                  ),
                                },
                              }))
                            }
                            className="studio-slider w-full mt-1"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProject((p) => ({
                        ...p,
                        callouts: {
                          ...p.callouts,
                          items: [
                            ...p.callouts.items,
                            {
                              id: `callout-${Date.now()}`,
                              type: 'circle',
                              startTime: 2,
                              endTime: 6,
                              x: 0.5,
                              y: 0.5,
                              radius: 0.14,
                              label: 'Key Detail',
                            },
                          ],
                        },
                      }))
                    }
                    className="w-full py-1.5 rounded bg-[#1A1E25] hover:bg-[#232833] text-[#E8ECF1] flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Callout</span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'audio' && (
          <>
            {/* Loudness Normalization */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#E8ECF1]">Loudness Normalization</h2>
                <input
                  type="checkbox"
                  aria-label="Enable loudness normalization"
                  checked={project.audioSettings.normalizeEnabled}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      audioSettings: { ...p.audioSettings, normalizeEnabled: e.target.checked },
                    }))
                  }
                  className="accent-[#E07A3F] w-4 h-4 cursor-pointer"
                />
              </div>

              {project.audioSettings.normalizeEnabled && (
                <div className="space-y-2.5">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProject((p) => ({
                          ...p,
                          audioSettings: { ...p.audioSettings, normalizeMode: 'lufs' },
                        }))
                      }
                      className={`flex-1 py-1.5 rounded text-xs font-medium cursor-pointer ${
                        project.audioSettings.normalizeMode === 'lufs'
                          ? 'bg-[#252A33] text-[#F5F7FA]'
                          : 'bg-[#0D0F12] text-[#9AA6B8]'
                      }`}
                    >
                      Target LUFS
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProject((p) => ({
                          ...p,
                          audioSettings: { ...p.audioSettings, normalizeMode: 'peak' },
                        }))
                      }
                      className={`flex-1 py-1.5 rounded text-xs font-medium cursor-pointer ${
                        project.audioSettings.normalizeMode === 'peak'
                          ? 'bg-[#252A33] text-[#F5F7FA]'
                          : 'bg-[#0D0F12] text-[#9AA6B8]'
                      }`}
                    >
                      Peak (-1 dBFS)
                    </button>
                  </div>

                  {project.audioSettings.normalizeMode === 'lufs' && (
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <label htmlFor="target-lufs" className="text-[#9AA6B8]">
                          Target loudness
                        </label>
                        <span className="font-mono tabular-nums text-[#F5F7FA]">
                          {project.audioSettings.targetLufs} LUFS
                        </span>
                      </div>
                      <input
                        id="target-lufs"
                        type="range"
                        min={-24}
                        max={-10}
                        step={1}
                        value={project.audioSettings.targetLufs}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            audioSettings: {
                              ...p.audioSettings,
                              targetLufs: Number(e.target.value),
                            },
                          }))
                        }
                        className="studio-slider w-full"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Background Music Lane */}
            <div className="border-t border-[#252A33] pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#E8ECF1]">Background Music Lane</h3>
                <input
                  type="checkbox"
                  aria-label="Enable background music"
                  checked={project.bgMusic.enabled}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      bgMusic: { ...p.bgMusic, enabled: e.target.checked },
                    }))
                  }
                  className="accent-[#3E9B95] w-4 h-4 cursor-pointer"
                />
              </div>

              <label className="w-full py-2 px-3 rounded bg-[#1A1E25] hover:bg-[#232833] text-[#E8ECF1] flex items-center justify-center gap-1.5 cursor-pointer">
                <Music className="w-3.5 h-3.5 text-[#3E9B95]" />
                <span>Pick Local Music Track</span>
                <input
                  type="file"
                  accept="audio/wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/*"
                  onChange={(e) => {
                    onUploadMusicAudio(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>

              <p className="text-[11px] text-[#9AA6B8] truncate">
                {project.bgMusic.name} · auto-loop/trim to {breakdown.totalDuration.toFixed(1)}s
              </p>

              <div className="space-y-1">
                <div className="flex justify-between">
                  <label htmlFor="music-vol" className="text-[#9AA6B8]">
                    Music volume
                  </label>
                  <span className="font-mono tabular-nums text-[#F5F7FA]">
                    {project.bgMusic.volume}%
                  </span>
                </div>
                <input
                  id="music-vol"
                  type="range"
                  min={0}
                  max={100}
                  value={project.bgMusic.volume}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      bgMusic: { ...p.bgMusic, volume: Number(e.target.value) },
                    }))
                  }
                  className="studio-slider w-full"
                />
              </div>
            </div>

            {/* Chapter Export */}
            <div className="border-t border-[#252A33] pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#E8ECF1]">Chapters (MM:SS)</h3>
                <button
                  type="button"
                  onClick={() => void handleCopyChapters()}
                  className="px-2.5 py-1 rounded bg-[#252A33] hover:bg-[#323945] text-[#F5F7FA] flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy Chapters</span>
                </button>
              </div>
              <pre className="p-2.5 rounded bg-[#0D0F12] border border-[#252A33] font-mono text-[11px] text-[#9AA6B8] whitespace-pre-wrap tabular-nums">
                {generateChaptersText(project.slides, breakdown, project.outroCard)}
              </pre>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
