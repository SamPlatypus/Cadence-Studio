package com.cadencestudio.engine

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import kotlin.math.roundToInt

/**
 * Offline PCM-16 audio processor plugged directly into Media3 Transformer.
 * Applies deterministic loudness gain normalization and sample-accurate
 * end fade-out (Linear, Exponential, or Equal-Power S-curve).
 */
@UnstableApi
class FadeAndNormalizeAudioProcessor(
    private val totalDurationSeconds: Double,
    private val fadeToBlackDurationSeconds: Double,
    private val fadeCurve: FadeCurve,
    private val baseGainLinear: Float = 1.0f
) : BaseAudioProcessor() {

    private var framesProcessed: Long = 0L

    override fun onConfigure(inputAudioFormat: AudioFormat): AudioFormat {
        if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT) {
            return AudioFormat.NOT_SET
        }
        return inputAudioFormat
    }

    override fun onFlush() {
        framesProcessed = 0L
    }

    override fun onReset() {
        framesProcessed = 0L
    }

    override fun queueInput(inputBuffer: ByteBuffer) {
        val remaining = inputBuffer.remaining()
        if (remaining == 0) return

        val channelCount = inputAudioFormat.channelCount
        val sampleRate = inputAudioFormat.sampleRate.coerceAtLeast(1)
        val frameBytes = channelCount * 2 // 16-bit PCM = 2 bytes per sample
        val out = replaceOutputBuffer(remaining)

        while (inputBuffer.remaining() >= frameBytes) {
            val timeSeconds = framesProcessed.toDouble() / sampleRate.toDouble()
            val fadeGain = DeterministicTimelineMath.computeFadeGain(
                timeSeconds = timeSeconds,
                totalDurationSeconds = totalDurationSeconds,
                fadeToBlackDurationSeconds = fadeToBlackDurationSeconds,
                curve = fadeCurve
            )
            val totalGain = baseGainLinear * fadeGain

            for (ch in 0 until channelCount) {
                val sample = inputBuffer.short.toInt()
                val scaled = (sample * totalGain).roundToInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt())
                out.putShort(scaled.toShort())
            }
            framesProcessed++
        }

        // Pass through any trailing odd bytes safely (should not occur for aligned PCM frames)
        while (inputBuffer.hasRemaining()) {
            out.put(inputBuffer.get())
        }

        out.flip()
    }
}
