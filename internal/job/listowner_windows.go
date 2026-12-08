//go:build windows

package job

import "os"

// keepOwner does nothing on Windows, where the new file picks up the folder's
// inheritable ACLs by itself.
func keepOwner(string, os.FileInfo) {}
