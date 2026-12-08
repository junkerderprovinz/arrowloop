package scan

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/rclone/rclone/fs"
	"github.com/rclone/rclone/fs/accounting"
	"github.com/rclone/rclone/fs/fserrors"
	"github.com/rclone/rclone/fs/rc"

	"github.com/junkerderprovinz/arrowloop/internal/filter"
)

// failing is a local side on which one folder fails to list.
type failing struct {
	fs.Fs
	dir  string
	fail func(ctx context.Context) (fs.DirEntries, error)
}

func (f failing) List(ctx context.Context, dir string) (fs.DirEntries, error) {
	if dir == f.dir {
		return f.fail(ctx)
	}
	return f.Fs.List(ctx, dir)
}

func sideWithSubfolder(t *testing.T) fs.Fs {
	t.Helper()
	root := t.TempDir()
	for _, rel := range []string{"top.txt", "Projects/plan.txt"} {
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

// denied answers the way the local backend answers for a folder the process
// may not open: it lists it as empty and only counts the error.
func denied(ctx context.Context) (fs.DirEntries, error) {
	err := fmt.Errorf("failed to open directory %q: %w", "Projects", &os.PathError{Op: "open", Path: "Projects", Err: os.ErrPermission})
	_ = accounting.Stats(ctx).Error(fserrors.NoRetryError(err))
	return nil, nil
}

func TestAFolderThatMayNotBeOpenedIsNotedAndTheRestListed(t *testing.T) {
	f := failing{Fs: sideWithSubfolder(t), dir: "Projects", fail: denied}
	l, err := List(context.Background(), f, Options{})
	if err != nil {
		t.Fatalf("one unreadable folder failed the scan: %v", err)
	}
	if len(l.Files) != 1 || l.Files["top.txt"] == nil {
		t.Fatalf("listed %v, want only top.txt", l.Files)
	}
	if len(l.Unreadable) != 1 || l.Unreadable[0].Path != "Projects" || l.Unreadable[0].Gone {
		t.Fatalf("unreadable %+v, want Projects as refused", l.Unreadable)
	}
}

// A temporary folder is often deleted between its parent being listed and the
// walk reaching it.
func TestAFolderThatDisappearsDuringTheScanIsNotedAsGone(t *testing.T) {
	side := sideWithSubfolder(t)
	f := failing{Fs: side, dir: "Projects", fail: func(ctx context.Context) (fs.DirEntries, error) {
		if err := os.RemoveAll(filepath.Join(side.Root(), "Projects")); err != nil {
			t.Fatalf("remove: %v", err)
		}
		return side.List(ctx, "Projects")
	}}
	l, err := List(context.Background(), f, Options{})
	if err != nil {
		t.Fatalf("a vanished folder failed the scan: %v", err)
	}
	if len(l.Unreadable) != 1 || l.Unreadable[0].Path != "Projects" || !l.Unreadable[0].Gone {
		t.Fatalf("unreadable %+v, want Projects as gone", l.Unreadable)
	}
}

// When the whole side goes, every folder after that point disappears, and
// passing over them would make a run out of the few files read before.
func TestASideThatGoesAwayDuringTheScanFailsIt(t *testing.T) {
	side := sideWithSubfolder(t)
	f := failing{Fs: side, dir: "Projects", fail: func(ctx context.Context) (fs.DirEntries, error) {
		if err := os.RemoveAll(side.Root()); err != nil {
			t.Fatalf("remove: %v", err)
		}
		return side.List(ctx, "Projects")
	}}
	if l, err := List(context.Background(), f, Options{}); err == nil {
		t.Fatalf("the scan succeeded on a side that went away: %d files", len(l.Files))
	}
}

// Only a refusal or a folder that is gone says nothing about the rest of the
// side. Any other failure may mean the side itself is in trouble.
func TestAFolderThatFailsForAnotherReasonFailsTheScan(t *testing.T) {
	failures := map[string]func(ctx context.Context) (fs.DirEntries, error){
		"returned": func(context.Context) (fs.DirEntries, error) {
			return nil, errors.New("connection reset by peer")
		},
		"counted": func(ctx context.Context) (fs.DirEntries, error) {
			_ = accounting.Stats(ctx).Error(fserrors.NoRetryError(errors.New("input/output error")))
			return nil, nil
		},
	}
	for name, fail := range failures {
		t.Run(name, func(t *testing.T) {
			f := failing{Fs: sideWithSubfolder(t), dir: "Projects", fail: fail}
			if l, err := List(context.Background(), f, Options{}); err == nil {
				t.Fatalf("the scan succeeded without the folder: %d files", len(l.Files))
			}
		})
	}
}

// The root is what the whole side hangs on, so it is never passed over.
func TestARootThatMayNotBeOpenedFailsTheScan(t *testing.T) {
	f := failing{Fs: sideWithSubfolder(t), dir: "", fail: denied}
	if l, err := List(context.Background(), f, Options{}); err == nil {
		t.Fatalf("the scan succeeded on an unreadable root: %d files", len(l.Files))
	}
}

// The target of a new job is often a folder nobody has created yet.
func TestASideThatDoesNotExistListsEmpty(t *testing.T) {
	f, err := fs.NewFs(context.Background(), filepath.Join(t.TempDir(), "not-yet"))
	if err != nil {
		t.Fatalf("fs: %v", err)
	}
	l, err := List(context.Background(), f, Options{})
	if err != nil {
		t.Fatalf("a side that does not exist yet was refused: %v", err)
	}
	if len(l.Files) != 0 {
		t.Fatalf("listed %d files", len(l.Files))
	}
}

// The local backend opens a folder before the job's patterns are applied, and
// a drive root holds folders the process may not open. Those the job excludes
// must not fail its scan.
func TestAnExcludedFolderThatMayNotBeOpenedIsSkipped(t *testing.T) {
	for _, dir := range []string{"System Volume Information", "Projects/System Volume Information", MetaDir} {
		t.Run(dir, func(t *testing.T) {
			side := sideWithSubfolder(t)
			if err := os.MkdirAll(filepath.Join(side.Root(), filepath.FromSlash(dir)), 0o755); err != nil {
				t.Fatalf("mkdir: %v", err)
			}
			f := failing{Fs: side, dir: dir, fail: func(ctx context.Context) (fs.DirEntries, error) {
				_ = accounting.Stats(ctx).Error(fserrors.NoRetryError(errors.New("permission denied")))
				return nil, nil
			}}
			exclude, err := filter.New([]string{"**/System Volume Information/**"})
			if err != nil {
				t.Fatalf("compile: %v", err)
			}
			l, err := List(context.Background(), f, Options{Exclude: exclude})
			if err != nil {
				t.Fatalf("an excluded folder failed the scan: %v", err)
			}
			if len(l.Files) != 2 {
				t.Fatalf("listed %d files, want 2", len(l.Files))
			}
		})
	}
}

// A preview or a precheck lists a side without a stats group of its own, while
// a run elsewhere in the process may fail a transfer.
func TestAnotherOperationsErrorDoesNotFailTheScan(t *testing.T) {
	side := sideWithSubfolder(t)
	f := failing{Fs: side, dir: "Projects", fail: func(ctx context.Context) (fs.DirEntries, error) {
		_ = accounting.GlobalStats().Error(errors.New("a transfer elsewhere failed"))
		_ = accounting.StatsGroup(ctx, "job/other").Error(errors.New("a transfer elsewhere failed"))
		return side.List(ctx, "Projects")
	}}
	for _, ctx := range []context.Context{context.Background(), accounting.WithStatsGroup(context.Background(), "job/other")} {
		l, err := List(ctx, f, Options{})
		if err != nil {
			t.Fatalf("the scan failed on someone else's error: %v", err)
		}
		if len(l.Files) != 2 {
			t.Fatalf("listed %d files, want 2", len(l.Files))
		}
	}
}

// rclone keeps a limited number of stats groups and drops the oldest, which
// could be a running job's.
func TestAListingLeavesNoStatsGroupBehind(t *testing.T) {
	if _, err := List(context.Background(), sideWithSubfolder(t), Options{}); err != nil {
		t.Fatalf("list: %v", err)
	}
	out, err := rc.Calls.Get("core/group-list").Fn(context.Background(), rc.Params{})
	if err != nil {
		t.Fatalf("group list: %v", err)
	}
	for _, group := range out["groups"].([]string) {
		if strings.HasPrefix(group, "scan/") {
			t.Errorf("group %q is still there", group)
		}
	}
}

// listedReadings lists f and returns the readings that said the listing was
// through.
func listedReadings(t *testing.T, f fs.Fs) ([]Reading, error) {
	t.Helper()
	var listed []Reading
	ctx := WithWatch(context.Background(), func(r Reading) {
		if r.Listed {
			listed = append(listed, r)
		}
	})
	_, err := List(ctx, f, Options{})
	return listed, err
}

func TestAListingEndsWithAReadingThatCountsEveryFile(t *testing.T) {
	listed, err := listedReadings(t, sideWithSubfolder(t))
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(listed) != 1 || listed[0].Stage != StageList || listed[0].Done != 2 {
		t.Errorf("the listing ended with %+v, want one reading of both files", listed)
	}
}

func TestASideThatDoesNotExistYetIsListedEmpty(t *testing.T) {
	f, err := fs.NewFs(context.Background(), filepath.Join(t.TempDir(), "not-yet"))
	if err != nil {
		t.Fatalf("fs: %v", err)
	}
	listed, err := listedReadings(t, f)
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(listed) != 1 || listed[0].Done != 0 {
		t.Errorf("the listing ended with %+v, want one reading of no files", listed)
	}
}

func TestAListingThatFailsIsNotSaidToBeThrough(t *testing.T) {
	f := failing{Fs: sideWithSubfolder(t), dir: "", fail: denied}
	listed, err := listedReadings(t, f)
	if err == nil {
		t.Fatal("the scan succeeded on an unreadable root")
	}
	if len(listed) != 0 {
		t.Errorf("a failed listing ended with %+v", listed)
	}
}

// A folder and a file hidden under one spelling are hidden under every other
// spelling of their keys, on the other listing as in the record.
func TestWhatOneSideExcludesIsLeftOutUnderEverySpelling(t *testing.T) {
	exclude, err := filter.New([]string{"Projects", "Notes.TXT"})
	if err != nil {
		t.Fatalf("compile: %v", err)
	}
	list := func(names ...string) *Listing {
		root := t.TempDir()
		for _, rel := range names {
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
		l, err := List(context.Background(), f, Options{FoldCase: true, Exclude: exclude})
		if err != nil {
			t.Fatalf("list: %v", err)
		}
		return l
	}
	hiding := list("Projects/plan.txt", "Notes.TXT")
	shown := list("projects/plan.txt", "notes.txt", "kept.txt")

	excluded := LeaveOutExcluded(true, hiding, shown)
	for _, rel := range []string{"projects/plan.txt", "PROJECTS/old.txt", "notes.txt"} {
		if !excluded(rel) {
			t.Errorf("%s is not left out", rel)
		}
	}
	if excluded("kept.txt") || excluded("projects-old/plan.txt") {
		t.Error("a path under no excluded key is left out")
	}
	if len(hiding.Files) != 0 || len(shown.Files) != 1 || shown.Files["kept.txt"] == nil {
		t.Errorf("the listings keep %d and %d files, want none and kept.txt", len(hiding.Files), len(shown.Files))
	}
}
