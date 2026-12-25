package state

import (
	"context"
	"maps"
	"slices"
	"testing"
	"time"
)

// recordFile puts a row for a file under key, called left and right on the two
// sides.
func recordFile(t *testing.T, db *DB, key, left, right string) {
	t.Helper()
	at := time.Unix(1700000000, 0)
	if err := db.Put(context.Background(), Entry{Path: key, LeftPath: left, RightPath: right, LeftMod: at, RightMod: at, AgreedAt: at}); err != nil {
		t.Fatal(err)
	}
}

func matchCase(t *testing.T, db *DB, fold bool) {
	t.Helper()
	if err := db.MatchCase(context.Background(), fold); err != nil {
		t.Fatal(err)
	}
	if got, err := db.FoldsCase(context.Background()); err != nil || got != fold {
		t.Fatalf("the record says it folds case: %v (%v), want %v", got, err, fold)
	}
}

func keys(t *testing.T, db *DB) []string {
	t.Helper()
	all, err := db.All(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	return slices.Sorted(maps.Keys(all))
}

func TestTheRecordKeepsItsFilesWhenCaseStopsCounting(t *testing.T) {
	ctx := context.Background()
	db := openTemp(t)
	recordFile(t, db, "Urlaub/Foto.jpg", "Urlaub/Foto.jpg", "Urlaub/Foto.jpg")
	recordFile(t, db, "notes.txt", "notes.txt", "notes.txt")
	if err := db.PutDir(ctx, Dir{Path: "Urlaub", LeftPath: "Urlaub", RightPath: "Urlaub", AgreedAt: time.Now()}); err != nil {
		t.Fatal(err)
	}
	if err := db.Keep(ctx, "Urlaub/Foto.jpg", time.Now()); err != nil {
		t.Fatal(err)
	}
	if err := db.SetAside(ctx, "Urlaub/Foto.jpg", "bothChanged"); err != nil {
		t.Fatal(err)
	}

	matchCase(t, db, true)

	if got := keys(t, db); !slices.Equal(got, []string{"notes.txt", "urlaub/foto.jpg"}) {
		t.Errorf("the files are recorded under %v", got)
	}
	e, found, err := db.Get(ctx, "urlaub/foto.jpg")
	if err != nil || !found || e.LeftPath != "Urlaub/Foto.jpg" {
		t.Errorf("the row under the new key is %+v (found %v, %v)", e, found, err)
	}
	dirs, err := db.AllDirs(ctx)
	if err != nil || dirs["urlaub"].LeftPath != "Urlaub" {
		t.Errorf("the folders are %v (%v)", dirs, err)
	}
	kept, err := db.Kept(ctx)
	if err != nil || !kept["urlaub/foto.jpg"] {
		t.Errorf("the kept versions are %v (%v)", kept, err)
	}
	reasons, err := db.AsideReasons(ctx)
	if err != nil || reasons["urlaub/foto.jpg"] != "bothChanged" {
		t.Errorf("the reasons are %v (%v)", reasons, err)
	}
}

func TestRowsThatComeToShareANameAreDropped(t *testing.T) {
	db := openTemp(t)
	recordFile(t, db, "Foto.jpg", "Foto.jpg", "Foto.jpg")
	recordFile(t, db, "foto.jpg", "foto.jpg", "foto.jpg")
	recordFile(t, db, "Other.jpg", "Other.jpg", "Other.jpg")

	matchCase(t, db, true)

	if got := keys(t, db); !slices.Equal(got, []string{"other.jpg"}) {
		t.Errorf("the files are recorded under %v, want only other.jpg", got)
	}
}

func TestTheRecordKeepsItsFilesWhenCaseCountsAgain(t *testing.T) {
	ctx := context.Background()
	db := openTemp(t)
	recordFile(t, db, "foto.jpg", "Foto.jpg", "Foto.jpg")
	if err := db.Keep(ctx, "foto.jpg", time.Now()); err != nil {
		t.Fatal(err)
	}

	matchCase(t, db, true)
	matchCase(t, db, false)

	if got := keys(t, db); !slices.Equal(got, []string{"Foto.jpg"}) {
		t.Errorf("the files are recorded under %v, want Foto.jpg", got)
	}
	if kept, err := db.Kept(ctx); err != nil || !kept["Foto.jpg"] {
		t.Errorf("the kept versions are %v (%v)", kept, err)
	}
}
