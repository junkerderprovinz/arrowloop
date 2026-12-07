package arrowloop.halleluja.design

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class StartOutcomeTest {

    @Test
    fun `a finished run counts what it did`() {
        val due = Due().with(Ran(job = "Photos", copied = 3, trashed = 2, conflicts = 1))
        assertEquals(Due(ran = 1, copied = 3, trashed = 2, conflicts = 1), due)
    }

    @Test
    fun `what a job without a trash trashed counts as deleted`() {
        val due = Due().with(Ran(job = "Photos", trashed = 2, noTrash = true))
        assertEquals(Due(ran = 1, deleted = 2), due)
    }

    @Test
    fun `a stopped run counts as failed, not as finished`() {
        val due = Due().with(Ran(job = "Photos", stopped = true, copied = 3))
        assertEquals(1, due.failed)
        assertEquals("stopped", due.failure)
        assertEquals("Photos", due.failedJob)
        assertFalse(due.changed())
    }

    @Test
    fun `the first failure is the one told`() {
        val due = Due()
            .with(Ran(job = "Photos", err = "open /sdcard: permission denied", failure = "permissionDenied"))
            .with(Ran(job = "Music", stopped = true))
        assertEquals(2, due.failed)
        assertEquals("permissionDenied", due.failure)
        assertEquals("Photos: open /sdcard: permission denied", due.reason)
    }
}
