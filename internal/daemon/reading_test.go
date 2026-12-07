package daemon

import (
	"fmt"
	"strings"
	"testing"
	"time"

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
