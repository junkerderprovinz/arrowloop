package daemon

import (
	"context"
	"fmt"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/history"
	"github.com/junkerderprovinz/arrowloop/internal/job"
	"github.com/junkerderprovinz/arrowloop/internal/scan"
)

func TestReadingSendsEachNewStageAndThinsOutTheCounts(t *testing.T) {
	r := &Runner{cfg: &job.Config{}}
	events, stop := r.Subscribe()
	defer stop()

	w := &readingFor{runner: r, job: job.Job{Name: "music"}}
	for i := range 1000 {
		w.report(scan.Reading{Stage: scan.StageList, Side: "left", Done: i, Total: 900, Guess: true})
	}
	w.report(scan.Reading{Stage: scan.StageList, Side: "right"})

	var got []Event
	for len(events) > 0 {
		got = append(got, <-events)
	}
	if len(got) != 2 {
		t.Fatalf("sent %d events for two stages reported within a moment, want 2: %+v", len(got), got)
	}
	first := got[0]
	if first.Phase != "progress" || first.Job != "music" || first.Stage != "list" || first.Side != "left" || first.Total != 900 || !first.Guess {
		t.Errorf("first event is %+v, want the left listing of music against a guessed 900", first)
	}
	if got[1].Side != "right" {
		t.Errorf("second event is %+v, want the right listing", got[1])
	}
}

func TestComparingIsLoggedFromStartToEnd(t *testing.T) {
	var lines []string
	r := &Runner{cfg: &job.Config{}, log: func(format string, args ...any) { lines = append(lines, fmt.Sprintf(format, args...)) }}
	w := &readingFor{runner: r, job: job.Job{Name: "photos"}}
	defer w.stop()

	w.report(scan.Reading{Stage: scan.StageCompare, Done: 0, Total: 3, Path: "a.jpg"})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 1, Total: 3, Path: "b.mp4"})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 1, Total: 3, Path: "b.mp4", Summing: true})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 1, Total: 3, Path: "b.mp4", Summing: true})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 2, Total: 3, Path: "c.mp4", Summing: true})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 3, Total: 3})

	if len(lines) != 3 {
		t.Fatalf("logged %q, want the start, the first checksum and the end", lines)
	}
	for i, want := range []string{"photos: comparing 3 files", "photos: reading b.mp4 to its end", "photos: compared 3 files in "} {
		if !strings.HasPrefix(lines[i], want) {
			t.Errorf("line %d is %q, want it to start with %q", i, lines[i], want)
		}
	}
	if !strings.HasSuffix(lines[2], ", 3 checksums read") {
		t.Errorf("the last line is %q, want it to count the three checksums", lines[2])
	}
}

func TestTheLastReadingHeldBackIsSentOnceItsTurnComes(t *testing.T) {
	r := &Runner{cfg: &job.Config{}, log: func(string, ...any) {}}
	events, stop := r.Subscribe()
	defer stop()
	w := &readingFor{runner: r, job: job.Job{Name: "photos"}}
	defer w.stop()

	w.report(scan.Reading{Stage: scan.StageCompare, Done: 0, Total: 3, Path: "a.jpg"})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 1, Total: 3, Path: "film.mp4", Summing: true})
	<-events

	select {
	case ev := <-events:
		if ev.Path != "film.mp4" || ev.Done != 1 {
			t.Errorf("sent %+v, want the comparison on film.mp4", ev)
		}
	case <-time.After(10 * readingEvery):
		t.Error("the reading on film.mp4 was never sent, so the bar stays on the file before it")
	}
}

func TestAStoppedWatchSendsNothingItHeldBack(t *testing.T) {
	r := &Runner{cfg: &job.Config{}, log: func(string, ...any) {}}
	events, stop := r.Subscribe()
	defer stop()
	w := &readingFor{runner: r, job: job.Job{Name: "photos"}}

	w.report(scan.Reading{Stage: scan.StageList, Side: "left", Done: 1})
	w.report(scan.Reading{Stage: scan.StageList, Side: "left", Done: 2})
	<-events
	w.stop()

	select {
	case ev := <-events:
		t.Errorf("sent %+v after the run had ended", ev)
	case <-time.After(3 * readingEvery):
	}
}

// runLog follows a run in a fresh history and returns the watch on its
// reading stages, and a way to read the lines the run has written so far.
func runLog(t *testing.T) (*readingFor, func() []history.Entry) {
	t.Helper()
	hist, err := history.Open(context.Background(), filepath.Join(t.TempDir(), "history.db"))
	if err != nil {
		t.Fatalf("open history: %v", err)
	}
	t.Cleanup(func() { hist.Close() })
	live := hist.Begin(history.Run{Job: "photos", Started: time.Now()})
	r := &Runner{cfg: &job.Config{}, log: func(string, ...any) {}}
	w := &readingFor{runner: r, job: job.Job{Name: "photos"}, live: live}
	t.Cleanup(w.stop)
	return w, func() []history.Entry {
		runs, err := hist.Following(context.Background(), "", history.ShowAll, time.Time{}, time.Time{}, 1)
		if err != nil || len(runs) != 1 {
			t.Fatalf("the run is not going: %v", err)
		}
		lines, err := hist.Entries(context.Background(), runs[0].ID)
		if err != nil {
			t.Fatalf("entries: %v", err)
		}
		return lines
	}
}

func TestTheRunLogSaysHowManyFilesEachSideHeld(t *testing.T) {
	w, lines := runLog(t)

	w.report(scan.Reading{Stage: scan.StageList, Side: "left", Total: 900, Guess: true})
	for i := range 1000 {
		w.report(scan.Reading{Stage: scan.StageList, Side: "left", Done: i, Total: 900, Guess: true})
	}
	w.report(scan.Reading{Stage: scan.StageList, Side: "left", Done: 1000, Total: 900, Guess: true, Listed: true})
	w.report(scan.Reading{Stage: scan.StageList, Side: "right", Total: 1000, Guess: true})
	w.report(scan.Reading{Stage: scan.StageList, Side: "right", Done: 998, Total: 1000, Guess: true, Listed: true})

	got := lines()
	if len(got) != 2 {
		t.Fatalf("the run log holds %+v, want one line for each side", got)
	}
	for i, side := range []string{"left", "right"} {
		e := got[i]
		if e.Kind != history.ListKind || e.Side != side || e.Code != "listed" || e.Vars["seconds"] == "" {
			t.Errorf("line %d is %+v, want how long the %s side took to list", i, e, side)
		}
	}
	if got[0].Vars["files"] != "1000" || got[1].Vars["files"] != "998" {
		t.Errorf("the lines count %q and %q files, want 1000 and 998", got[0].Vars["files"], got[1].Vars["files"])
	}
}

func TestTheRunLogNamesEachFileReadForAChecksum(t *testing.T) {
	w, lines := runLog(t)

	w.report(scan.Reading{Stage: scan.StageCompare, Done: 0, Total: 3, Path: "a.jpg"})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 1, Total: 3, Path: "b.mp4"})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 1, Total: 3, Path: "b.mp4", Summing: true})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 1, Total: 3, Path: "b.mp4", Summing: true})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 2, Total: 3, Path: "c.mp4"})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 2, Total: 3, Path: "c.mp4", Summing: true})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 3, Total: 3})

	got := lines()
	want := []struct{ code, path string }{{"comparing", ""}, {"checksumRead", "b.mp4"}, {"checksumRead", "c.mp4"}, {"compared", ""}}
	if len(got) != len(want) {
		t.Fatalf("the run log holds %+v, want the start, the two files read and the end", got)
	}
	for i, line := range want {
		if got[i].Kind != history.CompareKind || got[i].Code != line.code || got[i].Path != line.path {
			t.Errorf("line %d is %+v, want %s %s", i, got[i], line.code, line.path)
		}
	}
	if got[0].Vars["files"] != "3" {
		t.Errorf("the comparison starts on %q files, want 3", got[0].Vars["files"])
	}
	if got[1].Vars["seconds"] == "" || got[3].Vars["seconds"] == "" {
		t.Errorf("a checksum or the comparison has no length: %+v", got)
	}
	if got[3].Vars["checksums"] != "2" {
		t.Errorf("the comparison ends with %q files read for a checksum, want 2", got[3].Vars["checksums"])
	}
}

func TestAChecksumTheRunStoppedInIsNotLogged(t *testing.T) {
	w, lines := runLog(t)

	w.report(scan.Reading{Stage: scan.StageCompare, Done: 0, Total: 1, Path: "film.mp4"})
	w.report(scan.Reading{Stage: scan.StageCompare, Done: 0, Total: 1, Path: "film.mp4", Summing: true})
	w.stop()

	if got := lines(); len(got) != 1 || got[0].Code != "comparing" {
		t.Errorf("the run log holds %+v, want only the start of the comparison", got)
	}
}
