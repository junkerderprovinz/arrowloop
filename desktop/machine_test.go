package main

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/deskset"
)

func TestTheTaskHonoursAFreshUpdateRequestOnce(t *testing.T) {
	now := time.Date(2026, 11, 30, 9, 0, 0, 0, time.UTC)
	cases := []struct {
		name   string
		asked  time.Duration // before now; none when zero
		logged time.Duration // the log's last write before now; no log when zero
		want   bool
	}{
		{name: "no request", want: false},
		{name: "a minute ago", asked: time.Minute, want: true},
		{name: "a minute ago, log older", asked: time.Minute, logged: time.Hour, want: true},
		{name: "answered by a run since", asked: time.Minute, logged: 30 * time.Second, want: false},
		{name: "too old", asked: 11 * time.Minute, want: false},
		{name: "from the future", asked: -2 * time.Minute, want: false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			dir := t.TempDir()
			switchFile, logFile := filepath.Join(dir, "settings.json"), filepath.Join(dir, "update.log")
			if err := os.WriteFile(switchFile, []byte(`{"autoUpdate":false}`), 0o644); err != nil {
				t.Fatal(err)
			}
			if c.asked != 0 {
				s := deskset.Open(filepath.Join(dir, "arrowloop.json"))
				s.KeepAutoUpdateIn(switchFile)
				if err := s.RequestUpdate(now.Add(-c.asked)); err != nil {
					t.Fatal(err)
				}
			}
			if c.logged != 0 {
				if err := os.WriteFile(logFile, []byte("update: no newer release\n"), 0o644); err != nil {
					t.Fatal(err)
				}
				at := now.Add(-c.logged)
				if err := os.Chtimes(logFile, at, at); err != nil {
					t.Fatal(err)
				}
			}
			if got := requested(switchFile, logFile, now); got != c.want {
				t.Errorf("requested = %v, want %v", got, c.want)
			}
		})
	}
}
