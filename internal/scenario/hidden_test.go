package scenario

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"syscall"
	"testing"

	rclonefs "github.com/rclone/rclone/fs"

	"github.com/junkerderprovinz/arrowloop/internal/plan"
)

// keptFromApps answers a listing of one folder the way Android 11 and later
// answers an app with all-files access for another app's folder under
// Android/data: the folder is there, and opening it says it is not.
type keptFromApps struct {
	rclonefs.Fs
	root string
	dir  string
	// errno is what opening the folder answers, ENOENT where unset.
	errno syscall.Errno
}

func (k keptFromApps) List(ctx context.Context, dir string) (rclonefs.DirEntries, error) {
	if dir == k.dir {
		errno := k.errno
		if errno == 0 {
			errno = syscall.ENOENT
		}
		full := filepath.Join(k.root, filepath.FromSlash(dir))
		return nil, fmt.Errorf("failed to open directory %q: %w", dir, &os.PathError{Op: "open", Path: full, Err: errno})
	}
	return k.Fs.List(ctx, dir)
}

// A memory card's root holds other apps' folders, which the phone never lets
// ArrowLoop open, and a job copying the whole card takes everything else.
func TestACardRootIsCopiedWithoutTheFoldersAndroidHides(t *testing.T) {
	j := oneWay(t, plan.LeftToRight)
	write(t, j.left, "Pictures/beach.jpg", "beach")
	write(t, j.left, "Android/media/com.example.music/song.mp3", "song")
	write(t, j.left, "Android/data/com.example.maps/tiles.db", "tiles")
	j.ends.Left = keptFromApps{Fs: j.ends.Left, root: j.left, dir: "Android/data/com.example.maps"}

	for run := range 2 {
		p, res := j.run(t)
		got := tree(t, j.right)
		if len(got) != 2 || got["Pictures/beach.jpg"] == "" || got["Android/media/com.example.music/song.mp3"] == "" {
			t.Fatalf("run %d: right side holds %v, want the picture and the song", run+1, keys(got))
		}
		if len(p.PassedOver) != 1 || p.PassedOver[0].Path != "Android/data/com.example.maps" || p.PassedOver[0].Reason.Code != "hidden" {
			t.Fatalf("run %d: passed over %v, want the maps app's folder as hidden", run+1, p.PassedOver)
		}
		// No later run gets in either, so it is not work left for later.
		if len(res.Skipped) != 0 {
			t.Fatalf("run %d: left %v for later", run+1, res.Skipped)
		}
	}
}

// A phone's own storage refuses Android/data outright rather than hiding each
// app's folder inside it, and a job copying the whole storage runs on.
func TestAPhoneStorageRootIsCopiedWithoutTheFolderAndroidRefuses(t *testing.T) {
	j := oneWay(t, plan.LeftToRight)
	write(t, j.left, "Pictures/beach.jpg", "beach")
	write(t, j.left, "Android/data/com.example.maps/tiles.db", "tiles")
	j.ends.Left = keptFromApps{Fs: j.ends.Left, root: j.left, dir: "Android/data", errno: syscall.EACCES}

	for run := range 2 {
		p, res := j.run(t)
		if got := tree(t, j.right); len(got) != 1 || got["Pictures/beach.jpg"] == "" {
			t.Fatalf("run %d: right side holds %v, want the picture", run+1, keys(got))
		}
		if len(p.PassedOver) != 1 || p.PassedOver[0].Path != "Android/data" || p.PassedOver[0].Reason.Code != "hidden" {
			t.Fatalf("run %d: passed over %v, want Android/data as hidden", run+1, p.PassedOver)
		}
		if len(res.Skipped) != 0 {
			t.Fatalf("run %d: left %v for later", run+1, res.Skipped)
		}
	}
}
