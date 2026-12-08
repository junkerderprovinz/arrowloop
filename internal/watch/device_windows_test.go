package watch

import (
	"context"
	"os"
	"path/filepath"
	"slices"
	"sync/atomic"
	"testing"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

type fakeRoot struct{ calls []string }

func (f *fakeRoot) release() { f.calls = append(f.calls, "release") }
func (f *fakeRoot) rewatch() { f.calls = append(f.calls, "rewatch") }
func (f *fakeRoot) gone()    { f.calls = append(f.calls, "gone") }

// news is what Windows hands the window about a registered handle.
func news(notify windows.Handle) *devBroadcastHdr {
	m := &devBroadcastHandle{devicetype: dbtDevtypHandle, hdevnotify: notify}
	m.size = uint32(unsafe.Sizeof(*m))
	return (*devBroadcastHdr)(unsafe.Pointer(m))
}

func twoRoots() (*devices, *fakeRoot, *fakeRoot) {
	a, b := &fakeRoot{}, &fakeRoot{}
	return &devices{owners: map[windows.Handle]removable{1: a, 2: b}}, a, b
}

func wantCalls(t *testing.T, name string, f *fakeRoot, want ...string) {
	t.Helper()
	if !slices.Equal(f.calls, want) {
		t.Errorf("%s was told %v, want %v", name, f.calls, want)
	}
}

func TestAskingToRemoveADriveReleasesOnlyTheRootOnIt(t *testing.T) {
	d, a, b := twoRoots()
	d.change(dbtDeviceQueryRemove, news(1))
	wantCalls(t, "the root on the drive", a, "release")
	wantCalls(t, "the other root", b)
}

func TestARefusedRemovalWatchesTheRootAgain(t *testing.T) {
	d, a, _ := twoRoots()
	d.change(dbtDeviceQueryRemove, news(1))
	d.change(dbtDeviceQueryRemoveFailed, news(1))
	wantCalls(t, "the root", a, "release", "rewatch")
}

func TestARemovedDriveForgetsItsRoot(t *testing.T) {
	d, a, b := twoRoots()
	d.change(dbtDeviceQueryRemove, news(1))
	d.change(dbtDeviceRemoveComplete, news(1))
	d.change(dbtDeviceRemovePending, news(2))
	wantCalls(t, "the root removed safely", a, "release", "gone")
	wantCalls(t, "the root whose removal cannot be stopped", b, "gone")
}

func TestOtherNewsAboutADriveLeavesTheWatchAlone(t *testing.T) {
	d, a, b := twoRoots()
	// A volume lock, such as a check of the disk takes, comes as a custom event.
	d.change(dbtCustomEvent, news(1))
	d.change(dbtDeviceQueryRemove, news(3))
	volume := &devBroadcastHdr{devicetype: 2}
	volume.size = uint32(unsafe.Sizeof(*volume))
	d.change(dbtDeviceQueryRemove, volume)
	wantCalls(t, "the first root", a)
	wantCalls(t, "the second root", b)
}

var sendMessage = windows.NewLazySystemDLL("user32.dll").NewProc("SendMessageW")

// deliver sends the window the message Windows sends when a drive is about to
// go, so it takes the same way through the message loop.
func deliver(t *testing.T, event uintptr, dir string) {
	t.Helper()
	notify := notifyFor(t, dir)
	m := news(notify)
	sendMessage.Call(uintptr(removals.hwnd), wmDeviceChange, event, uintptr(unsafe.Pointer(m)))
}

func notifyFor(t *testing.T, dir string) windows.Handle {
	t.Helper()
	removals.mu.Lock()
	defer removals.mu.Unlock()
	for n, r := range removals.owners {
		if s, ok := r.(*subtree); ok && s.dir == dir {
			return n
		}
	}
	t.Fatalf("nothing asks Windows about removing the drive of %s", dir)
	return 0
}

// watchPhotos watches base\Data\Photos and counts what it reports.
func watchPhotos(t *testing.T) (base, root string, w *Watcher, fired *atomic.Int64) {
	t.Helper()
	base = t.TempDir()
	root = filepath.Join(base, "Data", "Photos")
	if err := os.MkdirAll(root, 0o755); err != nil {
		t.Fatal(err)
	}
	fired = &atomic.Int64{}
	w, err := New(Options{Roots: []string{root}, Settle: 60 * time.Millisecond, Cooldown: 60 * time.Millisecond}, func() { fired.Add(1) })
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(func() {
		cancel()
		w.Close()
	})
	go w.Run(ctx)
	return base, root, w, fired
}

func renameData(t *testing.T, base, to string) {
	t.Helper()
	if err := os.Rename(filepath.Join(base, "Data"), filepath.Join(base, to)); err != nil {
		t.Fatalf("the folder above the watched one cannot be renamed: %v", err)
	}
}

func TestTheFolderAboveARootCanBeRenamedOnceItsDriveMayGo(t *testing.T) {
	base, root, _, _ := watchPhotos(t)
	deliver(t, dbtDeviceQueryRemove, root)
	renameData(t, base, "Archive")
}

func TestARootWhoseRemovalWasRefusedReportsChangesAgain(t *testing.T) {
	base, root, _, fired := watchPhotos(t)
	deliver(t, dbtDeviceQueryRemove, root)
	renameData(t, base, "Archive")
	if err := os.Rename(filepath.Join(base, "Archive"), filepath.Join(base, "Data")); err != nil {
		t.Fatal(err)
	}
	deliver(t, dbtDeviceQueryRemoveFailed, root)

	if err := os.WriteFile(filepath.Join(root, "after.jpg"), []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	deadline := time.Now().Add(3 * time.Second)
	for fired.Load() == 0 {
		if time.Now().After(deadline) {
			t.Fatal("a change after the refused removal was not reported")
		}
		time.Sleep(10 * time.Millisecond)
	}
}

func TestARemovedDriveEndsTheWatchOnItsRoot(t *testing.T) {
	for _, safely := range []bool{true, false} {
		base, root, w, _ := watchPhotos(t)
		if safely {
			deliver(t, dbtDeviceQueryRemove, root)
		}
		deliver(t, dbtDeviceRemoveComplete, root)

		deadline := time.Now().Add(3 * time.Second)
		for !w.Lost() {
			if time.Now().After(deadline) {
				t.Fatalf("removed safely %v: the watch on the removed drive still counts as running", safely)
			}
			time.Sleep(10 * time.Millisecond)
		}
		renameData(t, base, "Archive")
	}
}
