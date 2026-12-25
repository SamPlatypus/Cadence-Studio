import androidManifest from '../../android/app/src/main/AndroidManifest.xml?raw';
import gradleBuild from '../../android/app/build.gradle.kts?raw';
import exportModels from '../../android/app/src/main/java/com/cadencestudio/engine/ExportModels.kt?raw';
import timelineMath from '../../android/app/src/main/java/com/cadencestudio/engine/DeterministicTimelineMath.kt?raw';
import audioProcessor from '../../android/app/src/main/java/com/cadencestudio/engine/FadeAndNormalizeAudioProcessor.kt?raw';
import overlayEffect from '../../android/app/src/main/java/com/cadencestudio/engine/SlideshowOverlayEffect.kt?raw';
import media3Engine from '../../android/app/src/main/java/com/cadencestudio/engine/Media3ExportEngine.kt?raw';
import foregroundService from '../../android/app/src/main/java/com/cadencestudio/service/ExportForegroundService.kt?raw';
import timelineMathTest from '../../android/app/src/test/java/com/cadencestudio/engine/DeterministicTimelineMathTest.kt?raw';

export interface AndroidEngineFile {
  id: string;
  filename: string;
  path: string;
  summary: string;
  content: string;
}

export const ANDROID_ENGINE_FILES: AndroidEngineFile[] = [
  {
    id: 'media3-engine',
    filename: 'Media3ExportEngine.kt',
    path: 'android/app/src/main/java/com/cadencestudio/engine/Media3ExportEngine.kt',
    summary: 'Transformer + MediaCodec H.264/AAC MP4 renderer with SAF output and progress polling.',
    content: media3Engine,
  },
  {
    id: 'foreground-service',
    filename: 'ExportForegroundService.kt',
    path: 'android/app/src/main/java/com/cadencestudio/service/ExportForegroundService.kt',
    summary: 'mediaProcessing Foreground Service with persistent notification, Cancel action, and WakeLock.',
    content: foregroundService,
  },
  {
    id: 'audio-processor',
    filename: 'FadeAndNormalizeAudioProcessor.kt',
    path: 'android/app/src/main/java/com/cadencestudio/engine/FadeAndNormalizeAudioProcessor.kt',
    summary: 'PCM-16 audio processor applying loudness gain and Linear / Exponential / S-curve fades.',
    content: audioProcessor,
  },
  {
    id: 'overlay-effect',
    filename: 'SlideshowOverlayEffect.kt',
    path: 'android/app/src/main/java/com/cadencestudio/engine/SlideshowOverlayEffect.kt',
    summary: 'BitmapOverlay stack for logo window, title card, burn-in captions, and fade-to-black.',
    content: overlayEffect,
  },
  {
    id: 'timeline-math',
    filename: 'DeterministicTimelineMath.kt',
    path: 'android/app/src/main/java/com/cadencestudio/engine/DeterministicTimelineMath.kt',
    summary: 'Kotlin timing engine mirroring totalDuration, overlap, lock overrides, and natural sorting.',
    content: timelineMath,
  },
  {
    id: 'export-models',
    filename: 'ExportModels.kt',
    path: 'android/app/src/main/java/com/cadencestudio/engine/ExportModels.kt',
    summary: 'Immutable export configuration, slide/overlay specs, and ExportProgressState models.',
    content: exportModels,
  },
  {
    id: 'manifest',
    filename: 'AndroidManifest.xml',
    path: 'android/app/src/main/AndroidManifest.xml',
    summary: 'Zero internet permission; declares mediaProcessing Foreground Service and wake lock.',
    content: androidManifest,
  },
  {
    id: 'gradle',
    filename: 'build.gradle.kts',
    path: 'android/app/build.gradle.kts',
    summary: 'App Gradle module configured for Media3 Transformer 1.5.1 and Android API 35.',
    content: gradleBuild,
  },
  {
    id: 'timeline-test',
    filename: 'DeterministicTimelineMathTest.kt',
    path: 'android/app/src/test/java/com/cadencestudio/engine/DeterministicTimelineMathTest.kt',
    summary: 'JUnit 4 unit tests covering duration math, lock redistribution, curves, and natural sort.',
    content: timelineMathTest,
  },
];
