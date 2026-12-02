package web

import (
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/job"
)

// A time shown for a job the clock will never start would be a promise nobody
// keeps.
func TestWhenTheClockNextReachesAJob(t *testing.T) {
	// A Monday, so the weekday expression below has a day to land on.
	now := time.Date(2027, 3, 1, 12, 30, 0, 0, time.UTC)

	for _, c := range []struct {
		name     string
		schedule string
		disabled bool
		want     time.Time
		haveTime bool
	}{
		{
			name:     "every four hours, on the hour",
			schedule: "0 0,4,8,12,16,20 * * *",
			want:     time.Date(2027, 3, 1, 16, 0, 0, 0, time.UTC),
			haveTime: true,
		},
		{
			name:     "an interval that never ran counts from now",
			schedule: "@every 15m",
			want:     now.Add(15 * time.Minute),
			haveTime: true,
		},
		{
			name:     "every day at three, so tomorrow",
			schedule: "0 3 * * *",
			want:     time.Date(2027, 3, 2, 3, 0, 0, 0, time.UTC),
			haveTime: true,
		},
		// The clock will not start these.
		{name: "no schedule at all, so it runs when somebody says so", schedule: ""},
		{name: "whitespace is no schedule either", schedule: "   "},
		{name: "switched off, whatever the expression says", schedule: "0 3 * * *", disabled: true},
		{name: "an expression that does not parse", schedule: "jeden dienstag bitte"},
	} {
		t.Run(c.name, func(t *testing.T) {
			got, ok := nextRun(&job.Config{}, job.Job{Schedule: c.schedule, Disabled: c.disabled}, time.Time{}, now)
			if ok != c.haveTime {
				t.Fatalf("have a time = %v, want %v (got %v)", ok, c.haveTime, got)
			}
			if ok && !got.Equal(c.want) {
				t.Errorf("next run %v, want %v", got, c.want)
			}
		})
	}
}

// The schedule behind a watcher is the run that will definitely happen.
func TestAWatchingJobStillHasItsBackstop(t *testing.T) {
	now := time.Date(2027, 3, 1, 12, 30, 0, 0, time.UTC)
	when, ok := nextRun(&job.Config{}, job.Job{Schedule: "@every 1h", Watch: true}, time.Time{}, now)
	if !ok {
		t.Fatal("a watching job with a schedule reported no next run")
	}
	if !when.Equal(now.Add(time.Hour)) {
		t.Errorf("next run %v, want %v", when, now.Add(time.Hour))
	}
}

func TestNoJobHasANextRunWhileAutomaticRunsArePaused(t *testing.T) {
	now := time.Date(2027, 3, 1, 12, 30, 0, 0, time.UTC)
	if when, ok := nextRun(&job.Config{PauseAutomatic: true}, job.Job{Schedule: "0 3 * * *"}, time.Time{}, now); ok {
		t.Errorf("next run %v while automatic runs are paused", when)
	}
}

// Opening the app hours after a run must not push the next one back.
func TestAnIntervalCountsFromTheLastRun(t *testing.T) {
	last := time.Date(2027, 3, 1, 8, 39, 0, 0, time.UTC)
	now := time.Date(2027, 3, 1, 13, 3, 0, 0, time.UTC)
	when, ok := nextRun(&job.Config{}, job.Job{Schedule: "@every 10h"}, last, now)
	if !ok {
		t.Fatal("an interval job reported no next run")
	}
	if want := last.Add(10 * time.Hour); !when.Equal(want) {
		t.Errorf("next run %v, want %v", when, want)
	}
}
