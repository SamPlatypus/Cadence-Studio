import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveWorkspace,
  AspectRatioMode,
  InspectorTab,
  StudioPreset,
  StudioProject,
} from './types/studio';
import {
  createInitialDemoProject,
  loadPresets,
  savePresets,
} from './data/demoProject';
import {
  applyMarkerDrag,
  computeTimeline,
  reorderSlides,
  sortSlidesNaturally,
} from './engine/timelineEngine';
import {
  extractWaveformPeaks,
  generateSyntheticPeaks,
  StudioAudioPlayback,
  synthesizeDemoMusicBed,
  synthesizeDemoVoiceover,
} from './engine/audioEngine';
import {
  exportVideoOffline,
  triggerDownload,
  type ExportProgress,
} from './engine/videoExporter';
import { PreviewMonitor } from './components/PreviewMonitor';
import { WaveformTimeline } from './components/WaveformTimeline';
import { InspectorPanel } from './components/InspectorPanel';
import { SlidesView } from './components/SlidesView';
import { CaptionsView } from './components/CaptionsView';
import { ExportView } from './components/ExportView';

const WORKSPACE_NAV: Array<{ id: ActiveWorkspace; label: string }> = [
  { id: 'edit', label: 'Edit' },
  { id: 'slides', label: 'Slides' },
  { id: 'captions', label: 'Captions' },
  { id: 'export', label: 'Export' },
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [project, setProject] = useState<StudioProject>(() => createInitialDemoProject());
  const [presets, setPresets] = useState<StudioPreset[]>(() => loadPresets());
  const [workspace, setWorkspace] = useState<ActiveWorkspace>('edit');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('timing');
  const [aspect, setAspect] = useState<AspectRatioMode>('16:9');
  const [selectedSlideId, setSelectedSlideId] = useState<string | null>('slide-1');
  const [currentTime, setCurrentTime] = useState(2.0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [imageLoadVersion, setImageLoadVersion] = useState(0);

  // Waveform peaks for instant rendering on first paint
  const [primaryPeaks, setPrimaryPeaks] = useState<number[]>(() =>
    generateSyntheticPeaks(24, 360, 'voice')
  );
  const [musicPeaks, setMusicPeaks] = useState<number[]>(() =>
    generateSyntheticPeaks(16, 200, 'music')
  );

  // Mutable media caches
  const imagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const logoImageRef = useRef<HTMLImageElement | null>(null);
  const outroImageRef = useRef<HTMLImageElement | null>(null);
  const audioPlaybackRef = useRef<StudioAudioPlayback | null>(null);
  const primaryBufferRef = useRef<AudioBuffer | null>(null);
  const musicBufferRef = useRef<AudioBuffer | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const playbackStartPerfRef = useRef(0);
  const playbackStartOffsetRef = useRef(0);

  const breakdown = useMemo(
    () =>
      computeTimeline(
        project.slides,
        project.primaryAudio.duration,
        project.timing,
        project.outroCard
      ),
    [project.slides, project.primaryAudio.duration, project.timing, project.outroCard]
  );

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 3200);
  }, []);

  // Preload slide images into HTMLImageElement cache
  useEffect(() => {
    const activeIds = new Set(project.slides.map((s) => s.id));
    for (const key of imagesRef.current.keys()) {
      if (!activeIds.has(key)) imagesRef.current.delete(key);
    }

    for (const slide of project.slides) {
      const existing = imagesRef.current.get(slide.id);
      if (existing && existing.dataset.src === slide.src) continue;
      const img = new Image();
      img.dataset.src = slide.src;
      img.onload = () => setImageLoadVersion((v) => v + 1);
      img.src = slide.src;
      imagesRef.current.set(slide.id, img);
    }
  }, [project.slides]);

  // Preload logo image
  useEffect(() => {
    if (!project.logo.src) {
      logoImageRef.current = null;
      setImageLoadVersion((v) => v + 1);
      return;
    }
    const img = new Image();
    img.onload = () => setImageLoadVersion((v) => v + 1);
    img.src = project.logo.src;
    logoImageRef.current = img;
  }, [project.logo.src]);

  // Preload outro card image
  useEffect(() => {
    if (!project.outroCard.src) {
      outroImageRef.current = null;
      setImageLoadVersion((v) => v + 1);
      return;
    }
    const img = new Image();
    img.onload = () => setImageLoadVersion((v) => v + 1);
    img.src = project.outroCard.src;
    outroImageRef.current = img;
  }, [project.outroCard.src]);

  // Dispose audio engine on unmount
  useEffect(() => {
    return () => {
      audioPlaybackRef.current?.dispose();
      exportAbortRef.current?.abort();
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Ensure demo AudioBuffers exist when user interacts (Play or Export)
  const ensureAudioBuffers = useCallback(() => {
    if (!audioPlaybackRef.current) {
      audioPlaybackRef.current = new StudioAudioPlayback();
    }
    const ctx = audioPlaybackRef.current.ensureContext();
    if (!primaryBufferRef.current && project.primaryAudio.isDemo) {
      primaryBufferRef.current = synthesizeDemoVoiceover(ctx, project.primaryAudio.duration);
    }
    if (!musicBufferRef.current && project.bgMusic.isDemo) {
      musicBufferRef.current = synthesizeDemoMusicBed(ctx, project.bgMusic.duration);
    }
  }, [project.primaryAudio.isDemo, project.primaryAudio.duration, project.bgMusic.isDemo, project.bgMusic.duration]);

  const stopPlayback = useCallback(() => {
    setIsPlaying(false);
    audioPlaybackRef.current?.stop();
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    ensureAudioBuffers();
    const startOffset = currentTime >= breakdown.totalDuration - 0.05 ? 0 : currentTime;
    setCurrentTime(startOffset);
    playbackStartPerfRef.current = performance.now();
    playbackStartOffsetRef.current = startOffset;

    audioPlaybackRef.current?.start({
      primaryBuffer: primaryBufferRef.current,
      musicBuffer: musicBufferRef.current,
      musicEnabled: project.bgMusic.enabled,
      musicVolume: project.bgMusic.volume,
      offsetSeconds: startOffset,
      totalDuration: breakdown.totalDuration,
      fadeToBlackDuration: breakdown.fadeToBlackDuration,
      fadeCurve: project.audioSettings.fadeCurve,
      audioSettings: project.audioSettings,
      muted,
    });
    setIsPlaying(true);
  }, [
    isPlaying,
    stopPlayback,
    ensureAudioBuffers,
    currentTime,
    breakdown.totalDuration,
    breakdown.fadeToBlackDuration,
    project.bgMusic.enabled,
    project.bgMusic.volume,
    project.audioSettings,
    muted,
  ]);

  // Smooth rAF playhead progression while playing
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    const step = () => {
      const elapsed = (performance.now() - playbackStartPerfRef.current) / 1000;
      const nextTime = playbackStartOffsetRef.current + elapsed;
      if (nextTime >= breakdown.totalDuration) {
        setCurrentTime(breakdown.totalDuration);
        stopPlayback();
        return;
      }
      setCurrentTime(nextTime);
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, breakdown.totalDuration, stopPlayback]);

  const handleSeek = useCallback(
    (time: number) => {
      const clamped = Math.max(0, Math.min(breakdown.totalDuration, time));
      setCurrentTime(clamped);
      if (isPlaying) {
        stopPlayback();
      }
    },
    [breakdown.totalDuration, isPlaying, stopPlayback]
  );

  const handleToggleMute = useCallback(() => {
    setMuted((m) => {
      const next = !m;
      audioPlaybackRef.current?.setMuted(next);
      return next;
    });
  }, []);

  // File upload handlers
  const handleUploadSlides = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      const newSlides = await Promise.all(
        Array.from(files).map(async (file, i) => ({
          id: `slide-${Date.now()}-${i}`,
          name: file.name,
          src: await readFileAsDataUrl(file),
          framing: 'fill' as const,
          matteColor: '#0D0F12',
          kenBurns: false,
          kenBurnsDir: 'in' as const,
          lockedDuration: null,
          chapterLabel: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
        }))
      );
      setProject((prev) => ({
        ...prev,
        slides: sortSlidesNaturally([...prev.slides, ...newSlides]),
      }));
      showNotice(`Added ${newSlides.length} slide${newSlides.length === 1 ? '' : 's'} (naturally sorted).`);
    },
    [showNotice]
  );

  const handleUploadPrimaryAudio = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        if (!audioPlaybackRef.current) audioPlaybackRef.current = new StudioAudioPlayback();
        const ctx = audioPlaybackRef.current.ensureContext();
        const arrayBuf = await file.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        primaryBufferRef.current = decoded;
        setPrimaryPeaks(extractWaveformPeaks(decoded, 380));
        const dataUrl = file.size < 8_000_000 ? await readFileAsDataUrl(file) : null;
        setProject((prev) => ({
          ...prev,
          primaryAudio: {
            name: file.name,
            duration: Number(decoded.duration.toFixed(2)),
            sampleRate: decoded.sampleRate,
            isDemo: false,
            dataUrl,
          },
        }));
        setCurrentTime(0);
        showNotice(`Loaded audio: ${file.name} (${decoded.duration.toFixed(2)}s).`);
      } catch {
        showNotice('Could not decode audio file. Try a standard WAV, MP3, or M4A.');
      }
    },
    [showNotice]
  );

  const handleUploadMusicAudio = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        if (!audioPlaybackRef.current) audioPlaybackRef.current = new StudioAudioPlayback();
        const ctx = audioPlaybackRef.current.ensureContext();
        const arrayBuf = await file.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        musicBufferRef.current = decoded;
        setMusicPeaks(extractWaveformPeaks(decoded, 220));
        const dataUrl = file.size < 8_000_000 ? await readFileAsDataUrl(file) : null;
        setProject((prev) => ({
          ...prev,
          bgMusic: {
            ...prev.bgMusic,
            enabled: true,
            name: file.name,
            duration: Number(decoded.duration.toFixed(2)),
            isDemo: false,
            dataUrl,
          },
        }));
        showNotice(`Loaded music bed: ${file.name}.`);
      } catch {
        showNotice('Could not decode music file.');
      }
    },
    [showNotice]
  );

  const handleUploadLogo = useCallback(
    async (file: File | null) => {
      if (!file) return;
      const src = await readFileAsDataUrl(file);
      setProject((prev) => ({
        ...prev,
        logo: { ...prev.logo, enabled: true, src, name: file.name },
      }));
      showNotice(`Loaded logo overlay: ${file.name}.`);
    },
    [showNotice]
  );

  const handleUploadOutro = useCallback(
    async (file: File | null) => {
      if (!file) return;
      const src = await readFileAsDataUrl(file);
      setProject((prev) => ({
        ...prev,
        outroCard: { ...prev.outroCard, enabled: true, src, name: file.name },
      }));
      showNotice(`Loaded outro card: ${file.name}.`);
    },
    [showNotice]
  );

  // Slide editing
  const handleSortNatural = useCallback(() => {
    setProject((prev) => ({ ...prev, slides: sortSlidesNaturally(prev.slides) }));
    showNotice('Slides sorted naturally by filename.');
  }, [showNotice]);

  const handleMoveSlide = useCallback((from: number, to: number) => {
    setProject((prev) => ({ ...prev, slides: reorderSlides(prev.slides, from, to) }));
  }, []);

  const handleDeleteSlide = useCallback(
    (id: string) => {
      setProject((prev) => {
        if (prev.slides.length <= 1) return prev;
        const nextSlides = prev.slides.filter((s) => s.id !== id);
        if (selectedSlideId === id) setSelectedSlideId(nextSlides[0]?.id ?? null);
        return { ...prev, slides: nextSlides };
      });
    },
    [selectedSlideId]
  );

  const handleResetLocks = useCallback(() => {
    setProject((prev) => ({
      ...prev,
      slides: prev.slides.map((s) => ({ ...s, lockedDuration: null })),
    }));
    showNotice('Cleared all duration locks.');
  }, [showNotice]);

  const handleMarkerDrag = useCallback(
    (boundaryIndex: number, newCutTime: number) => {
      setProject((prev) => {
        const curBreakdown = computeTimeline(
          prev.slides,
          prev.primaryAudio.duration,
          prev.timing,
          prev.outroCard
        );
        return {
          ...prev,
          slides: applyMarkerDrag(prev.slides, curBreakdown, boundaryIndex, newCutTime),
        };
      });
    },
    []
  );

  // Presets
  const handleSavePreset = useCallback(
    (name: string) => {
      const preset: StudioPreset = {
        id: `preset-${Date.now()}`,
        name,
        createdAt: new Date().toISOString(),
        timing: { ...project.timing },
        logo: {
          enabled: project.logo.enabled,
          corner: project.logo.corner,
          paddingX: project.logo.paddingX,
          paddingY: project.logo.paddingY,
          scale: project.logo.scale,
          opacity: project.logo.opacity,
          startTime: project.logo.startTime,
          duration: project.logo.duration,
        },
        audioSettings: { ...project.audioSettings },
        bgMusicVolume: project.bgMusic.volume,
        overlay: { ...project.overlay },
        titleCardStyle: project.titleCard.style,
        titleCardPosition: project.titleCard.position,
      };
      setPresets((prev) => {
        const next = [preset, ...prev];
        savePresets(next);
        return next;
      });
      showNotice(`Saved preset "${name}".`);
    },
    [project, showNotice]
  );

  const handleApplyPreset = useCallback(
    (preset: StudioPreset) => {
      setProject((prev) => ({
        ...prev,
        timing: { ...preset.timing },
        logo: { ...prev.logo, ...preset.logo },
        audioSettings: { ...preset.audioSettings },
        bgMusic: { ...prev.bgMusic, volume: preset.bgMusicVolume },
        overlay: { ...preset.overlay },
        titleCard: {
          ...prev.titleCard,
          style: preset.titleCardStyle,
          position: preset.titleCardPosition,
        },
      }));
      showNotice(`Applied preset "${preset.name}".`);
    },
    [showNotice]
  );

  const handleDeletePreset = useCallback((id: string) => {
    setPresets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      savePresets(next);
      return next;
    });
  }, []);

  // Project Bundle export/import
  const handleSaveBundle = useCallback(
    (includeAssets: boolean) => {
      const payload: StudioProject = includeAssets
        ? project
        : {
            ...project,
            slides: project.slides.map((s) => ({
              ...s,
              src: s.src.startsWith('data:') ? '' : s.src,
            })),
            primaryAudio: { ...project.primaryAudio, dataUrl: null },
            bgMusic: { ...project.bgMusic, dataUrl: null },
          };
      const json = JSON.stringify(payload, null, 2);
      const slug =
        project.projectName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'cadence-project';
      triggerDownload(json, `${slug}.bundle.json`, 'application/json');
      showNotice(`Saved ${slug}.bundle.json`);
    },
    [project, showNotice]
  );

  const handleOpenBundle = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as StudioProject;
        if (!parsed || !Array.isArray(parsed.slides) || !parsed.timing) {
          throw new Error('Invalid bundle format');
        }
        setProject(parsed);
        setSelectedSlideId(parsed.slides[0]?.id ?? null);
        setCurrentTime(0);
        showNotice(`Opened project bundle: ${parsed.projectName}`);
      } catch {
        showNotice('Invalid project bundle JSON file.');
      }
    },
    [showNotice]
  );

  // Offline Video Export
  const handleStartExport = useCallback(
    async (targetAspect: AspectRatioMode) => {
      stopPlayback();
      ensureAudioBuffers();
      const abortController = new AbortController();
      exportAbortRef.current = abortController;
      try {
        const result = await exportVideoOffline({
          aspect: targetAspect,
          project,
          breakdown,
          images: imagesRef.current,
          logoImage: logoImageRef.current,
          outroImage: outroImageRef.current,
          primaryAudioBuffer: primaryBufferRef.current,
          musicAudioBuffer: musicBufferRef.current,
          signal: abortController.signal,
          onProgress: setExportProgress,
        });
        triggerDownload(result.blob, result.filename, result.mimeType);
        showNotice(`Exported ${result.filename}`);
      } catch (err) {
        if (err instanceof Error && err.message === 'EXPORT_CANCELLED') {
          showNotice('Export cancelled.');
        } else {
          const msg = err instanceof Error ? err.message : 'Export failed.';
          setExportProgress({
            phase: 'error',
            progress: 0,
            currentTime: 0,
            totalDuration: breakdown.totalDuration,
            message: msg,
          });
          showNotice(msg);
        }
      } finally {
        exportAbortRef.current = null;
      }
    },
    [stopPlayback, ensureAudioBuffers, project, breakdown, showNotice]
  );

  const handleCancelExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0D0F12] text-[#E8ECF1] lg:overflow-hidden">
      {/* Top Bar Contract: Brand wordmark — 4 concise single-line nav links — 1 primary CTA */}
      <header className="h-14 shrink-0 px-4 sm:px-5 border-b border-[#252A33] bg-[#0D0F12] flex items-center justify-between gap-4 sm:gap-8">
        <a
          href="#edit"
          onClick={(e) => {
            e.preventDefault();
            setWorkspace('edit');
          }}
          className="text-base font-bold tracking-tight text-[#F5F7FA] whitespace-nowrap shrink-0"
        >
          Cadence Studio
        </a>

        <nav
          aria-label="Primary studio workspace"
          className="hidden sm:flex items-center gap-6 md:gap-8"
        >
          {WORKSPACE_NAV.map((item) => {
            const isActive = workspace === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setWorkspace(item.id)}
                className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                  isActive
                    ? 'border-[#E07A3F] text-[#F5F7FA]'
                    : 'border-transparent text-[#9AA6B8] hover:text-[#E8ECF1]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setWorkspace('export')}
          className="px-4 py-1.5 rounded-md bg-[#E07A3F] hover:bg-[#EB8B52] text-[#0D0F12] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Export
        </button>
      </header>

      {/* Compact mobile workspace switcher */}
      <nav
        aria-label="Mobile studio workspace"
        className="sm:hidden grid grid-cols-4 border-b border-[#252A33] bg-[#111419] shrink-0"
      >
        {WORKSPACE_NAV.map((item) => {
          const isActive = workspace === item.id;
          return (
            <button
              key={`mob-${item.id}`}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => setWorkspace(item.id)}
              className={`py-2.5 text-xs font-medium text-center border-b-2 transition-colors cursor-pointer ${
                isActive
                  ? 'border-[#E07A3F] text-[#F5F7FA]'
                  : 'border-transparent text-[#9AA6B8]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Subtle transient feedback banner */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 px-4 py-2 rounded-md bg-[#1A1E25] border border-[#323945] text-xs text-[#F5F7FA] shadow-lg"
        >
          {notice}
        </div>
      )}

      {/* Active Workspace View */}
      {workspace === 'edit' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 flex flex-col lg:flex-row min-h-0">
            <PreviewMonitor
              project={project}
              breakdown={breakdown}
              currentTime={currentTime}
              isPlaying={isPlaying}
              muted={muted}
              aspect={aspect}
              images={imagesRef.current}
              logoImage={logoImageRef.current}
              outroImage={outroImageRef.current}
              imageLoadVersion={imageLoadVersion}
              onTogglePlay={handleTogglePlay}
              onSeek={handleSeek}
              onToggleMute={handleToggleMute}
              onAspectChange={setAspect}
            />
            <InspectorPanel
              project={project}
              breakdown={breakdown}
              activeTab={inspectorTab}
              selectedSlideId={selectedSlideId}
              presets={presets}
              onTabChange={setInspectorTab}
              onUpdateProject={setProject}
              onSelectSlide={setSelectedSlideId}
              onUploadSlides={(files) => void handleUploadSlides(files)}
              onUploadPrimaryAudio={(file) => void handleUploadPrimaryAudio(file)}
              onUploadMusicAudio={(file) => void handleUploadMusicAudio(file)}
              onUploadLogo={(file) => void handleUploadLogo(file)}
              onUploadOutro={(file) => void handleUploadOutro(file)}
              onSortNatural={handleSortNatural}
              onMoveSlide={handleMoveSlide}
              onDeleteSlide={handleDeleteSlide}
              onApplyPreset={handleApplyPreset}
              onSavePreset={handleSavePreset}
              onNotify={showNotice}
            />
          </div>

          <WaveformTimeline
            project={project}
            breakdown={breakdown}
            currentTime={currentTime}
            primaryPeaks={primaryPeaks}
            musicPeaks={musicPeaks}
            selectedSlideId={selectedSlideId}
            onSelectSlide={setSelectedSlideId}
            onSeek={handleSeek}
            onMarkerDrag={handleMarkerDrag}
          />
        </div>
      )}

      {workspace === 'slides' && (
        <SlidesView
          project={project}
          breakdown={breakdown}
          onUpdateProject={setProject}
          onUploadSlides={(files) => void handleUploadSlides(files)}
          onUploadOutro={(file) => void handleUploadOutro(file)}
          onSortNatural={handleSortNatural}
          onMoveSlide={handleMoveSlide}
          onDeleteSlide={handleDeleteSlide}
          onResetLocks={handleResetLocks}
        />
      )}

      {workspace === 'captions' && (
        <CaptionsView
          project={project}
          breakdown={breakdown}
          onUpdateProject={setProject}
          onNotify={showNotice}
        />
      )}

      {workspace === 'export' && (
        <ExportView
          project={project}
          breakdown={breakdown}
          presets={presets}
          exportProgress={exportProgress}
          onStartExport={(a) => void handleStartExport(a)}
          onCancelExport={handleCancelExport}
          onApplyPreset={handleApplyPreset}
          onSavePreset={handleSavePreset}
          onDeletePreset={handleDeletePreset}
          onSaveBundle={handleSaveBundle}
          onOpenBundle={(file) => void handleOpenBundle(file)}
        />
      )}
    </div>
  );
}
