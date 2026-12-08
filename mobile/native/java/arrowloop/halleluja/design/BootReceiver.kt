package arrowloop.halleluja.design

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Re-arms the wake-ups after a reboot. The periodic job survives a reboot on
 * its own, but Android cannot persist the content trigger, so without this
 * the camera folder would stop being watched.
 */
class BootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
        Waker.follow(context)
    }
}
