package history_test

import (
	"context"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/history"
)

func TestEachJobsFirstRunIsFoundByItsIdOrItsName(t *testing.T) {
	db := openTemp(t)
	ctx := context.Background()
	early := time.Date(2026, 1, 2, 8, 0, 0, 0, time.UTC)
	for _, r := range []history.Run{
		{Job: "Photos", JobID: "photos", Started: early.Add(time.Hour), Finished: early.Add(time.Hour)},
		{Job: "Photos", JobID: "photos", Started: early, Finished: early},
		{Job: "Music", Started: early.Add(2 * time.Hour), Finished: early.Add(2 * time.Hour)},
	} {
		if err := db.Record(ctx, r, nil); err != nil {
			t.Fatal(err)
		}
	}
	first, err := db.FirstRuns(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if !first["photos"].Equal(early) {
		t.Errorf("Photos first ran %v", first["photos"])
	}
	if !first["Music"].Equal(early.Add(2 * time.Hour)) {
		t.Errorf("Music first ran %v", first["Music"])
	}
}
