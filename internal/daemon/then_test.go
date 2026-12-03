package daemon

import (
	"context"
	"os"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/job"
)

func TestARunThatEndsWellStartsTheNextJob(t *testing.T) {
	r := requestRunner(t, job.Job{ID: "ssd", Name: "ssd", Then: "hdd"}, job.Job{ID: "hdd", Name: "hdd"})
	if _, err := r.Run(context.Background(), "ssd"); err != nil {
		t.Fatal(err)
	}
	settled(t, r, "hdd")
	if n := recordedRuns(t, r, "hdd"); n != 1 {
		t.Fatalf("the next job ran %d times, want once", n)
	}
}

func TestAFailedRunStopsTheChain(t *testing.T) {
	r := requestRunner(t, job.Job{ID: "ssd", Name: "ssd", Then: "hdd"}, job.Job{ID: "hdd", Name: "hdd"})
	// A right side that is a file cannot take the copy.
	ssd, _ := r.config().Find("ssd")
	if err := os.RemoveAll(ssd.Right); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(ssd.Right, []byte("in the way"), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := r.Run(context.Background(), "ssd"); err == nil {
		t.Fatal("the first run did not fail")
	}
	settled(t, r, "ssd")
	if n := recordedRuns(t, r, "hdd"); n != 0 {
		t.Fatalf("the next job ran %d times after a failure", n)
	}
}

func TestAPausedNextJobIsNotStarted(t *testing.T) {
	r := requestRunner(t, job.Job{ID: "ssd", Name: "ssd", Then: "hdd"}, job.Job{ID: "hdd", Name: "hdd", Disabled: true})
	if _, err := r.Run(context.Background(), "ssd"); err != nil {
		t.Fatal(err)
	}
	settled(t, r, "ssd")
	if n := recordedRuns(t, r, "hdd"); n != 0 {
		t.Fatalf("a paused job ran %d times", n)
	}
}

func TestANextJobThatIsGoneEndsTheChainQuietly(t *testing.T) {
	r := requestRunner(t, job.Job{ID: "ssd", Name: "ssd", Then: "deleted"})
	rec, err := r.Run(context.Background(), "ssd")
	if err != nil || rec.Failed() {
		t.Fatalf("the run failed over a next job that is gone: %v %q", err, rec.Err)
	}
}
