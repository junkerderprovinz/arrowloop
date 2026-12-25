package engine

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"runtime"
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
	// refuses fails every listing, as a server does that stopped answering.
	refuses bool
	// asked runs before each lookup is answered.
	asked func()
}

func (d *disk) List(ctx context.Context, dir string) (fs.DirEntries, error) {
	if d.refuses {
		return nil, errors.New("no answer")
	}
	return d.Fs.List(ctx, dir)
}

func (d *disk) Features() *fs.Features {
	f := *d.Fs.Features()
	f.CaseInsensitive = false
	return &f
}

func (d *disk) NewObject(ctx context.Context, name string) (fs.Object, error) {
	d.lookups++
	if d.asked != nil {
		d.asked()
	}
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

// recordFoto records Foto.jpg as both sides hold it.
func recordFoto(t *testing.T, db *state.DB, left, right *disk) {
	t.Helper()
	ctx := context.Background()
	e := state.Entry{Path: "Foto.jpg", LeftPath: "Foto.jpg", RightPath: "Foto.jpg", AgreedAt: time.Now()}
	l, err := left.Fs.NewObject(ctx, "Foto.jpg")
	if err != nil {
		t.Fatal(err)
	}
	r, err := right.Fs.NewObject(ctx, "Foto.jpg")
	if err != nil {
		t.Fatal(err)
	}
	e.LeftSize, e.LeftMod = l.Size(), l.ModTime(ctx)
	e.RightSize, e.RightMod = r.Size(), r.ModTime(ctx)
	if err := db.Put(ctx, e); err != nil {
		t.Fatal(err)
	}
}

func TestASideThatCannotBeListedIsNotAskedAboutCase(t *testing.T) {
	left, right := newDisk(t, false, "Foto.jpg"), newDisk(t, true, "Foto.jpg")
	db := newRecord(t)
	recordFoto(t, db, left, right)
	right.refuses = true
	ends := apply.Ends{Left: left, Right: right}
	if _, _, err := Prepare(context.Background(), ends, db, Options{Compare: plan.DefaultOptions()}); err == nil {
		t.Fatal("a side that cannot be listed was planned for")
	}
	if right.lookups > 0 {
		t.Errorf("the side was asked %d times", right.lookups)
	}
}

func TestASideThatStampsFilesAnewIsStillFoundToIgnoreCase(t *testing.T) {
	left, right := newDisk(t, false, "Foto.jpg"), newDisk(t, true, "Foto.jpg")
	at := time.Now().Add(-time.Minute)
	right.asked = func() {
		at = at.Add(time.Second)
		if err := os.Chtimes(filepath.Join(right.Root(), "Foto.jpg"), at, at); err != nil {
			t.Error(err)
		}
	}
	if !prepared(t, left, right, newRecord(t), Options{}) {
		t.Error("names are matched by case")
	}
}

func TestAFileGoneSinceTheListingSaysNothingAboutCase(t *testing.T) {
	left, right := newDisk(t, false), newDisk(t, true, "Foto.jpg")
	db := newRecord(t)
	if err := db.MatchCase(context.Background(), true); err != nil {
		t.Fatal(err)
	}
	right.asked = func() { _ = os.Remove(filepath.Join(right.Root(), "Foto.jpg")) }
	if !prepared(t, left, right, db, Options{}) {
		t.Error("names are matched by case")
	}
}

func TestTwoFilesThatDifferOnlyInCaseMakeItCount(t *testing.T) {
	other, _ := respelled("Foto.jpg")
	if runtime.GOOS == "windows" {
		t.Skip("a folder here holds only one of them")
	}
	if prepared(t, newDisk(t, false, "Foto.jpg", other), newDisk(t, false), newRecord(t), Options{}) {
		t.Error("names are matched without case")
	}
}

func TestARecordKeepsItsFilesOnceCaseIsFoundNotToCount(t *testing.T) {
	ctx := context.Background()
	left, right := newDisk(t, false, "Foto.jpg"), newDisk(t, true, "Foto.jpg")
	db := newRecord(t)
	recordFoto(t, db, left, right)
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
