package web_test

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestThePreviewShowsWhichVersionANewerWinsJobKeeps(t *testing.T) {
	h := engineFor(t, `{"jobs":[{"name":"docs","left":"%[1]s/left","right":"%[1]s/right","state":"%[1]s/docs.db","quietPeriod":"0s","newerWins":true}]}`)
	write(t, h.left, "report.docx", "first")
	if _, err := h.runner.Run(context.Background(), "docs"); err != nil {
		t.Fatalf("first run: %v", err)
	}
	now := time.Now()
	for _, side := range []struct {
		dir, content string
		mod          time.Time
	}{
		{h.left, "edited on the left", now.Add(-time.Hour)},
		{h.right, "edited on the right", now},
	} {
		write(t, side.dir, "report.docx", side.content)
		if err := os.Chtimes(filepath.Join(side.dir, "report.docx"), side.mod, side.mod); err != nil {
			t.Fatalf("chtimes: %v", err)
		}
	}

	var view struct {
		Actions []struct{ Path, Kind, Resolve string }
	}
	h.get(t, "/api/jobs/docs/plan", &view)
	if len(view.Actions) != 1 || view.Actions[0].Kind != "conflict" || view.Actions[0].Resolve != "right" {
		t.Fatalf("the conflict the newer right side wins shows as %+v", view.Actions)
	}
}
