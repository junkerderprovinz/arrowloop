package arrowloop.halleluja.design

import org.junit.Assert.assertEquals
import org.junit.Test

class StorageAccessTest {

    @Test
    fun `without the permission the dialog asks for it`() {
        assertEquals(StorageAccess.ASK, olderAccess(sdk = 26, held = false, legacyView = false))
        assertEquals(StorageAccess.ASK, olderAccess(sdk = 29, held = false, legacyView = false))
    }

    @Test
    fun `before Android 10 the permission is enough`() {
        assertEquals(StorageAccess.GRANTED, olderAccess(sdk = 28, held = true, legacyView = false))
    }

    @Test
    fun `Android 10 also needs the legacy view`() {
        assertEquals(StorageAccess.GRANTED, olderAccess(sdk = 29, held = true, legacyView = true))
    }

    @Test
    fun `Android 10 without the legacy view leaves nothing to ask`() {
        assertEquals(StorageAccess.WITHHELD, olderAccess(sdk = 29, held = true, legacyView = false))
    }
}
