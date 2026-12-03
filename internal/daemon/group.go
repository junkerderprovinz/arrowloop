package daemon

import (
	"context"
	"errors"
	"fmt"
)

// ErrNoSuchGroup is why RunGroup turns a group away.
var ErrNoSuchGroup = errors.New("there is no group by that id")

// RunGroup runs the group's jobs one after another in the list's order, as
// runs started by hand, and passes over the paused ones. The first run that
// does not end well stops the rest, so a later job never works on what an
// earlier one left half done.
func (r *Runner) RunGroup(ctx context.Context, id string) error {
	cfg := r.config()
	g, ok := cfg.FindGroup(id)
	if !ok {
		return fmt.Errorf("%w: %s", ErrNoSuchGroup, id)
	}
	for _, j := range cfg.InGroup(g.ID) {
		if j.Disabled {
			continue
		}
		rec, err := r.Run(ctx, j.Key())
		switch {
		case err != nil:
			r.log("%s: stopped after %s failed", g.Name, j.Name)
			return err
		case rec.Stopped || rec.Offline:
			r.log("%s: stopped after %s did not finish", g.Name, j.Name)
			return nil
		}
	}
	return nil
}
