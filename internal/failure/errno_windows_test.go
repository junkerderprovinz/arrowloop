package failure_test

import "golang.org/x/sys/windows"

var refused, timedOut error = windows.WSAECONNREFUSED, windows.WSAETIMEDOUT
