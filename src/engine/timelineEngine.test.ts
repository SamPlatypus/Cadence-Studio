import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMarkerDrag,
  computeFadeGain,
  computeFadeToBlackOpacity,
  computeKenBurnsTransform,
  computeLogoAlpha,
  computeTimeline,
  generateChaptersText,
  getActiveSlidesAtTime,
  naturalCompare,
  parseSubtitles,
  reorderSlides,
  serializeSrt,
  serializeVtt,
  sortSlidesNaturally,
} from './timelineEngine';
import type { LogoConfig, OutroCardConfig, SlideItem, TimingSettings } from '../types/studio';

function makeSlide(id: string, name: string, lockedDuration: number | null = null): SlideItem {
  return {
    id,
    name,
    src: `/mock/${name}`,
    framing: 'fill',
    matteColor: '#000000',
    kenBurns: false,
    kenBurnsDir: 'in',
    lockedDuration,
    chapterLabel: name.replace('.png', ''),
  };
}

const baseTiming: TimingSettings = {
  tailSeconds: 4,
  fadeDuration: 1,
  fadeToBlackDuration: 2,
  exportFps: 30,
};

test('natural sorting orders numbered filenames correctly', () => {
  const input = [makeSlide('1', 'slide10.png'), makeSlide('2', 'slide2.png'), makeSlide('3', 'slide1.png')];
  const sorted = sortSlidesNaturally(input);
  assert.deepEqual(
    sorted.map((s) => s.name),
    ['slide1.png', 'slide2.png', 'slide10.png']
  );
  assert.ok(naturalCompare('lesson_2.jpg', 'lesson_11.jpg') < 0);
});

test('reorderSlides moves slide cleanly without mutating original array', () => {
  const slides = [makeSlide('a', 'a.png'), makeSlide('b', 'b.png'), makeSlide('c', 'c.png')];
  const next = reorderSlides(slides, 0, 2);
  assert.deepEqual(
    next.map((s) => s.id),
    ['b', 'c', 'a']
  );
  assert.deepEqual(
    slides.map((s) => s.id),
    ['a', 'b', 'c']
  );
});

test('deterministic timeline math matches core formula exactly', () => {
  const slides = [
    makeSlide('1', '01.png'),
    makeSlide('2', '02.png'),
    makeSlide('3', '03.png'),
    makeSlide('4', '04.png'),
  ];
  // audioDuration = 28, tailSeconds = 4 => totalDuration = 32
  // slideCount = 4, fadeDuration = 1 => overlap = 3 * 1 = 3
  // slideDuration = (32 + 3) / 4 = 8.75
  const breakdown = computeTimeline(slides, 28, baseTiming);
  assert.equal(breakdown.totalDuration, 32);
  assert.equal(breakdown.overlap, 3);
  assert.equal(breakdown.defaultSlideDuration, 8.75);
  assert.equal(breakdown.fadeToBlackStart, 30);
  assert.equal(breakdown.segments.length, 4);
  assert.equal(breakdown.segments[0].startTime, 0);
  assert.equal(breakdown.segments[3].endTime, 32);
  for (const seg of breakdown.segments) {
    assert.ok(Math.abs(seg.duration - 8.75) < 1e-6);
  }
});

test('locked per-slide override redistributes remaining time across unlocked slides', () => {
  const slides = [
    makeSlide('1', '01.png', 11),
    makeSlide('2', '02.png', null),
    makeSlide('3', '03.png', null),
    makeSlide('4', '04.png', null),
  ];
  // totalSlideSpan = 32 + 3 = 35; locked = 11; remaining = 24 / 3 = 8 each
  const breakdown = computeTimeline(slides, 28, baseTiming);
  assert.equal(breakdown.totalDuration, 32);
  assert.equal(breakdown.segments[0].duration, 11);
  assert.equal(breakdown.segments[0].locked, true);
  assert.equal(breakdown.segments[1].duration, 8);
  assert.equal(breakdown.segments[2].duration, 8);
  assert.equal(breakdown.segments[3].duration, 8);
  assert.equal(breakdown.segments[3].endTime, 32);
});

test('dragging transition marker preserves totalDuration and updates adjacent slides', () => {
  const slides = [makeSlide('1', '01.png'), makeSlide('2', '02.png'), makeSlide('3', '03.png')];
  const initial = computeTimeline(slides, 26, baseTiming); // total 30, overlap 2, slide = 10.6667
  const updatedSlides = applyMarkerDrag(slides, initial, 0, 12);
  const next = computeTimeline(updatedSlides, 26, baseTiming);
  assert.equal(next.totalDuration, 30);
  assert.equal(next.segments[2].endTime, 30);
  assert.ok(next.segments[0].duration > initial.segments[0].duration);
  assert.ok(next.segments[1].duration < initial.segments[1].duration);
});

test('outro card holds tail buffer without clipping audio or changing totalDuration', () => {
  const slides = [makeSlide('1', '01.png'), makeSlide('2', '02.png')];
  const outro: OutroCardConfig = {
    enabled: true,
    src: '/outro.png',
    name: 'outro.png',
    framing: 'fill',
    matteColor: '#000000',
    duration: 4,
  };
  const breakdown = computeTimeline(slides, 20, baseTiming, outro);
  assert.equal(breakdown.totalDuration, 24);
  assert.equal(breakdown.outroDuration, 4);
  assert.equal(breakdown.slideAreaDuration, 20);
  const stateAtOutro = getActiveSlidesAtTime(breakdown, 22);
  assert.equal(stateAtOutro.isOutro, true);
  assert.equal(stateAtOutro.outroAlpha, 1);
});

test('crossfade returns two overlapping slide layers inside transition window', () => {
  const slides = [makeSlide('1', '01.png'), makeSlide('2', '02.png')];
  const breakdown = computeTimeline(slides, 16, baseTiming); // total 20, overlap 1, each 10.5
  // slide 2 starts at 9.5, overlap ends at 10.5
  const mid = getActiveSlidesAtTime(breakdown, 10.0);
  assert.equal(mid.layers.length, 2);
  assert.equal(mid.layers[0].slideIndex, 0);
  assert.equal(mid.layers[1].slideIndex, 1);
  assert.ok(Math.abs(mid.layers[1].alpha - 0.5) < 1e-6);
});

test('fade curves and fade-to-black compute expected boundary values', () => {
  assert.equal(computeFadeGain(10, 30, 3, 'linear'), 1);
  assert.equal(computeFadeGain(30, 30, 3, 'linear'), 0);
  assert.ok(Math.abs(computeFadeGain(28.5, 30, 3, 'linear') - 0.5) < 1e-6);
  // Equal-power S-curve stays louder than linear at midpoint (~0.707)
  assert.ok(computeFadeGain(28.5, 30, 3, 's-curve') > computeFadeGain(28.5, 30, 3, 'linear'));
  // Exponential decays faster than linear at midpoint
  assert.ok(computeFadeGain(28.5, 30, 3, 'exponential') < computeFadeGain(28.5, 30, 3, 'linear'));

  assert.equal(computeFadeToBlackOpacity(25, 30, 3), 0);
  assert.equal(computeFadeToBlackOpacity(30, 30, 3), 1);
  assert.ok(Math.abs(computeFadeToBlackOpacity(28.5, 30, 3) - 0.5) < 1e-6);
});

test('logo visibility window and Ken Burns transform work cleanly', () => {
  const logo: LogoConfig = {
    enabled: true,
    src: '/logo.png',
    name: 'logo.png',
    corner: 'bottom-right',
    paddingX: 48,
    paddingY: 48,
    scale: 1,
    opacity: 80,
    startTime: 2,
    duration: 10,
  };
  assert.equal(computeLogoAlpha(1, logo), 0);
  assert.ok(Math.abs(computeLogoAlpha(6, logo) - 0.8) < 1e-6);
  assert.equal(computeLogoAlpha(13, logo), 0);

  const off = computeKenBurnsTransform(false, 'in', 0.5);
  assert.equal(off.scale, 1);
  const zoomInEnd = computeKenBurnsTransform(true, 'in', 1);
  assert.ok(zoomInEnd.scale > 1.05);
});

test('subtitle serialization, parsing, and chapter generation round-trip cleanly', () => {
  const entries = [
    { id: 'c1', startTime: 0.5, endTime: 3.5, text: 'Welcome to module one.' },
    { id: 'c2', startTime: 4, endTime: 8.2, text: 'Let us inspect room acoustics.' },
  ];
  const srt = serializeSrt(entries);
  const vtt = serializeVtt(entries);
  assert.ok(vtt.startsWith('WEBVTT'));

  const parsedSrt = parseSubtitles(srt);
  const parsedVtt = parseSubtitles(vtt);
  assert.equal(parsedSrt.length, 2);
  assert.equal(parsedVtt.length, 2);
  assert.equal(parsedSrt[0].text, 'Welcome to module one.');
  assert.equal(parsedVtt[1].startTime, 4);

  const slides = [makeSlide('1', '01_Intro.png'), makeSlide('2', '02_Mic.png')];
  const breakdown = computeTimeline(slides, 16, baseTiming);
  const chapters = generateChaptersText(slides, breakdown);
  assert.ok(chapters.startsWith('00:00 01_Intro'));
  assert.ok(chapters.includes('00:09 02_Mic'));
});
