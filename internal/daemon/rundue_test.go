package daemon_test

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/daemon"
	"github.com/junkerderprovinz/arrowloop/internal/job"
	"github.com/junkerderprovinz/arrowloop/internal/joblock"
)

func TestAWakeUpNamesWhatEachDueJobCameTo(t *testing.T) {
	cfg, hist, _, _ := fixture(t, func(dir, left, right string) string {
		return fmt.Sprintf(`{"jobs":[
			{"name":"photos","left":"%s","right":"%s","state":"%s","schedule":"0 3 * * *","quietPeriod":"0s"},
			{"name":"held","left":"%s","right":"%s","state":"%s","schedule":"0 3 * * *","quietPeriod":"0s"},
			{"name":"by hand","left":"%s","right":"%s","state":"%s","quietPeriod":"0s"}]}`,
			jsonPath(left), jsonPath(right), jsonPath(filepath.Join(dir, "photos.db")),
			jsonPath(left), jsonPath(right), jsonPath(filepath.Join(dir, "held.db")),
			jsonPath(left), jsonPath(right), jsonPath(filepath.Join(dir, "hand.db")))
	})
	j, _ := cfg.Find("held")
	release, _, err := joblock.Take(filepath.Dir(j.State), j.Key())
	if err != nil {
		t.Fatal(err)
	}
	defer release()

	due := daemon.New(cfg, hist, nil).RunDue(context.Background())

	came := map[string]daemon.Outcome{}
	for _, o := range due.Jobs {
		came[o.Job] = o
	}
	if len(due.Jobs) != 2 || len(came) != 2 {
		t.Fatalf("got %+v, want the two scheduled jobs once each", due.Jobs)
	}
	if got := came["photos"]; got.Err != nil || got.Run.Started.IsZero() {
		t.Errorf("photos came to %+v, want a recorded run", got)
	}
	if got := came["held"]; !errors.Is(got.Err, daemon.ErrRunningElsewhere) {
		t.Errorf("held came to %+v, want ErrRunningElsewhere", got)
	}
	if due.Held != 1 || due.Failed != 0 {
		t.Errorf("held %d, failed %d, want 1 and 0", due.Held, due.Failed)
	}
}

// failingDue is a wake-up's runner with one due job whose run fails, and a
// condition that lets the run start and then answers with after.
func failingDue(t *testing.T, after error) *daemon.Runner {
	t.Helper()
	cfg, hist, _, right := fixture(t, func(dir, left, right string) string {
		return fmt.Sprintf(`{"jobs":[{"name":"photos","left":"%s","right":"%s","state":"%s","schedule":"0 3 * * *","quietPeriod":"0s"}]}`,
			jsonPath(left), jsonPath(right), jsonPath(filepath.Join(dir, "photos.db")))
	})
	// A file where the folder should be fails the run.
	if err := os.Remove(right); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(right, []byte("in the way"), 0o644); err != nil {
		t.Fatal(err)
	}
	r := daemon.New(cfg, hist, nil)
	asked := 0
	r.SetCondition(func(context.Context, job.Job) error {
		asked++
		if asked == 1 {
			return nil
		}
		return after
	})
	return r
}

// A phone switched to flight mode while a job ran has nothing to tell anyone
// in the morning; the job is still owed and runs once the network is back.
func TestARunThatLostTheNetworkIsNoFailureOfTheWakeUp(t *testing.T) {
	due := failingDue(t, fmt.Errorf("%w", job.ErrNoNetwork)).RunDue(context.Background())

	if due.Failed != 0 || due.Held != 1 || due.Reason != "" {
		t.Errorf("held %d, failed %d, reason %q, want the run counted as held", due.Held, due.Failed, due.Reason)
	}
}

func TestARunThatFailedWithTheNetworkThereIsAFailure(t *testing.T) {
	for name, after := range map[string]error{
		"the network is there":    nil,
		"another condition holds": errors.New("this phone is not charging"),
	} {
		t.Run(name, func(t *testing.T) {
			due := failingDue(t, after).RunDue(context.Background())
			if due.Failed != 1 || due.Reason == "" {
				t.Errorf("failed %d, reason %q, want the failure told", due.Failed, due.Reason)
			}
		})
	}
}

func TestAWakeUpRunsTheChainBeforeThePhoneSleeps(t *testing.T) {
	cfg, hist, _, _ := fixture(t, func(dir, left, right string) string {
		return fmt.Sprintf(`{"jobs":[
			{"name":"ssd","left":"%s","right":"%s","state":"%s","schedule":"0 3 * * *","quietPeriod":"0s","then":"cloud"},
			{"name":"cloud","left":"%s","right":"%s","state":"%s","quietPeriod":"0s"}]}`,
			jsonPath(left), jsonPath(right), jsonPath(filepath.Join(dir, "ssd.db")),
			jsonPath(right), jsonPath(left), jsonPath(filepath.Join(dir, "cloud.db")))
	})

	due := daemon.New(cfg, hist, nil).RunDue(context.Background())

	var ran []string
	for _, o := range due.Jobs {
		ran = append(ran, o.Job)
	}
	if len(ran) != 2 || ran[0] != "ssd" || ran[1] != "cloud" {
		t.Fatalf("the wake-up ran %v, want ssd and then cloud", ran)
	}
	if due.Ran != 2 {
		t.Errorf("the wake-up counted %d runs, want 2", due.Ran)
	}
}

// A phone runs no watcher while the app is closed, so Android's word that its
// media changed has to run the watching jobs whatever their schedule says.
func TestAChangeRunsTheWatchingJobsBeforeTheirTurn(t *testing.T) {
	cfg, hist, left, right := fixture(t, func(dir, left, right string) string {
		return fmt.Sprintf(`{"jobs":[
			{"name":"camera","left":"%s","right":"%s","state":"%s","direction":"leftToRight","schedule":"0 * * * *","watch":true,"quietPeriod":"0s"},
			{"name":"nightly","left":"%s","right":"%s","state":"%s","direction":"leftToRight","schedule":"0 3 * * *","quietPeriod":"0s"}]}`,
			jsonPath(left), jsonPath(right), jsonPath(filepath.Join(dir, "camera.db")),
			jsonPath(left), jsonPath(right), jsonPath(filepath.Join(dir, "nightly.db")))
	})
	r := daemon.New(cfg, hist, nil)
	r.RunDue(context.Background())
	if err := os.WriteFile(filepath.Join(left, "IMG_2.jpg"), []byte("new photo"), 0o644); err != nil {
		t.Fatal(err)
	}

	if due := r.RunDue(context.Background()); due.Ran != 0 {
		t.Fatalf("a wake-up by the clock ran %+v, want nothing before the next turn", due.Jobs)
	}
	due := r.RunChanged(context.Background())

	if len(due.Jobs) != 1 || due.Jobs[0].Job != "camera" || due.Jobs[0].Err != nil {
		t.Fatalf("a change ran %+v, want camera alone", due.Jobs)
	}
	if _, err := os.Stat(filepath.Join(right, "IMG_2.jpg")); err != nil {
		t.Errorf("the new photo did not arrive: %v", err)
	}
}
