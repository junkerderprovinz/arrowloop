package arrowloop.halleluja.design

import android.content.ContextWrapper
import java.io.InputStream
import java.io.OutputStream
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import kotlin.system.measureTimeMillis
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EngineStopTest {

    /** An engine that winds down for a while after SIGTERM, or never if stubborn. */
    private class Stopping(private val windDownMs: Long, private val stubborn: Boolean = false) : Process() {
        @Volatile
        var alive = true
        var killed = false

        override fun waitFor(timeout: Long, unit: TimeUnit): Boolean {
            if (stubborn && !killed) return false
            Thread.sleep(minOf(windDownMs, unit.toMillis(timeout)))
            alive = false
            return true
        }

        override fun waitFor(): Int {
            waitFor(Long.MAX_VALUE, TimeUnit.MILLISECONDS)
            return 0
        }

        override fun destroyForcibly(): Process {
            killed = true
            return this
        }

        override fun isAlive() = alive
        override fun exitValue() = 0
        override fun destroy() {}
        override fun getOutputStream(): OutputStream = OutputStream.nullOutputStream()
        override fun getInputStream(): InputStream = InputStream.nullInputStream()
        override fun getErrorStream(): InputStream = InputStream.nullInputStream()
    }

    @Test
    fun `an engine told to stop is waited for until it has exited`() {
        val engine = Stopping(windDownMs = 200)
        awaitExit(engine)
        assertFalse(engine.alive)
        assertFalse(engine.killed)
    }

    @Test
    fun `an engine that does not stop is killed`() {
        val engine = Stopping(windDownMs = 0, stubborn = true)
        awaitExit(engine)
        assertTrue(engine.killed)
        assertFalse(engine.alive)
    }

    @Test
    fun `a stop is not held up by a restart waiting for the old engine, and wins over it`() {
        val old = Stopping(windDownMs = 600)
        Engine::class.java.getDeclaredField("process").apply { isAccessible = true }.set(Engine, old)
        // The context is never used: the restart gives way to the stop before it starts anything.
        val restarting = thread { Engine.restart(ContextWrapper(null)) }
        while (Engine.alive()) Thread.sleep(5)
        val took = measureTimeMillis { Engine.stop() }
        restarting.join()
        assertTrue("stop took $took ms", took < 300)
        assertFalse(old.alive)
        assertFalse(Engine.alive())
    }
}
