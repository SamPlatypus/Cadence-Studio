package com.cadencestudio.engine

import android.net.Uri

enum class FramingMode {
    FILL,
    FIT
}

enum class FadeCurve {
    LINEAR,
    EXPONENTIAL,
    S_CURVE
}

enum class LogoCorner {
    BOTTOM_RIGHT,
    BOTTOM_LEFT,
    TOP_RIGHT,
    TOP_LEFT
}

enum class AspectPreset(val width: Int, val height: Int, val label: String) {
    VERTICAL_9_16(1080, 1920, "9:16"),
    WIDESCREEN_16_9(1920, 1080, "16:9")
}

data class SlideInput(
    val id: String,
    val name: String,
    val uri: Uri,
    val framing: FramingMode = FramingMode.FILL,
    val matteColorArgb: Int = 0xFF0D0F12.toInt(),
    val lockedDurationSeconds: Double? = null
)

data class OutroCardInput(
    val enabled: Boolean,
    val uri: Uri?,
    val framing: FramingMode = FramingMode.FILL,
    val matteColorArgb: Int = 0xFF0D0F12.toInt(),
    val durationSeconds: Double = 4.0
)

data class LogoOverlayConfig(
    val enabled: Boolean,
    val uri: Uri?,
    val corner: LogoCorner = LogoCorner.BOTTOM_RIGHT,
    val paddingXPx: Int = 48,
    val paddingYPx: Int = 44,
    val scale: Float = 0.85f,
    val opacityPercent: Int = 90,
    val startTimeSeconds: Double = 0.5,
    val durationSeconds: Double = 25.0
)

data class TitleCardOverlayConfig(
    val enabled: Boolean,
    val slideIndex: Int = 0,
    val title: String = "",
    val subtitle: String = "",
    val startOffsetSeconds: Double = 0.6,
    val durationSeconds: Double = 5.5,
    val fadeInSeconds: Double = 0.6,
    val fadeOutSeconds: Double = 0.7
)

data class CaptionCue(
    val startTimeSeconds: Double,
    val endTimeSeconds: Double,
    val text: String
)

data class AudioExportConfig(
    val primaryAudioUri: Uri,
    val primaryAudioDurationSeconds: Double,
    val musicUri: Uri? = null,
    val musicVolumePercent: Int = 22,
    val fadeCurve: FadeCurve = FadeCurve.S_CURVE,
    val normalizeEnabled: Boolean = true,
    val normalizeGainLinear: Float = 1.0f
)

data class ExportTimingConfig(
    val tailSeconds: Double = 4.0,
    val crossfadeDurationSeconds: Double = 1.0,
    val fadeToBlackDurationSeconds: Double = 2.2,
    val exportFps: Int = 30
)

data class RenderProjectConfig(
    val projectName: String,
    val aspect: AspectPreset,
    val slides: List<SlideInput>,
    val outroCard: OutroCardInput? = null,
    val audio: AudioExportConfig,
    val timing: ExportTimingConfig,
    val logo: LogoOverlayConfig? = null,
    val titleCard: TitleCardOverlayConfig? = null,
    val burnInCaptions: List<CaptionCue> = emptyList(),
    val destinationSafUri: Uri
)

sealed interface ExportProgressState {
    data object Idle : ExportProgressState
    data class Preparing(val aspect: AspectPreset) : ExportProgressState
    data class Rendering(
        val aspect: AspectPreset,
        val progressPercent: Int,
        val currentSeconds: Double,
        val totalSeconds: Double
    ) : ExportProgressState
    data class Completed(
        val outputUri: Uri,
        val width: Int,
        val height: Int,
        val fps: Int,
        val durationSeconds: Double
    ) : ExportProgressState
    data class Cancelled(val reason: String = "Export cancelled by user.") : ExportProgressState
    data class Failed(val message: String, val cause: Throwable? = null) : ExportProgressState
}
