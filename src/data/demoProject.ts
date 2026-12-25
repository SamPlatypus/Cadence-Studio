import type { StudioPreset, StudioProject } from '../types/studio';

export const PRESETS_STORAGE_KEY = 'cadence_studio_presets_v1';

// Minimal crisp transparent geometric emblem rendered as an offline PNG-compatible SVG data URL
export const DEMO_LOGO_DATA_URL =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160">
      <rect x="8" y="8" width="144" height="144" rx="28" fill="#14171C" fill-opacity="0.72" stroke="#E07A3F" stroke-width="4"/>
      <rect x="38" y="64" width="14" height="32" rx="7" fill="#E8ECF1"/>
      <rect x="62" y="42" width="14" height="76" rx="7" fill="#E07A3F"/>
      <rect x="86" y="54" width="14" height="52" rx="7" fill="#E8ECF1"/>
      <rect x="110" y="70" width="14" height="20" rx="7" fill="#9AA6B8"/>
    </svg>`
  );

export function createInitialDemoProject(): StudioProject {
  return {
    version: 1,
    projectName: 'Module 01 — Acoustic Foundations',
    slides: [
      {
        id: 'slide-1',
        name: '01_Studio_Acoustics.jpg',
        src: '/src/assets/images/slide_01_acoustics_1798197492569.jpg',
        framing: 'fill',
        matteColor: '#0D0F12',
        kenBurns: true,
        kenBurnsDir: 'in',
        lockedDuration: null,
        chapterLabel: 'Room Acoustic Foundations',
      },
      {
        id: 'slide-2',
        name: '02_Condenser_Mic.jpg',
        src: '/src/assets/images/slide_02_microphone_1798197490366.jpg',
        framing: 'fill',
        matteColor: '#0D0F12',
        kenBurns: false,
        kenBurnsDir: 'out',
        lockedDuration: null,
        chapterLabel: 'Microphone Placement',
      },
      {
        id: 'slide-3',
        name: '03_Signal_Chain.jpg',
        src: '/src/assets/images/slide_03_console_1798197492178.jpg',
        framing: 'fill',
        matteColor: '#0D0F12',
        kenBurns: false,
        kenBurnsDir: 'pan-right',
        lockedDuration: null,
        chapterLabel: 'Analog Gain Staging',
      },
    ],
    outroCard: {
      enabled: true,
      src: '/src/assets/images/slide_04_outro_1798197492915.jpg',
      name: '04_Course_Outro.jpg',
      framing: 'fill',
      matteColor: '#0D0F12',
      duration: 4,
    },
    primaryAudio: {
      name: 'module01_voiceover_demo.wav',
      duration: 24,
      sampleRate: 44100,
      isDemo: true,
      dataUrl: null,
    },
    bgMusic: {
      enabled: true,
      name: 'warm_pad_bed_demo.wav',
      duration: 16,
      volume: 22,
      isDemo: true,
      dataUrl: null,
    },
    audioSettings: {
      fadeCurve: 's-curve',
      normalizeEnabled: true,
      targetLufs: -16,
      normalizeMode: 'lufs',
    },
    timing: {
      tailSeconds: 4,
      fadeDuration: 1.0,
      fadeToBlackDuration: 2.2,
      exportFps: 30,
    },
    logo: {
      enabled: true,
      src: DEMO_LOGO_DATA_URL,
      name: 'cadence_mark.svg',
      corner: 'bottom-right',
      paddingX: 48,
      paddingY: 44,
      scale: 0.85,
      opacity: 90,
      startTime: 0.5,
      duration: 25,
    },
    overlay: {
      id: 'none',
      intensity: 45,
    },
    titleCard: {
      enabled: true,
      slideIndex: 0,
      title: 'Acoustic Foundations',
      subtitle: 'Module 01 · Capturing Clear Studio Voiceover',
      startTime: 0.6,
      duration: 5.5,
      fadeIn: 0.6,
      fadeOut: 0.7,
      position: 'top-left',
      style: 'modern-bar',
    },
    callouts: {
      enabled: false,
      items: [
        {
          id: 'callout-1',
          type: 'circle',
          startTime: 9.0,
          endTime: 14.5,
          x: 0.34,
          y: 0.42,
          radius: 0.14,
          label: 'Diaphragm Capsule',
        },
      ],
    },
    captions: {
      burnIn: true,
      fontSize: 40,
      position: 'bottom',
      bgOpacity: 68,
      entries: [
        {
          id: 'cap-1',
          startTime: 0.4,
          endTime: 6.2,
          text: 'Welcome to Module One. Great voiceover begins with the room before the microphone.',
        },
        {
          id: 'cap-2',
          startTime: 7.4,
          endTime: 13.8,
          text: 'Position the condenser slightly off-axis to tame plosives and preserve natural clarity.',
        },
        {
          id: 'cap-3',
          startTime: 15.2,
          endTime: 22.8,
          text: 'Dial in your preamp gain gently so peaks rest cleanly below minus six decibels.',
        },
      ],
    },
  };
}

export const DEFAULT_PRESETS: StudioPreset[] = [
  {
    id: 'preset-course-default',
    name: 'Course Lesson (16:9 Balanced)',
    createdAt: '2026-12-01T10:00:00.000Z',
    timing: {
      tailSeconds: 4,
      fadeDuration: 1.0,
      fadeToBlackDuration: 2.2,
      exportFps: 30,
    },
    logo: {
      enabled: true,
      corner: 'bottom-right',
      paddingX: 48,
      paddingY: 44,
      scale: 0.85,
      opacity: 90,
      startTime: 0.5,
      duration: 25,
    },
    audioSettings: {
      fadeCurve: 's-curve',
      normalizeEnabled: true,
      targetLufs: -16,
      normalizeMode: 'lufs',
    },
    bgMusicVolume: 22,
    overlay: { id: 'none', intensity: 40 },
    titleCardStyle: 'modern-bar',
    titleCardPosition: 'bottom-left',
  },
  {
    id: 'preset-reel-fast',
    name: 'Short Vertical Reel (Crisp Cuts)',
    createdAt: '2026-12-05T14:30:00.000Z',
    timing: {
      tailSeconds: 2,
      fadeDuration: 0.4,
      fadeToBlackDuration: 1.0,
      exportFps: 60,
    },
    logo: {
      enabled: true,
      corner: 'top-right',
      paddingX: 40,
      paddingY: 56,
      scale: 0.7,
      opacity: 85,
      startTime: 0,
      duration: 60,
    },
    audioSettings: {
      fadeCurve: 'exponential',
      normalizeEnabled: true,
      targetLufs: -14,
      normalizeMode: 'lufs',
    },
    bgMusicVolume: 30,
    overlay: { id: 'vignette', intensity: 35 },
    titleCardStyle: 'frosted-card',
    titleCardPosition: 'center',
  },
];

export function loadPresets(): StudioPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return DEFAULT_PRESETS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_PRESETS;
  } catch {
    return DEFAULT_PRESETS;
  }
}

export function savePresets(presets: StudioPreset[]): void {
  try {
    localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota issues cleanly
  }
}
