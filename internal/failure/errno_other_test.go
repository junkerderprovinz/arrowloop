//go:build !windows

package failure_test

import "syscall"

var refused, timedOut error = syscall.ECONNREFUSED, syscall.ETIMEDOUT
