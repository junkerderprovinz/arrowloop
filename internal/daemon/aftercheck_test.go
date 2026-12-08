package daemon_test

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/daemon"
	"github.com/junkerderprovinz/arrowloop/internal/engine"
	"github.com/junkerderprovinz/arrowloop/internal/history"
	"github.com/junkerderprovinz/arrowloop/internal/jobid"
)

func checkLines(t *testing.T, checked bool) []history.Entry {
	t.Helper()
	cfg, hist, left, _ := fixture(t, func(dir, left, right string) string {
		return fmt.Sprintf(`{"jobs":[{"name":"photos","left":"%s","right":"%s","state":"%s","quietPeriod":"0s","checkAfterRun":%t}]}`,
			jsonPath(left), jsonPath(right), jsonPath(filepath.Join(dir, "photos.db")), checked)
	})
	if err := os.WriteFile(filepath.Join(left, "a.txt"), []byte("hello"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	if _, err := daemon.New(cfg, hist, nil).Run(context.Background(), "photos"); err != nil {
		t.Fatalf("run: %v", err)
	}
	runs, err := hist.Recent(context.Background(), jobid.Legacy("photos"), history.ShowAll, 1)
	if err != nil || len(runs) != 1 {
		t.Fatalf("history: %v, %+v", err, runs)
	}
	entries, err := hist.Entries(context.Background(), runs[0].ID)
	if err != nil {
		t.Fatalf("entries: %v", err)
	}
	var lines []history.Entry
	for _, e := range entries {
		if e.Kind == engine.KindCheck {
			lines = append(lines, e)
		}
	}
	return lines
}

func TestAJobThatChecksAfterARunSaysSoInTheRunsLog(t *testing.T) {
	lines := checkLines(t, true)
	if len(lines) != 1 || lines[0].Code != "afterCheckSame" {
		t.Fatalf("the run's log holds %+v, want one line saying the sides match", lines)
	}
}

func TestAJobThatDoesNotCheckWritesNoLineAboutIt(t *testing.T) {
	if lines := checkLines(t, false); len(lines) != 0 {
		t.Fatalf("the run's log holds %+v without the switch", lines)
	}
}

// The file log leaves out the line about the check, which names no file.
func TestTheFileLogKnowsTheKindOfACheckLine(t *testing.T) {
	if engine.KindCheck != history.CheckKind {
		t.Errorf("the engine writes %q and the file log leaves out %q", engine.KindCheck, history.CheckKind)
	}
}
