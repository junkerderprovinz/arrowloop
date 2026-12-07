package arrowloop.halleluja.design

import org.junit.Assert.assertEquals
import org.junit.Test

class FailedNoteTest {

    @Test
    fun `a run that failed on its own is told by its reason`() {
        assertEquals(FailedNote.REASON, failedNote(cut = false, stopped = false))
    }

    @Test
    fun `a run Android cut short is told as cut, whatever the engine made of it`() {
        assertEquals(FailedNote.CUT, failedNote(cut = true, stopped = false))
    }

    @Test
    fun `a run the person stopped is not told as failed`() {
        assertEquals(FailedNote.NONE, failedNote(cut = false, stopped = true))
        assertEquals(FailedNote.NONE, failedNote(cut = true, stopped = true))
    }
}
