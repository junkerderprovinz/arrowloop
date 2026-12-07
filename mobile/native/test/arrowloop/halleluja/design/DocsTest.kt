package arrowloop.halleluja.design

import java.io.Closeable
import java.io.IOException
import org.junit.Assert.assertEquals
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

class FolderNamesTest {

    private val a = "content://one/tree/primary%3ADocuments"
    private val b = "content://two/tree/Documents"
    private val c = "content://three/tree/Documents"

    @Test
    fun `folders with the same name are numbered in the order they were added`() {
        assertEquals(
            mapOf(a to "Documents", b to "Documents 2"),
            folderNames(listOf(a, b), emptyMap()) { "Documents" },
        )
    }

    @Test
    fun `a folder keeps its name when another one with the same name is removed`() {
        val kept = mapOf(a to "Documents", b to "Documents 2")
        assertEquals(mapOf(b to "Documents 2"), folderNames(listOf(b), kept) { "Documents" })
    }

    @Test
    fun `a new folder never takes the name of one that was removed`() {
        val kept = mapOf(a to "Documents", b to "Documents 2")
        assertEquals(
            mapOf(b to "Documents 2", c to "Documents 3"),
            folderNames(listOf(b, c), kept) { "Documents" },
        )
    }

    @Test
    fun `a folder picked again gets its old name back`() {
        val kept = mapOf(a to "Documents", b to "Documents 2")
        assertEquals(
            mapOf(b to "Documents 2", a to "Documents"),
            folderNames(listOf(b, a), kept) { "Documents" },
        )
    }

    @Test
    fun `a folder its app renamed keeps the name the jobs know`() {
        val kept = mapOf(a to "Documents")
        assertEquals(mapOf(a to "Documents"), folderNames(listOf(a), kept) { "Notes" })
    }
}
