package cli

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/history"
	"github.com/junkerderprovinz/arrowloop/internal/job"
)

// The date load gives a job from before creation times is written into the
// file and looks real to every later start, so whichever command reads such a
// file first has to move it to the job's first run.
func TestEveryCommandDatesAnOldJobByItsFirstRun(t *testing.T) {
	first := time.Date(2025, 3, 1, 12, 0, 0, 0, time.UTC)
	for _, args := range [][]string{{"run-due"}, {"run", "photos"}, {"jobs"}, {"history"}} {
		t.Run(args[0], func(t *testing.T) {
			o, _ := setup(t, map[string]any{"name": "photos"})
			hist, err := history.Open(context.Background(), filepath.Join(filepath.Dir(o.Config), "history.db"))
			if err != nil {
				t.Fatal(err)
			}
			err = hist.Record(context.Background(), history.Run{Job: "photos", Started: first, Finished: first}, nil)
			hist.Close()
			if err != nil {
				t.Fatal(err)
			}

			if code := Main(args, o); code != 0 {
				t.Fatalf("exit %d; stderr: %s", code, o.Stderr)
			}
			cfg, err := job.Load(o.Config)
			if err != nil {
				t.Fatal(err)
			}
			if j, _ := cfg.Find("photos"); j.Created != first.Format(time.RFC3339) {
				t.Errorf("photos is dated %s, its first run was %s", j.Created, first.Format(time.RFC3339))
			}
		})
	}
}
