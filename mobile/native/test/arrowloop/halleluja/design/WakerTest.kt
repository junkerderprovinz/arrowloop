package arrowloop.halleluja.design

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class WakerTest {

    @Test
    fun `the starting configuration has no job to wake for`() {
        assertFalse(hasJobs("""{"jobs":[]}"""))
    }

    @Test
    fun `a configuration whose last job was removed has none to wake for`() {
        val config = """
            {
              "jobs": [],
              "groups": [{"name": "Phone", "jobs": ["e617ca282194"]}],
              "notify": {"channels": [{"name": "ntfy"}]}
            }
        """.trimIndent()
        assertFalse(hasJobs(config))
    }

    @Test
    fun `a configuration with a job wakes for it`() {
        val config = """
            {
              "jobs": [
                {
                  "id": "e617ca282194",
                  "name": "Photos",
                  "left": "/storage/emulated/0/DCIM",
                  "right": "nas:/photos",
                  "state": "photos.db"
                }
              ]
            }
        """.trimIndent()
        assertTrue(hasJobs(config))
    }

    @Test
    fun `two jobs asked to start get deferred starts of their own`() {
        // The low twelve bits of their hashes are the same.
        val first = Waker.startId(emptyMap(), "fae8ac6287d2")
        val second = Waker.startId(mapOf("fae8ac6287d2" to first), "322b7f1ea74e")
        assertNotEquals(first, second)
    }

    @Test
    fun `a job asked to start twice is started once`() {
        val known = mapOf("fae8ac6287d2" to 0x1000, "322b7f1ea74e" to 0x1001)
        assertEquals(0x1001, Waker.startId(known, "322b7f1ea74e"))
    }
}
