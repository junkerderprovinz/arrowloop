package arrowloop.halleluja.design

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.storage.StorageManager
import android.os.storage.StorageVolume
import android.provider.Settings
import android.util.Log
import androidx.core.content.ContextCompat
import java.io.File

/**
 * Whether the engine can reach the phone's files, and how to ask for it.
 *
 * The engine uses MANAGE_EXTERNAL_STORAGE rather than the Storage Access
 * Framework. SAF cannot set a modification time (`DocumentsProvider.update()`
 * is final and throws, still at API 36), and the sync compares size and
 * mtime. SAF is also unreachable from the engine, which runs as its own
 * process with no ContentResolver (see Engine.kt). Google allows the
 * permission for backup and restore apps.
 */
object Storage {

    /**
     * False only on an Android 10 that keeps the app in scoped storage even
     * with the permission. MANAGE_EXTERNAL_STORAGE does not exist there yet.
     */
    fun possible(context: Context): Boolean =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.R || older(context) != StorageAccess.WITHHELD

    fun granted(context: Context): Boolean =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) Environment.isExternalStorageManager()
        else older(context) == StorageAccess.GRANTED

    private fun older(context: Context): StorageAccess {
        val held = listOf(Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE)
            .all { ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED }
        val legacyView = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && Environment.isExternalStorageLegacy()
        return olderAccess(Build.VERSION.SDK_INT, held, legacyView)
    }

    /**
     * The file in which the engine reads whether it may use the shared
     * folders. Without the permission Android shows them to the engine with
     * every other app's files left out rather than refusing them, so the
     * engine cannot tell for itself. See cmd/arrowloop/android.go.
     */
    fun accessFile(context: Context): File = File(Engine.home(context), "file-access")

    /**
     * Reads the permission and passes it on to the engine, with the cards that
     * are mounted. The permission is given on a settings page that reports back
     * to nobody and a card can be pulled at any time, so the app passes both on
     * whenever it looks, and before every wake-up.
     */
    fun check(context: Context): Boolean {
        val granted = granted(context)
        try {
            accessFile(context).writeText(if (granted) "granted" else "denied")
            volumesFile(context).writeText(removable(context))
        } catch (e: Exception) {
            // The engine then runs as it did before it was told anything.
            Log.w("ArrowLoop", "could not pass on the file access: ${e.javaClass.simpleName}")
        }
        return granted
    }

    /**
     * The file in which the engine finds the cards and USB drives that are
     * mounted. Android does not list "/" to an app, so the engine's folder
     * picker has no other way to find them.
     */
    fun volumesFile(context: Context): File = File(Engine.home(context), "volumes")

    /** One "path<TAB>name" line per mounted removable volume, named as Android names it. */
    private fun removable(context: Context): String {
        val manager = context.getSystemService(StorageManager::class.java) ?: return ""
        return manager.storageVolumes
            .filter { it.isRemovable && it.state == Environment.MEDIA_MOUNTED }
            .mapNotNull { volume ->
                directory(volume)?.let { "${it.absolutePath}\t${volume.getDescription(context)}" }
            }
            .joinToString("\n")
    }

    /** Where the volume is mounted. Before Android 11 it is only known by its id. */
    private fun directory(volume: StorageVolume): File? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) volume.directory
        else volume.uuid?.let { File("/storage/$it") }

    /**
     * The system page that grants the permission to this app. Without the
     * package it opens a list of every app instead.
     */
    fun manageIntent(context: Context): Intent =
        Intent(
            Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
            Uri.parse("package:${context.packageName}"),
        )

    /** The app list, for builds that refuse the targeted page. */
    fun manageIntentFallback(): Intent =
        Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)
}

internal enum class StorageAccess { GRANTED, ASK, WITHHELD }

/**
 * File access before Android 11, where it is the ordinary storage permission.
 * Android 10 grants the permission but shows the files only to an app it
 * gave the legacy view, which `requestLegacyExternalStorage` asks for and an
 * installer that restricts the permission can still refuse.
 */
internal fun olderAccess(sdk: Int, held: Boolean, legacyView: Boolean): StorageAccess = when {
    !held -> StorageAccess.ASK
    sdk < Build.VERSION_CODES.Q || legacyView -> StorageAccess.GRANTED
    else -> StorageAccess.WITHHELD
}
