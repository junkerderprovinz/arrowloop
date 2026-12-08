package history_test

import (
	"context"
	"os"
	"path/filepath"
	"reflect"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/history"
)

func openTemp(t *testing.T) *history.DB {
	t.Helper()
	db, err := history.Open(context.Background(), filepath.Join(t.TempDir(), "runs.db"))
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	t.Cleanup(func() { db.Close() })
	return db
}

func TestARunAndWhatItDidArriveTogether(t *testing.T) {
	db := openTemp(t)
	ctx := context.Background()
	now := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)

	entries := []history.Entry{
		{Kind: "copy", Side: "right", Path: "photos/a.jpg"},
		{Kind: "conflict", Path: "notes.txt", Note: "keep both"},
		{Kind: "skip", Path: "big.iso", Note: "copy failed: permission denied"},
	}
	if err := db.Record(ctx, history.Run{Job: "x", Started: now, Finished: now}, entries); err != nil {
		t.Fatalf("record: %v", err)
	}

	runs, err := db.Recent(ctx, "x", history.ShowAll, 10)
	if err != nil || len(runs) != 1 {
		t.Fatalf("recent: %v, %d runs", err, len(runs))
	}
	got, err := db.Entries(ctx, runs[0].ID)
	if err != nil {
		t.Fatalf("entries: %v", err)
	}
	if len(got) != len(entries) {
		t.Fatalf("wrote %d entries and read back %d", len(entries), len(got))
	}
	for i := range entries {
		if !reflect.DeepEqual(got[i], entries[i]) {
			t.Errorf("entry %d came back as %+v, wrote %+v", i, got[i], entries[i])
		}
	}
}

// Reading down the list of a failed run shows how far it got.
func TestTheOrderIsTheOrderItHappenedIn(t *testing.T) {
	db := openTemp(t)
	ctx := context.Background()
	now := time.Now()

	// Not alphabetical, so a sort by path would show.
	want := []string{"zebra", "apple", "mango", "banana"}
	var entries []history.Entry
	for _, p := range want {
		entries = append(entries, history.Entry{Kind: "copy", Path: p})
	}
	if err := db.Record(ctx, history.Run{Job: "x", Started: now, Finished: now}, entries); err != nil {
		t.Fatalf("record: %v", err)
	}

	runs, _ := db.Recent(ctx, "x", history.ShowAll, 1)
	got, err := db.Entries(ctx, runs[0].ID)
	if err != nil {
		t.Fatalf("entries: %v", err)
	}
	for i, p := range want {
		if got[i].Path != p {
			t.Fatalf("entry %d is %q, expected %q: the list is not in the order it happened", i, got[i].Path, p)
		}
	}
}

// A query that filtered by job rather than by run would pass with one run, so
// this records two.
func TestEntriesBelongToTheirOwnRun(t *testing.T) {
	db := openTemp(t)
	ctx := context.Background()
	now := time.Now()

	if err := db.Record(ctx, history.Run{Job: "x", Started: now.Add(-time.Hour), Finished: now},
		[]history.Entry{{Kind: "copy", Path: "first"}}); err != nil {
		t.Fatalf("record: %v", err)
	}
	if err := db.Record(ctx, history.Run{Job: "x", Started: now, Finished: now},
		[]history.Entry{{Kind: "copy", Path: "second"}}); err != nil {
		t.Fatalf("record: %v", err)
	}

	runs, _ := db.Recent(ctx, "x", history.ShowAll, 10)
	if len(runs) != 2 {
		t.Fatalf("expected two runs, got %d", len(runs))
	}
	for _, r := range runs {
		got, err := db.Entries(ctx, r.ID)
		if err != nil {
			t.Fatalf("entries: %v", err)
		}
		if len(got) != 1 {
			t.Fatalf("run %d came back with %d entries, expected its own one", r.ID, len(got))
		}
	}
	a, _ := db.Entries(ctx, runs[0].ID)
	b, _ := db.Entries(ctx, runs[1].ID)
	if a[0].Path == b[0].Path {
		t.Errorf("both runs came back with %q, so entries are not tied to a run", a[0].Path)
	}
}

// SQLite does not enforce the foreign key, so nothing else would notice entries
// left behind by a pruned run.
func TestPruningTakesTheEntriesWithIt(t *testing.T) {
	db := openTemp(t)
	ctx := context.Background()
	now := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)

	old := now.Add(-200 * 24 * time.Hour)
	if err := db.Record(ctx, history.Run{Job: "x", Started: old, Finished: old},
		[]history.Entry{{Kind: "copy", Path: "ancient"}}); err != nil {
		t.Fatalf("record: %v", err)
	}
	if err := db.Record(ctx, history.Run{Job: "x", Started: now, Finished: now},
		[]history.Entry{{Kind: "copy", Path: "recent"}}); err != nil {
		t.Fatalf("record: %v", err)
	}

	runs, _ := db.Recent(ctx, "x", history.ShowAll, 10)
	var oldID int64
	for _, r := range runs {
		if r.Started.Equal(old) {
			oldID = r.ID
		}
	}
	if oldID == 0 {
		t.Fatal("could not find the old run")
	}

	if _, err := db.Prune(ctx, 90*24*time.Hour, now); err != nil {
		t.Fatalf("prune: %v", err)
	}

	left, err := db.Entries(ctx, oldID)
	if err != nil {
		t.Fatalf("entries: %v", err)
	}
	if len(left) != 0 {
		t.Errorf("%d entries survived the run they belonged to", len(left))
	}
	runs, _ = db.Recent(ctx, "x", history.ShowAll, 10)
	if len(runs) != 1 {
		t.Fatalf("expected one run left, got %d", len(runs))
	}
	kept, _ := db.Entries(ctx, runs[0].ID)
	if len(kept) != 1 {
		t.Errorf("the surviving run lost its entries: %d left", len(kept))
	}
}

func TestARunWithNothingToSayIsStillARun(t *testing.T) {
	db := openTemp(t)
	ctx := context.Background()
	now := time.Now()

	if err := db.Record(ctx, history.Run{Job: "x", Started: now, Finished: now}, nil); err != nil {
		t.Fatalf("record: %v", err)
	}
	runs, err := db.Recent(ctx, "x", history.ShowAll, 10)
	if err != nil || len(runs) != 1 {
		t.Fatalf("recent: %v, %d runs", err, len(runs))
	}
	got, err := db.Entries(ctx, runs[0].ID)
	if err != nil {
		t.Fatalf("entries: %v", err)
	}
	if len(got) != 0 {
		t.Errorf("a run that did nothing came back with %d entries", len(got))
	}
}

func TestOpenMakesTheFolderItWasAskedToWriteInto(t *testing.T) {
	path := filepath.Join(t.TempDir(), "logs", "runs.db")
	db, err := history.Open(context.Background(), path)
	if err != nil {
		t.Fatalf("open a run log under a folder that does not exist yet: %v", err)
	}
	defer db.Close()
	if err := db.Record(context.Background(), history.Run{Job: "photos"}, nil); err != nil {
		t.Fatalf("write to the new run log: %v", err)
	}
	if _, err := os.Stat(path); err != nil {
		t.Fatalf("the run log is not where it was asked for: %v", err)
	}
}

// A watcher's quiet runs fill the newest fifty and push a daily job off the
// page, so hiding them from what was already fetched would not bring it back.
func TestTheQuietRunsCanBeLeftOutOfTheListing(t *testing.T) {
	db := openTemp(t)
	ctx := context.Background()
	base := time.Date(2026, 9, 9, 8, 0, 0, 0, time.UTC)

	if err := db.Record(ctx, history.Run{
		Job: "daily", Started: base, Finished: base.Add(time.Second), Copied: 3,
	}, nil); err != nil {
		t.Fatalf("record: %v", err)
	}
	for i := 1; i <= 60; i++ {
		at := base.Add(time.Duration(i) * time.Minute)
		if err := db.Record(ctx, history.Run{Job: "watcher", Started: at, Finished: at}, nil); err != nil {
			t.Fatalf("record: %v", err)
		}
	}

	all, err := db.Recent(ctx, "", history.ShowAll, 50)
	if err != nil {
		t.Fatalf("recent: %v", err)
	}
	if len(all) != 50 {
		t.Fatalf("expected the newest fifty, got %d", len(all))
	}
	for _, r := range all {
		if r.Job == "daily" {
			t.Fatal("the test needs the daily job to be pushed off the unfiltered page, and it was not")
		}
	}

	changed, err := db.Recent(ctx, "", history.ShowChanged, 50)
	if err != nil {
		t.Fatalf("recent: %v", err)
	}
	if len(changed) != 1 || changed[0].Job != "daily" {
		t.Fatalf("expected only the daily job's one run, got %d: %+v", len(changed), changed)
	}
}

// A failed run changed nothing, but it is what somebody turns the filter on to
// find.
func TestAFailedRunIsNeverFilteredAway(t *testing.T) {
	db := openTemp(t)
	ctx := context.Background()
	at := time.Date(2026, 9, 9, 8, 0, 0, 0, time.UTC)

	for _, r := range []history.Run{
		{Job: "x", Started: at, Finished: at},
		{Job: "x", Started: at.Add(time.Minute), Finished: at.Add(time.Minute), Err: "the right side is not there"},
		{Job: "x", Started: at.Add(2 * time.Minute), Finished: at.Add(2 * time.Minute), Moved: 2},
	} {
		if err := db.Record(ctx, r, nil); err != nil {
			t.Fatalf("record: %v", err)
		}
	}

	changed, err := db.Recent(ctx, "", history.ShowChanged, 50)
	if err != nil {
		t.Fatalf("recent: %v", err)
	}
	if len(changed) != 2 {
		t.Fatalf("expected the failure and the move, got %d: %+v", len(changed), changed)
	}
	var sawFail bool
	for _, r := range changed {
		if r.Failed() {
			sawFail = true
		}
	}
	if !sawFail {
		t.Fatal("the failed run was filtered away by the filter that exists to surface it")
	}

	failed, err := db.Recent(ctx, "", history.ShowFailed, 50)
	if err != nil {
		t.Fatalf("recent: %v", err)
	}
	if len(failed) != 1 || !failed[0].Failed() {
		t.Fatalf("expected the one failure, got %+v", failed)
	}
}

func TestAFileBothSidesAlreadyHadIsNotListed(t *testing.T) {
	db := openTemp(t)
	ctx := context.Background()
	now := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)

	entries := []history.Entry{
		{Kind: "record", Path: "same.jpg", Size: 50},
		{Kind: "copy", Side: "right", Path: "new.jpg", Size: 10},
	}
	if err := db.Record(ctx, history.Run{Job: "x", Started: now, Finished: now, Copied: 1}, entries); err != nil {
		t.Fatalf("record: %v", err)
	}

	runs, err := db.Recent(ctx, "x", history.ShowAll, 10)
	if err != nil || len(runs) != 1 {
		t.Fatalf("recent: %v, %d runs", err, len(runs))
	}
	got, err := db.Entries(ctx, runs[0].ID)
	if err != nil {
		t.Fatalf("entries: %v", err)
	}
	if len(got) != 1 || got[0].Path != "new.jpg" {
		t.Errorf("the run lists %+v, want only the copy", got)
	}
	log, err := db.Log(ctx, history.Filter{Job: "x"})
	if err != nil {
		t.Fatalf("log: %v", err)
	}
	if len(log) != 1 || log[0].Path != "new.jpg" {
		t.Errorf("the file log lists %+v, want only the copy", log)
	}
}

func TestALineAboutTheConnectionStaysOutOfTheFileLog(t *testing.T) {
	lost := history.Entry{Kind: "connection", Side: "right", Note: "The connection was lost: i/o timeout.", Code: "connectionLost"}
	runOnlyLineStaysOut(t, lost)
}

func TestALineAboutTheCheckAfterARunStaysOutOfTheFileLog(t *testing.T) {
	same := history.Entry{Kind: history.CheckKind, Note: "Checked both sides after the run: they match.", Code: "afterCheckSame"}
	runOnlyLineStaysOut(t, same)
}

// runOnlyLineStaysOut records a run with lost and a copy, and checks that the
// run lists both while the file log lists only the copy.
func runOnlyLineStaysOut(t *testing.T, lost history.Entry) {
	t.Helper()
	db := openTemp(t)
	ctx := context.Background()
	now := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)
	copied := history.Entry{Kind: "copy", Side: "right", Path: "new.jpg", Size: 10}

	if err := db.Record(ctx, history.Run{Job: "x", Started: now, Finished: now, Copied: 1}, []history.Entry{lost, copied}); err != nil {
		t.Fatalf("record: %v", err)
	}
	live := db.Begin(history.Run{Job: "x", Started: now.Add(time.Hour)})
	live.Add(lost)

	runs, err := db.Recent(ctx, "x", history.ShowAll, 10)
	if err != nil || len(runs) != 1 {
		t.Fatalf("recent: %v, %d runs", err, len(runs))
	}
	got, err := db.Entries(ctx, runs[0].ID)
	if err != nil || len(got) != 2 {
		t.Errorf("the run lists %+v, %v, want the line and the copy", got, err)
	}
	log, err := db.Log(ctx, history.Filter{Job: "x"})
	if err != nil {
		t.Fatalf("log: %v", err)
	}
	if len(log) != 1 || log[0].Path != "new.jpg" {
		t.Errorf("the file log lists %+v, want only the copy", log)
	}
}

func TestHowARunListedAndComparedStaysOutOfTheFileLog(t *testing.T) {
	db := openTemp(t)
	ctx := context.Background()
	now := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)
	lines := []history.Entry{
		{Kind: history.ListKind, Side: "left", Code: "listed"},
		{Kind: history.CompareKind, Code: "comparing"},
		{Kind: history.CompareKind, Path: "film.mp4", Code: "checksumRead"},
		{Kind: history.CompareKind, Code: "compared"},
	}
	copied := history.Entry{Kind: "copy", Side: "right", Path: "new.jpg", Size: 10}

	if err := db.Record(ctx, history.Run{Job: "x", Started: now, Finished: now, Copied: 1}, append(lines, copied)); err != nil {
		t.Fatalf("record: %v", err)
	}
	live := db.Begin(history.Run{Job: "x", Started: now.Add(time.Hour)})
	for _, l := range lines {
		live.Add(l)
	}

	runs, err := db.Recent(ctx, "x", history.ShowAll, 10)
	if err != nil || len(runs) != 1 {
		t.Fatalf("recent: %v, %d runs", err, len(runs))
	}
	got, err := db.Entries(ctx, runs[0].ID)
	if err != nil || len(got) != 5 {
		t.Errorf("the run lists %+v, %v, want the listing, the comparison and the copy", got, err)
	}
	log, err := db.Log(ctx, history.Filter{Job: "x"})
	if err != nil {
		t.Fatalf("log: %v", err)
	}
	if len(log) != 1 || log[0].Path != "new.jpg" {
		t.Errorf("the file log lists %+v, want only the copy", log)
	}
}
