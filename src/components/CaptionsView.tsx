import React, { useState } from 'react';
import { Copy, Download, Plus, Trash2, Upload } from 'lucide-react';
import type { StudioProject, TimelineBreakdown } from '../types/studio';
import {
  generateChaptersText,
  parseSubtitles,
  serializeSrt,
  serializeVtt,
} from '../engine/timelineEngine';
import { triggerDownload } from '../engine/videoExporter';

interface CaptionsViewProps {
  project: StudioProject;
  breakdown: TimelineBreakdown;
  onUpdateProject: (updater: (prev: StudioProject) => StudioProject) => void;
  onNotify: (msg: string) => void;
}

export const CaptionsView: React.FC<CaptionsViewProps> = ({
  project,
  breakdown,
  onUpdateProject,
  onNotify,
}) => {
  const [pasteBuffer, setPasteBuffer] = useState('');

  const handleImportFile = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const parsed = parseSubtitles(text);
    if (parsed.length === 0) {
      onNotify('No valid SRT or VTT cues found in file.');
      return;
    }
    onUpdateProject((p) => ({
      ...p,
      captions: { ...p.captions, entries: parsed },
    }));
    onNotify(`Imported ${parsed.length} caption cues from ${file.name}.`);
  };

  const handleParsePaste = () => {
    const parsed = parseSubtitles(pasteBuffer);
    if (parsed.length === 0) {
      onNotify('Paste valid SRT or VTT formatted timestamps (e.g., 00:00:01,000 --> 00:00:04,000).');
      return;
    }
    onUpdateProject((p) => ({
      ...p,
      captions: { ...p.captions, entries: parsed },
    }));
    setPasteBuffer('');
    onNotify(`Loaded ${parsed.length} captions from transcript.`);
  };

  const chaptersText = generateChaptersText(project.slides, breakdown, project.outroCard);

  const handleCopyChapters = async () => {
    try {
      await navigator.clipboard.writeText(chaptersText);
      onNotify('Chapters copied to clipboard.');
    } catch {
      onNotify('Ready to copy from the chapters box.');
    }
  };

  return (
    <main className="flex-1 overflow-y-auto bg-[#0D0F12] p-5 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#252A33] pb-5">
          <div>
            <h1 className="text-xl font-semibold text-[#F5F7FA] tracking-tight">
              Subtitles, Closed Captions &amp; Chapters
            </h1>
            <p className="text-sm text-[#9AA6B8] mt-1 tabular-nums">
              {project.captions.entries.length} timed cues · Burn-in {project.captions.burnIn ? 'enabled' : 'off (sidecar only)'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label className="px-3 py-2 rounded-md border border-[#252A33] hover:border-[#39414F] text-xs font-medium text-[#E8ECF1] flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              <span>Import SRT / VTT</span>
              <input
                type="file"
                accept=".srt,.vtt,text/plain"
                onChange={(e) => {
                  void handleImportFile(e.target.files?.[0] ?? null);
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                triggerDownload(
                  serializeSrt(project.captions.entries),
                  'captions.srt',
                  'text/plain;charset=utf-8'
                );
                onNotify('Exported sidecar captions.srt');
              }}
              className="px-3 py-2 rounded-md border border-[#252A33] hover:border-[#39414F] text-xs font-medium text-[#E8ECF1] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export SRT</span>
            </button>
            <button
              type="button"
              onClick={() => {
                triggerDownload(
                  serializeVtt(project.captions.entries),
                  'captions.vtt',
                  'text/vtt;charset=utf-8'
                );
                onNotify('Exported sidecar captions.vtt');
              }}
              className="px-3 py-2 rounded-md border border-[#252A33] hover:border-[#39414F] text-xs font-medium text-[#E8ECF1] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export VTT</span>
            </button>
          </div>
        </div>

        {/* Main 2-column layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Timed entries editor */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F5F7FA]">Timed Transcript Entries</h2>
              <button
                type="button"
                onClick={() => {
                  const lastEnd =
                    project.captions.entries[project.captions.entries.length - 1]?.endTime ?? 0;
                  onUpdateProject((p) => ({
                    ...p,
                    captions: {
                      ...p.captions,
                      entries: [
                        ...p.captions.entries,
                        {
                          id: `cap-${Date.now()}`,
                          startTime: Number(lastEnd.toFixed(1)),
                          endTime: Number(Math.min(breakdown.totalDuration, lastEnd + 3).toFixed(1)),
                          text: 'New caption line',
                        },
                      ],
                    },
                  }));
                }}
                className="px-3 py-1.5 rounded bg-[#E07A3F] hover:bg-[#EB8B52] text-[#0D0F12] text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Cue</span>
              </button>
            </div>

            {project.captions.entries.length === 0 ? (
              <div className="p-8 rounded-lg border border-dashed border-[#252A33] text-center text-sm text-[#9AA6B8]">
                No caption cues yet. Import an SRT/VTT file, paste a transcript, or add a cue above.
              </div>
            ) : (
              <div className="space-y-2.5">
                {project.captions.entries.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className="p-3.5 rounded-lg bg-[#14171C] border border-[#252A33] space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                      <span className="font-mono text-[#9AA6B8]">#{idx + 1}</span>
                      <div className="flex items-center gap-2">
                        <label htmlFor={`cap-start-${entry.id}`} className="text-[#9AA6B8]">
                          Start
                        </label>
                        <input
                          id={`cap-start-${entry.id}`}
                          type="number"
                          min={0}
                          step={0.1}
                          value={entry.startTime}
                          onChange={(e) =>
                            onUpdateProject((p) => ({
                              ...p,
                              captions: {
                                ...p.captions,
                                entries: p.captions.entries.map((c) =>
                                  c.id === entry.id
                                    ? { ...c, startTime: Math.max(0, Number(e.target.value) || 0) }
                                    : c
                                ),
                              },
                            }))
                          }
                          className="w-20 px-2 py-1 rounded bg-[#0D0F12] border border-[#252A33] font-mono tabular-nums text-[#F5F7FA]"
                        />
                        <label htmlFor={`cap-end-${entry.id}`} className="text-[#9AA6B8]">
                          End
                        </label>
                        <input
                          id={`cap-end-${entry.id}`}
                          type="number"
                          min={0.2}
                          step={0.1}
                          value={entry.endTime}
                          onChange={(e) =>
                            onUpdateProject((p) => ({
                              ...p,
                              captions: {
                                ...p.captions,
                                entries: p.captions.entries.map((c) =>
                                  c.id === entry.id
                                    ? { ...c, endTime: Math.max(0.2, Number(e.target.value) || 0.2) }
                                    : c
                                ),
                              },
                            }))
                          }
                          className="w-20 px-2 py-1 rounded bg-[#0D0F12] border border-[#252A33] font-mono tabular-nums text-[#F5F7FA]"
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete caption ${idx + 1}`}
                        onClick={() =>
                          onUpdateProject((p) => ({
                            ...p,
                            captions: {
                              ...p.captions,
                              entries: p.captions.entries.filter((c) => c.id !== entry.id),
                            },
                          }))
                        }
                        className="p-1 text-[#9AA6B8] hover:text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      aria-label={`Caption ${idx + 1} text`}
                      rows={2}
                      value={entry.text}
                      onChange={(e) =>
                        onUpdateProject((p) => ({
                          ...p,
                          captions: {
                            ...p.captions,
                            entries: p.captions.entries.map((c) =>
                              c.id === entry.id ? { ...c, text: e.target.value } : c
                            ),
                          },
                        }))
                      }
                      className="w-full px-3 py-2 rounded bg-[#0D0F12] border border-[#252A33] text-sm text-[#F5F7FA] resize-y"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Paste SRT/VTT block */}
            <div className="pt-4 border-t border-[#252A33] space-y-2.5">
              <label htmlFor="paste-srt" className="text-xs font-semibold text-[#E8ECF1] block">
                Paste Raw SRT or VTT Transcript
              </label>
              <textarea
                id="paste-srt"
                rows={4}
                value={pasteBuffer}
                onChange={(e) => setPasteBuffer(e.target.value)}
                placeholder={'00:00:00,500 --> 00:00:04,500\nWelcome to this lesson.'}
                className="w-full px-3 py-2 rounded bg-[#14171C] border border-[#252A33] font-mono text-xs text-[#E8ECF1] placeholder:text-[#6C7789]"
              />
              <button
                type="button"
                onClick={handleParsePaste}
                className="px-3.5 py-1.5 rounded bg-[#252A33] hover:bg-[#323945] text-xs font-medium text-[#F5F7FA] cursor-pointer"
              >
                Parse &amp; Replace Cues
              </button>
            </div>
          </div>

          {/* Right column: Burn-in styling & Chapters */}
          <div className="space-y-6">
            <div className="p-5 rounded-lg bg-[#14171C] border border-[#252A33] space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[#F5F7FA]">Burn-in Workflow</h2>
                  <p className="text-[#9AA6B8] mt-0.5">
                    Render styled captions permanently onto exported video frames.
                  </p>
                </div>
                <input
                  type="checkbox"
                  aria-label="Toggle burn-in captions"
                  checked={project.captions.burnIn}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      captions: { ...p.captions, burnIn: e.target.checked },
                    }))
                  }
                  className="accent-[#E07A3F] w-4 h-4 cursor-pointer shrink-0"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <label htmlFor="cap-size" className="text-[#9AA6B8]">
                    Font size (1080p ref)
                  </label>
                  <span className="font-mono tabular-nums text-[#F5F7FA]">
                    {project.captions.fontSize}px
                  </span>
                </div>
                <input
                  id="cap-size"
                  type="range"
                  min={24}
                  max={68}
                  step={2}
                  value={project.captions.fontSize}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      captions: { ...p.captions, fontSize: Number(e.target.value) },
                    }))
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <label htmlFor="cap-bg" className="text-[#9AA6B8]">
                    Backdrop opacity
                  </label>
                  <span className="font-mono tabular-nums text-[#F5F7FA]">
                    {project.captions.bgOpacity}%
                  </span>
                </div>
                <input
                  id="cap-bg"
                  type="range"
                  min={0}
                  max={100}
                  value={project.captions.bgOpacity}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      captions: { ...p.captions, bgOpacity: Number(e.target.value) },
                    }))
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cap-pos" className="text-[#9AA6B8] block">
                  Placement
                </label>
                <select
                  id="cap-pos"
                  value={project.captions.position}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      captions: {
                        ...p.captions,
                        position: e.target.value as 'bottom' | 'top',
                      },
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#252A33] text-[#E8ECF1]"
                >
                  <option value="bottom">Lower safe area</option>
                  <option value="top">Upper safe area</option>
                </select>
              </div>
            </div>

            <div className="p-5 rounded-lg bg-[#14171C] border border-[#252A33] space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F5F7FA]">Automatic Chapters</h2>
                <button
                  type="button"
                  onClick={() => void handleCopyChapters()}
                  className="px-2.5 py-1 rounded bg-[#252A33] hover:bg-[#323945] text-[#F5F7FA] flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy Chapters</span>
                </button>
              </div>
              <p className="text-[#9AA6B8]">
                Generated directly from your timeline slide markers for YouTube descriptions and lesson notes.
              </p>
              <pre className="p-3 rounded bg-[#0D0F12] border border-[#252A33] font-mono text-xs text-[#E8ECF1] whitespace-pre-wrap tabular-nums">
                {chaptersText}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};
