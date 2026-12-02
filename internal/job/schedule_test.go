package job

import (
	"testing"
	"time"
)

func TestAnIntervalCountsFromTheEndOfTheLastTurn(t *testing.T) {
	last := time.Date(2026, 12, 2, 8, 39, 0, 0, time.UTC)
	every, err := ScheduleFrom("@every 10h", last)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		name  string
		asked time.Time
		want  time.Time
	}{
		{"right after the run", last.Add(time.Minute), time.Date(2026, 12, 2, 18, 39, 0, 0, time.UTC)},
		{"hours later, when the app is opened again", time.Date(2026, 12, 2, 13, 3, 0, 0, time.UTC), time.Date(2026, 12, 2, 18, 39, 0, 0, time.UTC)},
		{"after a missed turn, in the same rhythm", time.Date(2026, 12, 2, 20, 0, 0, 0, time.UTC), time.Date(2026, 12, 3, 4, 39, 0, 0, time.UTC)},
	} {
		t.Run(c.name, func(t *testing.T) {
			if got := every.Next(c.asked); !got.Equal(c.want) {
				t.Errorf("next %v, want %v", got, c.want)
			}
		})
	}
}

func TestAnIntervalThatNeverRanCountsFromNow(t *testing.T) {
	now := time.Date(2026, 12, 2, 13, 3, 0, 0, time.UTC)
	every, err := ScheduleFrom("@every 10h", time.Time{})
	if err != nil {
		t.Fatal(err)
	}
	if got := every.Next(now); !got.Equal(now.Add(10 * time.Hour)) {
		t.Errorf("next %v, want %v", got, now.Add(10*time.Hour))
	}
}

func TestATimeOfDayDoesNotCareWhenTheJobLastRan(t *testing.T) {
	last := time.Date(2026, 12, 2, 8, 39, 0, 0, time.UTC)
	now := time.Date(2026, 12, 2, 13, 3, 0, 0, time.UTC)
	daily, err := ScheduleFrom("0 3 * * *", last)
	if err != nil {
		t.Fatal(err)
	}
	if got, want := daily.Next(now), time.Date(2026, 12, 3, 3, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("next %v, want %v", got, want)
	}
}
