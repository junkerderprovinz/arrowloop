package engine

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	_ "github.com/rclone/rclone/backend/local"
	"github.com/rclone/rclone/fs"

	"github.com/junkerderprovinz/arrowloop/internal/apply"
	"github.com/junkerderprovinz/arrowloop/internal/plan"
	"github.com/junkerderprovinz/arrowloop/internal/state"
)

// disk is a folder whose backend says case counts, and which opens files as
// fold says: a Windows share mounted on Linux ignores case all the same.
type disk struct {
	fs.Fs
	fold    bool
	lookups int
}

func (d *disk) Features() *fs.Features {
	f := *d.Fs.Features()
	f.CaseInsensitive = false
	return &f
}

func (d *disk) NewObject(ctx context.Context, name string) (fs.Object, error) {
	d.lookups++
	dir, base := filepath.Split(name)
	entries, err := os.ReadDir(filepath.Join(d.Root(), dir))
	if err != nil {
		return nil, fs.ErrorObjectNotFound
	}
	for _, e := range entries {
		if e.Name() == base || d.fold && strings.EqualFold(e.Name(), base) {
			return d.Fs.NewObject(ctx, dir+e.Name())
		}
	}
	return nil, fs.ErrorObjectNotFound
}

func newDisk(t *testing.T, fold bool, names ...string) *disk {
	t.Helper()
	root := t.TempDir()
	for _, name := range names {
		p := filepath.Join(root, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(name), 0o644); err != nil {
			t.Fatal(err)
		}
		old := time.Now().Add(-time.Hour)
		if err := os.Chtimes(p, old, old); err != nil {
			t.Fatal(err)
		}
	}
	f, err := fs.NewFs(context.Background(), root)
	if err != nil {
		t.Fatal(err)
	}
	return &disk{Fs: f, fold: fold}
}

func newRecord(t *testing.T) *state.DB {
	t.Helper()
	db, err := state.Open(context.Background(), filepath.Join(t.TempDir(), "job.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	return db
}

func prepared(t *testing.T, left, right fs.Fs, db *state.DB, opt Options) bool {
	t.Helper()
	opt.Compare = plan.DefaultOptions()
	_, compare, err := Prepare(context.Background(), apply.Ends{Left: left, Right: right}, db, opt)
	if err != nil {
		t.Fatal(err)
	}
	return compare.FoldCase
}

func TestASideThatIgnoresCaseWithoutSayingSoIsFoundOut(t *testing.T) {
	for _, c := range []struct {
		name        string
		left, right *disk
		want        bool
	}{
		{"neither ignores case", newDisk(t, false, "Foto.jpg"), newDisk(t, false, "Foto.jpg"), false},
		{"the right ignores it", newDisk(t, false, "Foto.jpg"), newDisk(t, true, "Foto.jpg"), true},
		{"the left ignores it", newDisk(t, true, "Foto.jpg"), newDisk(t, false), true},
		{"files only in folders", newDisk(t, true, "2026/Urlaub/Foto.jpg"), newDisk(t, false), true},
		{"no name with letters", newDisk(t, true, "2026.12"), newDisk(t, false), false},
	} {
		if got := prepared(t, c.left, c.right, newRecord(t), Options{}); got != c.want {
			t.Errorf("%s: names are matched without case: %v, want %v", c.name, got, c.want)
		}
	}
}

func TestTheJobsOwnAnswerAboutCaseAsksNobody(t *testing.T) {
	no := false
	left, right := newDisk(t, true, "Foto.jpg"), newDisk(t, true, "Foto.jpg")
	if prepared(t, left, right, newRecord(t), Options{ForceFoldCase: &no}) {
		t.Error("a job set to match case ignores it")
	}
	if left.lookups+right.lookups > 0 {
		t.Errorf("the sides were asked %d times", left.lookups+right.lookups)
	}
}

func TestARecordKeepsItsFilesOnceCaseIsFoundNotToCount(t *testing.T) {
	ctx := context.Background()
	left, right := newDisk(t, false, "Foto.jpg"), newDisk(t, true, "Foto.jpg")
	db := newRecord(t)
	put := func(d *disk) (int64, time.Time) {
		o, err := d.NewObject(ctx, "Foto.jpg")
		if err != nil {
			t.Fatal(err)
		}
		return o.Size(), o.ModTime(ctx)
	}
	ls, lm := put(left)
	rs, rm := put(right)
	err := db.Put(ctx, state.Entry{
		Path: "Foto.jpg", LeftPath: "Foto.jpg", RightPath: "Foto.jpg",
		LeftSize: ls, LeftMod: lm, RightSize: rs, RightMod: rm, AgreedAt: time.Now(),
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := os.Remove(filepath.Join(left.Root(), "Foto.jpg")); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(left.Root(), "other.txt"), []byte("other"), 0o644); err != nil {
		t.Fatal(err)
	}

	p, _, err := Prepare(ctx, apply.Ends{Left: left, Right: right}, db, Options{Compare: plan.DefaultOptions()})
	if err != nil {
		t.Fatal(err)
	}
	for _, a := range p.Actions {
		if a.Path == "foto.jpg" && a.Kind == plan.Delete && a.Dst == plan.Right {
			return
		}
	}
	t.Errorf("the deletion on the left is not carried over, the plan is %+v", p.Actions)
}
