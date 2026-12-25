import type {
  CaptionEntry,
  FadeCurve,
  KenBurnsDirection,
  LogoConfig,
  OutroCardConfig,
  SlideItem,
  SlideSegment,
  TimelineBreakdown,
  TimingSettings,
  TitleCardConfig,
} from '../types/studio';

export const MIN_SLIDE_DURATION = 0.5;

/**
 * Natural alphanumeric comparator so "slide2.png" sorts before "slide10.png".
 */
export function naturalCompare(a: string, b: string): number {
  const re = /(\d+|\D+)/g;
  const partsA = a.toLowerCase().match(re) ?? [];
  const partsB = b.toLowerCase().match(re) ?? [];
  const len = Math.max(partsA.length, partsB.length);

  for (let i = 0; i < len; i++) {
    const partA = partsA[i] ?? '';
    const partB = partsB[i] ?? '';
    const numA = Number(partA);
    const numB = Number(partB);
    const isNumA = partA !== '' && !Number.isNaN(numA) && /^\d+$/.test(partA);
    const isNumB = partB !== '' && !Number.isNaN(numB) && /^\d+$/.test(partB);

    if (isNumA && isNumB) {
      if (numA !== numB) return numA - numB;
      if (partA.length !== partB.length) return partA.length - partB.length;
    } else if (partA !== partB) {
      return partA.localeCompare(partB);
    }
  }
  return 0;
}

export function sortSlidesNaturally(slides: SlideItem[]): SlideItem[] {
  return [...slides].sort((a, b) => naturalCompare(a.name, b.name));
}

export function reorderSlides(slides: SlideItem[], fromIndex: number, toIndex: number): SlideItem[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= slides.length ||
    toIndex >= slides.length ||
    fromIndex === toIndex
  ) {
    return slides;
  }
  const next = [...slides];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Deterministic timeline engine.
 * Guarantees:
 *   totalDuration = audioDuration + tailSeconds
 *   overlap = (slideCount - 1) * effectiveFadeDuration
 *   slideDuration = (slideAreaDuration + overlap) / slideCount   (when unlocked)
 *
 * When slides have lockedDuration overrides, remaining duration is redistributed
 * across unlocked slides so totalDuration remains exact and audio is never clipped.
 */
export function computeTimeline(
  slides: SlideItem[],
  audioDuration: number,
  timing: TimingSettings,
  outroCard?: OutroCardConfig
): TimelineBreakdown {
  const safeAudio = Math.max(0, Number.isFinite(audioDuration) ? audioDuration : 0);
  const safeTail = Math.max(0, Number.isFinite(timing.tailSeconds) ? timing.tailSeconds : 0);
  const totalDuration = safeAudio + safeTail;
  const slideCount = slides.length;

  const hasOutro = Boolean(outroCard && outroCard.enabled && outroCard.src);
  const rawOutroDur = hasOutro ? Math.max(0, outroCard!.duration || safeTail) : 0;
  // Cap outro so it never exceeds totalDuration minus a minimal content window
  const outroDuration =
    hasOutro && slideCount > 0
      ? Math.min(rawOutroDur, Math.max(0, totalDuration - MIN_SLIDE_DURATION))
      : 0;

  const slideAreaDuration = Math.max(0, totalDuration - outroDuration);
  const requestedFade = Math.max(0, Number.isFinite(timing.fadeDuration) ? timing.fadeDuration : 0);

  if (slideCount === 0) {
    const fadeToBlackDuration = Math.min(Math.max(0, timing.fadeToBlackDuration), totalDuration);
    return {
      audioDuration: safeAudio,
      tailSeconds: safeTail,
      outroDuration,
      totalDuration,
      slideAreaDuration,
      slideCount: 0,
      effectiveFadeDuration: 0,
      overlap: 0,
      defaultSlideDuration: 0,
      lockedDurationSum: 0,
      unlockedCount: 0,
      unlockedSlideDuration: 0,
      fadeToBlackStart: Math.max(0, totalDuration - fadeToBlackDuration),
      fadeToBlackDuration,
      segments: [],
    };
  }

  // Clamp fade duration so overlap cannot collapse slides below MIN_SLIDE_DURATION
  const maxSafeFade =
    slideCount > 1
      ? Math.max(0, (slideAreaDuration - slideCount * MIN_SLIDE_DURATION) / 1 + 1000)
      : 0;
  // Actually for each pair overlap: (slideAreaDuration + (n-1)*fade)/n >= fade => fade <= slideAreaDuration
  const effectiveFadeDuration =
    slideCount > 1 ? Math.min(requestedFade, maxSafeFade, slideAreaDuration / Math.max(1, slideCount) * 1.5, slideAreaDuration * 0.45) : 0;

  const overlap = slideCount > 1 ? (slideCount - 1) * effectiveFadeDuration : 0;
  const totalSlideSpan = slideAreaDuration + overlap;
  const defaultSlideDuration = totalSlideSpan / slideCount;

  // Compute locked/unlocked distribution
  let lockedDurationSum = 0;
  let unlockedCount = 0;
  for (const slide of slides) {
    if (slide.lockedDuration !== null && Number.isFinite(slide.lockedDuration)) {
      lockedDurationSum += Math.max(MIN_SLIDE_DURATION, slide.lockedDuration);
    } else {
      unlockedCount += 1;
    }
  }

  const remainingForUnlocked = totalSlideSpan - lockedDurationSum;
  let rawDurations: number[];

  if (unlockedCount === 0) {
    // All slides locked: scale proportionally to guarantee exact totalDuration match
    const scale = lockedDurationSum > 0 ? totalSlideSpan / lockedDurationSum : 1;
    rawDurations = slides.map((s) => Math.max(MIN_SLIDE_DURATION, (s.lockedDuration ?? defaultSlideDuration) * scale));
  } else if (remainingForUnlocked < unlockedCount * MIN_SLIDE_DURATION) {
    // Locked overrides overflow available time: clamp unlocked to minimum and scale locked smoothly
    const minUnlockedTotal = unlockedCount * MIN_SLIDE_DURATION;
    const budgetForLocked = Math.max(MIN_SLIDE_DURATION * (slideCount - unlockedCount), totalSlideSpan - minUnlockedTotal);
    const lockedScale = lockedDurationSum > 0 ? budgetForLocked / lockedDurationSum : 1;
    rawDurations = slides.map((s) =>
      s.lockedDuration !== null
        ? Math.max(MIN_SLIDE_DURATION, s.lockedDuration * lockedScale)
        : MIN_SLIDE_DURATION
    );
  } else {
    const unlockedDur = remainingForUnlocked / unlockedCount;
    rawDurations = slides.map((s) =>
      s.lockedDuration !== null ? Math.max(MIN_SLIDE_DURATION, s.lockedDuration) : unlockedDur
    );
  }

  // Final micro-normalization to prevent floating-point drift on endTime
  const sumRaw = rawDurations.reduce((acc, d) => acc + d, 0);
  const drift = totalSlideSpan - sumRaw;
  if (Math.abs(drift) > 1e-6) {
    rawDurations[rawDurations.length - 1] += drift;
  }

  const segments: SlideSegment[] = [];
  let cursor = 0;
  for (let i = 0; i < slideCount; i++) {
    const dur = rawDurations[i];
    const startTime = cursor;
    const endTime = i === slideCount - 1 ? slideAreaDuration : startTime + dur;
    segments.push({
      slideId: slides[i].id,
      index: i,
      startTime,
      endTime,
      duration: Math.max(0, endTime - startTime),
      locked: slides[i].lockedDuration !== null,
      transitionInDuration: i > 0 ? effectiveFadeDuration : 0,
      transitionOutDuration: i < slideCount - 1 ? effectiveFadeDuration : 0,
    });
    cursor = endTime - effectiveFadeDuration;
  }

  const unlockedSlideDuration =
    unlockedCount > 0 ? Math.max(MIN_SLIDE_DURATION, remainingForUnlocked / unlockedCount) : 0;
  const fadeToBlackDuration = Math.min(Math.max(0, timing.fadeToBlackDuration), totalDuration);

  return {
    audioDuration: safeAudio,
    tailSeconds: safeTail,
    outroDuration,
    totalDuration,
    slideAreaDuration,
    slideCount,
    effectiveFadeDuration,
    overlap,
    defaultSlideDuration,
    lockedDurationSum,
    unlockedCount,
    unlockedSlideDuration,
    fadeToBlackStart: Math.max(0, totalDuration - fadeToBlackDuration),
    fadeToBlackDuration,
    segments,
  };
}

/**
 * Adjusts adjacent slide durations when the user drags a transition marker between
 * slide[boundaryIndex] and slide[boundaryIndex + 1] to `newStartTime`.
 */
export function applyMarkerDrag(
  slides: SlideItem[],
  breakdown: TimelineBreakdown,
  boundaryIndex: number,
  newCutTime: number
): SlideItem[] {
  if (boundaryIndex < 0 || boundaryIndex >= slides.length - 1) return slides;
  const leftSeg = breakdown.segments[boundaryIndex];
  const rightSeg = breakdown.segments[boundaryIndex + 1];
  if (!leftSeg || !rightSeg) return slides;

  const fade = breakdown.effectiveFadeDuration;
  // Minimum/maximum cut point keeps both adjacent slides >= MIN_SLIDE_DURATION
  const minCut = leftSeg.startTime + MIN_SLIDE_DURATION;
  const maxCut = rightSeg.endTime - MIN_SLIDE_DURATION;
  const clampedCut = Math.max(minCut, Math.min(maxCut, newCutTime));

  const newLeftDuration = clampedCut + fade - leftSeg.startTime;
  const newRightDuration = rightSeg.endTime - clampedCut;

  return slides.map((s, idx) => {
    if (idx === boundaryIndex) {
      return { ...s, lockedDuration: Number(newLeftDuration.toFixed(2)) };
    }
    if (idx === boundaryIndex + 1) {
      return { ...s, lockedDuration: Number(newRightDuration.toFixed(2)) };
    }
    return s;
  });
}

export interface ActiveSlideLayer {
  slideIndex: number;
  slideId: string;
  alpha: number; // 0..1
  progress: number; // 0..1 inside segment
}

/**
 * Returns the active slide layers (1 normally, 2 during crossfade overlap) at timestamp `t`.
 */
export function getActiveSlidesAtTime(
  breakdown: TimelineBreakdown,
  t: number
): { layers: ActiveSlideLayer[]; isOutro: boolean; outroAlpha: number } {
  const clampedT = Math.max(0, Math.min(breakdown.totalDuration, t));
  const { segments, slideAreaDuration, outroDuration, effectiveFadeDuration } = breakdown;

  if (segments.length === 0) {
    return { layers: [], isOutro: outroDuration > 0, outroAlpha: 1 };
  }

  // Handle outro card region
  if (outroDuration > 0 && clampedT >= slideAreaDuration) {
    const outroProgress = (clampedT - slideAreaDuration) / Math.max(0.001, outroDuration);
    const fadeLen = Math.min(effectiveFadeDuration, outroDuration * 0.5);
    const outroAlpha =
      fadeLen > 0 ? Math.min(1, (clampedT - slideAreaDuration) / fadeLen) : 1;
    const lastSeg = segments[segments.length - 1];
    return {
      layers:
        outroAlpha < 1
          ? [
              {
                slideIndex: lastSeg.index,
                slideId: lastSeg.slideId,
                alpha: 1,
                progress: 1,
              },
            ]
          : [],
      isOutro: true,
      outroAlpha: Math.min(1, Math.max(0, outroProgress >= 0 ? outroAlpha : 0)),
    };
  }

  const layers: ActiveSlideLayer[] = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (clampedT >= seg.startTime && clampedT <= seg.endTime) {
      const progress = seg.duration > 0 ? (clampedT - seg.startTime) / seg.duration : 0;
      let alpha = 1;
      if (i > 0 && seg.transitionInDuration > 0 && clampedT < seg.startTime + seg.transitionInDuration) {
        const u = (clampedT - seg.startTime) / seg.transitionInDuration;
        // Smoothstep crossfade curve
        alpha = u * u * (3 - 2 * u);
      }
      layers.push({
        slideIndex: seg.index,
        slideId: seg.slideId,
        alpha: Math.max(0, Math.min(1, alpha)),
        progress: Math.max(0, Math.min(1, progress)),
      });
    }
  }

  if (layers.length === 0) {
    const fallback = clampedT < segments[0].startTime ? segments[0] : segments[segments.length - 1];
    layers.push({
      slideIndex: fallback.index,
      slideId: fallback.slideId,
      alpha: 1,
      progress: clampedT < segments[0].startTime ? 0 : 1,
    });
  }

  return { layers, isOutro: false, outroAlpha: 0 };
}

/**
 * Audio fade-out gain multiplier (0..1) using linear, exponential, or equal-power S-curve.
 */
export function computeFadeGain(
  t: number,
  totalDuration: number,
  fadeToBlackDuration: number,
  curve: FadeCurve
): number {
  if (fadeToBlackDuration <= 0 || totalDuration <= 0) return 1;
  const fadeStart = totalDuration - fadeToBlackDuration;
  if (t <= fadeStart) return 1;
  if (t >= totalDuration) return 0;

  const u = Math.max(0, Math.min(1, (t - fadeStart) / fadeToBlackDuration)); // 0 -> 1 fade progress
  const rem = 1 - u;

  switch (curve) {
    case 'linear':
      return rem;
    case 'exponential':
      // Perceptually smooth exponential decay reaching 0 at end
      return rem <= 0.0001 ? 0 : Math.pow(rem, 2.6);
    case 's-curve':
      // Equal-power cosine S-curve
      return Math.cos((u * Math.PI) / 2);
  }
}

/**
 * Black fade overlay opacity (0 = fully visible, 1 = solid black).
 */
export function computeFadeToBlackOpacity(
  t: number,
  totalDuration: number,
  fadeToBlackDuration: number
): number {
  if (fadeToBlackDuration <= 0 || totalDuration <= 0) return 0;
  const fadeStart = totalDuration - fadeToBlackDuration;
  if (t <= fadeStart) return 0;
  if (t >= totalDuration) return 1;
  const u = (t - fadeStart) / fadeToBlackDuration;
  return u * u * (3 - 2 * u);
}

/**
 * Computes logo visibility opacity (0..1) factoring in startTime, duration, and gentle 0.35s ramp.
 */
export function computeLogoAlpha(t: number, logo: LogoConfig): number {
  if (!logo.enabled || !logo.src) return 0;
  const start = Math.max(0, logo.startTime);
  const end = start + Math.max(0, logo.duration);
  if (t < start || t > end) return 0;
  const baseOpacity = Math.max(0, Math.min(1, logo.opacity / 100));
  const ramp = Math.min(0.35, Math.max(0, logo.duration * 0.15));
  if (ramp <= 0) return baseOpacity;
  if (t < start + ramp) return baseOpacity * ((t - start) / ramp);
  if (t > end - ramp) return baseOpacity * ((end - t) / ramp);
  return baseOpacity;
}

/**
 * Computes title card opacity (0..1) anchored to its selected slide segment.
 */
export function computeTitleCardAlpha(
  t: number,
  titleCard: TitleCardConfig,
  breakdown: TimelineBreakdown
): number {
  if (!titleCard.enabled || !titleCard.title.trim()) return 0;
  const anchor = breakdown.segments[titleCard.slideIndex] ?? breakdown.segments[0];
  const baseStart = anchor ? anchor.startTime : 0;
  const start = baseStart + Math.max(0, titleCard.startTime);
  const end = start + Math.max(0.2, titleCard.duration);
  if (t < start || t > end) return 0;
  const fadeIn = Math.max(0, Math.min(titleCard.fadeIn, titleCard.duration * 0.45));
  const fadeOut = Math.max(0, Math.min(titleCard.fadeOut, titleCard.duration * 0.45));
  if (fadeIn > 0 && t < start + fadeIn) return (t - start) / fadeIn;
  if (fadeOut > 0 && t > end - fadeOut) return (end - t) / fadeOut;
  return 1;
}

/**
 * Returns subtle Ken Burns transform parameters for a slide progress (0..1).
 */
export function computeKenBurnsTransform(
  enabled: boolean,
  direction: KenBurnsDirection,
  progress: number
): { scale: number; panX: number; panY: number } {
  if (!enabled) return { scale: 1, panX: 0, panY: 0 };
  const p = Math.max(0, Math.min(1, progress));
  // Gentle eased motion
  const eased = p * p * (3 - 2 * p);
  switch (direction) {
    case 'in':
      return { scale: 1.0 + 0.08 * eased, panX: 0, panY: 0 };
    case 'out':
      return { scale: 1.08 - 0.08 * eased, panX: 0, panY: 0 };
    case 'pan-left':
      return { scale: 1.07, panX: 0.025 - 0.05 * eased, panY: 0 };
    case 'pan-right':
      return { scale: 1.07, panX: -0.025 + 0.05 * eased, panY: 0 };
  }
}

export function formatTimeMMSS(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTimePrecise(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function formatSrtTimestamp(seconds: number, decimalSep: ',' | '.'): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000) % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${decimalSep}${String(ms).padStart(3, '0')}`;
}

export function serializeSrt(entries: CaptionEntry[]): string {
  const sorted = [...entries].sort((a, b) => a.startTime - b.startTime);
  return sorted
    .map(
      (entry, i) =>
        `${i + 1}\n${formatSrtTimestamp(entry.startTime, ',')} --> ${formatSrtTimestamp(entry.endTime, ',')}\n${entry.text.trim()}`
    )
    .join('\n\n');
}

export function serializeVtt(entries: CaptionEntry[]): string {
  const sorted = [...entries].sort((a, b) => a.startTime - b.startTime);
  const body = sorted
    .map(
      (entry) =>
        `${formatSrtTimestamp(entry.startTime, '.')} --> ${formatSrtTimestamp(entry.endTime, '.')}\n${entry.text.trim()}`
    )
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

function parseTimestamp(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] ?? 0;
}

/**
 * Parses SRT or WebVTT caption content into structured CaptionEntry records.
 */
export function parseSubtitles(content: string): CaptionEntry[] {
  const normalized = content.replace(/\r\n/g, '\n').replace(/^\uFEFF/, '').replace(/^WEBVTT[^\n]*\n+/, '');
  const blocks = normalized.split(/\n{2,}/);
  const entries: CaptionEntry[] = [];

  let counter = 1;
  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    const timeLineIndex = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIndex === -1) continue;

    const [rawStart, rawEndPart] = lines[timeLineIndex].split('-->');
    const rawEnd = (rawEndPart ?? '').trim().split(/\s+/)[0];
    const startTime = parseTimestamp(rawStart);
    const endTime = Math.max(startTime + 0.2, parseTimestamp(rawEnd));
    const text = lines.slice(timeLineIndex + 1).join('\n').trim();
    if (!text) continue;

    entries.push({
      id: `cap-${Date.now()}-${counter++}`,
      startTime: Number(startTime.toFixed(2)),
      endTime: Number(endTime.toFixed(2)),
      text,
    });
  }
  return entries;
}

/**
 * Generates MM:SS chapter lines derived from timeline slide markers for YouTube / course notes.
 */
export function generateChaptersText(
  slides: SlideItem[],
  breakdown: TimelineBreakdown,
  outroCard?: OutroCardConfig
): string {
  const lines = breakdown.segments.map((seg, i) => {
    const slide = slides[i];
    const label =
      slide?.chapterLabel?.trim() ||
      slide?.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') ||
      `Slide ${i + 1}`;
    return `${formatTimeMMSS(seg.startTime)} ${label}`;
  });
  if (outroCard?.enabled && outroCard.src && breakdown.outroDuration > 0) {
    lines.push(`${formatTimeMMSS(breakdown.slideAreaDuration)} Outro`);
  }
  return lines.join('\n');
}
