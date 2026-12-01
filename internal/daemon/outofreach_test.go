package daemon

import (
	"context"
	"fmt"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/rclone/rclone/fs/config/obscure"

	"github.com/junkerderprovinz/arrowloop/internal/anomaly"
	"github.com/junkerderprovinz/arrowloop/internal/history"
	"github.com/junkerderprovinz/arrowloop/internal/job"
)

// dueTo is a phone's runner with one nightly job from a local folder to
// remote, on a network that lets every run start.
func dueTo(t *testing.T, remote string) *Runner {
	t.Helper()
	dir := t.TempDir()
	hist, err := history.Open(context.Background(), filepath.Join(dir, "history.db"))
	if err != nil {
		t.Fatalf("history: %v", err)
	}
	t.Cleanup(func() { hist.Close() })
	cfg := &job.Config{
		Jobs: []job.Job{{
			Name: "photos", Left: t.TempDir(), Right: remote,
			State: filepath.Join(dir, "photos.db"), Schedule: "0 3 * * *", QuietPeriod: "0s",
		}},
		ParallelJobs: 1,
	}
	r := New(cfg, hist, t.Logf)
	r.SetCondition(func(context.Context, job.Job) error { return nil })
	return r
}

// homeNAS is a server under a name only the router at home answers. No
// resolver answers this one, which Go words the same on every system, unlike a
// refused connection.
func homeNAS() string {
	return fmt.Sprintf(":sftp,host=nas.invalid,user=someone,pass=%s:", obscure.MustObscure("secret"))
}

// A phone away from home reaches the internet but not the NAS at home. The job
// is still owed, and nobody has anything to fix.
func TestAServerOutOfReachIsNoFailureOfTheWakeUp(t *testing.T) {
	due := dueTo(t, homeNAS()).RunDue(context.Background())

	if len(due.Jobs) != 1 || due.Jobs[0].Err == nil {
		t.Fatalf("wake-up %+v, want the one job tried and not reaching its server", due)
	}
	if due.Failed != 0 || due.Held != 1 || due.Reason != "" {
		t.Errorf("held %d, failed %d, reason %q, want the run counted as held", due.Held, due.Failed, due.Reason)
	}
}

// A server that stays out of reach is still noticed: its runs fail in the
// history, and a few in a row give the job the note the app shows.
func TestAServerThatStaysOutOfReachGetsTheNoteAboutAJobThatKeepsFailing(t *testing.T) {
	r := dueTo(t, homeNAS())
	r.config().Retry.Wait = "1ns"
	for range job.DefaultFailingAfter {
		if due := r.RunDue(context.Background()); due.Held != 1 {
			t.Fatalf("wake-up %+v, want the run counted as held", due)
		}
	}

	open, _ := r.Findings(context.Background())
	if !slices.ContainsFunc(open, func(f anomaly.Finding) bool { return f.Kind == anomaly.Failing }) {
		t.Errorf("open findings %+v, want the note about a job that keeps failing", open)
	}
}

func TestAServerThatRefusesTheSignInFailsTheWakeUp(t *testing.T) {
	host := &slowHost{root: t.TempDir(), perSecond: 1 << 20}
	remote := strings.Replace(host.start(t), "user=tester", "user=stranger", 1)
	due := dueTo(t, remote).RunDue(context.Background())

	if due.Failed != 1 || due.Reason == "" {
		t.Errorf("held %d, failed %d, reason %q, want the failure told", due.Held, due.Failed, due.Reason)
	}
}
