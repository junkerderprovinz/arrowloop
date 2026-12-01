package apply

import (
	"context"
	"fmt"
	"os"
	"syscall"
	"testing"

	rclonefs "github.com/rclone/rclone/fs"
)

const foreignRun = "20261201-071932"

// A file a job deletes may belong to another user, as on a backup drive that
// root once filled. Moving it into the trash is a rename, and the rename is
// all it takes.
func TestAFileAnotherUserOwnsGoesToTheTrash(t *testing.T) {
	s := newVersionSide(t)
	s.write(t, "docs/notes.txt", "worth keeping")

	if err := discard(carrying(), foreignOwned{s.fs}, onlyObject(t, s, "docs/notes.txt"), foreignRun); err != nil {
		t.Fatalf("discard: %v", err)
	}
	if got := len(binned(t, s)); got != 1 {
		t.Errorf("the trash holds %d files, want the one deleted", got)
	}
}

// The same for the old version of a file about to be overwritten, which has to
// be kept before the copy may go ahead.
func TestAFileAnotherUserOwnsKeepsItsOldVersion(t *testing.T) {
	s := newVersionSide(t)
	s.write(t, "docs/notes.txt", "the old content")

	ctx := WithVersions(carrying(), 1)
	if err := keepVersion(ctx, foreignOwned{s.fs}, "docs/notes.txt", foreignRun); err != nil {
		t.Fatalf("keep the old version: %v", err)
	}
	if got := len(s.versions(t)); got != 1 {
		t.Errorf("%d versions kept, want the one overwritten", got)
	}
}

// carrying is the context of a job that carries permissions, ownership and
// extended attributes.
func carrying() context.Context {
	ctx, ci := rclonefs.AddConfig(context.Background())
	ci.Metadata = true
	return ctx
}

// foreignOwned is a side whose files belong to another user. A rename moves
// one, but rclone, asked to carry metadata, then sets the file's times and
// mode again, which only the owner may, and reports the move as failed once
// the file has moved.
type foreignOwned struct{ rclonefs.Fs }

func (f foreignOwned) Features() *rclonefs.Features {
	ft := *f.Fs.Features()
	move := ft.Move
	ft.Move = func(ctx context.Context, src rclonefs.Object, remote string) (rclonefs.Object, error) {
		moved, err := move(ctx, src, remote)
		if err != nil || !rclonefs.GetConfig(ctx).Metadata {
			return moved, err
		}
		return nil, fmt.Errorf("move: failed to set metadata: failed to change permissions: %w",
			&os.PathError{Op: "chmod", Path: remote, Err: syscall.EPERM})
	}
	return &ft
}
