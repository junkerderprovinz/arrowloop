package arrowloop.halleluja.design

import java.io.Closeable
import java.io.IOException
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class DocsTest {

    private class Connection : Closeable {
        var closed = false
        override fun close() {
            closed = true
        }
    }

    @Test
    fun `an engine that hangs up in the middle of a file ends that request alone`() {
        val conn = Connection()
        val broken = IOException("Broken pipe")
        assertSame(broken, exchange(conn) { throw broken })
        assertTrue(conn.closed)
    }

    @Test
    fun `a request answered whole reports nothing`() {
        val conn = Connection()
        assertNull(exchange(conn) {})
        assertTrue(conn.closed)
    }
}
