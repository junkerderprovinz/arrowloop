package daemon

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/history"
	"github.com/junkerderprovinz/arrowloop/internal/job"
)

// A computer restarted, or a job saved, between two turns of an interval
// keeps the turn the last run set.
func TestTheClockCountsAnIntervalFromTheLastRun(t *testing.T) {
	root := t.TempDir()
	cfg := &job.Config{Jobs: []job.Job{{
		Name: "notes", Left: filepath.Join(root, "left"), Right: filepath.Join(root, "right"),
		State: filepath.Join(root, "notes.db"), Schedule: "@every 10h",
	}}}
	r := smallRunner(t, cfg)
	finished := time.Now().Add(-4 * time.Hour).Truncate(time.Second)
	run := history.Run{Job: "notes", JobID: cfg.Jobs[0].Key(), Started: finished.Add(-time.Minute), Finished: finished}
	if err := r.hist.Record(context.Background(), run, nil); err != nil {
		t.Fatal(err)
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	c := r.schedule(ctx, ctx)
	c.Start()
	defer c.Stop()

	want := finished.Add(10 * time.Hour)
	for _, e := range c.Entries() {
		if e.Next.Equal(want) {
			return
		}
	}
	var got []time.Time
	for _, e := range c.Entries() {
		got = append(got, e.Next)
	}
	t.Errorf("the clock's turns are %v, want one at %v", got, want)
}
