package main

import (
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/daemon"
	"github.com/junkerderprovinz/arrowloop/internal/history"
)

// A run stopped while it waited for its turn did nothing, so the tray keeps
// showing how the last real run ended.
func TestARunThatNeverHadItsTurnLeavesTheTrayAlone(t *testing.T) {
	l := newTrayLive(nil)
	l.follow(daemon.Event{Job: "photos", Phase: "started"})
	l.follow(daemon.Event{Job: "photos", Phase: "finished", Run: &history.Run{Err: "disk full"}, Error: "disk full"})
	l.follow(daemon.Event{Job: "music", Phase: "finished"})
	if l.state != TrayFailed || l.last.job != "photos" {
		t.Errorf("the tray shows %v for %q, want the failure of photos", l.state, l.last.job)
	}
}

// The stream drops events for a subscriber that falls behind, so a short run
// may reach the tray as its end alone, and it still counts.
func TestARunSeenOnlyByItsEndStillCounts(t *testing.T) {
	l := newTrayLive(nil)
	l.follow(daemon.Event{Job: "photos", Phase: "started"})
	l.follow(daemon.Event{Job: "photos", Phase: "finished", Run: &history.Run{Err: "disk full"}, Error: "disk full"})
	l.follow(daemon.Event{Job: "photos", Phase: "finished", Run: &history.Run{}})
	if l.state != TraySettled {
		t.Errorf("the tray shows %v after photos ran well, want settled", l.state)
	}
}
