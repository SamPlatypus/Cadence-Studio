import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  GripVertical,
  ImagePlus,
  Lock,
  SortAsc,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import type {
  FramingMode,
  KenBurnsDirection,
  StudioProject,
  TimelineBreakdown,
} from '../types/studio';

interface SlidesViewProps {
  project: StudioProject;
  breakdown: TimelineBreakdown;
  onUpdateProject: (updater: (prev: StudioProject) => StudioProject) => void;
  onUploadSlides: (files: FileList | null) => void;
  onUploadOutro: (file: File | null) => void;
  onSortNatural: () => void;
  onMoveSlide: (from: number, to: number) => void;
  onDeleteSlide: (id: string) => void;
  onResetLocks: () => void;
}

export const SlidesView: React.FC<SlidesViewProps> = ({
  project,
  breakdown,
  onUpdateProject,
  onUploadSlides,
  onUploadOutro,
  onSortNatural,
  onMoveSlide,
  onDeleteSlide,
  onResetLocks,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const lockedCount = project.slides.filter((s) => s.lockedDuration !== null).length;

  return (
    <main className="flex-1 overflow-y-auto bg-[#0D0F12] p-5 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header bar */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#252A33] pb-5">
          <div>
            <h1 className="text-xl font-semibold text-[#F5F7FA] tracking-tight">
              Storyboard &amp; Slide Framing
            </h1>
            <p className="text-sm text-[#9AA6B8] mt-1 tabular-nums">
              {project.slides.length} slides · {breakdown.totalDuration.toFixed(2)}s total ·{' '}
              {breakdown.overlap.toFixed(2)}s overlap · {breakdown.defaultSlideDuration.toFixed(2)}s base duration
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {lockedCount > 0 && (
              <button
                type="button"
                onClick={onResetLocks}
                className="px-3 py-2 rounded-md border border-[#252A33] hover:border-[#39414F] text-xs font-medium text-[#E8ECF1] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Unlock All ({lockedCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSortNatural}
              className="px-3 py-2 rounded-md border border-[#252A33] hover:border-[#39414F] text-xs font-medium text-[#E8ECF1] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <SortAsc className="w-3.5 h-3.5" />
              <span>Natural Sort</span>
            </button>
            <label className="px-3.5 py-2 rounded-md bg-[#E07A3F] hover:bg-[#EB8B52] text-[#0D0F12] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              <ImagePlus className="w-3.5 h-3.5" />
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
          </div>
        </div>

        {/* Slides grid with drag-and-drop */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {project.slides.map((slide, idx) => {
            const seg = breakdown.segments[idx];
            const isOver = dragOverIndex === idx && dragIndex !== idx;
            return (
              <article
                key={slide.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverIndex(idx);
                }}
                onDragLeave={() => setDragOverIndex(null)}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== idx) {
                    onMoveSlide(dragIndex, idx);
                  }
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                className={`bg-[#14171C] border rounded-lg overflow-hidden flex flex-col transition-colors ${
                  isOver ? 'border-[#E07A3F]' : 'border-[#252A33]'
                }`}
              >
                {/* Thumbnail */}
                <div className="relative aspect-video bg-black overflow-hidden">
                  <img
                    src={slide.src}
                    alt={slide.name}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full ${
                      slide.framing === 'fit' ? 'object-contain' : 'object-cover'
                    }`}
                    style={slide.framing === 'fit' ? { backgroundColor: slide.matteColor } : undefined}
                  />
                  <div className="absolute inset-x-0 top-0 px-2.5 pt-2 pb-5 bg-gradient-to-b from-black/85 via-black/45 to-transparent flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-[#F5F7FA] tabular-nums">
                      <GripVertical className="w-3.5 h-3.5 text-[#CBD5E1] cursor-grab" />
                      Slide {idx + 1}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#E8ECF1]">
                      {seg ? `${seg.startTime.toFixed(1)}s – ${seg.endTime.toFixed(1)}s` : ''}
                    </span>
                  </div>
                </div>

                {/* Metadata & Controls */}
                <div className="p-4 space-y-3 text-xs flex-1 flex flex-col">
                  <div>
                    <label htmlFor={`chapter-${slide.id}`} className="text-[11px] text-[#9AA6B8] block mb-1">
                      Chapter label
                    </label>
                    <input
                      id={`chapter-${slide.id}`}
                      type="text"
                      value={slide.chapterLabel}
                      onChange={(e) =>
                        onUpdateProject((p) => ({
                          ...p,
                          slides: p.slides.map((s) =>
                            s.id === slide.id ? { ...s, chapterLabel: e.target.value } : s
                          ),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#F5F7FA]"
                    />
                    <p className="text-[11px] text-[#6C7789] truncate mt-1">{slide.name}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor={`frame-${slide.id}`} className="text-[11px] text-[#9AA6B8] block mb-1">
                        Framing mode
                      </label>
                      <select
                        id={`frame-${slide.id}`}
                        value={slide.framing}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            slides: p.slides.map((s) =>
                              s.id === slide.id
                                ? { ...s, framing: e.target.value as FramingMode }
                                : s
                            ),
                          }))
                        }
                        className="w-full px-2 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1]"
                      >
                        <option value="fill">Fill (Crop)</option>
                        <option value="fit">Fit (Matte)</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor={`matte-${slide.id}`} className="text-[11px] text-[#9AA6B8] block mb-1">
                        Matte color
                      </label>
                      <input
                        id={`matte-${slide.id}`}
                        type="color"
                        value={slide.matteColor}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            slides: p.slides.map((s) =>
                              s.id === slide.id ? { ...s, matteColor: e.target.value } : s
                            ),
                          }))
                        }
                        className="w-full h-[30px] rounded bg-[#0D0F12] border border-[#252A33] p-0.5 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Ken Burns toggle + dir */}
                  <div className="flex items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-[#E8ECF1] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={slide.kenBurns}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            slides: p.slides.map((s) =>
                              s.id === slide.id ? { ...s, kenBurns: e.target.checked } : s
                            ),
                          }))
                        }
                        className="accent-[#E07A3F] w-3.5 h-3.5"
                      />
                      <span>Ken Burns</span>
                    </label>
                    {slide.kenBurns && (
                      <select
                        aria-label={`Ken Burns direction for slide ${idx + 1}`}
                        value={slide.kenBurnsDir}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            slides: p.slides.map((s) =>
                              s.id === slide.id
                                ? { ...s, kenBurnsDir: e.target.value as KenBurnsDirection }
                                : s
                            ),
                          }))
                        }
                        className="px-2 py-1 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1] text-[11px]"
                      >
                        <option value="in">Zoom in</option>
                        <option value="out">Zoom out</option>
                        <option value="pan-left">Pan left</option>
                        <option value="pan-right">Pan right</option>
                      </select>
                    )}
                  </div>

                  {/* Duration lock override */}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProject((p) => ({
                          ...p,
                          slides: p.slides.map((s) =>
                            s.id === slide.id
                              ? {
                                  ...s,
                                  lockedDuration:
                                    s.lockedDuration === null
                                      ? Number((seg?.duration ?? 5).toFixed(2))
                                      : null,
                                }
                              : s
                          ),
                        }))
                      }
                      className={`px-2.5 py-1.5 rounded flex items-center gap-1.5 text-[11px] font-medium border cursor-pointer ${
                        slide.lockedDuration !== null
                          ? 'bg-[#2B1F19] border-[#E07A3F] text-[#F5C7A9]'
                          : 'bg-[#0D0F12] border-[#252A33] text-[#9AA6B8] hover:text-[#E8ECF1]'
                      }`}
                    >
                      {slide.lockedDuration !== null ? (
                        <Lock className="w-3 h-3" />
                      ) : (
                        <Unlock className="w-3 h-3" />
                      )}
                      <span>{slide.lockedDuration !== null ? 'Locked' : 'Auto'}</span>
                    </button>

                    {slide.lockedDuration !== null ? (
                      <input
                        type="number"
                        aria-label={`Locked duration for slide ${idx + 1} in seconds`}
                        min={0.5}
                        max={600}
                        step={0.5}
                        value={slide.lockedDuration}
                        onChange={(e) => {
                          const val = Math.max(0.5, Number(e.target.value) || 0.5);
                          onUpdateProject((p) => ({
                            ...p,
                            slides: p.slides.map((s) =>
                              s.id === slide.id ? { ...s, lockedDuration: val } : s
                            ),
                          }));
                        }}
                        className="w-20 px-2 py-1 rounded bg-[#0D0F12] border border-[#252A33] font-mono tabular-nums text-[#F5F7FA]"
                      />
                    ) : (
                      <span className="font-mono tabular-nums text-[#9AA6B8]">
                        {seg ? `${seg.duration.toFixed(2)}s` : ''}
                      </span>
                    )}
                  </div>

                  {/* Reorder / remove footer */}
                  <div className="pt-3 mt-auto border-t border-[#1F242C] flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onMoveSlide(idx, idx - 1)}
                        disabled={idx === 0}
                        aria-label={`Move slide ${idx + 1} earlier`}
                        className="p-1.5 rounded hover:bg-[#1E222A] text-[#9AA6B8] hover:text-[#F5F7FA] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveSlide(idx, idx + 1)}
                        disabled={idx === project.slides.length - 1}
                        aria-label={`Move slide ${idx + 1} later`}
                        className="p-1.5 rounded hover:bg-[#1E222A] text-[#9AA6B8] hover:text-[#F5F7FA] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteSlide(slide.id)}
                      disabled={project.slides.length <= 1}
                      aria-label={`Remove slide ${idx + 1}`}
                      className="p-1.5 rounded hover:bg-[#2A1919] text-[#9AA6B8] hover:text-[#EF4444] disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* End Screen / Outro Card Slot */}
        <section className="border-t border-[#252A33] pt-7">
          <div className="flex flex-col md:flex-row gap-6 items-start bg-[#14171C] border border-[#252A33] rounded-lg p-5">
            <div className="w-full md:w-64 aspect-video rounded bg-black border border-[#252A33] overflow-hidden shrink-0 flex items-center justify-center">
              {project.outroCard.src ? (
                <img
                  src={project.outroCard.src}
                  alt="End screen outro card"
                  referrerPolicy="no-referrer"
                  className={`w-full h-full ${
                    project.outroCard.framing === 'fit' ? 'object-contain' : 'object-cover'
                  }`}
                />
              ) : (
                <span className="text-xs text-[#6C7789]">No outro card</span>
              )}
            </div>

            <div className="flex-1 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-[#F5F7FA]">
                    End Screen &amp; Outro Card Slot
                  </h2>
                  <p className="text-xs text-[#9AA6B8] mt-0.5">
                    Appended after the final slide to hold through the tail buffer and fade-to-black.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-[#E8ECF1] cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={project.outroCard.enabled}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        outroCard: { ...p.outroCard, enabled: e.target.checked },
                      }))
                    }
                    className="accent-[#E07A3F] w-4 h-4"
                  />
                  <span>Enabled</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="px-3 py-1.5 rounded bg-[#1A1E25] hover:bg-[#232833] text-[#E8ECF1] flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose Outro Image</span>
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

                <div className="flex items-center gap-2">
                  <label htmlFor="outro-dur" className="text-[#9AA6B8]">
                    Hold duration (s)
                  </label>
                  <input
                    id="outro-dur"
                    type="number"
                    min={0.5}
                    max={15}
                    step={0.5}
                    value={project.outroCard.duration}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        outroCard: {
                          ...p.outroCard,
                          duration: Math.max(0.5, Number(e.target.value) || 0.5),
                        },
                      }))
                    }
                    className="w-20 px-2 py-1 rounded bg-[#0D0F12] border border-[#252A33] font-mono tabular-nums text-[#F5F7FA]"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};
