package arrowloop.halleluja.design

import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class ExitHistoryTest {

    private fun exit(at: Long, pid: Int = 1, trace: String = "") =
        Exit(at, pid, reason = 6, status = 0, importance = 125, description = "", process = "app", pss = 0, rss = 0, trace = trace)

    @Test
    fun `the newest exits come first and the oldest drop off`() {
        val merged = mergedExits(listOf(exit(1), exit(3)), listOf(exit(4), exit(2)), most = 3)
        assertEquals(listOf(4L, 3L, 2L), merged.map { it.at })
    }

    @Test
    fun `an exit kept earlier keeps its trace when Android reports it again without one`() {
        val merged = mergedExits(listOf(exit(5, trace = "\"main\" prio=5")), listOf(exit(5)), most = 5)
        assertEquals(listOf("\"main\" prio=5"), merged.map { it.trace })
    }

    @Test
    fun `two processes ending in the same millisecond are two exits`() {
        val merged = mergedExits(emptyList(), listOf(exit(5, pid = 10), exit(5, pid = 11)), most = 5)
        assertEquals(2, merged.size)
    }

    @Test
    fun `a long trace is cut at a line's end and says so`() {
        assertEquals("one\ntwo\n…", traceHead("one\ntwo\nthree", most = 9))
    }

    @Test
    fun `a short trace stays whole`() {
        assertEquals("one\ntwo", traceHead("one\ntwo", most = 100))
    }

    @Test
    fun `the tail of a long log starts at a whole line`() {
        val file = File.createTempFile("engine", ".log")
        try {
            file.writeText("first line\nsecond line\nthird\n")
            assertEquals("third\n", logTail(file, most = 10))
            assertEquals("first line\nsecond line\nthird\n", logTail(file, most = 100))
        } finally {
            file.delete()
        }
    }

    @Test
    fun `a log that is not there reads as empty`() {
        assertEquals("", logTail(File("no-such-engine.log"), most = 100))
    }
}
