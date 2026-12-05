package scan

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"syscall"
	"testing"

	"github.com/rclone/rclone/fs"
)

// hiding is a local side that answers for some folders the way Android 11 and
// later answers an app with all-files access for another app's folder under
// Android/data or Android/obb: the folder is there, and opening it reports
// that it is not. A folder at vanish is deleted first.
type hiding struct {
	fs.Fs
	dirs   []string
	vanish string
}

func (h hiding) List(ctx context.Context, dir string) (fs.DirEntries, error) {
	if slices.Contains(h.dirs, dir) {
		if h.vanish != "" {
			_ = os.RemoveAll(h.vanish)
		}
		full := filepath.Join(h.Root(), filepath.FromSlash(dir))
		return nil, fmt.Errorf("failed to open directory %q: %w", dir, &os.PathError{Op: "open", Path: full, Err: syscall.ENOENT})
	}
	return h.Fs.List(ctx, dir)
}

// sdCard is the root of a phone's memory card, which holds the folders other
// apps keep there.
func sdCard(t *testing.T) fs.Fs {
	t.Helper()
	root := t.TempDir()
	for _, rel := range []string{
		"Pictures/beach.jpg",
		"Android/media/com.example.music/song.mp3",
		"Android/data/com.example.maps/tiles.db",
		"Android/obb/com.example.game/main.obb",
	} {
		full := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
			t.Fatalf("mkdir: %v", err)
		}
		if err := os.WriteFile(full, []byte(rel), 0o644); err != nil {
			t.Fatalf("write: %v", err)
		}
	}
	f, err := fs.NewFs(context.Background(), root)
	if err != nil {
		t.Fatalf("fs: %v", err)
	}
	return f
}

func TestFoldersAndroidKeepsFromTheAppArePassedOver(t *testing.T) {
	f := hiding{Fs: sdCard(t), dirs: []string{"Android/data/com.example.maps", "Android/obb/com.example.game"}}
	l, err := List(context.Background(), f, Options{})
	if err != nil {
		t.Fatalf("the card's root failed to list: %v", err)
	}
	if len(l.Files) != 2 || l.Files["Pictures/beach.jpg"] == nil || l.Files["Android/media/com.example.music/song.mp3"] == nil {
		t.Fatalf("listed %v, want the picture and the song", l.Files)
	}
	want := []string{"Android/data/com.example.maps", "Android/obb/com.example.game"}
	if !slices.Equal(l.Hidden, want) {
		t.Fatalf("hidden %v, want %v", l.Hidden, want)
	}
	if len(l.Unreadable) != 0 {
		t.Fatalf("unreadable %+v, want none", l.Unreadable)
	}
}

// The folder a job points at is what the whole side hangs on.
func TestARootThatReportsItselfMissingOnOpeningFailsTheScan(t *testing.T) {
	f := hiding{Fs: sdCard(t), dirs: []string{""}}
	if l, err := List(context.Background(), f, Options{}); err == nil {
		t.Fatalf("the scan succeeded on a root it could not open: %d files", len(l.Files))
	}
}

// A folder deleted between the backend finding it and opening it answers the
// same way, and is gone rather than hidden.
func TestAFolderDeletedAsItIsOpenedIsNotedAsGone(t *testing.T) {
	side := sdCard(t)
	f := hiding{Fs: side, dirs: []string{"Pictures"}, vanish: filepath.Join(side.Root(), "Pictures")}
	l, err := List(context.Background(), f, Options{})
	if err != nil {
		t.Fatalf("a vanished folder failed the scan: %v", err)
	}
	if len(l.Hidden) != 0 {
		t.Fatalf("hidden %v, want none", l.Hidden)
	}
	if len(l.Unreadable) != 1 || l.Unreadable[0].Path != "Pictures" || !l.Unreadable[0].Gone {
		t.Fatalf("unreadable %+v, want Pictures as gone", l.Unreadable)
	}
}

// refusing is a phone's own storage, where Android 11 and later refuse an
// app with all-files access Android/data and Android/obb themselves.
type refusing struct {
	fs.Fs
	dirs []string
}

func (r refusing) List(ctx context.Context, dir string) (fs.DirEntries, error) {
	if slices.Contains(r.dirs, dir) {
		full := filepath.Join(r.Root(), filepath.FromSlash(dir))
		return nil, fmt.Errorf("failed to open directory %q: %w", dir, &os.PathError{Op: "open", Path: full, Err: syscall.EACCES})
	}
	return r.Fs.List(ctx, dir)
}

func TestTheAppFoldersAPhoneRefusesOnItsOwnStorageArePassedOver(t *testing.T) {
	f := refusing{Fs: sdCard(t), dirs: []string{"Android/data", "Android/obb"}}
	l, err := List(context.Background(), f, Options{})
	if err != nil {
		t.Fatalf("the storage's root failed to list: %v", err)
	}
	if len(l.Files) != 2 {
		t.Fatalf("listed %v, want the picture and the song", l.Files)
	}
	if want := []string{"Android/data", "Android/obb"}; !slices.Equal(l.Hidden, want) {
		t.Fatalf("hidden %v, want %v", l.Hidden, want)
	}
	if len(l.Unreadable) != 0 {
		t.Fatalf("unreadable %+v, want none", l.Unreadable)
	}
}

func TestAnotherFolderTheSideRefusesStaysUnreadable(t *testing.T) {
	f := refusing{Fs: sdCard(t), dirs: []string{"Pictures"}}
	l, err := List(context.Background(), f, Options{})
	if err != nil {
		t.Fatalf("the storage's root failed to list: %v", err)
	}
	if len(l.Hidden) != 0 || len(l.Unreadable) != 1 || l.Unreadable[0].Path != "Pictures" {
		t.Fatalf("hidden %v, unreadable %+v, want Pictures unreadable", l.Hidden, l.Unreadable)
	}
}
