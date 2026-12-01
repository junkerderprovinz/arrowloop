//go:build !windows

package failure

import "syscall"

// cutOff are the socket errors of a connection that did not get through or
// was cut off.
var cutOff = []error{
	syscall.ECONNREFUSED, syscall.ECONNRESET, syscall.ETIMEDOUT,
	syscall.EHOSTUNREACH, syscall.ENETUNREACH,
}
