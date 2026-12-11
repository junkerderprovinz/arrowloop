//go:build linux && amd64

package dbfile

import (
	"unsafe"

	"golang.org/x/sys/unix"
	"modernc.org/libc"
)

// atCalls maps the names in SQLite's syscall table to their replacements.
var atCalls = map[string]uintptr{
	"open":     cfunc(open),
	"access":   cfunc(access),
	"stat":     cfunc(stat),
	"lstat":    cfunc(lstat),
	"unlink":   cfunc(unlink),
	"mkdir":    cfunc(mkdir),
	"rmdir":    cfunc(rmdir),
	"readlink": cfunc(readlink),
}

func stat(tls *libc.TLS, path, buf uintptr) int32 {
	return fstatat(tls, path, buf, 0)
}

func lstat(tls *libc.TLS, path, buf uintptr) int32 {
	return fstatat(tls, path, buf, unix.AT_SYMLINK_NOFOLLOW)
}

// fstatat fills a C struct stat, which on amd64 has the kernel's layout.
func fstatat(tls *libc.TLS, path, buf uintptr, flags int) int32 {
	if err := unix.Fstatat(unix.AT_FDCWD, libc.GoString(path), (*unix.Stat_t)(ptr(buf)), flags); err != nil {
		return fail(tls, err)
	}
	return 0
}

func readlink(tls *libc.TLS, path, buf uintptr, size uint64) int64 {
	n, err := unix.Readlinkat(unix.AT_FDCWD, libc.GoString(path), unsafe.Slice((*byte)(ptr(buf)), size))
	if err != nil {
		return int64(fail(tls, err))
	}
	return int64(n)
}
