package arrowloop.halleluja.design

import org.junit.Assert.assertEquals
import org.junit.Test

class FailureTest {

    @Test
    fun `a refusal is told in the engine's words without the job's name`() {
        assertEquals(
            "the right side could not be listed: open /backup: permission denied",
            engineWords("home: the right side could not be listed: open /backup: permission denied", "home"),
        )
    }

    @Test
    fun `a reason that names no job is told whole`() {
        assertEquals("open /backup: permission denied", engineWords("open /backup: permission denied", ""))
    }
}
