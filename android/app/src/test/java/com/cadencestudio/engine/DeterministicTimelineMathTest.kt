package com.cadencestudio.engine

import android.net.Uri
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.mockito.Mockito.mock

class DeterministicTimelineMathTest {

    private val dummyUri: Uri = mock(Uri::class.java)

    private fun slide(id: String, name: String, locked: Double? = null) =
        SlideInput(id = id, name = name, uri = dummyUri, lockedDurationSeconds = locked)

    @Test
    fun `timeline math preserves exact totalDuration and overlap`() {
        val slides = listOf(slide("1", "01.png"), slide("2", "02.png"), slide("3", "03.png"), slide("4", "04.png"))
        val timing = ExportTimingConfig(tailSeconds = 4.0, crossfadeDurationSeconds = 1.0, fadeToBlackDurationSeconds = 2.0)

        val result = DeterministicTimelineMath.computeTimeline(slides, audioDurationSeconds = 28.0, timing = timing)

        assertEquals(32.0, result.totalDurationSeconds, 1e-6)
        assertEquals(3.0, result.overlapSeconds, 1e-6)
        assertEquals(8.75, result.defaultSlideDurationSeconds, 1e-6)
        assertEquals(30.0, result.fadeToBlackStartSeconds, 1e-6)
        assertEquals(32.0, result.segments.last().endSeconds, 1e-6)
    }

    @Test
    fun `locked slide override redistributes remaining duration to unlocked slides`() {
        val slides = listOf(
            slide("1", "01.png", locked = 11.0),
            slide("2", "02.png"),
            slide("3", "03.png"),
            slide("4", "04.png")
        )
        val timing = ExportTimingConfig(tailSeconds = 4.0, crossfadeDurationSeconds = 1.0, fadeToBlackDurationSeconds = 2.0)

        val result = DeterministicTimelineMath.computeTimeline(slides, audioDurationSeconds = 28.0, timing = timing)

        assertEquals(11.0, result.segments[0].durationSeconds, 1e-6)
        assertEquals(8.0, result.segments[1].durationSeconds, 1e-6)
        assertEquals(8.0, result.segments[2].durationSeconds, 1e-6)
        assertEquals(8.0, result.segments[3].durationSeconds, 1e-6)
        assertEquals(32.0, result.segments.last().endSeconds, 1e-6)
    }

    @Test
    fun `fade curves match linear exponential and equal-power boundaries`() {
        assertEquals(1f, DeterministicTimelineMath.computeFadeGain(10.0, 30.0, 3.0, FadeCurve.LINEAR), 1e-6f)
        assertEquals(0f, DeterministicTimelineMath.computeFadeGain(30.0, 30.0, 3.0, FadeCurve.LINEAR), 1e-6f)
        val linMid = DeterministicTimelineMath.computeFadeGain(28.5, 30.0, 3.0, FadeCurve.LINEAR)
        val expMid = DeterministicTimelineMath.computeFadeGain(28.5, 30.0, 3.0, FadeCurve.EXPONENTIAL)
        val sCurveMid = DeterministicTimelineMath.computeFadeGain(28.5, 30.0, 3.0, FadeCurve.S_CURVE)
        assertTrue(sCurveMid > linMid)
        assertTrue(expMid < linMid)
    }

    @Test
    fun `natural filename comparison orders numeric indices correctly`() {
        assertTrue(DeterministicTimelineMath.naturalCompare("slide2.png", "slide10.png") < 0)
    }
}
