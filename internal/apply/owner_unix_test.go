//go:build unix

package apply

import (
	"context"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"syscall"
	"testing"

	rclonefs "github.com/rclone/rclone/fs"
)

// A job carrying metadata asks for each file's owner. A side that cannot give
// a file that owner, such as a sandbox that maps no other user, still gets the
// file.
func TestACopyLandsWhereTheOwnerIsRefused(t *testing.T) {
	j := newCopyJob(t)
	writeAt(t, filepath.Join(j.left, "settings.conf"), "AAAA", j.stamp)
	j.ends.Right = ownerless{j.ends.Right}
	ctx, ci := rclonefs.AddConfig(context.Background())
	ci.Metadata = true

	res, err := j.run(ctx, j.copy("settings.conf", 4))
	if err != nil {
		t.Fatalf("run: %v", err)
	}
	if len(res.Skipped) != 0 {
		t.Fatalf("the copy was left for later: %+v", res.Skipped)
	}
	if !j.recorded(t, "settings.conf") {
		t.Error("no row for a copy that landed")
	}
}

// ownerless is a destination that keeps no owner but its own, as Flatpak's
// sandbox does for every user and group it does not map. It refuses a copy
// asked to set one the way rclone's local backend reports a refused chown.
type ownerless struct{ rclonefs.Fs }

func (f ownerless) Put(ctx context.Context, in io.Reader, src rclonefs.ObjectInfo, options ...rclonefs.OpenOption) (rclonefs.Object, error) {
	meta, err := rclonefs.GetMetadataOptions(ctx, f, src, options)
	if err != nil {
		return nil, err
	}
	for _, id := range []string{"uid", "gid"} {
		if v, ok := meta[id]; ok && v != "-1" {
			return nil, fmt.Errorf("failed to set metadata: failed to change ownership: %w",
				&os.PathError{Op: "chown", Path: src.Remote(), Err: syscall.EINVAL})
		}
	}
	return f.Fs.Put(ctx, in, src, options...)
}

// Features drops the server-side copy, which the local backend has on macOS
// and which would write the file without asking Put.
func (f ownerless) Features() *rclonefs.Features {
	ft := *f.Fs.Features()
	ft.Copy = nil
	return &ft
}
