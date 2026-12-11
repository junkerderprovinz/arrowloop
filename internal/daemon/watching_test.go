package daemon

import (
	"context"
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

// saved writes a file into a folder and waits for a run to carry it across.
func saved(t *testing.T, from, to, name string, within time.Duration) {
	t.Helper()
	if err := os.WriteFile(filepath.Join(from, name), []byte(name), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	waitFile(t, filepath.Join(to, name), within)
}

// A change that comes while the job is busy with a run that cannot have seen
// it runs the job again once that run is over.
func TestAChangeWhileTheJobRunsIsCarriedAfterTheRun(t *testing.T) {
	f := folderJob(t)
	mkdir(t, f.left)
	mkdir(t, f.right)
	f.watch(t, time.Now())
	time.Sleep(200 * time.Millisecond)

	// Stands in for a run of the job that has listed both sides already.
	key := f.r.config().Jobs[0].Key()
	if !f.r.claim(key, func(error) {}) {
		t.Fatal("could not stand in for a run")
	}
	if err := os.WriteFile(filepath.Join(f.left, "during.txt"), []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	time.Sleep(time.Second)
	f.r.release(key)

	waitFile(t, filepath.Join(f.right, "during.txt"), 15*time.Second)
}

// The same holds for a run started by hand that is busy with its after
// command when the change comes.
func TestAChangeWhileAnotherRunEndsIsCarried(t *testing.T) {
	f := folderJob(t)
	mkdir(t, f.left)
	mkdir(t, f.right)
	pause := "sleep 3"
	if runtime.GOOS == "windows" {
		pause = "ping -n 4 127.0.0.1 > nul"
	}
	f.r.config().Jobs[0].After = pause
	f.watch(t, time.Now())
	time.Sleep(200 * time.Millisecond)

	go func() { _, _ = f.r.Run(context.Background(), "x") }()
	waitForClaim(t, f.r, "x")
	time.Sleep(time.Second)
	saved(t, f.left, f.right, "during.txt", 20*time.Second)
}

// Somebody who saves two files a second apart has both carried, though the
// second lands just after the run the first one started.
func TestASaveRightAfterAWatchedRunIsCarried(t *testing.T) {
	f := folderJob(t)
	mkdir(t, f.left)
	mkdir(t, f.right)
	f.watch(t, time.Now())
	time.Sleep(200 * time.Millisecond)

	saved(t, f.left, f.right, "first.txt", 15*time.Second)
	for len(f.r.Running()) > 0 {
		time.Sleep(10 * time.Millisecond)
	}
	time.Sleep(time.Second)
	saved(t, f.left, f.right, "second.txt", 20*time.Second)
}

// A watched job that copies into its other local side answers its own writes
// once. A file saved during a later run started by hand is carried all the same.
func TestAChangeDuringARunByHandAfterAWatchedRunIsCarried(t *testing.T) {
	f := folderJob(t)
	mkdir(t, f.left)
	mkdir(t, f.right)
	f.watch(t, time.Now())
	time.Sleep(200 * time.Millisecond)

	saved(t, f.left, f.right, "first.txt", 15*time.Second)
	// The run that carried it and the one that answers its writes.
	time.Sleep(8 * time.Second)
	for len(f.r.Running()) > 0 {
		time.Sleep(10 * time.Millisecond)
	}

	pause := "sleep 3"
	if runtime.GOOS == "windows" {
		pause = "ping -n 4 127.0.0.1 > nul"
	}
	f.r.config().Jobs[0].After = pause
	go func() { _, _ = f.r.Run(context.Background(), "x") }()
	waitForClaim(t, f.r, "x")
	time.Sleep(time.Second)
	saved(t, f.left, f.right, "during.txt", 20*time.Second)
}

func waitFile(t *testing.T, path string, within time.Duration) {
	t.Helper()
	deadline := time.Now().Add(within)
	for {
		if _, err := os.Stat(path); err == nil {
			return
		}
		if time.Now().After(deadline) {
			t.Fatalf("%s never arrived", path)
		}
		time.Sleep(50 * time.Millisecond)
	}
}
