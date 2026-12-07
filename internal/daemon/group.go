package daemon

import (
	"context"
	"errors"
	"fmt"
	"slices"
)

// ErrNoSuchGroup is why RunGroup turns a group away.
var ErrNoSuchGroup = errors.New("there is no group by that id")

// RunGroup runs the group's jobs one after another in the list's order, as
// runs started by hand, and passes over the paused ones. A job one of them
// hands on to joins the row, so it runs once and in its turn. The first run
// that does not end well stops the rest, so a later job never works on what
// an earlier one left half done.
func (r *Runner) RunGroup(ctx context.Context, id string) error {
	cfg := r.config()
	g, ok := cfg.FindGroup(id)
	if !ok {
		return fmt.Errorf("%w: %s", ErrNoSuchGroup, id)
	}
	var row []string
	for _, j := range cfg.InGroup(g.ID) {
		if !j.Disabled {
			row = append(row, j.Key())
		}
	}
	turn := context.WithValue(ctx, wakeUp{}, true)
	for i := 0; i < len(row); i++ {
		// A run started by hand goes ahead even when its job is paused, and
		// one of the row can be paused or removed while an earlier one runs.
		if j, ok := r.config().Find(row[i]); !ok || j.Disabled {
			continue
		}
		rec, err := r.Run(turn, row[i])
		switch {
		case err != nil:
			r.log("%s: stopped after %s failed", g.Name, r.nameOf(row[i]))
			return err
		case rec.Stopped || rec.Offline:
			r.log("%s: stopped after %s did not finish", g.Name, r.nameOf(row[i]))
			return nil
		}
		if next := r.nextAfter(row[i], rec, err); next != "" && !slices.Contains(row[i+1:], next) {
			row = append(row, next)
		}
	}
	return nil
}
