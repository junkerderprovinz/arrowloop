package arrowloop.halleluja.design

import android.app.Application
import android.content.Context
import androidx.appcompat.app.AppCompatDelegate
import org.json.JSONObject

/**
 * Applies the theme the app last handed over. React Native draws the system
 * bars under a Modal by the activity's night mode, and an activity made before
 * the mode is set keeps the phone's.
 */
fun applyTheme(app: Application) {
    val look = app.getSharedPreferences(StartJobActivity.PREFS, Context.MODE_PRIVATE)
        .getString(StartJobActivity.KEY, null) ?: return
    AppCompatDelegate.setDefaultNightMode(
        when (JSONObject(look).optString("theme")) {
            "light" -> AppCompatDelegate.MODE_NIGHT_NO
            "dark" -> AppCompatDelegate.MODE_NIGHT_YES
            else -> AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM
        },
    )
}
