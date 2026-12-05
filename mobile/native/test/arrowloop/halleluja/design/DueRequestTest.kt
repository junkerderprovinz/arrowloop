package arrowloop.halleluja.design

import org.junit.Assert.assertEquals
import org.junit.Test

class DueRequestTest {

    @Test
    fun `a wake-up by the clock asks for the due jobs alone`() {
        assertEquals("{}", dueRequest(changed = false))
    }

    @Test
    fun `a wake-up for a change asks for the watching jobs as well`() {
        assertEquals("""{"changed":true}""", dueRequest(changed = true))
    }
}
