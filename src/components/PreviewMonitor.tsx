import React, { useEffect, useRef } from 'react';
import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AspectRatioMode,
  StudioProject,
  TimelineBreakdown,
} from '../types/studio';
import { renderStudioFrame } from '../engine/canvasCompositor';
import { formatTimePrecise } from '../engine/timelineEngine';

interface PreviewMonitorProps {
  project: StudioProject;
  breakdown: TimelineBreakdown;
  currentTime: number;
  isPlaying: boolean;
  muted: boolean;
  aspect: AspectRatioMode;
  images: Map<string, HTMLImageElement>;
  logoImage: HTMLImageElement | null;
  outroImage: HTMLImageElement | null;
  imageLoadVersion: number;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleMute: () => void;
  onAspectChange: (aspect: AspectRatioMode) => void;
}

export const PreviewMonitor: React.FC<PreviewMonitorProps> = ({
  project,
  breakdown,
  currentTime,
  isPlaying,
  muted,
  aspect,
  images,
  logoImage,
  outroImage,
  imageLoadVersion,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onAspectChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const canvasWidth = aspect === '9:16' ? 720 : 1280;
  const canvasHeight = aspect === '9:16' ? 1280 : 720;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderStudioFrame({
      ctx,
      width: canvas.width,
      height: canvas.height,
      time: currentTime,
      project,
      breakdown,
      images,
      logoImage,
      outroImage,
    });
  }, [
    currentTime,
    project,
    breakdown,
    images,
    logoImage,
    outroImage,
    imageLoadVersion,
    canvasWidth,
    canvasHeight,
  ]);

  const activeCaption = project.captions.entries.find(
    (e) => currentTime >= e.startTime && currentTime <= e.endTime
  );

  return (
    <section
      aria-label="Video preview monitor"
      className="flex flex-col flex-1 min-h-0 bg-[#07080A]"
    >
      {/* Monitor toolbar */}
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b border-[#1E222A] bg-[#0D0F12]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs font-medium text-[#E8ECF1] truncate">
            {project.projectName}
          </span>
          <span aria-hidden="true" className="text-[#4A5363] hidden sm:inline">
            ·
          </span>
          <span className="text-xs text-[#9AA6B8] tabular-nums hidden sm:inline whitespace-nowrap shrink-0">
            {breakdown.slideCount} slides · {breakdown.totalDuration.toFixed(1)}s · {project.timing.exportFps} fps
          </span>
        </div>

        <div
          role="group"
          aria-label="Preview aspect ratio"
          className="flex items-center gap-1 p-0.5 bg-[#14171C] border border-[#252A33] rounded-md shrink-0"
        >
          <button
            type="button"
            onClick={() => onAspectChange('16:9')}
            aria-pressed={aspect === '16:9'}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              aspect === '16:9'
                ? 'bg-[#252A33] text-[#F5F7FA]'
                : 'text-[#9AA6B8] hover:text-[#E8ECF1]'
            }`}
          >
            16:9
          </button>
          <button
            type="button"
            onClick={() => onAspectChange('9:16')}
            aria-pressed={aspect === '9:16'}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              aspect === '9:16'
                ? 'bg-[#252A33] text-[#F5F7FA]'
                : 'text-[#9AA6B8] hover:text-[#E8ECF1]'
            }`}
          >
            9:16
          </button>
        </div>
      </div>

      {/* Canvas Stage */}
      <div className="flex-1 min-h-[240px] flex items-center justify-center p-4 overflow-hidden">
        <div
          className={`relative flex items-center justify-center bg-black shadow-2xl border border-[#1E222A] overflow-hidden ${
            aspect === '9:16'
              ? 'h-full max-h-[500px] aspect-[9/16]'
              : 'w-full max-w-[820px] max-h-full aspect-video'
          }`}
        >
          <canvas
            ref={canvasRef}
            width={canvasWidth}
            height={canvasHeight}
            data-testid="preview-canvas"
            className="w-full h-full object-contain block"
          />
          {!project.captions.burnIn && activeCaption && (
            <div
              aria-live="polite"
              className="pointer-events-none absolute inset-x-6 bottom-4 flex justify-center"
            >
              <p className="px-3 py-1.5 text-xs sm:text-sm text-[#F5F7FA] bg-black/75 rounded text-center max-w-[88%]">
                {activeCaption.text}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Transport & Scrubber Bar */}
      <div className="px-4 py-2.5 border-t border-[#1E222A] bg-[#0D0F12] flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <label htmlFor="preview-scrubber" className="sr-only">
            Timeline playback scrubber
          </label>
          <input
            id="preview-scrubber"
            type="range"
            min={0}
            max={Math.max(0.1, breakdown.totalDuration)}
            step={0.05}
            value={Math.min(currentTime, breakdown.totalDuration)}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="studio-slider flex-1"
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSeek(0)}
              aria-label="Jump to start"
              className="p-2 rounded text-[#9AA6B8] hover:text-[#F5F7FA] hover:bg-[#1A1E25] transition-colors cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
              className="px-3.5 py-1.5 rounded-md bg-[#E07A3F] hover:bg-[#EB8B52] text-[#0D0F12] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onSeek(breakdown.totalDuration)}
              aria-label="Jump to end"
              className="p-2 rounded text-[#9AA6B8] hover:text-[#F5F7FA] hover:bg-[#1A1E25] transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              aria-pressed={muted}
              className="p-2 rounded text-[#9AA6B8] hover:text-[#F5F7FA] hover:bg-[#1A1E25] transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
            <span className="text-[#F5F7FA]" data-testid="playhead-time">
              {formatTimePrecise(currentTime)}
            </span>
            <span aria-hidden="true" className="text-[#4A5363]">
              /
            </span>
            <span className="text-[#9AA6B8]">
              {formatTimePrecise(breakdown.totalDuration)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
