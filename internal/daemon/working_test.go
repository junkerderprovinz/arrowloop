package daemon

import (
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/job"
	"github.com/junkerderprovinz/arrowloop/internal/scan"
)

func TestWorkingFollowsARunFromStartToFinish(t *testing.T) {
	r := &Runner{cfg: &job.Config{}}
	before := time.Now()
	r.publish(Event{Job: "Fotos", Phase: "started"})

	w := r.Working()
	if len(w) != 1 || w[0].Job != "Fotos" || w[0].Started.Before(before) || w[0].Total != 0 {
		t.Fatalf("a run that only started shows as %+v", w)
	}

	r.publish(Event{Job: "Fotos", Phase: "progress", Stage: "list", Done: 900, Total: 1000})
	if w := r.Working(); w[0].Total != 0 {
		t.Errorf("reading the sides counted as work done: %+v", w[0])
	}
	r.publish(Event{Job: "Fotos", Phase: "progress", Done: 3, Total: 12})
	if w := r.Working(); w[0].Done != 3 || w[0].Total != 12 {
		t.Errorf("after three of twelve steps the run shows %+v", w[0])
	}

	r.publish(Event{Job: "Fotos", Phase: "finished"})
	if w := r.Working(); len(w) != 0 {
		t.Errorf("a finished run is still working: %+v", w)
	}
}

func TestWorkingListsRunsOldestFirst(t *testing.T) {
	r := &Runner{cfg: &job.Config{}}
	r.publish(Event{Job: "b", Phase: "started"})
	time.Sleep(time.Millisecond)
	r.publish(Event{Job: "a", Phase: "started"})
	if w := r.Working(); len(w) != 2 || w[0].Job != "b" || w[1].Job != "a" {
		t.Fatalf("the runs come as %+v", w)
	}
}

func TestWorkingKeepsHowFarTheReadingHasGotAndTheSpeed(t *testing.T) {
	r := &Runner{cfg: &job.Config{}}
	r.publish(Event{Job: "Fotos", Phase: "started"})

	r.publish(Event{Job: "Fotos", Phase: "progress", Stage: "list", Side: "right", Done: 900, Total: 1000, Guess: true, Path: "a.jpg"})
	want := scan.Reading{Stage: scan.StageList, Side: "right", Done: 900, Total: 1000, Guess: true}
	if got := r.Working()[0].Reading; got != want {
		t.Errorf("while the right side is read the run shows %+v, want %+v", got, want)
	}

	r.publish(Event{Job: "Fotos", Phase: "progress", Done: 3, Total: 12})
	if got := r.Working()[0].Reading; got != (scan.Reading{}) {
		t.Errorf("once the plan exists the run still shows the reading %+v", got)
	}

	r.publish(Event{Job: "Fotos", Phase: "moving", Speed: 2048})
	if got := r.Working()[0].Speed; got != 2048 {
		t.Errorf("moving 2048 bytes a second the run shows %d", got)
	}
	r.publish(Event{Job: "Fotos", Phase: "moving"})
	if got := r.Working()[0].Speed; got != 0 {
		t.Errorf("with nothing moving the run shows a speed of %d", got)
	}
}
