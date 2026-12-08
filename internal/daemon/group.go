package daemon

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/history"
)

// ErrNoSuchGroup is why RunGroup turns a group away.
var ErrNoSuchGroup = errors.New("there is no group by that id")

// ErrGroupRunning is why RunGroup turns away a group that is still running.
var ErrGroupRunning = errors.New("this group is still running")

// RunGroup runs the group's jobs one after another in the list's order, as
// runs started by hand, and passes over the paused ones. A job one of them
// hands on to joins the row, so it runs once and in its turn. A job already
// running is waited for and then run in its turn. The first run that does not
// end well stops the rest, so a later job never works on what an earlier one
// left half done. A group started again before it is through is turned away,
// or its jobs would run twice and could run side by side.
func (r *Runner) RunGroup(ctx context.Context, id string) error {
	cfg := r.config()
	g, ok := cfg.FindGroup(id)
	if !ok {
		return fmt.Errorf("%w: %s", ErrNoSuchGroup, id)
	}
	r.mu.Lock()
	if r.groups[id] {
		r.mu.Unlock()
		r.log("%s: %v", g.Name, ErrGroupRunning)
		return ErrGroupRunning
	}
	if r.groups == nil {
		r.groups = map[string]bool{}
	}
	r.groups[id] = true
	r.mu.Unlock()
	defer func() {
		r.mu.Lock()
		delete(r.groups, id)
		r.mu.Unlock()
	}()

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
		rec, err := r.runInTurn(turn, g.Name, row[i])
		switch {
		case errors.Is(err, ErrWithdrawn):
			r.log("%s: passing over %s, which was paused or removed", g.Name, r.nameOf(row[i]))
			continue
		case rec.Stopped || rec.Offline:
			r.log("%s: stopped after %s did not finish", g.Name, r.nameOf(row[i]))
			return nil
		case Outcome{Err: err}.Skipped():
			r.log("%s: stopped, %s did not run: %v", g.Name, r.nameOf(row[i]), err)
			return err
		case err != nil:
			r.log("%s: stopped after %s failed", g.Name, r.nameOf(row[i]))
			return err
		}
		if next := r.nextAfter(row[i], rec, err); next != "" && !slices.Contains(row[i+1:], next) {
			row = append(row, next)
		}
	}
	return nil
}

// runInTurn runs one job of a group. A run of it that is already going may
// have read its sides before the job ahead of it in the group was done, so the
// group waits for that run to end and then runs the job itself.
func (r *Runner) runInTurn(ctx context.Context, group, key string) (history.Run, error) {
	said := false
	for {
		rec, err := r.Run(ctx, key)
		if !errors.Is(err, ErrAlreadyRunning) {
			return rec, err
		}
		if !said {
			r.log("%s: %s is running, waiting for it to end", group, r.nameOf(key))
			said = true
		}
		wait := groupPoll
		if errors.Is(err, ErrRunningElsewhere) {
			wait = elsewhereRetry
		}
		select {
		case <-ctx.Done():
			return history.Run{}, ctx.Err()
		case <-time.After(wait):
		}
	}
}

// groupPoll is how often a group looks whether a run it waits for has ended.
const groupPoll = 100 * time.Millisecond
