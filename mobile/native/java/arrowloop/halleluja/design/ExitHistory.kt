package arrowloop.halleluja.design

import java.io.File
import java.io.RandomAccessFile

/** One time this app's process ended, as ApplicationExitInfo tells it. src/exits.ts reads the same fields. */
internal data class Exit(
    val at: Long,
    val pid: Int,
    val reason: Int,
    val status: Int,
    val importance: Int,
    val description: String,
    val process: String,
    val pss: Long,
    val rss: Long,
    val trace: String,
)

/**
 * The newest exits first, each once, at most `most`. An exit kept earlier wins
 * over Android's copy of it, since Android may have deleted its trace since.
 */
internal fun mergedExits(kept: List<Exit>, fresh: List<Exit>, most: Int): List<Exit> =
    (kept + fresh).distinctBy { it.pid to it.at }.sortedByDescending { it.at }.take(most)

/**
 * The start of a thread dump, cut at the end of a line. The main thread comes
 * first, and it is the one a hang is about. The whole dump runs to megabytes.
 */
internal fun traceHead(text: String, most: Int): String {
    if (text.length <= most) return text
    val end = text.lastIndexOf('\n', most).takeIf { it > 0 } ?: most
    return text.substring(0, end) + "\n…"
}

/** The last `most` bytes of a log, from the first whole line in them, or "" for no file. */
internal fun logTail(file: File, most: Int): String {
    if (!file.exists()) return ""
    RandomAccessFile(file, "r").use { log ->
        val length = log.length()
        if (length <= most) return file.readText()
        log.seek(length - most)
        val bytes = ByteArray(most)
        log.readFully(bytes)
        val text = String(bytes, Charsets.UTF_8)
        return text.substringAfter('\n', text)
    }
}
