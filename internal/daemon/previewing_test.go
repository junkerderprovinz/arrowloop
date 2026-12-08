package daemon

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/history"
	"github.com/junkerderprovinz/arrowloop/internal/job"
	"github.com/junkerderprovinz/arrowloop/internal/plan"
	"github.com/junkerderprovinz/arrowloop/internal/scan"
)

// heldPreview is a runner over one job, x, with a file to copy, whose
// previews stop at the folder check until release is called. asked counts
// the folders checked, two for each preview that got that far.
func heldPreview(t *testing.T) (r *Runner, asked *atomic.Int32, release func()) {
	t.Helper()
	dir := t.TempDir()
	left := filepath.Join(dir, "left")
	right := filepath.Join(dir, "right")
	for _, d := range []string{left, right} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatalf("mkdir: %v", err)
		}
	}
	if err := os.WriteFile(filepath.Join(left, "a.txt"), []byte("hello"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	body := `{"jobs":[{"name":"x","quietPeriod":"0s","left":"` +
		filepath.ToSlash(left) + `","right":"` + filepath.ToSlash(right) + `","state":"` +
		filepath.ToSlash(filepath.Join(dir, "x.db")) + `"}]}`
	path := filepath.Join(dir, "arrowloop.json")
	if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
		t.Fatalf("write config: %v", err)
	}
	cfg, err := job.Load(path)
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	hist, err := history.Open(context.Background(), cfg.History)
	if err != nil {
		t.Fatalf("history: %v", err)
	}
	t.Cleanup(func() { hist.Close() })

	r = New(cfg, hist, nil)
	asked = &atomic.Int32{}
	open := make(chan struct{})
	r.SetAccess(func(string) error {
		asked.Add(1)
		<-open
		return nil
	})
	var once sync.Once
	release = func() { once.Do(func() { close(open) }) }
	t.Cleanup(release)
	return r, asked, release
}

type previewed struct {
	plan *plan.Plan
	err  error
}

func previewIn(r *Runner, ctx context.Context) <-chan previewed {
	out := make(chan previewed, 1)
	go func() {
		p, err := r.Preview(ctx, "x")
		out <- previewed{p, err}
	}()
	return out
}

// waitFor polls until ok holds, which the runner's own goroutines bring about.
func waitFor(t *testing.T, what string, ok func() bool) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for !ok() {
		if time.Now().After(deadline) {
			t.Fatalf("gave up waiting until %s", what)
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func (r *Runner) previewWaiters(key string) int {
	r.mu.Lock()
	defer r.mu.Unlock()
	if p := r.previews[key]; p != nil {
		return p.waiting
	}
	return 0
}

func TestASecondPreviewOfAJobWaitsForTheFirst(t *testing.T) {
	r, asked, release := heldPreview(t)
	key := r.Config().Jobs[0].Key()

	first := previewIn(r, context.Background())
	waitFor(t, "the first preview checks a folder", func() bool { return asked.Load() > 0 })
	second := previewIn(r, context.Background())
	waitFor(t, "the second preview waits with the first", func() bool { return r.previewWaiters(key) == 2 })
	release()

	for _, got := range []previewed{<-first, <-second} {
		if got.err != nil || got.plan == nil || len(got.plan.Actions) != 1 {
			t.Fatalf("a preview ended with %+v, want the plan to copy a.txt", got)
		}
	}
	if n := asked.Load(); n != 2 {
		t.Errorf("the folders were checked %d times, want the two of one preview", n)
	}
}

func TestAPreviewGoesOnForWhoeverStillWaits(t *testing.T) {
	r, _, release := heldPreview(t)
	key := r.Config().Jobs[0].Key()

	leaving, leave := context.WithCancel(context.Background())
	first := previewIn(r, leaving)
	waitFor(t, "the first preview starts", func() bool { return r.previewWaiters(key) == 1 })
	second := previewIn(r, context.Background())
	waitFor(t, "the second preview waits with the first", func() bool { return r.previewWaiters(key) == 2 })

	leave()
	if got := <-first; !errors.Is(got.err, context.Canceled) {
		t.Fatalf("the preview left ended with %+v, want it cancelled", got)
	}
	release()
	if got := <-second; got.err != nil || got.plan == nil || len(got.plan.Actions) != 1 {
		t.Fatalf("the preview still waited for ended with %+v, want the plan", got)
	}
}

func TestAPreviewNobodyWaitsForStopsAndTheNextStartsAfresh(t *testing.T) {
	r, asked, release := heldPreview(t)
	key := r.Config().Jobs[0].Key()

	leaving, leave := context.WithCancel(context.Background())
	first := previewIn(r, leaving)
	waitFor(t, "the first preview checks a folder", func() bool { return asked.Load() > 0 })
	leave()
	if got := <-first; !errors.Is(got.err, context.Canceled) {
		t.Fatalf("the preview left ended with %+v, want it cancelled", got)
	}

	// The stopped preview is still stuck at the folder check, and the next
	// one waits for it to wind down rather than taking its cancelled outcome.
	next := previewIn(r, context.Background())
	release()
	if got := <-next; got.err != nil || got.plan == nil || len(got.plan.Actions) != 1 {
		t.Fatalf("the preview after a stopped one ended with %+v, want the plan", got)
	}
	waitFor(t, "no preview is listed", func() bool { return len(r.Previewing()) == 0 })
	if r.previewWaiters(key) != 0 {
		t.Error("a finished preview still has somebody waiting")
	}
}

func TestPreviewingListsHowFarEachPreviewHasRead(t *testing.T) {
	r, asked, release := heldPreview(t)
	key := r.Config().Jobs[0].Key()

	done := previewIn(r, context.Background())
	waitFor(t, "the preview checks a folder", func() bool { return asked.Load() > 0 })
	now, ok := r.Previewing()[key]
	if !ok || now.Job != "x" || now.Stage != "" {
		t.Fatalf("a preview that has not read yet is listed as %+v, %v", now, ok)
	}

	r.publish(Event{Job: "x", JobID: key, Phase: "previewing", Stage: "list", Side: "right", Done: 40, Total: 100, Guess: true})
	if now := r.Previewing()[key]; now.Stage != "list" || now.Side != "right" || now.Done != 40 || now.Total != 100 || !now.Guess {
		t.Errorf("after reading 40 files on the right the preview is listed as %+v", now)
	}
	if w := r.Working(); len(w) != 0 {
		t.Errorf("a preview shows as a run: %+v", w)
	}

	release()
	<-done
	if now := r.Previewing(); len(now) != 0 {
		t.Errorf("a finished preview is still listed: %+v", now)
	}
}

func TestAPreviewsReadingGoesOutAsThePreviewsOwnAndIsNotLogged(t *testing.T) {
	var lines []string
	r := &Runner{cfg: &job.Config{}, log: func(format string, args ...any) { lines = append(lines, format) }}
	events, stop := r.Subscribe()
	defer stop()

	w := &readingFor{runner: r, job: job.Job{Name: "photos"}, preview: true}
	defer w.stop()
	w.report(scan.Reading{Stage: scan.StageList, Side: "left", Done: 3, Listed: true})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 0, Total: 3, Path: "a.jpg"})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 3, Total: 3})

	if len(lines) != 0 {
		t.Errorf("a preview's reading was logged: %q", lines)
	}
	for len(events) > 0 {
		if ev := <-events; ev.Phase != "previewing" {
			t.Errorf("a preview's reading went out as %+v", ev)
		}
	}
}
