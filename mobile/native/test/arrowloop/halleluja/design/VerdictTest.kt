package arrowloop.halleluja.design

import org.junit.Assert.assertEquals
import org.junit.Test

class VerdictTest {

    @Test
    fun `the engine hears what the network is`() {
        assertEquals(
            """{"reason":"","offline":false,"mobile":true,"metered":true,"roaming":false}""",
            verdict("", Link(offline = false, mobile = true, metered = true, roaming = false), null),
        )
    }

    @Test
    fun `a wifi comes with its name and the phone's addresses on it`() {
        assertEquals(
            """{"reason":"this phone is not charging","offline":false,"mobile":false,"metered":false,"roaming":false,""" +
                """"wifi":{"name":"Home","addresses":["192.168.1.23","fe80::1"]}}""",
            verdict(
                "this phone is not charging",
                Link(offline = false, mobile = false, metered = false, roaming = false),
                Device.Wifi("Home", listOf("192.168.1.23", "fe80::1")),
            ),
        )
    }
}
