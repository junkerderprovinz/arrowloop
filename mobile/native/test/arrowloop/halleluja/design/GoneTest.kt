package arrowloop.halleluja.design

import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Test

class GoneTest {

    @Test
    fun `the last sync is read from the engine's time with its offset`() {
        assertEquals(
            Instant.parse("2026-11-27T22:34:43.5Z").toEpochMilli(),
            lastSync("2026-11-27T23:34:43.5+01:00"),
        )
    }
}
