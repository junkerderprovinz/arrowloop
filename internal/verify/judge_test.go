package verify

import (
	"context"
	"testing"
	"time"

	rclonefs "github.com/rclone/rclone/fs"

	"github.com/junkerderprovinz/arrowloop/internal/plan"
	"github.com/junkerderprovinz/arrowloop/internal/scan"
	"github.com/junkerderprovinz/arrowloop/internal/state"
)

// MEGA gives a file the moment it was uploaded as its time, so a row for a
// pair there holds two different times for the same content.
func TestAPairOnABackendWithoutTimesIsNotReported(t *testing.T) {
	written := time.Date(2026, 11, 19, 1, 4, 0, 0, time.UTC)
	uploaded := time.Date(2026, 11, 20, 14, 27, 0, 0, time.UTC)
	l := &scan.Entry{Path: "backup.json", Size: 4, Mod: written}
	r := &scan.Entry{Path: "backup.json", Size: 4, Mod: uploaded}
	row := state.Entry{Path: "backup.json", LeftSize: 4, LeftMod: written, RightSize: 4, RightMod: uploaded}

	if found, ok := judge(context.Background(), "backup.json", l, r, row, true, false, 2*time.Second, rclonefs.ModTimeNotSupported); ok {
		t.Errorf("a pair that agrees was reported as %q", found.Code)
	}
}

// A run passes over the folders a side keeps from ArrowLoop, so files an older
// run carried out of Android/data stay on the other side and in the record.
func TestTheFoldersARunPassesOverAreLeftOut(t *testing.T) {
	listings := map[plan.Side]*scan.Listing{
		plan.Left: {
			Kept:       []string{"Android/data"},
			Hidden:     []string{"Android/media/com.example.music"},
			Unreadable: []scan.Unreadable{{Path: "Projects"}},
		},
		plan.Right: {Sealed: []string{"Personal Vault"}},
	}
	skip := leftOut(listings, false)
	for _, key := range []string{"Android/data/.nomedia", "Android/data/com.example.maps/tiles.db", "Android/media/com.example.music/song.mp3", "Personal Vault/passport.pdf", "Projects/plan.txt"} {
		if !skip(key) {
			t.Errorf("%s is compared, want it left out", key)
		}
	}
	for _, key := range []string{"Android/obb/main.obb", "Pictures/beach.jpg", "Android/database"} {
		if skip(key) {
			t.Errorf("%s is left out, want it compared", key)
		}
	}
}
