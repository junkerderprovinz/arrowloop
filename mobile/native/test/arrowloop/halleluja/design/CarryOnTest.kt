package arrowloop.halleluja.design

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CarryOnTest {

    @Test
    fun `a start asked for as a run ends is taken on`() {
        assertTrue(carriesOn(waiting = true, failed = false, stopped = false))
    }

    @Test
    fun `a start the engine could not take is not tried again`() {
        assertFalse(carriesOn(waiting = true, failed = true, stopped = false))
    }

    @Test
    fun `a start asked for after the person stopped the run gets a run of its own`() {
        assertTrue(carriesOn(waiting = true, failed = true, stopped = true))
        assertTrue(carriesOn(waiting = true, failed = false, stopped = true))
    }

    @Test
    fun `a run with no start waiting ends`() {
        assertFalse(carriesOn(waiting = false, failed = false, stopped = false))
        assertFalse(carriesOn(waiting = false, failed = true, stopped = true))
    }
}
