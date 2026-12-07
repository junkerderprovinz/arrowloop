package failure

import "golang.org/x/sys/windows"

// errnos are the system's errors for each kind of failure, which Windows words
// in the system's language.
var errnos = map[string][]error{
	Unreachable: {
		windows.WSAECONNREFUSED, windows.WSAECONNRESET, windows.WSAETIMEDOUT,
		windows.WSAEHOSTUNREACH, windows.WSAENETUNREACH,
	},
	SignInFailed:     {windows.ERROR_LOGON_FAILURE},
	PermissionDenied: {windows.ERROR_ACCESS_DENIED},
	NotFound:         {windows.ERROR_FILE_NOT_FOUND, windows.ERROR_PATH_NOT_FOUND},
}
