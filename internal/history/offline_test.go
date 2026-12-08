package history

import (
	"context"
	"path/filepath"
	"testing"
	"time"
)

// A run the network left behind did part of the work, so the runs that ended
// well and the runs a job's habits are learned from both leave it out.
func TestARunTheNetworkLeftIsNoSuccess(t *testing.T) {
	ctx := context.Background()
	db, err := Open(ctx, filepath.Join(t.TempDir(), "history.db"))
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	defer db.Close()

	at := time.Date(2027, 3, 1, 12, 0, 0, 0, time.Local)
	left := Run{Job: "test", Started: at, Finished: at.Add(time.Minute), Copied: 2, Skipped: 40, Offline: true}
	if err := db.Record(ctx, left, nil); err != nil {
		t.Fatalf("record: %v", err)
	}
	for _, show := range []Show{ShowSucceeded, ShowUsual} {
		runs, err := db.Recent(ctx, "test", show, 10)
		if err != nil {
			t.Fatalf("recent %q: %v", show, err)
		}
		if len(runs) != 0 {
			t.Errorf("the %q runs list the one the network left: %+v", show, runs)
		}
		if show.shows(left) {
			t.Errorf("a run still going that the network left shows among the %q runs", show)
		}
	}
}
