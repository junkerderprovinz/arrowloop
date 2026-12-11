//go:build linux && arm

package dbfile

import (
	"time"
	"unsafe"

	"golang.org/x/sys/unix"
	"modernc.org/libc"
	sqlite3 "modernc.org/sqlite/lib"
)

// atCalls maps the names in SQLite's syscall table to their replacements. The
// C library answers stat, lstat and fstat with statx first.
var atCalls = map[string]uintptr{
	"open":     cfunc(open),
	"access":   cfunc(access),
	"stat":     cfunc(stat),
	"lstat":    cfunc(lstat),
	"fstat":    cfunc(fstat),
	"unlink":   cfunc(unlink),
	"mkdir":    cfunc(mkdir),
	"rmdir":    cfunc(rmdir),
	"readlink": cfunc(readlink),
}

// The C library reads the clock with clock_gettime64 and never falls back,
// because the filter kills the process instead of failing the call. SQLite's
// clock is a method of each VFS, outside the syscall table.
func init() {
	tls := libc.NewTLS()
	defer tls.Close()

	for vfs := sqlite3.Xsqlite3_vfs_find(tls, 0); vfs != 0; {
		v := (*sqlite3.Tsqlite3_vfs)(ptr(vfs))
		v.FxCurrentTime = cfunc(currentTime)
		v.FxCurrentTimeInt64 = cfunc(currentTimeInt64)
		vfs = v.FpNext
	}
}

// unixEpoch is 1970-01-01 as a Julian day in milliseconds, the unit of
// SQLite's xCurrentTimeInt64.
const unixEpoch = 24405875 * 8640000

func currentTimeInt64(tls *libc.TLS, vfs, now uintptr) int32 {
	*(*int64)(ptr(now)) = unixEpoch + time.Now().UnixMilli()
	return 0
}

func currentTime(tls *libc.TLS, vfs, now uintptr) int32 {
	*(*float64)(ptr(now)) = float64(unixEpoch+time.Now().UnixMilli()) / 86400000
	return 0
}

func stat(tls *libc.TLS, path, buf uintptr) int32 {
	return fstatat(tls, path, buf, 0)
}

func lstat(tls *libc.TLS, path, buf uintptr) int32 {
	return fstatat(tls, path, buf, unix.AT_SYMLINK_NOFOLLOW)
}

func fstatat(tls *libc.TLS, path, buf uintptr, flags int) int32 {
	var st unix.Stat_t
	if err := unix.Fstatat(unix.AT_FDCWD, libc.GoString(path), &st, flags); err != nil {
		return fail(tls, err)
	}
	fill(buf, &st)
	return 0
}

func fstat(tls *libc.TLS, fd int32, buf uintptr) int32 {
	var st unix.Stat_t
	if err := unix.Fstat(int(fd), &st); err != nil {
		return fail(tls, err)
	}
	fill(buf, &st)
	return 0
}

// fill writes the kernel's stat64 into the C library's struct stat, which
// repeats the times with 64-bit seconds after the inode number.
func fill(buf uintptr, st *unix.Stat_t) {
	c := (*sqlite3.Tstat)(ptr(buf))
	*c = sqlite3.Tstat{}
	c.Fst_dev = st.Dev
	c.F__st_ino_truncated = int32(st.Ino)
	c.Fst_mode = st.Mode
	c.Fst_nlink = st.Nlink
	c.Fst_uid = st.Uid
	c.Fst_gid = st.Gid
	c.Fst_rdev = st.Rdev
	c.Fst_size = st.Size
	c.Fst_blksize = st.Blksize
	c.Fst_blocks = st.Blocks
	c.F__st_atim32.Ftv_sec, c.F__st_atim32.Ftv_nsec = st.Atim.Sec, st.Atim.Nsec
	c.F__st_mtim32.Ftv_sec, c.F__st_mtim32.Ftv_nsec = st.Mtim.Sec, st.Mtim.Nsec
	c.F__st_ctim32.Ftv_sec, c.F__st_ctim32.Ftv_nsec = st.Ctim.Sec, st.Ctim.Nsec
	c.Fst_ino = st.Ino
	c.Fst_atim.Ftv_sec, c.Fst_atim.Ftv_nsec = int64(st.Atim.Sec), st.Atim.Nsec
	c.Fst_mtim.Ftv_sec, c.Fst_mtim.Ftv_nsec = int64(st.Mtim.Sec), st.Mtim.Nsec
	c.Fst_ctim.Ftv_sec, c.Fst_ctim.Ftv_nsec = int64(st.Ctim.Sec), st.Ctim.Nsec
}

func readlink(tls *libc.TLS, path, buf uintptr, size uint32) int32 {
	n, err := unix.Readlinkat(unix.AT_FDCWD, libc.GoString(path), unsafe.Slice((*byte)(ptr(buf)), size))
	if err != nil {
		return fail(tls, err)
	}
	return int32(n)
}
