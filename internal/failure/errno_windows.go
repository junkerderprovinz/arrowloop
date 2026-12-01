package failure

import "golang.org/x/sys/windows"

// cutOff are the socket errors of a connection that did not get through or
// was cut off. Windows words them in the system's language.
var cutOff = []error{
	windows.WSAECONNREFUSED, windows.WSAECONNRESET, windows.WSAETIMEDOUT,
	windows.WSAEHOSTUNREACH, windows.WSAENETUNREACH,
}
