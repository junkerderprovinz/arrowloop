package main

import (
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/anomaly"
	"github.com/junkerderprovinz/arrowloop/internal/deskset"
)

func TestAFailingJobsNotificationSaysWhy(t *testing.T) {
	words := deskset.DefaultWords()
	words.Failures = map[string]string{"permissionDenied.right": "Access to the right side was denied."}
	f := anomaly.Finding{
		Job: "home", Kind: anomaly.Failing,
		Detail: "the last 3 runs failed: the right side could not be listed: open /backup: permission denied",
	}
	want := `A note about "home": Failing repeatedly` + "\n" + "Access to the right side was denied."
	if got := notice(words, f); got != want {
		t.Errorf("the notification reads %q, want %q", got, want)
	}

	f = anomaly.Finding{Job: "home", Kind: anomaly.Delete, Held: true, Detail: "a run would delete 40 of 50 files"}
	if got := notice(words, f); got != `"home" is held: Mass deletion` {
		t.Errorf("a held job reads %q", got)
	}
}
