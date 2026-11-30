package main

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"
)

// fakeTask plays the Task Scheduler: a start begins a run that lasts for the
// given number of reads and then ends with result.
type fakeTask struct {
	mu      sync.Mutex
	run     taskRun
	left    int
	lasts   int
	result  uint32
	starts  int
	refuse  error
	ignored bool
}

func (f *fakeTask) start() error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.refuse != nil {
		return f.refuse
	}
	f.starts++
	// A run under way takes no second one.
	if f.run.running {
		return nil
	}
	if f.ignored {
		return nil
	}
	f.run.running = true
	f.run.started = f.run.started.Add(time.Minute)
	f.left = f.lasts
	return nil
}

func (f *fakeTask) read() (taskRun, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.run.running {
		if f.left == 0 {
			f.run.running = false
			f.run.result = f.result
		}
		f.left--
	}
	return f.run, nil
}

func TestRunningTheTaskWaitsForTheRunItStarted(t *testing.T) {
	task := &fakeTask{lasts: 3}
	if err := runTask(context.Background(), task, time.Millisecond); err != nil {
		t.Fatal(err)
	}
	if task.starts != 1 {
		t.Errorf("started the task %d times, want once", task.starts)
	}
	if task.run.running {
		t.Error("returned while the task was still running")
	}
}

func TestRunningTheTaskWaitsOutARunAlreadyUnderWay(t *testing.T) {
	task := &fakeTask{lasts: 2}
	task.run.running, task.left = true, 4

	if err := runTask(context.Background(), task, time.Millisecond); err != nil {
		t.Fatal(err)
	}
	if task.starts != 1 || task.run.running {
		t.Errorf("started %d times, running %v: want a run of its own after the one under way", task.starts, task.run.running)
	}
}

func TestRunningTheTaskReportsARunThatFailed(t *testing.T) {
	task := &fakeTask{lasts: 1, result: 1}
	if err := runTask(context.Background(), task, time.Millisecond); err == nil {
		t.Error("a run that ended with 1 passed")
	}
}

func TestRunningTheTaskPassesOnARefusal(t *testing.T) {
	task := &fakeTask{refuse: errTaskRefused}
	if err := runTask(context.Background(), task, time.Millisecond); !errors.Is(err, errTaskRefused) {
		t.Errorf("got %v, want the refusal", err)
	}
}

func TestRunningTheTaskGivesUpOnATaskThatNeverStarts(t *testing.T) {
	task := &fakeTask{ignored: true}
	wait := taskStartWait
	taskStartWait = 20 * time.Millisecond
	t.Cleanup(func() { taskStartWait = wait })

	if err := runTask(context.Background(), task, time.Millisecond); err == nil {
		t.Error("waited for a task that never started and called it done")
	}
}

func TestTheTaskOpensToThePeopleSignedInOnce(t *testing.T) {
	// What the installer leaves on the task.
	const installed = "D:(A;ID;0x1f019f;;;BA)(A;ID;0x1f019f;;;SY)(A;ID;FA;;;BA)(A;;FR;;;SY)"
	cases := []struct {
		name, sddl, want string
		changed          bool
	}{
		{"as installed", installed, installed + "(A;;GRGX;;;IU)", true},
		{"opened before", installed + "(A;;0x1200a9;;;IU)", installed + "(A;;0x1200a9;;;IU)", false},
		{"opened in another order", "D:(A;;GRGX;;;IU)" + installed[2:], "D:(A;;GRGX;;;IU)" + installed[2:], false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, changed := openToSignedIn(c.sddl)
			if got != c.want || changed != c.changed {
				t.Errorf("got %q, %v, want %q, %v", got, changed, c.want, c.changed)
			}
		})
	}
}
