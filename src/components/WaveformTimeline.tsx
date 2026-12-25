import React, { useEffect, useRef, useState } from 'react';
import { Lock, ZoomIn, ZoomOut } from 'lucide-react';
import type { StudioProject, TimelineBreakdown } from '../types/studio';
import { computeFadeGain, formatTimeMMSS } from '../engine/timelineEngine';

interface WaveformTimelineProps {
  project: StudioProject;
  breakdown: TimelineBreakdown;
  currentTime: number;
  primaryPeaks: number[];
  musicPeaks: number[];
  selectedSlideId: string | null;
  onSelectSlide: (slideId: string) => void;
  onSeek: (time: number) => void;
  onMarkerDrag: (boundaryIndex: number, newCutTime: number) => void;
}

const SLIDE_COLORS = ['#2A3546', '#2B3A3D', '#3B3230', '#2E3442', '#353A30'];

export const WaveformTimeline: React.FC<WaveformTimelineProps> = ({
  project,
  breakdown,
  currentTime,
  primaryPeaks,
  musicPeaks,
  selectedSlideId,
  onSelectSlide,
  onSeek,
  onMarkerDrag,
}) => {
  const [zoom, setZoom] = useState(1); // 1x..4x
  const [viewportWidthPx, setViewportWidthPx] = useState(1200);
  const [draggingBoundary, setDraggingBoundary] = useState<number | null>(null);
  const scrollWrapperRef = useRef<HTMLDivElement | null>(null);
  const trackContainerRef = useRef<HTMLDivElement | null>(null);
  const voiceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const musicCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = scrollWrapperRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 0) setViewportWidthPx(Math.max(640, el.clientWidth));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const totalDuration = Math.max(1, breakdown.totalDuration);
  const trackWidthPx = Math.round(viewportWidthPx * zoom);

  const timeToX = (t: number) => (Math.max(0, Math.min(totalDuration, t)) / totalDuration) * trackWidthPx;
  const xToTime = (x: number) => Math.max(0, Math.min(totalDuration, (x / trackWidthPx) * totalDuration));

  // Render primary audio waveform with fade-out curve envelope
  useEffect(() => {
    const canvas = voiceCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const audioEndFrac = Math.min(1, breakdown.audioDuration / totalDuration);
    const activeW = Math.round(w * audioEndFrac);

    if (primaryPeaks.length > 0 && activeW > 0) {
      const midY = h / 2;
      const barCount = Math.min(primaryPeaks.length, Math.max(100, Math.floor(w / 4)));
      for (let i = 0; i < barCount; i++) {
        const frac = i / barCount;
        if (frac > audioEndFrac) break;
        const peakIdx = Math.min(
          primaryPeaks.length - 1,
          Math.floor((frac / Math.max(0.001, audioEndFrac)) * primaryPeaks.length)
        );
        const t = frac * totalDuration;
        const fade = computeFadeGain(
          t,
          totalDuration,
          breakdown.fadeToBlackDuration,
          project.audioSettings.fadeCurve
        );
        const amp = primaryPeaks[peakIdx] * fade * (h * 0.42);
        const x = Math.round(frac * w);
        const barW = Math.max(1.5, w / barCount - 1);
        ctx.fillStyle =
          t >= breakdown.fadeToBlackStart ? 'rgba(224, 122, 63, 0.85)' : 'rgba(232, 236, 241, 0.72)';
        ctx.fillRect(x, midY - amp, barW, Math.max(2, amp * 2));
      }
    }

    // Tail buffer hatch region
    if (breakdown.tailSeconds > 0 && activeW < w) {
      ctx.fillStyle = 'rgba(224, 122, 63, 0.08)';
      ctx.fillRect(activeW, 0, w - activeW, h);
      ctx.strokeStyle = 'rgba(224, 122, 63, 0.35)';
      ctx.beginPath();
      ctx.moveTo(activeW, 0);
      ctx.lineTo(activeW, h);
      ctx.stroke();
    }

    // Draw end fade-out curve guide line
    if (breakdown.fadeToBlackDuration > 0) {
      const startX = (breakdown.fadeToBlackStart / totalDuration) * w;
      ctx.strokeStyle = '#E07A3F';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const t = breakdown.fadeToBlackStart + u * breakdown.fadeToBlackDuration;
        const g = computeFadeGain(
          t,
          totalDuration,
          breakdown.fadeToBlackDuration,
          project.audioSettings.fadeCurve
        );
        const x = startX + u * (w - startX);
        const y = h - 4 - g * (h - 10);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, [
    primaryPeaks,
    totalDuration,
    breakdown.audioDuration,
    breakdown.tailSeconds,
    breakdown.fadeToBlackStart,
    breakdown.fadeToBlackDuration,
    project.audioSettings.fadeCurve,
    trackWidthPx,
  ]);

  // Render background music lane waveform (looped/trimmed to totalDuration)
  useEffect(() => {
    const canvas = musicCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!project.bgMusic.enabled || musicPeaks.length === 0) return;

    const midY = h / 2;
    const volScale = 0.42 + 0.58 * Math.max(0.05, project.bgMusic.volume / 100);
    const barCount = Math.max(100, Math.floor(w / 5));
    const musicDur = Math.max(1, project.bgMusic.duration);

    for (let i = 0; i < barCount; i++) {
      const frac = i / barCount;
      const t = frac * totalDuration;
      const loopFrac = (t % musicDur) / musicDur;
      const idx = Math.min(musicPeaks.length - 1, Math.floor(loopFrac * musicPeaks.length));
      const fade = computeFadeGain(
        t,
        totalDuration,
        breakdown.fadeToBlackDuration,
        project.audioSettings.fadeCurve
      );
      const amp = musicPeaks[idx] * volScale * fade * (h * 0.45);
      const x = Math.round(frac * w);
      ctx.fillStyle = 'rgba(62, 155, 149, 0.72)';
      ctx.fillRect(x, midY - amp, Math.max(1.5, w / barCount - 1), Math.max(2, amp * 2));
    }
  }, [
    musicPeaks,
    project.bgMusic.enabled,
    project.bgMusic.volume,
    project.bgMusic.duration,
    totalDuration,
    breakdown.fadeToBlackDuration,
    project.audioSettings.fadeCurve,
    trackWidthPx,
  ]);

  // Handle pointer dragging of slide transition markers
  useEffect(() => {
    if (draggingBoundary === null) return;
    const handleMove = (e: PointerEvent) => {
      const el = trackContainerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      onMarkerDrag(draggingBoundary, xToTime(x));
    };
    const handleUp = () => setDraggingBoundary(null);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [draggingBoundary, trackWidthPx, totalDuration, onMarkerDrag]);

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    onSeek(xToTime(x));
  };

  // Compute time ruler ticks cleanly
  const tickStep = totalDuration > 90 ? 10 : totalDuration > 35 ? 5 : 2;
  const ticks: number[] = [];
  for (let t = 0; t <= totalDuration + 0.01; t += tickStep) {
    ticks.push(Math.min(totalDuration, t));
  }

  return (
    <section
      aria-label="Waveform and slide timeline"
      className="border-t border-[#252A33] bg-[#0D0F12] flex flex-col select-none shrink-0"
    >
      {/* Timeline header controls */}
      <div className="flex items-center justify-between gap-4 px-4 py-1.5 border-b border-[#1E222A] bg-[#111419]">
        <div className="flex items-center gap-3 text-xs text-[#9AA6B8]">
          <span className="font-medium text-[#E8ECF1]">Timeline</span>
          <span aria-hidden="true" className="text-[#4A5363] hidden sm:inline">
            ·
          </span>
          <span className="hidden sm:inline">
            Drag markers between slides to adjust cuts · End curve: {project.audioSettings.fadeCurve}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            aria-label="Zoom out timeline"
            className="p-1 rounded text-[#9AA6B8] hover:text-[#F5F7FA] hover:bg-[#1E222A] cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[11px] tabular-nums text-[#9AA6B8] w-9 text-center">
            {zoom.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
            aria-label="Zoom in timeline"
            className="p-1 rounded text-[#9AA6B8] hover:text-[#F5F7FA] hover:bg-[#1E222A] cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable tracks area */}
      <div className="flex min-h-0 overflow-hidden">
        {/* Track labels column */}
        <div className="w-20 sm:w-28 shrink-0 border-r border-[#1E222A] bg-[#111419] flex flex-col text-[11px] text-[#9AA6B8]">
          <div className="h-6 border-b border-[#1E222A] px-2.5 flex items-center text-[#6C7789]">
            Time
          </div>
          <div className="h-12 border-b border-[#1E222A] px-2.5 flex items-center font-medium text-[#E8ECF1]">
            Slides
          </div>
          <div className="h-12 border-b border-[#1E222A] px-2.5 flex items-center">
            Voiceover
          </div>
          <div className="h-9 border-b border-[#1E222A] px-2.5 flex items-center">
            Music
          </div>
          <div className="h-7 px-2.5 flex items-center text-[#6C7789]">
            Layers
          </div>
        </div>

        {/* Scrollable timeline canvas */}
        <div
          ref={scrollWrapperRef}
          className="flex-1 overflow-x-auto overflow-y-hidden relative bg-[#0A0C0F]"
        >
          <div
            ref={trackContainerRef}
            style={{ width: `${trackWidthPx}px` }}
            className="relative"
          >
            {/* Ruler */}
            <div
              role="slider"
              aria-label="Timeline ruler scrubber"
              aria-valuemin={0}
              aria-valuemax={Number(totalDuration.toFixed(1))}
              aria-valuenow={Number(currentTime.toFixed(1))}
              tabIndex={0}
              onPointerDown={handleRulerPointerDown}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') onSeek(Math.min(totalDuration, currentTime + 0.5));
                if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 0.5));
              }}
              className="h-6 border-b border-[#1E222A] relative cursor-ew-resize bg-[#0F1216]"
            >
              {ticks.map((t, idx) => {
                const isLast = idx === ticks.length - 1;
                return (
                  <div
                    key={t}
                    style={{ left: `${timeToX(t)}px` }}
                    className={`absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none ${
                      isLast ? '-translate-x-full' : ''
                    }`}
                  >
                    <span className="text-[10px] font-mono tabular-nums text-[#6C7789] px-1 leading-tight whitespace-nowrap">
                      {formatTimeMMSS(t)}
                    </span>
                    <div className={`w-px h-1.5 bg-[#2D333F] ${isLast ? 'ml-auto' : ''}`} />
                  </div>
                );
              })}
            </div>

            {/* Slide Track */}
            <div className="h-12 border-b border-[#1E222A] relative flex items-center">
              {breakdown.segments.map((seg, idx) => {
                const slide = project.slides[idx];
                const nextSeg = breakdown.segments[idx + 1];
                // Display slide block cleanly across [startTime, nextSeg.startTime) so labels never get clipped by crossfade overlap
                const visualEnd = nextSeg ? nextSeg.startTime : seg.endTime;
                const left = timeToX(seg.startTime);
                const width = Math.max(24, timeToX(visualEnd) - left);
                const isSelected = slide?.id === selectedSlideId;
                const hasOverlapOut = Boolean(nextSeg && seg.transitionOutDuration > 0);
                const overlapW = hasOverlapOut
                  ? Math.max(6, timeToX(seg.endTime) - timeToX(visualEnd))
                  : 0;

                return (
                  <React.Fragment key={seg.slideId}>
                    <button
                      type="button"
                      onClick={() => {
                        if (slide) onSelectSlide(slide.id);
                        onSeek(seg.startTime + 0.05);
                      }}
                      style={{
                        left: `${left}px`,
                        width: `${width}px`,
                        backgroundColor: SLIDE_COLORS[idx % SLIDE_COLORS.length],
                      }}
                      title={`${slide?.name} (${seg.duration.toFixed(2)}s)`}
                      className={`absolute top-1.5 bottom-1.5 rounded px-2.5 flex items-center justify-between gap-2 text-left overflow-hidden border transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#E07A3F] text-[#F5F7FA] z-10'
                          : 'border-[#39414F] text-[#E8ECF1] hover:border-[#6C7789]'
                      }`}
                    >
                      <span className="text-[11px] font-medium truncate">
                        {idx + 1}. {slide?.chapterLabel || slide?.name}
                      </span>
                      <span className="flex items-center gap-1 shrink-0 font-mono text-[10px] text-[#CBD5E1] tabular-nums">
                        {seg.locked && <Lock className="w-2.5 h-2.5 text-[#E07A3F]" />}
                        {seg.duration.toFixed(1)}s
                      </span>
                    </button>
                    {hasOverlapOut && (
                      <div
                        style={{
                          left: `${left + width}px`,
                          width: `${overlapW}px`,
                        }}
                        title={`Crossfade overlap (${seg.transitionOutDuration.toFixed(1)}s)`}
                        className="absolute top-1.5 bottom-1.5 bg-[#E07A3F]/16 border-y border-[#E07A3F]/30 pointer-events-none z-10"
                      />
                    )}
                  </React.Fragment>
                );
              })}

              {/* Outro block */}
              {breakdown.outroDuration > 0 && (
                <div
                  style={{
                    left: `${timeToX(breakdown.slideAreaDuration)}px`,
                    width: `${Math.max(20, timeToX(totalDuration) - timeToX(breakdown.slideAreaDuration))}px`,
                  }}
                  className="absolute top-1.5 bottom-1.5 rounded px-2 flex items-center border border-[#4B392F] bg-[#241B17] text-[10px] font-medium text-[#E0A987] truncate"
                >
                  Outro ({breakdown.outroDuration.toFixed(1)}s)
                </div>
              )}

              {/* Draggable transition markers between consecutive slides */}
              {breakdown.segments.slice(0, -1).map((seg, idx) => {
                const nextSeg = breakdown.segments[idx + 1];
                if (!nextSeg) return null;
                const cutX = timeToX(nextSeg.startTime);
                return (
                  <button
                    key={`marker-${seg.slideId}`}
                    type="button"
                    aria-label={`Drag transition marker between slide ${idx + 1} and slide ${idx + 2}`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDraggingBoundary(idx);
                    }}
                    style={{ left: `${cutX - 6}px` }}
                    className={`absolute top-0 bottom-0 w-3 z-20 flex items-center justify-center cursor-col-resize group ${
                      draggingBoundary === idx ? 'opacity-100' : 'opacity-85 hover:opacity-100'
                    }`}
                  >
                    <span className="w-1 h-8 rounded-full bg-[#E07A3F] shadow-sm group-hover:w-1.5 transition-all" />
                  </button>
                );
              })}
            </div>

            {/* Primary Audio Waveform Track */}
            <div
              onPointerDown={handleRulerPointerDown}
              className="h-12 border-b border-[#1E222A] relative cursor-pointer"
            >
              <canvas
                ref={voiceCanvasRef}
                width={trackWidthPx}
                height={48}
                className="w-full h-full block"
              />
            </div>

            {/* Background Music Lane */}
            <div
              onPointerDown={handleRulerPointerDown}
              className="h-9 border-b border-[#1E222A] relative cursor-pointer"
            >
              {project.bgMusic.enabled ? (
                <canvas
                  ref={musicCanvasRef}
                  width={trackWidthPx}
                  height={36}
                  className="w-full h-full block"
                />
              ) : (
                <div className="h-full flex items-center px-3 text-[10px] text-[#6C7789]">
                  Background music muted
                </div>
              )}
            </div>

            {/* Overlay / Logo / Caption indicator strip */}
            <div className="h-7 relative bg-[#0B0D11]">
              {project.logo.enabled && project.logo.src && (
                <div
                  style={{
                    left: `${timeToX(project.logo.startTime)}px`,
                    width: `${Math.max(10, timeToX(project.logo.startTime + project.logo.duration) - timeToX(project.logo.startTime))}px`,
                  }}
                  title="Logo overlay window"
                  className="absolute top-1 h-2 rounded-sm bg-[#64748B]/70"
                />
              )}
              {project.captions.entries.map((cap) => (
                <div
                  key={cap.id}
                  style={{
                    left: `${timeToX(cap.startTime)}px`,
                    width: `${Math.max(8, timeToX(cap.endTime) - timeToX(cap.startTime))}px`,
                  }}
                  title={cap.text}
                  className="absolute bottom-1 h-2 rounded-sm bg-[#3E9B95]/75"
                />
              ))}
            </div>

            {/* Playhead line */}
            <div
              style={{ left: `${timeToX(currentTime)}px` }}
              className="absolute top-0 bottom-0 w-px bg-[#E07A3F] z-30 pointer-events-none"
            >
              <div className="w-2.5 h-2.5 -ml-[4.5px] bg-[#E07A3F] rounded-sm rotate-45 -mt-1" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
