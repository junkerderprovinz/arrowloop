package daemon_test

import (
	"context"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/daemon"
)

func TestAPreviewTellsHowFarItHasRead(t *testing.T) {
	r, _ := condSandbox(t)
	events, stop := r.Subscribe()
	defer stop()

	if _, err := r.Preview(context.Background(), "x"); err != nil {
		t.Fatalf("preview: %v", err)
	}

	var got []daemon.Event
	for len(events) > 0 {
		got = append(got, <-events)
	}
	if len(got) < 2 || got[0].Phase != "previewing" || got[0].Stage != "" {
		t.Fatalf("the preview did not begin by saying so: %+v", got)
	}
	if last := got[len(got)-1]; last.Phase != "previewed" || last.Job != "x" {
		t.Fatalf("the preview ended with %+v, want it to say it is over", last)
	}
	read := map[string]bool{}
	for _, ev := range got[:len(got)-1] {
		if ev.Phase != "previewing" || ev.Job != "x" {
			t.Errorf("a preview sent %+v, which a screen would take for a run", ev)
		}
		if ev.Stage == "list" {
			read[ev.Side] = true
		}
	}
	if !read["left"] || !read["right"] {
		t.Errorf("the preview told of reading %v, want both sides", read)
	}
	if now := r.Previewing(); len(now) != 0 {
		t.Errorf("a finished preview is still listed: %+v", now)
	}
}
