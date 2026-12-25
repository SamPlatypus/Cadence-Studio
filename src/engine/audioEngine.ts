import type { AudioSettings, FadeCurve } from '../types/studio';
import { computeFadeGain } from './timelineEngine';

/**
 * Generates waveform peak buckets (0..1) from an AudioBuffer for timeline rendering.
 */
export function extractWaveformPeaks(buffer: AudioBuffer, bucketCount = 420): number[] {
  const ch0 = buffer.getChannelData(0);
  const totalSamples = ch0.length;
  if (totalSamples === 0 || bucketCount <= 0) return [];
  const blockSize = Math.max(1, Math.floor(totalSamples / bucketCount));
  const peaks: number[] = new Array(bucketCount).fill(0);
  let maxPeak = 0.001;

  for (let i = 0; i < bucketCount; i++) {
    const start = i * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    let peak = 0;
    for (let j = start; j < end; j++) {
      const abs = Math.abs(ch0[j]);
      if (abs > peak) peak = abs;
    }
    peaks[i] = peak;
    if (peak > maxPeak) maxPeak = peak;
  }

  return peaks.map((p) => Math.min(1, p / maxPeak));
}

/**
 * Computes deterministic RMS loudness estimate (approx LUFS-equivalent dBFS) and peak dBFS.
 */
export function analyzeBufferLoudness(buffer: AudioBuffer): { rmsDb: number; peakDb: number } {
  const data = buffer.getChannelData(0);
  if (data.length === 0) return { rmsDb: -60, peakDb: -60 };
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    const s = data[i];
    sumSq += s * s;
    const abs = Math.abs(s);
    if (abs > peak) peak = abs;
  }
  const rms = Math.sqrt(sumSq / data.length);
  const rmsDb = rms > 1e-6 ? 20 * Math.log10(rms) : -60;
  const peakDb = peak > 1e-6 ? 20 * Math.log10(peak) : -60;
  return { rmsDb, peakDb };
}

/**
 * Computes linear gain multiplier for loudness normalization.
 */
export function computeNormalizeGain(
  buffer: AudioBuffer | null,
  settings: AudioSettings
): number {
  if (!settings.normalizeEnabled || !buffer) return 1;
  const { rmsDb, peakDb } = analyzeBufferLoudness(buffer);
  let dbDelta = 0;
  if (settings.normalizeMode === 'peak') {
    dbDelta = -1 - peakDb;
  } else {
    dbDelta = settings.targetLufs - rmsDb;
  }
  // Clamp gain boost/cut safely between -18dB and +14dB
  const clamped = Math.max(-18, Math.min(14, dbDelta));
  return Math.pow(10, clamped / 20);
}

/**
 * Synthesizes an offline speech-cadenced demo voiceover AudioBuffer so the
 * waveform timeline and synchronized playback feel authentic with zero network calls.
 */
export function synthesizeDemoVoiceover(ctx: BaseAudioContext, durationSeconds = 24): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * durationSeconds);
  const buffer = ctx.createBuffer(1, length, sr);
  const data = buffer.getChannelData(0);

  // Spoken phrase windows matching our 3 demo slides + captions (leaving natural pauses!)
  const phrases: Array<[number, number]> = [
    [0.35, 3.1],
    [3.55, 6.2],
    [7.4, 10.6],
    [11.05, 13.8],
    [15.2, 18.7],
    [19.15, 22.8],
  ];

  // Seeded pseudo-random for deterministic waveform across reloads
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < length; i++) {
    const t = i / sr;
    let phraseEnv = 0;
    for (const [start, end] of phrases) {
      if (t >= start && t <= end) {
        const local = t - start;
        const len = end - start;
        const attack = Math.min(1, local / 0.14);
        const release = Math.min(1, (len - local) / 0.22);
        // Syllable-level cadence modulation
        const syllable =
          0.45 +
          0.35 * Math.sin(t * Math.PI * 5.2) +
          0.2 * Math.sin(t * Math.PI * 11.4 + 0.7);
        phraseEnv = Math.max(phraseEnv, attack * release * Math.max(0.08, syllable));
      }
    }

    if (phraseEnv > 0.001) {
      // Soft harmonic voice-like formant tone (warm, quiet, never harsh)
      const f0 = 142 + 16 * Math.sin(t * 1.9) + 6 * Math.sin(t * 4.3);
      const tone =
        0.55 * Math.sin(2 * Math.PI * f0 * t) +
        0.28 * Math.sin(2 * Math.PI * f0 * 2 * t) +
        0.12 * Math.sin(2 * Math.PI * f0 * 3 * t) +
        0.04 * (rand() * 2 - 1);
      data[i] = tone * phraseEnv * 0.28;
    } else {
      data[i] = 0;
    }
  }
  return buffer;
}

/**
 * Synthesizes a soft warm ambient pad loop for the optional demo background music lane.
 */
export function synthesizeDemoMusicBed(ctx: BaseAudioContext, durationSeconds = 16): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * durationSeconds);
  const buffer = ctx.createBuffer(1, length, sr);
  const data = buffer.getChannelData(0);

  // Subtle Cmaj7 -> Am7 -> Fmaj7 -> G6 chord drift
  const chords = [
    [130.81, 164.81, 196.0, 246.94],
    [110.0, 164.81, 196.0, 261.63],
    [87.31, 130.81, 174.61, 220.0],
    [98.0, 146.83, 196.0, 220.0],
  ];

  const chordLen = durationSeconds / chords.length;
  for (let i = 0; i < length; i++) {
    const t = i / sr;
    const cIdx = Math.min(chords.length - 1, Math.floor(t / chordLen));
    const localT = t - cIdx * chordLen;
    const env =
      Math.min(1, localT / 0.6) * Math.min(1, (chordLen - localT) / 0.6);
    const notes = chords[cIdx];
    let sample = 0;
    for (const freq of notes) {
      sample += Math.sin(2 * Math.PI * freq * t);
    }
    const pulse = 0.8 + 0.2 * Math.sin(2 * Math.PI * 0.25 * t);
    data[i] = (sample / notes.length) * (0.35 + 0.65 * env) * pulse * 0.22;
  }
  return buffer;
}

/**
 * Generates deterministic synthetic waveform peaks immediately on first paint
 * before an AudioContext is resumed by a user gesture.
 */
export function generateSyntheticPeaks(duration: number, bucketCount = 360, kind: 'voice' | 'music' = 'voice'): number[] {
  const peaks: number[] = new Array(bucketCount).fill(0);
  const phrases: Array<[number, number]> = [
    [0.35, 3.1],
    [3.55, 6.2],
    [7.4, 10.6],
    [11.05, 13.8],
    [15.2, 18.7],
    [19.15, 22.8],
  ];
  let seed = kind === 'voice' ? 913 : 557;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < bucketCount; i++) {
    const t = (i / bucketCount) * duration;
    if (kind === 'music') {
      peaks[i] = 0.22 + 0.22 * Math.abs(Math.sin(t * 0.9)) + 0.14 * rand();
      continue;
    }
    let active = 0;
    for (const [s, e] of phrases) {
      if (t >= s && t <= e) {
        active = 1;
        break;
      }
    }
    peaks[i] = active
      ? Math.min(0.96, 0.24 + 0.56 * Math.abs(Math.sin(t * 5.8)) * (0.55 + 0.45 * rand()))
      : 0.03 + 0.02 * rand();
  }
  return peaks;
}

export class StudioAudioPlayback {
  private ctx: AudioContext | null = null;
  private primarySource: AudioBufferSourceNode | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private primaryGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public stop(): void {
    try {
      this.primarySource?.stop();
    } catch {
      // already stopped
    }
    try {
      this.musicSource?.stop();
    } catch {
      // already stopped
    }
    this.primarySource?.disconnect();
    this.musicSource?.disconnect();
    this.primarySource = null;
    this.musicSource = null;
  }

  public start(params: {
    primaryBuffer: AudioBuffer | null;
    musicBuffer: AudioBuffer | null;
    musicEnabled: boolean;
    musicVolume: number; // 0..100
    offsetSeconds: number;
    totalDuration: number;
    fadeToBlackDuration: number;
    fadeCurve: FadeCurve;
    audioSettings: AudioSettings;
    muted: boolean;
    routeToStream?: boolean;
  }): MediaStream | null {
    this.stop();
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(params.muted ? 0 : 1, now);
    this.masterGain = masterGain;

    let stream: MediaStream | null = null;
    if (params.routeToStream) {
      this.streamDest = ctx.createMediaStreamDestination();
      masterGain.connect(this.streamDest);
      stream = this.streamDest.stream;
    } else {
      masterGain.connect(ctx.destination);
    }

    const fadeStartOffset = Math.max(0, params.totalDuration - params.fadeToBlackDuration);
    const remainingDuration = Math.max(0.05, params.totalDuration - params.offsetSeconds);

    const scheduleFade = (gainNode: GainNode, baseGain: number) => {
      const steps = 24;
      gainNode.gain.cancelScheduledValues(now);
      const startGain =
        baseGain * computeFadeGain(params.offsetSeconds, params.totalDuration, params.fadeToBlackDuration, params.fadeCurve);
      gainNode.gain.setValueAtTime(startGain, now);
      if (params.fadeToBlackDuration <= 0) return;

      for (let i = 1; i <= steps; i++) {
        const dt = (remainingDuration * i) / steps;
        const projT = params.offsetSeconds + dt;
        if (projT >= fadeStartOffset || projT >= params.totalDuration) {
          const g =
            baseGain *
            computeFadeGain(projT, params.totalDuration, params.fadeToBlackDuration, params.fadeCurve);
          gainNode.gain.linearRampToValueAtTime(Math.max(0, g), now + dt);
        }
      }
    };

    if (params.primaryBuffer && params.offsetSeconds < params.primaryBuffer.duration) {
      const normGain = computeNormalizeGain(params.primaryBuffer, params.audioSettings);
      const pGain = ctx.createGain();
      scheduleFade(pGain, normGain);
      pGain.connect(masterGain);

      const src = ctx.createBufferSource();
      src.buffer = params.primaryBuffer;
      src.connect(pGain);
      src.start(now, Math.max(0, params.offsetSeconds));
      this.primarySource = src;
      this.primaryGain = pGain;
    }

    if (params.musicEnabled && params.musicBuffer && params.musicVolume > 0) {
      const mGain = ctx.createGain();
      scheduleFade(mGain, Math.max(0, Math.min(1, params.musicVolume / 100)) * 0.85);
      mGain.connect(masterGain);

      const src = ctx.createBufferSource();
      src.buffer = params.musicBuffer;
      src.loop = true;
      const musicOffset = params.offsetSeconds % Math.max(0.1, params.musicBuffer.duration);
      src.connect(mGain);
      src.start(now, musicOffset, remainingDuration);
      this.musicSource = src;
      this.musicGain = mGain;
    }

    return stream;
  }

  public setMuted(muted: boolean): void {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : 1, this.ctx.currentTime);
    }
  }

  public getPrimaryGainNode(): GainNode | null {
    return this.primaryGain;
  }

  public getMusicGainNode(): GainNode | null {
    return this.musicGain;
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
