package com.cadencestudio.engine

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.OverlaySettings
import androidx.media3.effect.TextureOverlay
import com.google.common.collect.ImmutableList
import kotlin.math.max
import kotlin.math.min

/**
 * Builds the Media3 OverlayEffect stack:
 *  - Corner-pinned transparent logo PNG with pixel padding, scale, opacity, and time window
 *  - Optional burn-in closed captions rendered with high-contrast scrim
 *  - Optional title card anchored to the selected slide window
 *  - Smooth fade-to-black overlay over [totalDuration - fadeToBlackDuration, totalDuration]
 */
@UnstableApi
object SlideshowOverlayEffectBuilder {

    fun build(
        context: Context,
        config: RenderProjectConfig,
        breakdown: TimelineBreakdown
    ): OverlayEffect {
        val overlays = ImmutableList.Builder<TextureOverlay>()
        val width = config.aspect.width
        val height = config.aspect.height

        // 1. Logo PNG overlay with visibility window
        val logoCfg = config.logo
        if (logoCfg != null && logoCfg.enabled && logoCfg.uri != null) {
            val decoded = decodeBitmapFromSaf(context, logoCfg.uri)
            if (decoded != null) {
                overlays.add(WindowedLogoOverlay(decoded, logoCfg, width, height))
            }
        }

        // 2. Dynamic frame overlay for Title Card + Burn-in Captions + Fade-to-Black
        overlays.add(
            DynamicFrameOverlay(
                width = width,
                height = height,
                titleCard = config.titleCard,
                captions = config.burnInCaptions,
                breakdown = breakdown
            )
        )

        return OverlayEffect(overlays.build())
    }

    private fun decodeBitmapFromSaf(context: Context, uri: android.net.Uri): Bitmap? {
        return try {
            context.contentResolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream)
            }
        } catch (_: Exception) {
            null
        }
    }

    private class WindowedLogoOverlay(
        private val logoBitmap: Bitmap,
        private val config: LogoOverlayConfig,
        private val videoWidth: Int,
        private val videoHeight: Int
    ) : BitmapOverlay() {

        private val emptyBitmap = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
        private val scaledBitmap: Bitmap by lazy {
            val ref = min(videoWidth, videoHeight) / 1080f
            val targetH = max(16, (112f * ref * config.scale).toInt())
            val ratio = logoBitmap.width.toFloat() / max(1, logoBitmap.height).toFloat()
            val targetW = max(16, (targetH * ratio).toInt())
            Bitmap.createScaledBitmap(logoBitmap, targetW, targetH, true)
        }

        override fun getBitmap(presentationTimeUs: Long): Bitmap {
            val t = presentationTimeUs / 1_000_000.0
            val start = max(0.0, config.startTimeSeconds)
            val end = start + max(0.0, config.durationSeconds)
            return if (t in start..end) scaledBitmap else emptyBitmap
        }

        override fun getOverlaySettings(presentationTimeUs: Long): OverlaySettings {
            val t = presentationTimeUs / 1_000_000.0
            val start = max(0.0, config.startTimeSeconds)
            val end = start + max(0.0, config.durationSeconds)
            if (t !in start..end) {
                return OverlaySettings.Builder().setAlphaScale(0f).build()
            }

            val ramp = min(0.35, config.durationSeconds * 0.15)
            val baseAlpha = (config.opacityPercent.coerceIn(0, 100) / 100f)
            val env = when {
                ramp > 0 && t < start + ramp -> ((t - start) / ramp).toFloat()
                ramp > 0 && t > end - ramp -> ((end - t) / ramp).toFloat()
                else -> 1f
            }

            val ref = min(videoWidth, videoHeight) / 1080f
            val padXNorm = (config.paddingXPx * ref) / videoWidth.toFloat() * 2f
            val padYNorm = (config.paddingYPx * ref) / videoHeight.toFloat() * 2f

            val (anchorX, anchorY, bgX, bgY) = when (config.corner) {
                LogoCorner.BOTTOM_RIGHT -> listOf(1f, -1f, 1f - padXNorm, -1f + padYNorm)
                LogoCorner.BOTTOM_LEFT -> listOf(-1f, -1f, -1f + padXNorm, -1f + padYNorm)
                LogoCorner.TOP_RIGHT -> listOf(1f, 1f, 1f - padXNorm, 1f - padYNorm)
                LogoCorner.TOP_LEFT -> listOf(-1f, 1f, -1f + padXNorm, 1f - padYNorm)
            }

            return OverlaySettings.Builder()
                .setAlphaScale(baseAlpha * env)
                .setOverlayFrameAnchor(anchorX, anchorY)
                .setBackgroundFrameAnchor(bgX, bgY)
                .build()
        }
    }

    private class DynamicFrameOverlay(
        private val width: Int,
        private val height: Int,
        private val titleCard: TitleCardOverlayConfig?,
        private val captions: List<CaptionCue>,
        private val breakdown: TimelineBreakdown
    ) : BitmapOverlay() {

        private val frameBitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        private val canvas = Canvas(frameBitmap)
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val ref = min(width, height) / 1080f

        override fun getBitmap(presentationTimeUs: Long): Bitmap {
            val t = presentationTimeUs / 1_000_000.0
            frameBitmap.eraseColor(Color.TRANSPARENT)

            drawTitleCard(t)
            drawCaption(t)
            drawFadeToBlack(t)

            return frameBitmap
        }

        private fun drawTitleCard(t: Double) {
            val tc = titleCard ?: return
            if (!tc.enabled || tc.title.isBlank()) return
            val anchor = breakdown.segments.getOrNull(tc.slideIndex) ?: breakdown.segments.firstOrNull()
            val start = (anchor?.startSeconds ?: 0.0) + max(0.0, tc.startOffsetSeconds)
            val end = start + max(0.2, tc.durationSeconds)
            if (t !in start..end) return

            val fadeIn = min(max(0.0, tc.fadeInSeconds), tc.durationSeconds * 0.45)
            val fadeOut = min(max(0.0, tc.fadeOutSeconds), tc.durationSeconds * 0.45)
            val alpha = when {
                fadeIn > 0 && t < start + fadeIn -> ((t - start) / fadeIn).toFloat()
                fadeOut > 0 && t > end - fadeOut -> ((end - t) / fadeOut).toFloat()
                else -> 1f
            }.coerceIn(0f, 1f)

            val padX = 72f * ref
            val padY = 84f * ref

            paint.color = Color.argb((alpha * 255).toInt(), 224, 122, 63)
            canvas.drawRect(padX, padY, padX + 6f * ref, padY + 86f * ref, paint)

            paint.typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            paint.textSize = 54f * ref
            paint.color = Color.argb((alpha * 255).toInt(), 245, 247, 250)
            canvas.drawText(tc.title, padX + 24f * ref, padY + 46f * ref, paint)

            if (tc.subtitle.isNotBlank()) {
                paint.typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
                paint.textSize = 24f * ref
                paint.color = Color.argb((alpha * 215).toInt(), 232, 236, 241)
                canvas.drawText(tc.subtitle, padX + 24f * ref, padY + 82f * ref, paint)
            }
        }

        private fun drawCaption(t: Double) {
            val cue = captions.firstOrNull { t in it.startTimeSeconds..it.endTimeSeconds } ?: return
            if (cue.text.isBlank()) return

            paint.typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
            paint.textSize = 38f * ref
            paint.textAlign = Paint.Align.CENTER

            val textWidth = paint.measureText(cue.text)
            val boxW = min(width * 0.86f, textWidth + 56f * ref)
            val boxH = 74f * ref
            val left = (width - boxW) / 2f
            val top = height - 86f * ref - boxH

            paint.color = Color.argb(178, 10, 12, 16)
            canvas.drawRoundRect(RectF(left, top, left + boxW, top + boxH), 12f * ref, 12f * ref, paint)

            paint.color = Color.WHITE
            canvas.drawText(cue.text, width / 2f, top + 48f * ref, paint)
            paint.textAlign = Paint.Align.LEFT
        }

        private fun drawFadeToBlack(t: Double) {
            val ftb = DeterministicTimelineMath.computeFadeToBlackAlpha(
                timeSeconds = t,
                totalDurationSeconds = breakdown.totalDurationSeconds,
                fadeToBlackDurationSeconds = breakdown.fadeToBlackDurationSeconds
            )
            if (ftb > 0f) {
                paint.color = Color.argb((ftb * 255).toInt().coerceIn(0, 255), 0, 0, 0)
                canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)
            }
        }
    }
}
