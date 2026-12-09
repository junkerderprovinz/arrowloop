package arrowloop.halleluja.design

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build
import android.util.Log
import androidx.annotation.RequiresApi
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableArray
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Why Android ended this app the last few times, from Android 11 on. They are
 * kept in the app's files, since Android keeps only a short history and drops
 * the thread dump of a hang before somebody gets round to reporting it.
 */
object Exits {

    private const val TAG = "ArrowLoop"

    private const val KEPT = 5

    /** In characters. Enough for the main thread and a few more, and small enough to share. */
    private const val TRACE = 16_000

    private fun file(context: Context) = File(context.filesDir, "exits.json")

    /** Adds what Android knows to the kept exits and returns them, newest first. */
    @Synchronized
    internal fun keep(context: Context): List<Exit> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return emptyList()
        val kept = read(context)
        val merged = try {
            mergedExits(kept, fromAndroid(context), KEPT)
        } catch (e: Exception) {
            Log.w(TAG, "could not read why the app last ended: ${e.javaClass.simpleName}")
            return kept
        }
        if (merged != kept) {
            try {
                file(context).writeText(JSONArray(merged.map { toJson(it) }).toString())
            } catch (e: Exception) {
                Log.w(TAG, "could not keep why the app last ended: ${e.javaClass.simpleName}")
            }
        }
        return merged
    }

    internal fun toJs(exits: List<Exit>): WritableArray = Arguments.createArray().apply {
        for (exit in exits) {
            pushMap(
                Arguments.createMap().apply {
                    putDouble("at", exit.at.toDouble())
                    putInt("pid", exit.pid)
                    putInt("reason", exit.reason)
                    putInt("status", exit.status)
                    putInt("importance", exit.importance)
                    putString("description", exit.description)
                    putString("process", exit.process)
                    putDouble("pss", exit.pss.toDouble())
                    putDouble("rss", exit.rss.toDouble())
                    putString("trace", exit.trace)
                },
            )
        }
    }

    @RequiresApi(Build.VERSION_CODES.R)
    private fun fromAndroid(context: Context): List<Exit> {
        val manager = context.getSystemService(ActivityManager::class.java) ?: return emptyList()
        return manager.getHistoricalProcessExitReasons(context.packageName, 0, KEPT).map { info ->
            Exit(
                at = info.timestamp,
                pid = info.pid,
                reason = info.reason,
                status = info.status,
                importance = info.importance,
                description = info.description.orEmpty(),
                process = info.processName,
                pss = info.pss,
                rss = info.rss,
                trace = if (info.reason == ApplicationExitInfo.REASON_ANR) trace(info) else "",
            )
        }
    }

    /**
     * The dump Android took of a hang. A native crash carries a tombstone in
     * protobuf instead, which is no text to show.
     */
    @RequiresApi(Build.VERSION_CODES.R)
    private fun trace(info: ApplicationExitInfo): String = try {
        info.traceInputStream?.use { stream ->
            // A little past the cut, so traceHead finds a line's end. Not
            // readNBytes, which Android has only from 13 on.
            val bytes = ByteArray(TRACE * 2)
            var filled = 0
            while (filled < bytes.size) {
                val got = stream.read(bytes, filled, bytes.size - filled)
                if (got < 0) break
                filled += got
            }
            traceHead(String(bytes, 0, filled, Charsets.UTF_8), TRACE)
        } ?: ""
    } catch (e: Exception) {
        Log.w(TAG, "could not read the trace of a hang: ${e.javaClass.simpleName}")
        ""
    }

    private fun read(context: Context): List<Exit> = try {
        val array = JSONArray(file(context).takeIf { it.exists() }?.readText() ?: "[]")
        (0 until array.length()).map { fromJson(array.getJSONObject(it)) }
    } catch (e: Exception) {
        Log.w(TAG, "could not read the kept exits: ${e.javaClass.simpleName}")
        emptyList()
    }

    private fun toJson(exit: Exit) = JSONObject().apply {
        put("at", exit.at)
        put("pid", exit.pid)
        put("reason", exit.reason)
        put("status", exit.status)
        put("importance", exit.importance)
        put("description", exit.description)
        put("process", exit.process)
        put("pss", exit.pss)
        put("rss", exit.rss)
        put("trace", exit.trace)
    }

    private fun fromJson(json: JSONObject) = Exit(
        at = json.getLong("at"),
        pid = json.getInt("pid"),
        reason = json.getInt("reason"),
        status = json.getInt("status"),
        importance = json.getInt("importance"),
        description = json.optString("description"),
        process = json.optString("process"),
        pss = json.optLong("pss"),
        rss = json.optLong("rss"),
        trace = json.optString("trace"),
    )
}
