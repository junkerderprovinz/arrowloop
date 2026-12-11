package daemon

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/job"
)

func groupRunner(t *testing.T, jobs ...job.Job) *Runner {
	t.Helper()
	r := requestRunner(t, jobs...)
	r.config().Groups = []job.Group{{ID: "backup", Name: "Backup"}}
	return r
}

func TestAGroupRunsItsJobsOneAfterAnother(t *testing.T) {
	r := groupRunner(t,
		job.Job{ID: "ssd", Name: "ssd", Group: "backup"},
		job.Job{ID: "notes", Name: "notes"},
		job.Job{ID: "hdd", Name: "hdd", Group: "backup"})
	if err := r.RunGroup(context.Background(), "backup"); err != nil {
		t.Fatal(err)
	}
	for name, want := range map[string]int{"ssd": 1, "hdd": 1, "notes": 0} {
		if n := recordedRuns(t, r, name); n != want {
			t.Errorf("%s ran %d times, want %d", name, n, want)
		}
	}
}

func TestAFailureStopsTheGroup(t *testing.T) {
	r := groupRunner(t,
		job.Job{ID: "ssd", Name: "ssd", Group: "backup"},
		job.Job{ID: "hdd", Name: "hdd", Group: "backup"})
	ssd, _ := r.config().Find("ssd")
	if err := os.RemoveAll(ssd.Right); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(ssd.Right, []byte("in the way"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := r.RunGroup(context.Background(), "backup"); err == nil {
		t.Fatal("the group ran through a failed job")
	}
	if n := recordedRuns(t, r, "hdd"); n != 0 {
		t.Errorf("hdd ran %d times after ssd failed", n)
	}
}

func TestAGroupPassesOverAPausedJob(t *testing.T) {
	r := groupRunner(t,
		job.Job{ID: "ssd", Name: "ssd", Group: "backup", Disabled: true},
		job.Job{ID: "hdd", Name: "hdd", Group: "backup"})
	if err := r.RunGroup(context.Background(), "backup"); err != nil {
		t.Fatal(err)
	}
	if n := recordedRuns(t, r, "ssd"); n != 0 {
		t.Errorf("the paused job ran %d times", n)
	}
	if n := recordedRuns(t, r, "hdd"); n != 1 {
		t.Errorf("hdd ran %d times, want once", n)
	}
}

// Someone who sees a later job's drive being swapped pauses it while the
// group is still busy with an earlier one.
func TestAGroupPassesOverAJobPausedWhileAnEarlierOneRuns(t *testing.T) {
	r := groupRunner(t,
		job.Job{ID: "ssd", Name: "ssd", Group: "backup"},
		job.Job{ID: "hdd", Name: "hdd", Group: "backup"})
	if err := r.slots.take(context.Background(), func() int { return 1 }); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() { done <- r.RunGroup(context.Background(), "backup") }()
	waitForClaim(t, r, "ssd")

	next := edited(r.config())
	next.Jobs[1].Disabled = true
	r.Reload(next)
	r.slots.give()
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	if n := recordedRuns(t, r, "ssd"); n != 1 {
		t.Errorf("ssd ran %d times, want once", n)
	}
	if n := recordedRuns(t, r, "hdd"); n != 0 {
		t.Errorf("hdd was paused before its turn and still ran %d times", n)
	}
}

func TestAGroupThatIsGoneIsNotRun(t *testing.T) {
	r := groupRunner(t, job.Job{ID: "ssd", Name: "ssd"})
	if err := r.RunGroup(context.Background(), "nowhere"); !errors.Is(err, ErrNoSuchGroup) {
		t.Fatalf("got %v, want ErrNoSuchGroup", err)
	}
}

func TestAGroupRunsAChainedJobOnceAndInItsTurn(t *testing.T) {
	r := groupRunner(t,
		job.Job{ID: "ssd", Name: "ssd", Group: "backup", Then: "hdd"},
		job.Job{ID: "hdd", Name: "hdd", Group: "backup"})
	if err := r.RunGroup(context.Background(), "backup"); err != nil {
		t.Fatal(err)
	}
	if n := recordedRuns(t, r, "hdd"); n != 1 {
		t.Errorf("hdd had run %d times when the group ended, want once", n)
	}
}

func TestAGroupWaitsForAJobItHandsOnToOutsideIt(t *testing.T) {
	r := groupRunner(t,
		job.Job{ID: "ssd", Name: "ssd", Group: "backup", Then: "cloud"},
		job.Job{ID: "cloud", Name: "cloud"})
	if err := r.RunGroup(context.Background(), "backup"); err != nil {
		t.Fatal(err)
	}
	if n := recordedRuns(t, r, "cloud"); n != 1 {
		t.Errorf("cloud had run %d times when the group ended, want once", n)
	}
}

// A job of the group that is running on its own when the group starts is no
// failure: the group waits for that run, runs the job in its turn, and goes on.
func TestAGroupWaitsForAJobThatIsAlreadyRunning(t *testing.T) {
	r := groupRunner(t,
		job.Job{ID: "ssd", Name: "ssd", Group: "backup"},
		job.Job{ID: "hdd", Name: "hdd", Group: "backup"})
	log := &heard{}
	r.log = log.log
	if !r.claim("ssd", func(error) {}) {
		t.Fatal("could not stand in for a scheduled run")
	}
	done := make(chan error, 1)
	go func() { done <- r.RunGroup(context.Background(), "backup") }()
	time.Sleep(200 * time.Millisecond)
	if n := recordedRuns(t, r, "hdd"); n != 0 {
		t.Fatalf("hdd ran %d times while ssd was still going", n)
	}
	r.release("ssd")

	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("the group ended with %v", err)
		}
	case <-time.After(30 * time.Second):
		t.Fatal("the group never went on")
	}
	if log.said("failed") {
		t.Errorf("the log says a job failed: %q", log.lines)
	}
	for _, name := range []string{"ssd", "hdd"} {
		if n := recordedRuns(t, r, name); n != 1 {
			t.Errorf("%s ran %d times, want once", name, n)
		}
	}
}

func TestAGroupSaysWhyAJobOnAMissingDriveDidNotRun(t *testing.T) {
	r := groupRunner(t,
		job.Job{ID: "ssd", Name: "ssd", Group: "backup"},
		job.Job{ID: "hdd", Name: "hdd", Group: "backup"})
	if err := r.RunGroup(context.Background(), "backup"); err != nil {
		t.Fatal(err)
	}
	ssd, _ := r.config().Find("ssd")
	if err := os.Rename(ssd.Right, ssd.Right+"-away"); err != nil {
		t.Fatal(err)
	}
	log := &heard{}
	r.log = log.log
	if err := r.RunGroup(context.Background(), "backup"); !errors.Is(err, ErrVolumeMissing) {
		t.Fatalf("got %v, want ErrVolumeMissing", err)
	}
	if log.said("failed") || !log.said("Backup: stopped, ssd did not run") {
		t.Errorf("the log says %q, want the group stopped because ssd did not run", log.lines)
	}
}

// Starting a group again while it runs would run its jobs twice and, with more
// than one job at a time, side by side, so the second start is turned away.
func TestAGroupStartedAgainWhileItRunsIsTurnedAway(t *testing.T) {
	r := groupRunner(t,
		job.Job{ID: "ssd", Name: "ssd", Group: "backup"},
		job.Job{ID: "hdd", Name: "hdd", Group: "backup"})
	if !r.claim("ssd", func(error) {}) {
		t.Fatal("could not stand in for a scheduled run")
	}
	first := make(chan error, 1)
	go func() { first <- r.RunGroup(context.Background(), "backup") }()
	time.Sleep(200 * time.Millisecond)

	second := make(chan error, 1)
	go func() { second <- r.RunGroup(context.Background(), "backup") }()
	select {
	case err := <-second:
		if !errors.Is(err, ErrGroupRunning) {
			t.Fatalf("the second start ended with %v, want ErrGroupRunning", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("the second start waited for the first")
	}

	r.release("ssd")
	if err := <-first; err != nil {
		t.Fatalf("the group ended with %v", err)
	}
	for _, name := range []string{"ssd", "hdd"} {
		if n := recordedRuns(t, r, name); n != 1 {
			t.Errorf("%s ran %d times, want once", name, n)
		}
	}
	if err := r.RunGroup(context.Background(), "backup"); err != nil {
		t.Fatalf("the group would not start again once it was over: %v", err)
	}
}
