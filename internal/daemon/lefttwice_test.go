package daemon

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/failure"
	"github.com/junkerderprovinz/arrowloop/internal/history"
	"github.com/junkerderprovinz/arrowloop/internal/job"
)

// runnerFor is a job whose left side holds a.txt, written just now, and waits
// quiet for a file to settle.
func runnerFor(t *testing.T, quiet string) (*Runner, string) {
	t.Helper()
	root := t.TempDir()
	left := filepath.Join(root, "left")
	right := filepath.Join(root, "right")
	for _, d := range []string{left, right} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatalf("mkdir: %v", err)
		}
	}
	if err := os.WriteFile(filepath.Join(left, "a.txt"), []byte("a"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	hist, err := history.Open(context.Background(), filepath.Join(root, "history.db"))
	if err != nil {
		t.Fatalf("history: %v", err)
	}
	t.Cleanup(func() { hist.Close() })
	cfg := &job.Config{
		Jobs:         []job.Job{{Name: "test", Left: left, Right: right, State: filepath.Join(root, "state.db"), QuietPeriod: quiet}},
		ParallelJobs: 1,
	}
	return New(cfg, hist, func(string, ...any) {}), left
}

// runnerWithASettlingFile is a job whose one file is still being written, so
// every run leaves it for later.
func runnerWithASettlingFile(t *testing.T) *Runner {
	t.Helper()
	r, _ := runnerFor(t, "1h")
	return r
}

// runnerWithALink is a job whose left side also holds a symlink, which no run
// will ever carry.
func runnerWithALink(t *testing.T) *Runner {
	t.Helper()
	r, left := runnerFor(t, "0s")
	if err := os.Symlink(filepath.Join(left, "a.txt"), filepath.Join(left, "link.txt")); err != nil {
		t.Skipf("this system does not let the test create a symlink: %v", err)
	}
	return r
}

func TestAFileLeftForLaterOnceDoesNotFailTheRun(t *testing.T) {
	rec, err := runnerWithASettlingFile(t).Run(context.Background(), "test")
	if err != nil {
		t.Fatalf("run: %v", err)
	}
	if rec.Skipped != 1 || rec.Failed() {
		t.Fatalf("run %+v, want one file left for later and no failure", rec)
	}
}

func TestAFileLeftForLaterTwiceInARowFailsTheSecondRun(t *testing.T) {
	r := runnerWithASettlingFile(t)
	if _, err := r.Run(context.Background(), "test"); err != nil {
		t.Fatalf("first run: %v", err)
	}
	rec, err := r.Run(context.Background(), "test")
	if err == nil || !rec.Failed() {
		t.Fatalf("run %+v with error %v, want it failed", rec, err)
	}
	if f := failure.Of(rec.Err); f == nil || f.Code != failure.LeftTwice {
		t.Fatalf("failure %+v from %q, want %s", f, rec.Err, failure.LeftTwice)
	}
}

func TestTheSecondRunNamesTheFileWithItsReasonsCode(t *testing.T) {
	r := runnerWithASettlingFile(t)
	if _, err := r.Run(context.Background(), "test"); err != nil {
		t.Fatalf("first run: %v", err)
	}
	rec, _ := r.Run(context.Background(), "test")
	if rec.Twice == nil || len(rec.Twice.Files) != 1 || rec.Twice.More != 0 {
		t.Fatalf("the run names %+v, want the one file", rec.Twice)
	}
	got := rec.Twice.Files[0]
	if got.Path != "a.txt" || got.Code != "settling" || got.Vars["side"] != "left" {
		t.Errorf("the file is named as %+v, want its reason's code and values", got)
	}
}

func TestALinkLeftAloneInEveryRunNeverFailsTheJob(t *testing.T) {
	r := runnerWithALink(t)
	for run := 1; run <= 3; run++ {
		rec, err := r.Run(context.Background(), "test")
		if err != nil || rec.Failed() {
			t.Fatalf("run %d: %+v with error %v, want no failure", run, rec, err)
		}
		if rec.Skipped != 1 {
			t.Fatalf("run %d left %d alone, want the link still listed", run, rec.Skipped)
		}
	}
}
