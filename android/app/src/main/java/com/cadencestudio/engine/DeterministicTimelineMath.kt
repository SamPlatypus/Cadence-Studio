package com.cadencestudio.engine

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

data class SlideSegment(
    val slideId: String,
    val index: Int,
    val startSeconds: Double,
    val endSeconds: Double,
    val durationSeconds: Double,
    val locked: Boolean
)

data class TimelineBreakdown(
    val audioDurationSeconds: Double,
    val tailSeconds: Double,
    val outroDurationSeconds: Double,
    val totalDurationSeconds: Double,
    val slideAreaDurationSeconds: Double,
    val effectiveFadeSeconds: Double,
    val overlapSeconds: Double,
    val defaultSlideDurationSeconds: Double,
    val fadeToBlackStartSeconds: Double,
    val fadeToBlackDurationSeconds: Double,
    val segments: List<SlideSegment>
)

object DeterministicTimelineMath {
    const val MIN_SLIDE_DURATION_SECONDS = 0.5

    /**
     * Exact deterministic timeline calculation matching the web studio engine:
     *   totalDuration = audioDuration + tailSeconds
     *   overlap = (slideCount - 1) * fadeDuration
     *   slideDuration = (slideAreaDuration + overlap) / slideCount
     */
    fun computeTimeline(
        slides: List<SlideInput>,
        audioDurationSeconds: Double,
        timing: ExportTimingConfig,
        outroCard: OutroCardInput? = null
    ): TimelineBreakdown {
        val safeAudio = max(0.0, audioDurationSeconds)
        val safeTail = max(0.0, timing.tailSeconds)
        val totalDuration = safeAudio + safeTail
        val slideCount = slides.size

        val hasOutro = outroCard != null && outroCard.enabled && outroCard.uri != null
        val outroDuration = if (hasOutro && slideCount > 0) {
            min(max(0.0, outroCard!!.durationSeconds), max(0.0, totalDuration - MIN_SLIDE_DURATION_SECONDS))
        } else {
            0.0
        }

        val slideArea = max(0.0, totalDuration - outroDuration)
        val fadeToBlack = min(max(0.0, timing.fadeToBlackDurationSeconds), totalDuration)

        if (slideCount == 0) {
            return TimelineBreakdown(
                audioDurationSeconds = safeAudio,
                tailSeconds = safeTail,
                outroDurationSeconds = outroDuration,
                totalDurationSeconds = totalDuration,
                slideAreaDurationSeconds = slideArea,
                effectiveFadeSeconds = 0.0,
                overlapSeconds = 0.0,
                defaultSlideDurationSeconds = 0.0,
                fadeToBlackStartSeconds = max(0.0, totalDuration - fadeToBlack),
                fadeToBlackDurationSeconds = fadeToBlack,
                segments = emptyList()
            )
        }

        val effectiveFade = if (slideCount > 1) {
            min(max(0.0, timing.crossfadeDurationSeconds), slideArea * 0.45)
        } else {
            0.0
        }
        val overlap = if (slideCount > 1) (slideCount - 1) * effectiveFade else 0.0
        val totalSlideSpan = slideArea + overlap
        val defaultSlideDuration = totalSlideSpan / slideCount

        var lockedSum = 0.0
        var unlockedCount = 0
        for (slide in slides) {
            if (slide.lockedDurationSeconds != null) {
                lockedSum += max(MIN_SLIDE_DURATION_SECONDS, slide.lockedDurationSeconds)
            } else {
                unlockedCount++
            }
        }

        val remaining = totalSlideSpan - lockedSum
        val rawDurations = when {
            unlockedCount == 0 -> {
                val scale = if (lockedSum > 0.0) totalSlideSpan / lockedSum else 1.0
                slides.map {
                    max(MIN_SLIDE_DURATION_SECONDS, (it.lockedDurationSeconds ?: defaultSlideDuration) * scale)
                }
            }
            remaining < unlockedCount * MIN_SLIDE_DURATION_SECONDS -> {
                val budgetForLocked = max(
                    MIN_SLIDE_DURATION_SECONDS * (slideCount - unlockedCount),
                    totalSlideSpan - unlockedCount * MIN_SLIDE_DURATION_SECONDS
                )
                val lockedScale = if (lockedSum > 0.0) budgetForLocked / lockedSum else 1.0
                slides.map { s ->
                    if (s.lockedDurationSeconds != null) {
                        max(MIN_SLIDE_DURATION_SECONDS, s.lockedDurationSeconds * lockedScale)
                    } else {
                        MIN_SLIDE_DURATION_SECONDS
                    }
                }
            }
            else -> {
                val unlockedDur = remaining / unlockedCount
                slides.map { s ->
                    if (s.lockedDurationSeconds != null) {
                        max(MIN_SLIDE_DURATION_SECONDS, s.lockedDurationSeconds)
                    } else {
                        unlockedDur
                    }
                }
            }
        }.toMutableList()

        // Micro-normalize floating-point drift on final segment
        val drift = totalSlideSpan - rawDurations.sum()
        if (kotlin.math.abs(drift) > 1e-6) {
            rawDurations[rawDurations.lastIndex] += drift
        }

        val segments = ArrayList<SlideSegment>(slideCount)
        var cursor = 0.0
        for (i in slides.indices) {
            val start = cursor
            val end = if (i == slideCount - 1) slideArea else start + rawDurations[i]
            segments += SlideSegment(
                slideId = slides[i].id,
                index = i,
                startSeconds = start,
                endSeconds = end,
                durationSeconds = max(0.0, end - start),
                locked = slides[i].lockedDurationSeconds != null
            )
            cursor = end - effectiveFade
        }

        return TimelineBreakdown(
            audioDurationSeconds = safeAudio,
            tailSeconds = safeTail,
            outroDurationSeconds = outroDuration,
            totalDurationSeconds = totalDuration,
            slideAreaDurationSeconds = slideArea,
            effectiveFadeSeconds = effectiveFade,
            overlapSeconds = overlap,
            defaultSlideDurationSeconds = defaultSlideDuration,
            fadeToBlackStartSeconds = max(0.0, totalDuration - fadeToBlack),
            fadeToBlackDurationSeconds = fadeToBlack,
            segments = segments
        )
    }

    /**
     * Sample-accurate audio fade-out gain multiplier (0f..1f).
     */
    fun computeFadeGain(
        timeSeconds: Double,
        totalDurationSeconds: Double,
        fadeToBlackDurationSeconds: Double,
        curve: FadeCurve
    ): Float {
        if (fadeToBlackDurationSeconds <= 0.0 || totalDurationSeconds <= 0.0) return 1f
        val fadeStart = totalDurationSeconds - fadeToBlackDurationSeconds
        if (timeSeconds <= fadeStart) return 1f
        if (timeSeconds >= totalDurationSeconds) return 0f

        val u = ((timeSeconds - fadeStart) / fadeToBlackDurationSeconds).coerceIn(0.0, 1.0)
        val rem = 1.0 - u
        return when (curve) {
            FadeCurve.LINEAR -> rem.toFloat()
            FadeCurve.EXPONENTIAL -> if (rem <= 0.0001) 0f else rem.pow(2.6).toFloat()
            FadeCurve.S_CURVE -> cos(u * PI / 2.0).toFloat()
        }
    }

    /**
     * Smoothstep fade-to-black overlay alpha (0f = transparent, 1f = solid black).
     */
    fun computeFadeToBlackAlpha(
        timeSeconds: Double,
        totalDurationSeconds: Double,
        fadeToBlackDurationSeconds: Double
    ): Float {
        if (fadeToBlackDurationSeconds <= 0.0 || totalDurationSeconds <= 0.0) return 0f
        val fadeStart = totalDurationSeconds - fadeToBlackDurationSeconds
        if (timeSeconds <= fadeStart) return 0f
        if (timeSeconds >= totalDurationSeconds) return 1f
        val u = ((timeSeconds - fadeStart) / fadeToBlackDurationSeconds).coerceIn(0.0, 1.0)
        return (u * u * (3.0 - 2.0 * u)).toFloat()
    }

    /**
     * Natural alphanumeric comparator so "slide2.png" precedes "slide10.png".
     */
    fun naturalCompare(a: String, b: String): Int {
        val regex = Regex("(\\d+|\\D+)")
        val partsA = regex.findAll(a.lowercase()).map { it.value }.toList()
        val partsB = regex.findAll(b.lowercase()).map { it.value }.toList()
        val maxLen = max(partsA.size, partsB.size)

        for (i in 0 until maxLen) {
            val pa = partsA.getOrElse(i) { "" }
            val pb = partsB.getOrElse(i) { "" }
            val na = pa.toLongOrNull()
            val nb = pb.toLongOrNull()
            if (na != null && nb != null) {
                if (na != nb) return na.compareTo(nb)
                if (pa.length != pb.length) return pa.length.compareTo(pb.length)
            } else if (pa != pb) {
                return pa.compareTo(pb)
            }
        }
        return 0
    }
}
