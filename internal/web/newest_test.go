package web_test

import (
	"strconv"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/history"
	"github.com/junkerderprovinz/arrowloop/internal/web"
)

// fiftyCopies records a run that copied fifty files and returns its id.
func fiftyCopies(t *testing.T, h *harness) int64 {
	t.Helper()
	var entries []history.Entry
	for i := 0; i < 50; i++ {
		entries = append(entries, history.Entry{Kind: "copy", Side: "right", Path: "foto-" + strconv.Itoa(i) + ".jpg"})
	}
	now := time.Now()
	if err := h.history.Record(t.Context(), history.Run{Job: "photos", Started: now, Finished: now}, entries); err != nil {
		t.Fatalf("record: %v", err)
	}
	runs, err := h.history.Recent(t.Context(), "photos", history.ShowAll, 1)
	if err != nil || len(runs) != 1 {
		t.Fatalf("recent: %v, %d runs", err, len(runs))
	}
	return runs[0].ID
}

func TestARunsEntriesKeepToTheLimitThePhoneAsksFor(t *testing.T) {
	h := newHarness(t)
	id := fiftyCopies(t, h)
	srv := newServer(t, &web.Server{History: h.history, Runner: h.runner})

	var got []history.Entry
	getJSON(t, srv, "/api/history/"+itoa(id)+"/entries?limit=10", &got)
	if len(got) != 10 {
		t.Fatalf("asked for 10 entries, got %d", len(got))
	}
	if got[0].Path != "foto-40.jpg" || got[9].Path != "foto-49.jpg" {
		t.Errorf("the page runs from %s to %s, want the newest ten from foto-40.jpg to foto-49.jpg", got[0].Path, got[9].Path)
	}
}

func TestARunsEntriesWithoutALimitAreTheWholeRun(t *testing.T) {
	h := newHarness(t)
	id := fiftyCopies(t, h)
	srv := newServer(t, &web.Server{History: h.history, Runner: h.runner})

	var got []history.Entry
	getJSON(t, srv, "/api/history/"+itoa(id)+"/entries", &got)
	if len(got) != 50 {
		t.Errorf("the whole run came back with %d of its 50 entries", len(got))
	}
}

func TestARunsSummaryCountsEachKind(t *testing.T) {
	h := newHarness(t)
	id := fiftyCopies(t, h)
	srv := newServer(t, &web.Server{History: h.history, Runner: h.runner})

	var got struct {
		Up    int            `json:"up"`
		Kinds map[string]int `json:"kinds"`
	}
	getJSON(t, srv, "/api/history/"+itoa(id)+"/summary", &got)
	if got.Up != 50 || got.Kinds["copy"] != 50 {
		t.Errorf("summary = %+v, want 50 up and 50 copies", got)
	}
}
