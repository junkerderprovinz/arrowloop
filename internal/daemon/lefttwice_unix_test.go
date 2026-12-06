//go:build unix

package daemon

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/history"
	"github.com/junkerderprovinz/arrowloop/internal/job"
)

// runnerWithAnUnreadableFile is a job whose left side holds a file nobody may
// read, as a binary saved with mode ---x--x--x.
func runnerWithAnUnreadableFile(t *testing.T, ignoreDenied bool) (*Runner, *history.DB) {
	t.Helper()
	if os.Geteuid() == 0 {
		t.Skip("root reads every file")
	}
	root := t.TempDir()
	left := filepath.Join(root, "left")
	right := filepath.Join(root, "right")
	for _, d := range []string{left, right} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatalf("mkdir: %v", err)
		}
	}
	locked := filepath.Join(left, "tor")
	if err := os.WriteFile(locked, []byte("binary"), 0o111); err != nil {
		t.Fatalf("write: %v", err)
	}
	hist, err := history.Open(context.Background(), filepath.Join(root, "history.db"))
	if err != nil {
		t.Fatalf("history: %v", err)
	}
	t.Cleanup(func() { hist.Close() })
	cfg := &job.Config{
		Jobs: []job.Job{{
			ID: "j1", Name: "test", Left: left, Right: right, State: filepath.Join(root, "state.db"),
			QuietPeriod: "0s", IgnoreDenied: ignoreDenied,
		}},
		ParallelJobs: 1,
	}
	return New(cfg, hist, func(string, ...any) {}), hist
}

func TestAnUnreadableFileFailsTheSecondRunByDefault(t *testing.T) {
	r, _ := runnerWithAnUnreadableFile(t, false)
	if _, err := r.Run(context.Background(), "test"); err != nil {
		t.Fatalf("first run: %v", err)
	}
	if rec, err := r.Run(context.Background(), "test"); err == nil || !rec.Failed() {
		t.Fatalf("run %+v with error %v, want it failed", rec, err)
	}
}

func TestAnIgnoredUnreadableFileStaysInTheLogWithoutFailingTheRun(t *testing.T) {
	r, hist := runnerWithAnUnreadableFile(t, true)
	if _, err := r.Run(context.Background(), "test"); err != nil {
		t.Fatalf("first run: %v", err)
	}
	rec, err := r.Run(context.Background(), "test")
	if err != nil || rec.Failed() || rec.Skipped != 1 {
		t.Fatalf("run %+v with error %v, want one file left alone and no failure", rec, err)
	}
	left, err := hist.LeftLastTime(context.Background(), "j1")
	if err != nil || !left["tor"] {
		t.Fatalf("the run's log left %v, %v, want tor in it", left, err)
	}
}

func TestAnIgnoredFolderWithoutPermissionDoesNotFailTheSecondRun(t *testing.T) {
	r, hist := runnerWithAnUnreadableFile(t, true)
	left := r.Config().Jobs[0].Left
	sealed := filepath.Join(left, "private")
	if err := os.Mkdir(sealed, 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(sealed, "diary.txt"), []byte("x"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	if err := os.Chmod(sealed, 0); err != nil {
		t.Fatalf("chmod: %v", err)
	}
	t.Cleanup(func() { os.Chmod(sealed, 0o755) })
	for i := range 2 {
		if rec, err := r.Run(context.Background(), "test"); err != nil || rec.Failed() {
			t.Fatalf("run %d: %+v with error %v, want no failure", i+1, rec, err)
		}
	}
	got, err := hist.LeftLastTime(context.Background(), "j1")
	if err != nil || !got["private"] {
		t.Fatalf("the run's log left %v, %v, want private in it", got, err)
	}
}
