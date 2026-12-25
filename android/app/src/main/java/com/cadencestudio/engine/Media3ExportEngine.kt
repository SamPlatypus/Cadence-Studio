package com.cadencestudio.engine

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import com.google.common.collect.ImmutableList
import java.io.File
import java.io.FileInputStream
import kotlin.math.roundToLong

/**
 * Hardware-accelerated offline rendering engine built on Android Media3 Transformer & MediaCodec.
 * Outputs H.264 video + AAC audio inside an MP4 container to a Storage Access Framework (SAF) Uri.
 * Zero network calls, zero ffmpeg.wasm, zero cloud APIs.
 */
@UnstableApi
class Media3ExportEngine(private val context: Context) {

    private val mainHandler = Handler(Looper.getMainLooper())
    private var activeTransformer: Transformer? = null
    private var activeTempFile: File? = null
    private var progressRunnable: Runnable? = null

    /**
     * Starts an asynchronous hardware-accelerated export on the main Looper (Media3 requirement).
     * All SAF reading and final writing happen strictly locally on device storage.
     */
    fun startExport(
        config: RenderProjectConfig,
        onProgress: (ExportProgressState) -> Unit
    ) {
        cancel()

        if (config.slides.isEmpty()) {
            onProgress(ExportProgressState.Failed("At least one image slide is required for export."))
            return
        }

        val breakdown = DeterministicTimelineMath.computeTimeline(
            slides = config.slides,
            audioDurationSeconds = config.audio.primaryAudioDurationSeconds,
            timing = config.timing,
            outroCard = config.outroCard
        )

        onProgress(ExportProgressState.Preparing(config.aspect))

        val tempOutputFile = File(context.cacheDir, "cadence_export_${System.currentTimeMillis()}.mp4")
        activeTempFile = tempOutputFile

        // Hardware-preferred MediaCodec H.264 encoder settings
        val targetBitrate = if (config.aspect == AspectPreset.WIDESCREEN_16_9) 10_000_000 else 8_000_000
        val encoderFactory = DefaultEncoderFactory.Builder(context)
            .setEnableFallback(true)
            .setRequestedVideoEncoderSettings(
                VideoEncoderSettings.Builder()
                    .setBitrate(targetBitrate)
                    .setiFrameIntervalSeconds(2f)
                    .build()
            )
            .build()

        val composition = buildComposition(config, breakdown)

        val transformer = Transformer.Builder(context)
            .setVideoMimeType(MimeTypes.VIDEO_H264)
            .setAudioMimeType(MimeTypes.AUDIO_AAC)
            .setEncoderFactory(encoderFactory)
            .addListener(object : Transformer.Listener {
                override fun onCompleted(composition: Composition, exportResult: ExportResult) {
                    stopProgressPolling()
                    try {
                        copyTempFileToSaf(tempOutputFile, config.destinationSafUri)
                        tempOutputFile.delete()
                        onProgress(
                            ExportProgressState.Completed(
                                outputUri = config.destinationSafUri,
                                width = config.aspect.width,
                                height = config.aspect.height,
                                fps = config.timing.exportFps,
                                durationSeconds = breakdown.totalDurationSeconds
                            )
                        )
                    } catch (e: Exception) {
                        tempOutputFile.delete()
                        onProgress(ExportProgressState.Failed("Could not save MP4 to selected SAF location.", e))
                    } finally {
                        activeTransformer = null
                        activeTempFile = null
                    }
                }

                override fun onError(
                    composition: Composition,
                    exportResult: ExportResult,
                    exportException: ExportException
                ) {
                    stopProgressPolling()
                    tempOutputFile.delete()
                    activeTransformer = null
                    activeTempFile = null
                    onProgress(
                        ExportProgressState.Failed(
                            message = exportException.message ?: "Media3 encoding failed.",
                            cause = exportException
                        )
                    )
                }
            })
            .build()

        activeTransformer = transformer

        try {
            transformer.start(composition, tempOutputFile.absolutePath)
            startProgressPolling(transformer, config.aspect, breakdown.totalDurationSeconds, onProgress)
        } catch (e: Exception) {
            stopProgressPolling()
            tempOutputFile.delete()
            activeTransformer = null
            activeTempFile = null
            onProgress(ExportProgressState.Failed("Failed to start Media3 Transformer.", e))
        }
    }

    /**
     * Cancels any active export and cleans up temporary MP4 artifacts immediately.
     */
    fun cancel() {
        stopProgressPolling()
        try {
            activeTransformer?.cancel()
        } catch (_: Exception) {
            // Transformer may already be stopped
        }
        activeTempFile?.delete()
        activeTransformer = null
        activeTempFile = null
    }

    private fun buildComposition(
        config: RenderProjectConfig,
        breakdown: TimelineBreakdown
    ): Composition {
        val width = config.aspect.width
        val height = config.aspect.height
        val fps = config.timing.exportFps.coerceIn(24, 60)

        // 1. Video sequence: timed image slides + optional outro card slot
        val videoItems = ImmutableList.Builder<EditedMediaItem>()
        for (i in config.slides.indices) {
            val slide = config.slides[i]
            val seg = breakdown.segments[i]
            val layout = if (slide.framing == FramingMode.FILL) {
                Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP
            } else {
                Presentation.LAYOUT_SCALE_TO_FIT
            }

            val slideEffects = ImmutableList.of<Effect>(
                Presentation.createForWidthAndHeight(width, height, layout)
            )

            val mediaItem = MediaItem.Builder()
                .setUri(slide.uri)
                .setImageDurationMs((seg.durationSeconds * 1000.0).roundToLong().coerceAtLeast(100L))
                .build()

            videoItems.add(
                EditedMediaItem.Builder(mediaItem)
                    .setFrameRate(fps)
                    .setRemoveAudio(true)
                    .setEffects(Effects(/* audioProcessors = */ ImmutableList.of(), slideEffects))
                    .build()
            )
        }

        // Optional outro card appended to hold through tail buffer
        val outro = config.outroCard
        if (outro != null && outro.enabled && outro.uri != null && breakdown.outroDurationSeconds > 0.0) {
            val layout = if (outro.framing == FramingMode.FILL) {
                Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP
            } else {
                Presentation.LAYOUT_SCALE_TO_FIT
            }
            val outroItem = MediaItem.Builder()
                .setUri(outro.uri)
                .setImageDurationMs((breakdown.outroDurationSeconds * 1000.0).roundToLong().coerceAtLeast(100L))
                .build()
            videoItems.add(
                EditedMediaItem.Builder(outroItem)
                    .setFrameRate(fps)
                    .setRemoveAudio(true)
                    .setEffects(
                        Effects(
                            ImmutableList.of(),
                            ImmutableList.of<Effect>(Presentation.createForWidthAndHeight(width, height, layout))
                        )
                    )
                    .build()
            )
        }

        val videoSequence = EditedMediaItemSequence.Builder(videoItems.build()).build()

        // 2. Primary Audio sequence with PCM loudness normalization + fade-out curve processor
        val primaryProcessor = FadeAndNormalizeAudioProcessor(
            totalDurationSeconds = breakdown.totalDurationSeconds,
            fadeToBlackDurationSeconds = breakdown.fadeToBlackDurationSeconds,
            fadeCurve = config.audio.fadeCurve,
            baseGainLinear = if (config.audio.normalizeEnabled) config.audio.normalizeGainLinear else 1.0f
        )

        val primaryAudioItem = EditedMediaItem.Builder(MediaItem.fromUri(config.audio.primaryAudioUri))
            .setRemoveVideo(true)
            .setEffects(
                Effects(
                    ImmutableList.of<AudioProcessor>(primaryProcessor),
                    ImmutableList.of()
                )
            )
            .build()

        val sequences = ImmutableList.Builder<EditedMediaItemSequence>()
            .add(videoSequence)
            .add(EditedMediaItemSequence.Builder(ImmutableList.of(primaryAudioItem)).build())

        // 3. Optional looping Background Music sequence scaled by user volume and end fade-out
        val musicUri = config.audio.musicUri
        if (musicUri != null && config.audio.musicVolumePercent > 0) {
            val musicGain = (config.audio.musicVolumePercent.coerceIn(0, 100) / 100f) * 0.85f
            val musicProcessor = FadeAndNormalizeAudioProcessor(
                totalDurationSeconds = breakdown.totalDurationSeconds,
                fadeToBlackDurationSeconds = breakdown.fadeToBlackDurationSeconds,
                fadeCurve = config.audio.fadeCurve,
                baseGainLinear = musicGain
            )
            val musicItem = EditedMediaItem.Builder(MediaItem.fromUri(musicUri))
                .setRemoveVideo(true)
                .setEffects(Effects(ImmutableList.of<AudioProcessor>(musicProcessor), ImmutableList.of()))
                .build()

            sequences.add(
                EditedMediaItemSequence.Builder(ImmutableList.of(musicItem))
                    .setIsLooping(true)
                    .build()
            )
        }

        // Composition-wide overlays (logo PNG, title card, burn-in captions, fade-to-black)
        val overlayEffect = SlideshowOverlayEffectBuilder.build(context, config, breakdown)

        return Composition.Builder(sequences.build())
            .setEffects(Effects(ImmutableList.of(), ImmutableList.of<Effect>(overlayEffect)))
            .build()
    }

    private fun startProgressPolling(
        transformer: Transformer,
        aspect: AspectPreset,
        totalSeconds: Double,
        onProgress: (ExportProgressState) -> Unit
    ) {
        val progressHolder = ProgressHolder()
        val poll = object : Runnable {
            override fun run() {
                if (activeTransformer !== transformer) return
                val state = transformer.getProgress(progressHolder)
                if (state == Transformer.PROGRESS_STATE_AVAILABLE) {
                    val pct = progressHolder.progress.coerceIn(0, 100)
                    onProgress(
                        ExportProgressState.Rendering(
                            aspect = aspect,
                            progressPercent = pct,
                            currentSeconds = (totalSeconds * pct) / 100.0,
                            totalSeconds = totalSeconds
                        )
                    )
                }
                mainHandler.postDelayed(this, 250L)
            }
        }
        progressRunnable = poll
        mainHandler.post(poll)
    }

    private fun stopProgressPolling() {
        progressRunnable?.let { mainHandler.removeCallbacks(it) }
        progressRunnable = null
    }

    private fun copyTempFileToSaf(tempFile: File, destinationUri: Uri) {
        val output = context.contentResolver.openOutputStream(destinationUri, "w")
            ?: throw IllegalStateException("Unable to open SAF output stream for $destinationUri")
        output.use { outStream ->
            FileInputStream(tempFile).use { inStream ->
                inStream.copyTo(outStream, bufferSize = 64 * 1024)
            }
            outStream.flush()
        }
    }
}
