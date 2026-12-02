package arrowloop.halleluja.design

import java.io.File
import java.security.GeneralSecurityException
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** Seals with a key of its own, as the Keystore would with one it keeps. */
private open class TestSealer : KeySealer {
    private val key = SecretKeySpec(ByteArray(32) { 7 }, "AES")

    override fun seal(plain: ByteArray): ByteArray {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        val iv = ByteArray(12) { 1 }
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv))
        return iv + cipher.doFinal(plain)
    }

    override fun open(sealed: ByteArray): ByteArray {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, sealed, 0, 12))
        return cipher.doFinal(sealed, 12, sealed.size - 12)
    }
}

class AppKeyTest {

    @get:Rule
    val folder = TemporaryFolder()

    private val keyA = ByteArray(32) { 0xaa.toByte() }
    private val keyB = ByteArray(32) { 0xbb.toByte() }
    private val logged = mutableListOf<String>()

    private val sealed get() = File(folder.root, "app.key.sealed")
    private val keyFile get() = File(folder.root, "app.key")

    private fun hex(key: ByteArray) = key.joinToString("") { "%02x".format(it) } + "\n"

    private fun load(sealer: KeySealer = TestSealer()) = appKey(sealed, keyFile, sealer) { logged.add(it) }

    @Test
    fun `a new install seals a new key and writes no key file`() {
        val key = load()
        assertNotNull(key)
        assertEquals(32, key!!.size)
        assertFalse(keyFile.exists())
        assertArrayEquals(key, load())
    }

    @Test
    fun `a key file is sealed and removed`() {
        keyFile.writeText(hex(keyA))
        assertArrayEquals(keyA, load())
        assertFalse(keyFile.exists())
        assertArrayEquals(keyA, TestSealer().open(sealed.readBytes()))
        assertEquals(1, logged.size)
    }

    @Test
    fun `a key file left beside the same sealed key is removed`() {
        sealed.writeBytes(TestSealer().seal(keyA))
        keyFile.writeText(hex(keyA))
        assertArrayEquals(keyA, load())
        assertFalse(keyFile.exists())
    }

    @Test
    fun `the sealed key wins over another in the file, which is left alone`() {
        sealed.writeBytes(TestSealer().seal(keyA))
        keyFile.writeText(hex(keyB))
        assertArrayEquals(keyA, load())
        assertEquals(hex(keyB), keyFile.readText())
        assertEquals(1, logged.size)
    }

    @Test
    fun `a Keystore that refuses to seal leaves the key in the file`() {
        keyFile.writeText(hex(keyA))
        val refusing = object : TestSealer() {
            override fun seal(plain: ByteArray): ByteArray = throw GeneralSecurityException("refused")
        }
        assertNull(load(refusing))
        assertEquals(hex(keyA), keyFile.readText())
        assertFalse(sealed.exists())
        assertEquals(1, logged.size)
    }

    @Test
    fun `a sealed key that opens to another key is dropped and the file kept`() {
        keyFile.writeText(hex(keyA))
        val garbling = object : TestSealer() {
            override fun open(sealed: ByteArray): ByteArray = super.open(sealed).also { it[0] = 0 }
        }
        assertNull(load(garbling))
        assertEquals(hex(keyA), keyFile.readText())
        assertFalse(sealed.exists())
        assertFalse(File(folder.root, "app.key.sealed.new").exists())
    }

    @Test
    fun `a sealed key that no longer opens leaves the key to the engine`() {
        sealed.writeBytes(ByteArray(60) { 3 })
        keyFile.writeText(hex(keyA))
        assertNull(load())
        assertEquals(hex(keyA), keyFile.readText())
    }

    @Test
    fun `an unfinished key file is left to the engine`() {
        keyFile.writeText("3f9a")
        assertNull(load())
        assertEquals("3f9a", keyFile.readText())
        assertFalse(sealed.exists())
    }

    @Test
    fun `a start that dies before removing the key file leaves the next one the same key`() {
        keyFile.writeText(hex(keyA))
        val dying = object : TestSealer() {
            override fun seal(plain: ByteArray): ByteArray {
                val out = super.seal(plain)
                sealed.writeBytes(out)
                throw IllegalStateException("died")
            }
        }
        assertNull(load(dying))
        assertTrue(keyFile.exists())
        assertArrayEquals(keyA, load())
        assertFalse(keyFile.exists())
    }
}
