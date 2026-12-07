package scenario

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	rclonefs "github.com/rclone/rclone/fs"

	"github.com/junkerderprovinz/arrowloop/internal/apply"
	"github.com/junkerderprovinz/arrowloop/internal/engine"
	"github.com/junkerderprovinz/arrowloop/internal/filter"
	"github.com/junkerderprovinz/arrowloop/internal/plan"
	"github.com/junkerderprovinz/arrowloop/internal/scan"
	"github.com/junkerderprovinz/arrowloop/internal/state"
)

// The same name as macOS (decomposed) and Windows and Linux (composed) store
// it.
const (
	composed   = "Müller.txt"  // one code point for the umlaut, as Windows and Linux store it
	decomposed = "Müller.txt" // u plus a combining diaeresis, as macOS stores it
)

// Without normalisation each spelling would be copied across on every run.
func TestUnicodeSpellingIsOneFile(t *testing.T) {
	j := newJob(t, quick())
	write(t, j.left, composed, "the same content")
	write(t, j.right, decomposed, "the same content")

	for round := range 3 {
		p, res := j.sync(t)
		if res.Copied != 0 || res.Trashed != 0 || res.Conflicts != 0 {
			t.Fatalf("round %d: the two spellings were treated as different files (%d copied, %d trashed, %d conflicts)",
				round, res.Copied, res.Trashed, res.Conflicts)
		}
		if len(p.Actions) != 0 {
			t.Fatalf("round %d: expected no work, got %d actions", round, len(p.Actions))
		}
		if got := len(tree(t, j.left)); got != 1 {
			t.Fatalf("round %d: the left side now holds %d files, want 1", round, got)
		}
		if got := len(tree(t, j.right)); got != 1 {
			t.Fatalf("round %d: the right side now holds %d files, want 1", round, got)
		}
	}
}

// An edit is written over the file the far side already holds, under the name
// it has there. Written under the source's spelling, it would sit beside the
// old one, and the two would collide on every later run.
func TestAnEditKeepsTheFarSidesSpelling(t *testing.T) {
	for _, dir := range []plan.Direction{plan.Both, plan.LeftToRight} {
		t.Run(dir.String(), func(t *testing.T) {
			j := newJob(t, quick())
			j.opt.Compare.Direction = dir
			write(t, j.left, composed, "the same content")
			write(t, j.right, decomposed, "the same content")
			write(t, j.left, "other.txt", "keeps the side populated")
			j.sync(t)

			write(t, j.left, composed, "edited on the left, and longer")
			j.sync(t)

			if got := tree(t, j.right); len(got) != 2 {
				t.Fatalf("the right side holds %v, want the edited file under one name", keys(got))
			}
			if got := readFile(t, j.right, decomposed); got != "edited on the left, and longer" {
				t.Errorf("the right side holds %q", got)
			}

			// Both ways this is carried to the left; one way it is undone.
			write(t, j.right, decomposed, "edited on the right, longer still")
			j.sync(t)
			for _, side := range []string{j.left, j.right} {
				if got := tree(t, side); len(got) != 2 {
					t.Fatalf("a side holds %v, want the edited file under one name", keys(got))
				}
			}
			p, _ := j.sync(t)
			if len(p.Actions) != 0 || len(p.Skipped) != 0 {
				t.Fatalf("the job did not settle: %+v, skipped %+v", p.Actions, p.Skipped)
			}
		})
	}
}

// A newly excluded path must not read as a deletion.
func TestExcludingDoesNotDelete(t *testing.T) {
	j := newJob(t, quick())
	write(t, j.left, "keep.txt", "keep me")
	write(t, j.left, "logs/noisy.log", "noise")
	j.sync(t)
	requireConverged(t, j, "after the first run")

	excl, err := filter.New([]string{"*.log"})
	if err != nil {
		t.Fatalf("filter: %v", err)
	}
	j.opt.Exclude = excl

	p, res := j.sync(t)
	if res.Trashed != 0 || len(p.Actions) != 0 {
		t.Fatalf("excluding a synced file produced work: %d trashed, %d actions", res.Trashed, len(p.Actions))
	}
	for _, side := range []string{j.left, j.right} {
		if _, err := os.Stat(filepath.Join(side, "logs", "noisy.log")); err != nil {
			t.Errorf("the newly excluded file was destroyed on %s: %v", side, err)
		}
	}
}

// A folder renamed only in case is still one folder to a job that ignores
// case, and its old spelling lives on in the record and on the other side.
// Excluding it under its new name must hide all of them.
func TestExcludingAFolderRenamedInCaseDeletesNothing(t *testing.T) {
	fold := true
	opt := quick()
	opt.ForceFoldCase = &fold
	j := newJob(t, opt)
	write(t, j.left, "photos/a.jpg", "a")
	write(t, j.left, "photos/b.jpg", "b")
	write(t, j.left, "notes.txt", "n")
	j.sync(t)

	if err := os.Rename(filepath.Join(j.left, "photos"), filepath.Join(j.left, "Photos")); err != nil {
		t.Fatalf("rename: %v", err)
	}
	j.sync(t)

	excl, err := filter.New([]string{"Photos"})
	if err != nil {
		t.Fatalf("filter: %v", err)
	}
	j.opt.Exclude = excl
	p, res := j.sync(t)
	if res.Trashed != 0 || len(p.Actions) != 0 {
		t.Fatalf("excluding the folder produced work: %d trashed, %d actions", res.Trashed, len(p.Actions))
	}
	for _, name := range []string{"a.jpg", "b.jpg"} {
		if _, err := os.Stat(filepath.Join(j.right, "photos", name)); err != nil {
			t.Errorf("the excluded %s is gone on the right: %v", name, err)
		}
	}
}

func TestDefaultExcludesSkipHalfWrittenFiles(t *testing.T) {
	excl, err := filter.New(filter.InProgress)
	if err != nil {
		t.Fatalf("filter: %v", err)
	}
	j := newJob(t, quick())
	j.opt.Exclude = excl

	write(t, j.left, "report.docx", "a real document")
	write(t, j.left, "~$report.docx", "office owner file")
	write(t, j.left, "movie.mkv.part", "a half-finished download")
	write(t, j.left, "notes/scratch.tmp", "temporary")

	j.sync(t)

	got := tree(t, j.right)
	if len(got) != 1 {
		t.Fatalf("expected only the real document to cross, got %v", keys(got))
	}
	if _, ok := got["report.docx"]; !ok {
		t.Errorf("the real document did not cross: %v", keys(got))
	}
}

// The clock is injected so the test does not have to wait out the period.
func TestQuietPeriodPostponesAFreshFile(t *testing.T) {
	opt := quick()
	opt.Compare.QuietPeriod = time.Hour
	opt.Compare.Now = time.Now()
	j := newJob(t, opt)

	write(t, j.left, "being-saved.docx", "half of a document")

	p, res := j.sync(t)
	if res.Copied != 0 {
		t.Fatalf("a file written moments ago was copied anyway")
	}
	if len(p.Skipped) != 1 {
		t.Fatalf("expected the fresh file to be postponed, got %d skips", len(p.Skipped))
	}
	if len(tree(t, j.right)) != 0 {
		t.Fatal("the half-written file reached the other side")
	}

	// The skip wrote no state row, so waiting is enough.
	j.opt.Compare.Now = time.Now().Add(2 * time.Hour)
	_, res = j.sync(t)
	if res.Copied != 1 {
		t.Fatalf("once settled the file should copy exactly once, got %d", res.Copied)
	}
	requireConverged(t, j, "after the file settled")
}

// A pattern is matched against the names as the sides spell them, for the
// record as for the listing. Matched against the folded key instead, it would
// hide the record of a file the listing still carries, and a deletion of that
// file would read as a new file on the other side and come back.
func TestAPatternMatchesTheRecordAsItMatchesTheListing(t *testing.T) {
	opt := quick()
	fold := true
	opt.ForceFoldCase = &fold
	j := newJob(t, opt)
	write(t, j.left, "IMG_1.JPG", "a photo")
	write(t, j.left, "notes.txt", "keeps the side populated")
	j.sync(t)

	excl, err := filter.New([]string{"*.jpg"})
	if err != nil {
		t.Fatalf("filter: %v", err)
	}
	j.opt.Exclude = excl
	if err := os.Remove(filepath.Join(j.left, "IMG_1.JPG")); err != nil {
		t.Fatalf("remove: %v", err)
	}
	j.sync(t)

	if _, err := os.Stat(filepath.Join(j.left, "IMG_1.JPG")); err == nil {
		t.Fatal("the deleted file came back")
	}
	requireConverged(t, j, "after the deletion")
}

// A modification time years ahead comes from a wrong clock, not from a file
// still being written, and waiting for it would postpone the file for years.
func TestAFileStampedInTheFutureIsNotPostponed(t *testing.T) {
	opt := quick()
	opt.Compare.QuietPeriod = 30 * time.Second
	j := newJob(t, opt)

	write(t, j.left, "from-a-camera.jpg", "taken with the clock set to 2031")
	future := time.Now().AddDate(5, 0, 0)
	if err := os.Chtimes(filepath.Join(j.left, "from-a-camera.jpg"), future, future); err != nil {
		t.Fatalf("chtimes: %v", err)
	}

	p, res := j.sync(t)
	if res.Copied != 1 {
		t.Fatalf("the file was not copied: %d copied, skipped %+v", res.Copied, p.Skipped)
	}
	requireConverged(t, j, "after the run")
}

// On a case-insensitive side one of the two files would silently overwrite
// the other.
func TestCaseCollisionIsRefused(t *testing.T) {
	fold := true
	opt := quick()
	opt.ForceFoldCase = &fold
	j := newJob(t, opt)

	write(t, j.left, "Bild.jpg", "the first photo")
	write(t, j.left, "bild.jpg", "a different photo")
	write(t, j.left, "safe.txt", "no trouble here")

	if len(tree(t, j.left)) != 3 {
		// Windows and macOS fold the two names into one file. Linux must
		// not, or the test would skip everywhere.
		if runtime.GOOS == "linux" {
			t.Fatal("the two names did not survive on a case-sensitive filesystem, so this test is no longer testing the collision path")
		}
		t.Skip("this filesystem cannot hold two names differing only in case, so there is nothing to collide")
	}

	p, res := j.sync(t)
	if len(p.Skipped) != 1 {
		t.Fatalf("expected exactly one collision report, got %d: %+v", len(p.Skipped), p.Skipped)
	}
	if res.Copied != 1 {
		t.Fatalf("the unaffected file should still have synced, got %d copies", res.Copied)
	}

	got := tree(t, j.right)
	if len(got) != 1 {
		t.Fatalf("a colliding file was synced anyway: %v", keys(got))
	}
	if _, ok := got["safe.txt"]; !ok {
		t.Errorf("the wrong file crossed: %v", keys(got))
	}
}

func TestReservedDirectoryNeverTravels(t *testing.T) {
	j := newJob(t, quick())
	write(t, j.left, scan.TrashDir+"/old/deleted.txt", "a previously deleted file")
	write(t, j.left, "real.txt", "user data")

	_, res := j.sync(t)
	if res.Copied != 1 {
		t.Fatalf("expected only the real file to copy, got %d", res.Copied)
	}
	if _, err := os.Stat(filepath.Join(j.right, filepath.FromSlash(scan.TrashDir))); !os.IsNotExist(err) {
		t.Error("the trash was synced to the other side")
	}
}

func TestSkippedWorkLeavesTheRecordAlone(t *testing.T) {
	opt := quick()
	opt.Compare.QuietPeriod = time.Hour
	opt.Compare.Now = time.Now()
	j := newJob(t, opt)
	write(t, j.left, "fresh.txt", "written just now")

	if _, _, err := engine.Once(context.Background(), j.ends, j.db, j.opt); err != nil {
		t.Fatalf("sync: %v", err)
	}
	rows, err := j.db.All(context.Background())
	if err != nil {
		t.Fatalf("read state: %v", err)
	}
	if len(rows) != 0 {
		t.Fatalf("a postponed file was recorded as agreed: %+v", rows)
	}
}

// A job pointed at nothing lists no files, like a job with nothing to do, but
// must not report success.
func TestAJobWithNothingToWorkWithIsRefused(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	// Like an unmounted share or a mistyped folder.
	missing := filepath.Join(root, "not-here")
	right := filepath.Join(root, "right")
	if err := os.MkdirAll(right, 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}

	leftFs, err := rclonefs.NewFs(ctx, missing)
	if err != nil {
		t.Fatalf("left: %v", err)
	}
	rightFs, err := rclonefs.NewFs(ctx, right)
	if err != nil {
		t.Fatalf("right: %v", err)
	}
	db, err := state.Open(ctx, filepath.Join(root, "state.db"))
	if err != nil {
		t.Fatalf("state: %v", err)
	}
	defer db.Close()

	ends := apply.Ends{Left: leftFs, Right: rightFs}
	opt := engine.Options{Compare: plan.Options{ModWindow: 2 * time.Second, Transfers: 4}}

	_, _, err = engine.Prepare(ctx, ends, db, opt)
	var nothing *engine.NothingToSyncError
	if !errors.As(err, &nothing) {
		t.Fatalf("a job pointed at a folder that does not exist reported %v", err)
	}

	// The refusal has to name the path to look at.
	if !strings.Contains(err.Error(), "not-here") {
		t.Errorf("the refusal does not name the side that is missing: %v", err)
	}

	// With one file it is an ordinary first run.
	if err := os.MkdirAll(missing, 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(missing, "a.txt"), []byte("hello"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	if _, _, err := engine.Once(ctx, ends, db, opt); err != nil {
		t.Fatalf("an ordinary first run was refused: %v", err)
	}

	// A folder holding only excluded files lists nothing either, but it
	// exists.
	fresh := t.TempDir()
	onlyExcluded := filepath.Join(fresh, "left")
	otherSide := filepath.Join(fresh, "right")
	for _, d := range []string{onlyExcluded, otherSide} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatalf("mkdir: %v", err)
		}
	}
	if err := os.WriteFile(filepath.Join(onlyExcluded, "draft.tmp"), []byte("half written"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	freshLeft, err := rclonefs.NewFs(ctx, onlyExcluded)
	if err != nil {
		t.Fatalf("left: %v", err)
	}
	freshRight, err := rclonefs.NewFs(ctx, otherSide)
	if err != nil {
		t.Fatalf("right: %v", err)
	}
	freshDB, err := state.Open(ctx, filepath.Join(fresh, "state.db"))
	if err != nil {
		t.Fatalf("state: %v", err)
	}
	defer freshDB.Close()

	excludes, err := filter.New(filter.InProgress)
	if err != nil {
		t.Fatalf("build the excludes: %v", err)
	}
	freshOpt := opt
	freshOpt.Exclude = excludes
	if _, _, err := engine.Once(ctx, apply.Ends{Left: freshLeft, Right: freshRight}, freshDB, freshOpt); err != nil {
		t.Fatalf("a folder holding only excluded files was reported as a path that does not exist: %v", err)
	}
}

// A side that vanished gets the empty-side refusal, which says how many files
// were known there, rather than the one for a path that never existed.
func TestAVanishedSideIsNamedByItsRecord(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	left := filepath.Join(root, "left")
	right := filepath.Join(root, "right")
	for _, d := range []string{left, right} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatalf("mkdir: %v", err)
		}
	}
	for i := range 4 {
		if err := os.WriteFile(filepath.Join(left, fmt.Sprintf("file%d.txt", i)), []byte("content"), 0o644); err != nil {
			t.Fatalf("write: %v", err)
		}
	}

	leftFs, err := rclonefs.NewFs(ctx, left)
	if err != nil {
		t.Fatalf("left: %v", err)
	}
	rightFs, err := rclonefs.NewFs(ctx, right)
	if err != nil {
		t.Fatalf("right: %v", err)
	}
	db, err := state.Open(ctx, filepath.Join(root, "state.db"))
	if err != nil {
		t.Fatalf("state: %v", err)
	}
	defer db.Close()

	ends := apply.Ends{Left: leftFs, Right: rightFs}
	opt := engine.Options{Compare: plan.Options{ModWindow: 2 * time.Second, Transfers: 4}}
	if _, _, err := engine.Once(ctx, ends, db, opt); err != nil {
		t.Fatalf("the first run failed: %v", err)
	}

	// The drive is pulled out.
	if err := os.RemoveAll(left); err != nil {
		t.Fatalf("remove: %v", err)
	}

	_, _, err = engine.Prepare(ctx, ends, db, opt)
	var gone *plan.GoneError
	var nothing *engine.NothingToSyncError
	switch {
	case errors.As(err, &gone):
		if gone.Side != plan.Left {
			t.Errorf("the %s side was named as gone, want the left", gone.Side)
		}
	case errors.As(err, &nothing):
		t.Fatalf("a side that vanished was reported as a path that never existed, "+
			"which sends its owner to check a spelling instead of a mount: %v", err)
	default:
		t.Fatalf("a vanished side was not refused at all: %v", err)
	}

	// Both sides gone, as with one unmounted share holding both.
	if err := os.RemoveAll(right); err != nil {
		t.Fatalf("remove: %v", err)
	}
	_, _, err = engine.Prepare(ctx, ends, db, opt)
	if errors.As(err, &nothing) {
		t.Fatalf("a job whose whole share went away lost the fact that it knew about four files: %v", err)
	}
	if !errors.As(err, &gone) {
		t.Fatalf("both sides vanishing was not refused by the record: %v", err)
	}
}

// A resolution picked by a person leaves the chosen version on both sides
// under the plain name, with the other one recoverable from the trash.
func TestAChosenConflictKeepsOneVersionAndBinsTheOther(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	left := filepath.Join(root, "left")
	right := filepath.Join(root, "right")
	for _, d := range []string{left, right} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatalf("mkdir: %v", err)
		}
	}

	leftFs, err := rclonefs.NewFs(ctx, left)
	if err != nil {
		t.Fatalf("left: %v", err)
	}
	rightFs, err := rclonefs.NewFs(ctx, right)
	if err != nil {
		t.Fatalf("right: %v", err)
	}
	db, err := state.Open(ctx, filepath.Join(root, "state.db"))
	if err != nil {
		t.Fatalf("state: %v", err)
	}
	defer db.Close()

	ends := apply.Ends{Left: leftFs, Right: rightFs}
	opt := engine.Options{Compare: plan.Options{ModWindow: 2 * time.Second, Transfers: 4}}

	if err := os.WriteFile(filepath.Join(left, "notes.txt"), []byte("the original"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	if _, _, err := engine.Once(ctx, ends, db, opt); err != nil {
		t.Fatalf("first run: %v", err)
	}

	// The left version is the older one, so choosing it differs from what the
	// automatic rule would do.
	if err := os.WriteFile(filepath.Join(left, "notes.txt"), []byte("the version I want"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	time.Sleep(1100 * time.Millisecond)
	if err := os.WriteFile(filepath.Join(right, "notes.txt"), []byte("the newer version"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}

	p, compare, err := engine.Prepare(ctx, ends, db, opt)
	if err != nil {
		t.Fatalf("prepare: %v", err)
	}
	var conflicts int
	for i := range p.Actions {
		if p.Actions[i].Kind == plan.Conflict {
			p.Actions[i].Resolve = plan.KeepLeft
			conflicts++
		}
	}
	if conflicts != 1 {
		t.Fatalf("expected one conflict to decide, found %d", conflicts)
	}
	if _, err := engine.Execute(ctx, ends, db, p, compare); err != nil {
		t.Fatalf("execute: %v", err)
	}

	for _, dir := range []string{left, right} {
		body, err := os.ReadFile(filepath.Join(dir, "notes.txt"))
		if err != nil {
			t.Fatalf("read %s: %v", dir, err)
		}
		if string(body) != "the version I want" {
			t.Errorf("%s holds %q, not the version that was chosen", dir, body)
		}
	}

	entries, err := os.ReadDir(right)
	if err != nil {
		t.Fatalf("read the right side: %v", err)
	}
	for _, e := range entries {
		if strings.Contains(e.Name(), "conflict") {
			t.Errorf("a chosen resolution still left %s behind", e.Name())
		}
	}

	var rescued bool
	err = filepath.WalkDir(right, func(p string, d os.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		if !strings.Contains(filepath.ToSlash(p), ".arrowloop/trash") {
			return nil
		}
		body, readErr := os.ReadFile(p)
		if readErr == nil && string(body) == "the newer version" {
			rescued = true
		}
		return nil
	})
	if err != nil {
		t.Fatalf("walk: %v", err)
	}
	if !rescued {
		t.Error("the version that was not chosen is gone rather than in the trash")
	}

	after, _, err := engine.Prepare(ctx, ends, db, opt)
	if err != nil {
		t.Fatalf("second prepare: %v", err)
	}
	if len(after.Actions) != 0 {
		t.Fatalf("the chosen resolution did not settle: %d actions left", len(after.Actions))
	}
}

func only(t *testing.T, patterns ...string) *filter.Set {
	t.Helper()
	s, err := filter.New(nil)
	if err == nil {
		s, err = s.Only(patterns)
	}
	if err != nil {
		t.Fatalf("filter: %v", err)
	}
	return s
}

func TestIncludePatternsLetOnlyTheirFilesCross(t *testing.T) {
	j := newJob(t, quick())
	j.opt.Exclude = only(t, "*.tar.gz")
	write(t, j.left, "nightly/home.tar.gz", "an archive")
	write(t, j.left, "nightly/home.log", "what the backup said")
	write(t, j.left, "notes.txt", "unrelated")

	j.sync(t)

	got := tree(t, j.right)
	if _, ok := got["nightly/home.tar.gz"]; !ok || len(got) != 1 {
		t.Fatalf("expected only the archive to cross, got %v", keys(got))
	}
}

// A file the patterns stop matching drops out of the job, as an excluded one
// does, and stays where it is on both sides.
func TestNarrowingAJobDoesNotDelete(t *testing.T) {
	j := newJob(t, quick())
	write(t, j.left, "home.tar.gz", "an archive")
	write(t, j.left, "notes.txt", "synced before the job was narrowed")
	j.sync(t)
	requireConverged(t, j, "after the first run")

	j.opt.Exclude = only(t, "*.tar.gz")
	p, res := j.sync(t)
	if res.Trashed != 0 || len(p.Actions) != 0 {
		t.Fatalf("narrowing the job produced work: %d trashed, %d actions", res.Trashed, len(p.Actions))
	}
	for _, side := range []string{j.left, j.right} {
		if _, err := os.Stat(filepath.Join(side, "notes.txt")); err != nil {
			t.Errorf("the file left out was destroyed on %s: %v", side, err)
		}
	}
}

// Folders count as left out unless a pattern names them, so a job for one kind
// of file does not copy the whole folder tree empty.
func TestANarrowedJobCarriesOnlyTheFoldersItsPatternsName(t *testing.T) {
	opt := quick()
	opt.EmptyDirs = true
	j := newJob(t, opt)
	j.opt.Exclude = only(t, "*.tar.gz", "keep")
	write(t, j.left, "nightly/home.tar.gz", "an archive")
	for _, dir := range []string{"empty/inside", "keep/inside"} {
		if err := os.MkdirAll(filepath.Join(j.left, dir), 0o755); err != nil {
			t.Fatalf("mkdir: %v", err)
		}
	}

	j.sync(t)

	if _, err := os.Stat(filepath.Join(j.right, "empty")); err == nil {
		t.Error("a folder no pattern names was carried")
	}
	if _, err := os.Stat(filepath.Join(j.right, "keep", "inside")); err != nil {
		t.Errorf("the folder a pattern names was not carried: %v", err)
	}
}

// With empty folders carried, a folder no include pattern names still hands
// over the files inside it that a pattern does match.
func TestANarrowedJobCarriesMatchingFilesInFoldersItDoesNotName(t *testing.T) {
	opt := quick()
	opt.EmptyDirs = true
	j := newJob(t, opt)
	j.opt.Exclude = only(t, "*.jpg")
	write(t, j.left, "top.jpg", "a")
	write(t, j.left, "Photos/a.jpg", "b")

	j.sync(t)

	got := tree(t, j.right)
	if _, ok := got["Photos/a.jpg"]; !ok || len(got) != 2 {
		t.Fatalf("the right side holds %v, want both pictures", keys(got))
	}
}

// A pattern with a wildcard describes files, so a folder whose name it
// matches is still synced.
func TestAFolderNamedLikeAnExcludedFileIsSynced(t *testing.T) {
	opt := quick()
	opt.EmptyDirs = true
	j := newJob(t, opt)
	excl, err := filter.New([]string{"*.tmp"})
	if err != nil {
		t.Fatalf("filter: %v", err)
	}
	j.opt.Exclude = excl
	write(t, j.left, "cache.tmp/keep.txt", "kept")
	write(t, j.left, "scratch.tmp", "left out")

	j.sync(t)

	got := tree(t, j.right)
	if _, ok := got["cache.tmp/keep.txt"]; !ok || len(got) != 1 {
		t.Fatalf("the right side holds %v, want only cache.tmp/keep.txt", keys(got))
	}
}
