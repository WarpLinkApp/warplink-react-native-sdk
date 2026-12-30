package app.warplink.reactnative

import android.app.Activity
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import java.time.Duration

/**
 * JavaScript times the limit on a held claim or trial report with this, because
 * React Native runs no JavaScript timer for an app that a push started without
 * a screen. So it must resolve with no Activity.
 */
@RunWith(RobolectricTestRunner::class)
class WarpLinkModuleResolveAfterTest {

    private class CapturingPromise : Promise {
        var resolved = false
        override fun resolve(value: Any?) {
            resolved = true
        }
        override fun reject(code: String, message: String?) = Unit
        override fun reject(code: String, message: String?, throwable: Throwable?) = Unit
    }

    private class TestReactContext :
        ReactApplicationContext(ApplicationProvider.getApplicationContext()) {
        override var currentActivity: Activity? = null
        override fun addLifecycleEventListener(listener: LifecycleEventListener) {}
        override fun removeLifecycleEventListener(listener: LifecycleEventListener) {}
    }

    @Test
    fun `resolves once the time has passed, with no Activity`() {
        val promise = CapturingPromise()
        val mainLooper = shadowOf(Looper.getMainLooper())

        WarpLinkModule(TestReactContext()).resolveAfter(15_000.0, promise)
        mainLooper.idleFor(Duration.ofMillis(14_999))
        assertFalse(promise.resolved)
        mainLooper.idleFor(Duration.ofMillis(1))

        assertTrue(promise.resolved)
    }
}
