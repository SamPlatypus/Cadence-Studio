export type FramingMode = 'fill' | 'fit';
export type KenBurnsDirection = 'in' | 'out' | 'pan-left' | 'pan-right';
export type FadeCurve = 'linear' | 'exponential' | 's-curve';
export type LogoCorner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
export type ExportFps = 24 | 25 | 30 | 60;
export type AspectRatioMode = '16:9' | '9:16';

export type OverlayId =
  | 'none'
  | 'vignette'
  | 'paper-grain'
  | 'warm-glow'
  | 'scanlines'
  | 'editorial-frame'
  | 'rule-of-thirds';

export type TitlePosition =
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'center'
  | 'top-left'
  | 'top-center'
  | 'top-right';

export type TitleStyle =
  | 'editorial-serif'
  | 'modern-bar'
  | 'lower-third'
  | 'frosted-card'
  | 'minimal-mono';

export type CalloutType = 'spotlight' | 'circle' | 'arrow';
export type NormalizeMode = 'lufs' | 'peak';

export interface SlideItem {
  id: string;
  name: string;
  src: string;
  framing: FramingMode;
  matteColor: string;
  kenBurns: boolean;
  kenBurnsDir: KenBurnsDirection;
  lockedDuration: number | null;
  chapterLabel: string;
}

export interface OutroCardConfig {
  enabled: boolean;
  src: string | null;
  name: string;
  framing: FramingMode;
  matteColor: string;
  duration: number;
}

export interface AudioTrackMeta {
  name: string;
  duration: number;
  sampleRate: number;
  isDemo: boolean;
  dataUrl: string | null;
}

export interface BgMusicConfig {
  enabled: boolean;
  name: string;
  duration: number;
  volume: number; // 0..100
  isDemo: boolean;
  dataUrl: string | null;
}

export interface AudioSettings {
  fadeCurve: FadeCurve;
  normalizeEnabled: boolean;
  targetLufs: number; // -24..-10
  normalizeMode: NormalizeMode;
}

export interface TimingSettings {
  tailSeconds: number;
  fadeDuration: number;
  fadeToBlackDuration: number;
  exportFps: ExportFps;
}

export interface LogoConfig {
  enabled: boolean;
  src: string | null;
  name: string;
  corner: LogoCorner;
  paddingX: number; // px at 1080p reference
  paddingY: number; // px at 1080p reference
  scale: number; // 0.25..2.0
  opacity: number; // 0..100
  startTime: number;
  duration: number;
}

export interface OverlayConfig {
  id: OverlayId;
  intensity: number; // 0..100
}

export interface TitleCardConfig {
  enabled: boolean;
  slideIndex: number;
  title: string;
  subtitle: string;
  startTime: number;
  duration: number;
  fadeIn: number;
  fadeOut: number;
  position: TitlePosition;
  style: TitleStyle;
}

export interface CalloutItem {
  id: string;
  type: CalloutType;
  startTime: number;
  endTime: number;
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  radius: number; // 0.04..0.35 normalized
  label: string;
}

export interface CalloutLayerConfig {
  enabled: boolean;
  items: CalloutItem[];
}

export interface CaptionEntry {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
}

export interface CaptionSettings {
  burnIn: boolean;
  fontSize: number; // px at 1080p height
  position: 'bottom' | 'top';
  bgOpacity: number; // 0..100
  entries: CaptionEntry[];
}

export interface StudioProject {
  version: number;
  projectName: string;
  slides: SlideItem[];
  outroCard: OutroCardConfig;
  primaryAudio: AudioTrackMeta;
  bgMusic: BgMusicConfig;
  audioSettings: AudioSettings;
  timing: TimingSettings;
  logo: LogoConfig;
  overlay: OverlayConfig;
  titleCard: TitleCardConfig;
  callouts: CalloutLayerConfig;
  captions: CaptionSettings;
}

export interface StudioPreset {
  id: string;
  name: string;
  createdAt: string;
  timing: TimingSettings;
  logo: Omit<LogoConfig, 'src' | 'name'>;
  audioSettings: AudioSettings;
  bgMusicVolume: number;
  overlay: OverlayConfig;
  titleCardStyle: TitleStyle;
  titleCardPosition: TitlePosition;
}

export interface SlideSegment {
  slideId: string;
  index: number;
  startTime: number;
  endTime: number;
  duration: number;
  locked: boolean;
  transitionInDuration: number;
  transitionOutDuration: number;
}

export interface TimelineBreakdown {
  audioDuration: number;
  tailSeconds: number;
  outroDuration: number;
  totalDuration: number;
  slideAreaDuration: number;
  slideCount: number;
  effectiveFadeDuration: number;
  overlap: number;
  defaultSlideDuration: number;
  lockedDurationSum: number;
  unlockedCount: number;
  unlockedSlideDuration: number;
  fadeToBlackStart: number;
  fadeToBlackDuration: number;
  segments: SlideSegment[];
}

export type ActiveWorkspace = 'edit' | 'slides' | 'captions' | 'export';
export type InspectorTab = 'timing' | 'media' | 'layers' | 'audio';
