import type { AspectRatioMode, StudioProject, TimelineBreakdown } from '../types/studio';
import { renderStudioFrame } from './canvasCompositor';
import { StudioAudioPlayback } from './audioEngine';

export interface ExportProgress {
  phase: 'preparing' | 'rendering' | 'finalizing' | 'done' | 'cancelled' | 'error';
  progress: number; // 0..1
  currentTime: number;
  totalDuration: number;
  message: string;
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  width: number;
  height: number;
  fps: number;
}

function pickSupportedMimeType(): string {
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return 'video/webm';
}

/**
 * Exports the live composed video offline in the browser using Canvas captureStream + MediaRecorder.
 * Supports explicit 9:16 (1080x1920) and 16:9 (1920x1080) output resolutions at user-selected fps.
 */
export async function exportVideoOffline(params: {
  aspect: AspectRatioMode;
  project: StudioProject;
  breakdown: TimelineBreakdown;
  images: Map<string, HTMLImageElement>;
  logoImage: HTMLImageElement | null;
  outroImage: HTMLImageElement | null;
  primaryAudioBuffer: AudioBuffer | null;
  musicAudioBuffer: AudioBuffer | null;
  signal: AbortSignal;
  onProgress: (info: ExportProgress) => void;
}): Promise<ExportResult> {
  const { aspect, project, breakdown, images, logoImage, outroImage, signal, onProgress } = params;
  const width = aspect === '9:16' ? 1080 : 1920;
  const height = aspect === '9:16' ? 1920 : 1080;
  const fps = project.timing.exportFps;
  const totalDuration = Math.max(1, breakdown.totalDuration);

  onProgress({
    phase: 'preparing',
    progress: 0,
    currentTime: 0,
    totalDuration,
    message: `Preparing ${width}×${height} canvas at ${fps} fps…`,
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D rendering canvas.');
  }

  // Render first frame synchronously before stream capture
  renderStudioFrame({
    ctx,
    width,
    height,
    time: 0,
    project,
    breakdown,
    images,
    logoImage,
    outroImage,
  });

  const videoStream = canvas.captureStream(fps);
  const audioPlayback = new StudioAudioPlayback();
  const audioStream = audioPlayback.start({
    primaryBuffer: params.primaryAudioBuffer,
    musicBuffer: params.musicAudioBuffer,
    musicEnabled: project.bgMusic.enabled,
    musicVolume: project.bgMusic.volume,
    offsetSeconds: 0,
    totalDuration,
    fadeToBlackDuration: breakdown.fadeToBlackDuration,
    fadeCurve: project.audioSettings.fadeCurve,
    audioSettings: project.audioSettings,
    muted: false,
    routeToStream: true,
  });

  const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
  if (audioStream) {
    combinedTracks.push(...audioStream.getAudioTracks());
  }
  const combinedStream = new MediaStream(combinedTracks);
  const mimeType = pickSupportedMimeType();
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: aspect === '16:9' ? 6_000_000 : 5_000_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  return new Promise<ExportResult>((resolve, reject) => {
    let rafId = 0;
    let finished = false;
    const startPerf = performance.now();

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      audioPlayback.dispose();
      combinedTracks.forEach((t) => t.stop());
    };

    const onAbort = () => {
      if (finished) return;
      finished = true;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // ignore
      }
      cleanup();
      onProgress({
        phase: 'cancelled',
        progress: 0,
        currentTime: 0,
        totalDuration,
        message: 'Export cancelled.',
      });
      reject(new Error('EXPORT_CANCELLED'));
    };

    signal.addEventListener('abort', onAbort, { once: true });

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      signal.removeEventListener('abort', onAbort);
      cleanup();
      reject(new Error('MediaRecorder encountered an error while encoding video.'));
    };

    recorder.onstop = () => {
      if (finished) return;
      finished = true;
      signal.removeEventListener('abort', onAbort);
      cleanup();
      const blob = new Blob(chunks, { type: mimeType });
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const slug = project.projectName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'cadence-export';
      const ratioTag = aspect === '9:16' ? '9x16-1080x1920' : '16x9-1920x1080';
      const filename = `${slug}-${ratioTag}-${fps}fps.${ext}`;
      onProgress({
        phase: 'done',
        progress: 1,
        currentTime: totalDuration,
        totalDuration,
        message: `Saved ${filename}`,
      });
      resolve({ blob, filename, mimeType, width, height, fps });
    };

    recorder.start(250);

    const tick = () => {
      if (finished || signal.aborted) return;
      const elapsed = (performance.now() - startPerf) / 1000;
      const t = Math.min(totalDuration, elapsed);

      renderStudioFrame({
        ctx,
        width,
        height,
        time: t,
        project,
        breakdown,
        images,
        logoImage,
        outroImage,
      });

      onProgress({
        phase: 'rendering',
        progress: Math.min(0.99, t / totalDuration),
        currentTime: t,
        totalDuration,
        message: `Rendering frame at ${t.toFixed(1)}s / ${totalDuration.toFixed(1)}s…`,
      });

      if (elapsed >= totalDuration) {
        onProgress({
          phase: 'finalizing',
          progress: 0.99,
          currentTime: totalDuration,
          totalDuration,
          message: 'Finalizing video file…',
        });
        recorder.stop();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}

interface AndroidExportBridge {
  beginSave(filename: string, mimeType: string): string;
  appendSaveChunk(exportId: string, base64Chunk: string): boolean;
  finishSave(exportId: string): string;
  abortSave(exportId: string): void;
}

function getAndroidBridge(): AndroidExportBridge | undefined {
  return (window as unknown as { AndroidBridge?: AndroidExportBridge }).AndroidBridge;
}

function readBlobChunkAsBase64(chunk: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read export chunk.'));
    reader.readAsDataURL(chunk);
  });
}

async function saveViaAndroidBridge(
  bridge: AndroidExportBridge,
  blob: Blob,
  filename: string,
  mime: string
): Promise<void> {
  const exportId = bridge.beginSave(filename, mime);
  const chunkSize = 512 * 1024;
  try {
    for (let offset = 0; offset < blob.size; offset += chunkSize) {
      const chunk = blob.slice(offset, Math.min(offset + chunkSize, blob.size));
      const base64 = await readBlobChunkAsBase64(chunk);
      if (!bridge.appendSaveChunk(exportId, base64)) {
        throw new Error('Android storage write failed.');
      }
    }
    bridge.finishSave(exportId);
  } catch (err) {
    bridge.abortSave(exportId);
    throw err;
  }
}

export function triggerDownload(content: Blob | string, filename: string, mime = 'text/plain'): void {
  const blob = typeof content === 'string' ? new Blob([content], { type: mime }) : content;
  const bridge = getAndroidBridge();
  if (bridge) {
    void saveViaAndroidBridge(bridge, blob, filename, mime);
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
