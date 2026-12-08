//go:build !windows

package job

import (
	"os"
	"syscall"
)

// keepOwner gives a saved list the owner of the file it replaces. On an
// Unraid share that is nobody:users, and a container running as root would
// otherwise leave a file the share's users can no longer edit.
func keepOwner(path string, was os.FileInfo) {
	if st, ok := was.Sys().(*syscall.Stat_t); ok {
		// Only a privileged process may change the owner; an unprivileged one
		// is already the owner it would set.
		_ = os.Chown(path, int(st.Uid), int(st.Gid))
	}
}
