package main

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"time"
)

// errTaskRefused is what starting the installer's update task meets while the
// task is open to administrators alone, as the installer registers it.
var errTaskRefused = errors.New("Windows lets only administrators start the update task")

// scheduledTask is the installer's update task as the Task Scheduler shows it.
type scheduledTask interface {
	start() error
	read() (taskRun, error)
}

// taskRun is where the task stands: whether a run is under way, when the last
// one started, and what it returned.
type taskRun struct {
	running bool
	started time.Time
	result  uint32
}

// taskStartWait is how long a started task may take to show its run.
var taskStartWait = time.Minute

// runTask starts the task and waits, looking every so often, for the run it
// started to end. The task takes no second run while one is under way, so that
// one is waited out first.
func runTask(ctx context.Context, task scheduledTask, every time.Duration) error {
	before, err := task.read()
	for err == nil && before.running {
		if err = pause(ctx, every); err == nil {
			before, err = task.read()
		}
	}
	if err != nil {
		return err
	}
	if err := task.start(); err != nil {
		return err
	}
	deadline := time.Now().Add(taskStartWait)
	for {
		if err := pause(ctx, every); err != nil {
			return err
		}
		now, err := task.read()
		if err != nil {
			return err
		}
		if !now.started.Equal(before.started) && !now.running {
			if now.result != 0 {
				return fmt.Errorf("the update task ended with code %#x", now.result)
			}
			return nil
		}
		if now.started.Equal(before.started) && time.Now().After(deadline) {
			return errors.New("the update task did not start")
		}
	}
}

func pause(ctx context.Context, d time.Duration) error {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-t.C:
		return nil
	}
}

// signedInMayRun is the entry that lets everyone signed in at the computer
// read the task and start it, which is all Update now asks of it.
const signedInMayRun = "(A;;GRGX;;;IU)"

var signedInAllowed = regexp.MustCompile(`\(A;[^;]*;[^;]*;;;IU\)`)

// openToSignedIn adds signedInMayRun to the task's access list in SDDL, and
// reports false when an entry for the people signed in is there already.
func openToSignedIn(sddl string) (string, bool) {
	if signedInAllowed.MatchString(sddl) {
		return sddl, false
	}
	return sddl + signedInMayRun, true
}
