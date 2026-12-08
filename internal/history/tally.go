package history

import (
	"context"
	"fmt"
)

// Tally is what one run did, split by the side each file landed on. The run
// record carries no direction, so this counts the entries, and it counts them
// where they are kept because a screen may read only the newest of them.
type Tally struct {
	// Up is files that landed on the right, Down files that landed on the
	// left. The right side is the cloud in nearly every job.
	Up   int `json:"up"`
	Down int `json:"down"`
	// Trashed is files that went to a bin, Conflicts the ones kept twice.
	Trashed   int `json:"trashed"`
	Conflicts int `json:"conflicts"`
	// TrashedLeft and TrashedRight split Trashed by the side the files were
	// removed from, so a two-way job says which end lost them.
	TrashedLeft  int `json:"trashedLeft"`
	TrashedRight int `json:"trashedRight"`
	// Kinds is how many lines of each kind the run wrote, which a screen
	// showing only the newest of them heads each kind with.
	Kinds map[string]int `json:"kinds"`
}

// Summarise counts one run's entries by what happened and where it landed.
// Only copies count towards up and down: a move also writes a line for the
// source going away, and counting it would make a one-way move look two-way.
// A negative id is a run still going, counted from memory.
func (d *DB) Summarise(ctx context.Context, run int64) (Tally, error) {
	out := Tally{Kinds: map[string]int{}}
	if run < 0 {
		for _, e := range d.liveLines(run) {
			out.add(e.Kind, e.Side, 1)
		}
		return out, nil
	}
	rows, err := d.sql.QueryContext(ctx,
		`SELECT kind, side, COUNT(*) FROM entries WHERE run = ? GROUP BY kind, side`, run)
	if err != nil {
		return Tally{}, fmt.Errorf("summarise run %d: %w", run, err)
	}
	defer rows.Close()

	for rows.Next() {
		var kind, side string
		var n int
		if err := rows.Scan(&kind, &side, &n); err != nil {
			return Tally{}, fmt.Errorf("scan summary: %w", err)
		}
		out.add(kind, side, n)
	}
	return out, rows.Err()
}

func (t *Tally) add(kind, side string, n int) {
	// Entries leaves these out too: an older build wrote one for every file
	// both sides already had.
	if kind != "record" {
		t.Kinds[kind] += n
	}
	switch kind {
	case "copy":
		if side == "right" {
			t.Up += n
		} else {
			t.Down += n
		}
	case "trash":
		t.Trashed += n
		// The side is where the file was. A line with no side counts in
		// the total and in neither half.
		if side == "right" {
			t.TrashedRight += n
		} else if side == "left" {
			t.TrashedLeft += n
		}
	case "conflict":
		t.Conflicts += n
	}
}
