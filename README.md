# Cadence Studio

Offline slideshow and course video studio with deterministic timeline math, waveform marker editing, procedural overlays, captions, presets, portable bundles, and direct 9:16 / 16:9 export — packaged with a native offline Android app and Media3 export engine.

## Repository Structure

```text
.
├── .github/workflows/
│   └── android-apk.yml          # CI/CD: web checks, Android tests, APK build & releases
├── scripts/
│   └── sync-android-assets.mjs  # Copies dist/ into android/app/src/main/assets/www/
├── src/                         # React + Vite + Tailwind + TypeScript studio UI & engines
└── android/                     # Gradle Android project (offline shell + Media3 Kotlin engine)
    ├── app/src/main/java/com/cadencestudio/
    │   ├── MainActivity.kt      # Offline WebView host, SAF file picker & Downloads bridge
    │   ├── engine/              # Native Media3 Transformer / MediaCodec H.264 + AAC engine
    │   └── service/             # mediaProcessing Foreground Service for background exports
    └── app/src/test/            # Kotlin unit tests for deterministic timeline math
```

## Downloading the APK

Every build on `main` uploads a debug-signed APK (installable on Android 8.0 / API 26+) in two places:

1. **GitHub Releases** (permanent direct download links):
   `https://github.com/SamPlatypus/Cadence-Studio/releases`
2. **GitHub Actions Artifacts** (every commit & manual dispatch, retained 90 days):
   `https://github.com/SamPlatypus/Cadence-Studio/actions/workflows/android-apk.yml`
   Open the latest successful run and download **`cadence-studio-debug-apk`**.

To trigger a new release automatically, either push a tag (e.g. `git tag v1.0.1 && git push origin v1.0.1`) or run **Build & Release Android APK** manually from the **Actions** tab with `publish_release` checked.

## Local Development

### Web Studio
```bash
npm ci
npm run lint     # TypeScript check
npm test         # Timeline engine unit tests
npm run dev      # Start local dev server on port 3000
npm run build    # Production bundle -> dist/
```

### Android APK
Requires JDK 17+ and Android SDK (API 35).

```bash
npm run build
npm run android:sync
cd android
./gradlew testDebugUnitTest assembleDebug
```

The built APK is written to:
`android/app/build/outputs/apk/debug/app-debug.apk`

## Offline Guarantee

`android/app/src/main/AndroidManifest.xml` deliberately omits `android.permission.INTERNET`. The packaged web studio is served strictly from bundled app assets via `https://appassets.androidplatform.net/` interception, and external HTTP/HTTPS requests are blocked.
