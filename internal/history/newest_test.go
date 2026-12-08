package history_test

import (
	"context"
	"reflect"
	"strconv"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/history"
)

// bigRun is a run that connects, copies fifty files and checks afterwards.
func bigRun() []history.Entry {
	entries := []history.Entry{{Kind: history.ConnectionKind, Side: "right", Note: "connected"}}
	for i := 0; i < 50; i++ {
		entries = append(entries, history.Entry{Kind: "copy", Side: "right", Path: "foto-" + strconv.Itoa(i) + ".jpg"})
	}
	return append(entries, history.Entry{Kind: history.CheckKind, Note: "both sides agree"})
}

func paths(entries []history.Entry) []string {
	out := make([]string, len(entries))
	for i, e := range entries {
		out[i] = e.Kind + ":" + e.Path
	}
	return out
}

// The newest files and every line about the run, in the order the run wrote them.
func wantNewestTen() []string {
	want := []string{history.ConnectionKind + ":"}
	for i := 40; i < 50; i++ {
		want = append(want, "copy:foto-"+strconv.Itoa(i)+".jpg")
	}
	return append(want, history.CheckKind+":")
}

func TestAStoredRunHandsBackItsNewestLinesAndEveryLineAboutTheRun(t *testing.T) {
	db := openTemp(t)
	ctx := context.Background()
	now := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)
	if err := db.Record(ctx, history.Run{Job: "Fotos", Started: now, Finished: now}, bigRun()); err != nil {
		t.Fatalf("record: %v", err)
	}
	runs, err := db.Recent(ctx, "", history.ShowAll, 1)
	if err != nil || len(runs) != 1 {
		t.Fatalf("recent: %v, %d runs", err, len(runs))
	}

	got, err := db.Newest(ctx, runs[0].ID, 10)
	if err != nil {
		t.Fatalf("newest: %v", err)
	}
	if !reflect.DeepEqual(paths(got), wantNewestTen()) {
		t.Errorf("newest ten read\n%v\nwant\n%v", paths(got), wantNewestTen())
	}
}

func TestARunStillGoingHandsBackItsNewestLinesAndEveryLineAboutTheRun(t *testing.T) {
	db := openTemp(t)
	live := db.Begin(history.Run{Job: "Fotos", Started: time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)})
	for _, e := range bigRun() {
		live.Add(e)
	}

	got, err := db.Newest(context.Background(), -1, 10)
	if err != nil {
		t.Fatalf("newest: %v", err)
	}
	if !reflect.DeepEqual(paths(got), wantNewestTen()) {
		t.Errorf("newest ten read\n%v\nwant\n%v", paths(got), wantNewestTen())
	}
}

func TestAskingForMoreLinesThanARunHasHandsBackAllOfThem(t *testing.T) {
	db := openTemp(t)
	ctx := context.Background()
	now := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)
	if err := db.Record(ctx, history.Run{Job: "Fotos", Started: now, Finished: now}, bigRun()); err != nil {
		t.Fatalf("record: %v", err)
	}
	runs, _ := db.Recent(ctx, "", history.ShowAll, 1)

	got, err := db.Newest(ctx, runs[0].ID, 500)
	if err != nil {
		t.Fatalf("newest: %v", err)
	}
	if !reflect.DeepEqual(paths(got), paths(bigRun())) {
		t.Errorf("newest of a small run read %v, want the whole run", paths(got))
	}
}

func TestTheSummaryCountsEveryKindOfAStoredRun(t *testing.T) {
	db := openTemp(t)
	ctx := context.Background()
	now := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)
	entries := append(bigRun(),
		history.Entry{Kind: "trash", Side: "left", Path: "weg.jpg", Note: "bin"},
		// Left by an older build for a file both sides had, and read by nobody.
		history.Entry{Kind: "record", Path: "schon-da.jpg"},
	)
	if err := db.Record(ctx, history.Run{Job: "Fotos", Started: now, Finished: now}, entries); err != nil {
		t.Fatalf("record: %v", err)
	}
	runs, _ := db.Recent(ctx, "", history.ShowAll, 1)

	got, err := db.Summarise(ctx, runs[0].ID)
	if err != nil {
		t.Fatalf("summarise: %v", err)
	}
	want := map[string]int{history.ConnectionKind: 1, "copy": 50, history.CheckKind: 1, "trash": 1}
	if !reflect.DeepEqual(got.Kinds, want) {
		t.Errorf("kinds = %v, want %v", got.Kinds, want)
	}
}

func TestTheSummaryOfARunStillGoingCountsWhatItHasDoneSoFar(t *testing.T) {
	db := openTemp(t)
	live := db.Begin(history.Run{Job: "Fotos", Started: time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)})
	for _, e := range bigRun() {
		live.Add(e)
	}
	live.Add(history.Entry{Kind: "copy", Side: "left", Path: "runter.jpg"})
	live.Add(history.Entry{Kind: "trash", Side: "right", Path: "weg.jpg", Note: "bin"})

	got, err := db.Summarise(context.Background(), -1)
	if err != nil {
		t.Fatalf("summarise: %v", err)
	}
	want := history.Tally{
		Up: 50, Down: 1, Trashed: 1, TrashedRight: 1,
		Kinds: map[string]int{history.ConnectionKind: 1, "copy": 51, history.CheckKind: 1, "trash": 1},
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("summary = %+v, want %+v", got, want)
	}
}
