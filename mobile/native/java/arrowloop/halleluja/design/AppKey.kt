package arrowloop.halleluja.design

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.security.KeyStore
import java.security.KeyStoreException
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Keeps the engine's key sealed with a key that never leaves the Android
 * Keystore, so a copy of the app's files opens nothing the key seals: the
 * pairing, the sign-in and the VPN logins. The engine runs in a process of its
 * own and cannot reach the Keystore, so it gets the key at every start.
 */
object AppKey {

    /** security.KeyEnv, which the engine reads before any key file. */
    private const val ENV = "ARROWLOOP_APP_KEY"

    /**
     * The variable that hands the engine its key, or nothing when the
     * Keystore cannot be used and the key stays in the engine's own file.
     */
    fun environment(context: Context, log: (String) -> Unit): Map<String, String> {
        val key = try {
            appKey(
                File(context.filesDir, "app.key.sealed"),
                File(Engine.home(context), "app.key"),
                KeystoreSealer,
                log,
            )
        } catch (e: Exception) {
            log("the key stays in app.key, since the Android Keystore cannot be used: ${e.javaClass.simpleName}")
            null
        }
        return key?.let { mapOf(ENV to it.joinToString("") { b -> "%02x".format(b) }) } ?: emptyMap()
    }
}

internal interface KeySealer {
    fun seal(plain: ByteArray): ByteArray
    fun open(sealed: ByteArray): ByteArray
}

/**
 * Returns the engine's key from [sealedFile], sealing it there on first use:
 * the key from the engine's [keyFile] if it has one, else a new one. The file
 * goes only once the sealed key has been read back and opened, since a key
 * lost is everything sealed with it lost. Null leaves the key to the engine,
 * which reads its file or draws one as it does without the Keystore.
 */
internal fun appKey(sealedFile: File, keyFile: File, sealer: KeySealer, log: (String) -> Unit): ByteArray? {
    val inFile = readKeyFile(keyFile)
    if (sealedFile.exists()) {
        val key = try {
            sealer.open(sealedFile.readBytes())
        } catch (e: Exception) {
            log("the sealed key does not open (${e.javaClass.simpleName}), so the engine keeps to app.key")
            return null
        }
        when {
            inFile == KeyFile.Missing -> {}
            inFile is KeyFile.Holds && inFile.key.contentEquals(key) -> keyFile.delete()
            else -> log("app.key does not hold the sealed key, which is the one in use, so the file is left as it is")
        }
        return key
    }

    val key = when (inFile) {
        is KeyFile.Holds -> inFile.key
        KeyFile.Missing -> ByteArray(32).also { SecureRandom().nextBytes(it) }
        // The engine knows whether anything was made with a key the file
        // should have held, and refuses to start if so.
        KeyFile.Other -> return null
    }
    try {
        sealInto(sealedFile, key, sealer)
    } catch (e: Exception) {
        log("the key stays in app.key, since the Android Keystore did not keep it: ${e.javaClass.simpleName}")
        return null
    }
    if (inFile is KeyFile.Holds) {
        if (keyFile.delete()) {
            log("moved the key from app.key into the Android Keystore")
        } else {
            log("the key is sealed in the Android Keystore, but app.key could not be removed")
        }
    }
    return key
}

private fun sealInto(file: File, key: ByteArray, sealer: KeySealer) {
    val next = File(file.parentFile, "${file.name}.new")
    try {
        FileOutputStream(next).use {
            it.write(sealer.seal(key))
            it.fd.sync()
        }
        if (!sealer.open(next.readBytes()).contentEquals(key)) {
            throw IOException("the sealed key opens to another key")
        }
        if (!next.renameTo(file)) throw IOException("could not put ${file.name} in place")
    } finally {
        next.delete()
    }
}

private sealed interface KeyFile {
    object Missing : KeyFile
    class Holds(val key: ByteArray) : KeyFile
    /** Unfinished or not a key at all. */
    object Other : KeyFile
}

private fun readKeyFile(file: File): KeyFile {
    if (!file.exists()) return KeyFile.Missing
    val text = file.readText().trim().lowercase()
    if (text.length != 64 || text.any { it !in "0123456789abcdef" }) return KeyFile.Other
    return KeyFile.Holds(ByteArray(32) { text.substring(2 * it, 2 * it + 2).toInt(16).toByte() })
}

/** AES-GCM under a key the Keystore makes and never hands out. */
private object KeystoreSealer : KeySealer {

    private const val ALIAS = "arrowloop-app-key"
    private const val IV_SIZE = 12
    private const val TAG_BITS = 128

    private fun keyStore() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    private fun existingKey(): SecretKey =
        keyStore().getKey(ALIAS, null) as? SecretKey ?: throw KeyStoreException("no key under $ALIAS")

    private fun keyForSealing(): SecretKey {
        (keyStore().getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return generator.generateKey()
    }

    override fun seal(plain: ByteArray): ByteArray {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, keyForSealing())
        return cipher.iv + cipher.doFinal(plain)
    }

    override fun open(sealed: ByteArray): ByteArray {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, existingKey(), GCMParameterSpec(TAG_BITS, sealed, 0, IV_SIZE))
        return cipher.doFinal(sealed, IV_SIZE, sealed.size - IV_SIZE)
    }
}
