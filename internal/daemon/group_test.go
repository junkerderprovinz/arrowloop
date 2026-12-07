package daemon

import (
	"context"
	"errors"
	"os"
	"testing"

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
