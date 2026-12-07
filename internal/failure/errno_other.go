//go:build !windows

package failure

import "syscall"

// errnos are the system's errors for each kind of failure: the socket errors
// of a connection that did not get through or was cut off.
var errnos = map[string][]error{
	Unreachable: {
		syscall.ECONNREFUSED, syscall.ECONNRESET, syscall.ETIMEDOUT,
		syscall.EHOSTUNREACH, syscall.ENETUNREACH,
	},
}
