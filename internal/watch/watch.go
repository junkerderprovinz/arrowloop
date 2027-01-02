// Package watch notices when a folder changes, so a job can run because
// something happened rather than because a clock struck. A scheduled run lists
// both sides in full, which is most of its cost on a large tree.
//
// It does not replace the schedule: only local sides can be watched, and a
// watcher cannot know about an event it missed.
package watch

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/fsnotify/fsnotify"

	"github.com/junkerderprovinz/arrowloop/internal/filter"
	"github.com/junkerderprovinz/arrowloop/internal/scan"
)

// Options configures one watcher.
type Options struct {
	// Roots are the local directories to watch.
	Roots []string

	// Exclude hides paths from the watcher as it hides them from the job.
	Exclude *filter.Set

	// Settle is how long the tree has to go quiet before a change is reported,
	// so copying a folder is one change rather than one per file.
	Settle time.Duration

	// Cooldown is how long the watcher stays muted after Release, since the
	// last of a run's own writes can still be on their way.
	Cooldown time.Duration

	// Log receives warnings. Optional.
	Log func(format string, args ...any)
}

// Watcher reports that something under its roots changed.
type Watcher struct {
	opt     Options
	src     *source
	onEvent func()

	mu      sync.Mutex
	holds   int
	started int
	muted   time.Time
	watched map[string]bool
	lost    bool

	// fresh are the directories to watch once more when things go quiet.
	fresh []string
}

// Lost reports whether the watch on a root has ended, because reading it
// failed or the root itself went away. Nothing under that root is reported
// until a new watcher is started, even once a folder of the same name is back.
func (w *Watcher) Lost() bool {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.lost
}

func (w *Watcher) lose() {
	w.mu.Lock()
	w.lost = true
	w.mu.Unlock()
}

func (w *Watcher) isRoot(name string) bool {
	return slices.Contains(w.opt.Roots, filepath.Clean(name))
}

// New builds a watcher over the given roots. It returns an error when there is
// nothing to watch.
func New(opt Options, onEvent func()) (*Watcher, error) {
	if len(opt.Roots) == 0 {
		return nil, errors.New("nothing local to watch: a remote side cannot report its own changes")
	}
	if opt.Settle <= 0 {
		opt.Settle = 2 * time.Second
	}
	if opt.Cooldown <= 0 {
		opt.Cooldown = 5 * time.Second
	}
	if opt.Log == nil {
		opt.Log = func(string, ...any) {}
	}

	src, err := newSource()
	if err != nil {
		return nil, fmt.Errorf("start watching: %w", err)
	}
	w := &Watcher{opt: opt, src: src, onEvent: onEvent, watched: map[string]bool{}}
	for _, root := range opt.Roots {
		if err := w.addTree(root); err != nil {
			src.close()
			return nil, err
		}
	}
	return w, nil
}

// source is where the events come from. A recursive source covers a root's
// whole subtree with one watch; any other needs a watch per directory.
type source struct {
	events    <-chan fsnotify.Event
	errors    <-chan error
	add       func(dir string) error
	remove    func(dir string) error
	close     func() error
	recursive bool
}

// Close releases the underlying watches.
func (w *Watcher) Close() error { return w.src.close() }

// Hold mutes the watcher until the matching Release and for the cooldown
// after it. The runner holds it through each run, so the run's own writes do
// not start another run. A change made meanwhile may still be somebody's, and
// is reported once the mute is over.
func (w *Watcher) Hold() {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.holds++
	w.started++
}

// Release ends a Hold.
func (w *Watcher) Release() {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.holds--
	w.muted = time.Now().Add(w.opt.Cooldown)
}

// mutedFor is how long the watcher stays muted from now, as far as it knows:
// a held watcher waits a cooldown at a time for its release.
func (w *Watcher) mutedFor() time.Duration {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.holds > 0 {
		return w.opt.Cooldown
	}
	return max(0, time.Until(w.muted))
}

// holdsStarted counts the holds so far, which tells the run a report started
// apart from any that came after it.
func (w *Watcher) holdsStarted() int {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.started
}

// Run reports changes until the context is cancelled. Events within the settle
// window are reported once.
//
// A change that comes while the watcher is muted is reported when the mute
// ends. The one exception is a change made during the run that answered a
// report of muted changes alone: that run has most likely made it itself, and
// answering it would start runs for ever after a command that writes into the
// folder.
func (w *Watcher) Run(ctx context.Context) error {
	var timer *time.Timer
	var fire <-chan time.Time
	// outside is set by a change that came while the watcher was not muted,
	// echo after a report of muted changes alone that started a run, and
	// echoed counts the holds up to the end of that run.
	outside, echo := false, false
	echoed := 0

	for {
		select {
		case <-ctx.Done():
			return nil

		case ev, open := <-w.src.events:
			if !open {
				return nil
			}
			if (ev.Has(fsnotify.Remove) || ev.Has(fsnotify.Rename)) && w.isRoot(ev.Name) {
				w.lose()
			}
			if !w.interesting(ev) {
				continue
			}
			if w.mutedFor() == 0 {
				outside = true
			}
			// A folder created again under the same name needs a new watch.
			// kqueue can report that Create before the Remove of the folder it
			// replaced, so a folder found again after a Remove is watched anew.
			gone := ev.Has(fsnotify.Remove) || ev.Has(fsnotify.Rename)
			if gone {
				w.forget(ev.Name)
			}
			// Watches do not cover subtrees, so a new directory needs its own.
			if (ev.Has(fsnotify.Create) || gone) && !w.src.recursive {
				if info, err := os.Stat(ev.Name); err == nil && info.IsDir() {
					if err := w.addTree(ev.Name); err != nil {
						w.opt.Log("could not watch the new folder %s: %v", ev.Name, err)
					}
				}
			}
			if timer == nil {
				timer = time.NewTimer(w.opt.Settle)
				fire = timer.C
			} else {
				timer.Reset(w.opt.Settle)
			}

		case <-fire:
			w.watchAgain()
			if wait := w.mutedFor(); wait > 0 {
				timer.Reset(wait)
				continue
			}
			timer, fire = nil, nil
			if echo && !outside && w.holdsStarted() == echoed {
				echo = false
				continue
			}
			muted := !outside
			outside = false
			before := w.holdsStarted()
			w.onEvent()
			echoed = w.holdsStarted()
			echo = muted && echoed > before

		case err, open := <-w.src.errors:
			if !open {
				return nil
			}
			// The schedule still catches what the watcher misses, and the
			// caller starts a new one.
			w.opt.Log("watch error: %v", err)
			w.lose()
		}
	}
}

// interesting filters out the events that are the engine's own doing or that
// the job was told to ignore.
func (w *Watcher) interesting(ev fsnotify.Event) bool {
	if ev.Op == 0 {
		return false
	}
	for _, root := range w.opt.Roots {
		rel, err := filepath.Rel(root, ev.Name)
		if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
			continue
		}
		// A change reported at the root itself stands for anything under it,
		// and a pattern such as .* would match its name, ".".
		if rel == "." {
			return true
		}
		rel = filepath.ToSlash(rel)
		if scan.IsReserved(rel) {
			return false
		}
		if w.opt.Exclude.Excluded(rel) && (w.opt.Exclude.HidesFolder(rel) || !mayBeFolder(ev.Name)) {
			return false
		}
		return true
	}
	// On macOS fsnotify can report a removed folder a second time without its
	// name, which would stand for every path there is.
	return false
}

// mayBeFolder reports whether an event's path is a folder or is gone, and so
// may have been one.
func mayBeFolder(name string) bool {
	info, err := os.Stat(name)
	return err != nil || info.IsDir()
}

// addTree watches a directory and everything already under it.
func (w *Watcher) addTree(root string) error {
	if w.src.recursive {
		if err := w.src.add(root); err != nil {
			return fmt.Errorf("watch %s: %w", root, err)
		}
		w.mu.Lock()
		w.watched[root] = true
		w.mu.Unlock()
		return nil
	}
	return filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			// An unreadable subdirectory is left to the listing to report.
			if p == root {
				return err
			}
			return nil
		}
		if !d.IsDir() {
			return nil
		}
		rel, relErr := filepath.Rel(root, p)
		if relErr == nil {
			rel = filepath.ToSlash(rel)
			if rel != "." && (scan.IsReserved(rel) || w.opt.Exclude.HidesFolder(rel)) {
				return filepath.SkipDir
			}
		}
		w.mu.Lock()
		already := w.watched[p]
		w.mu.Unlock()
		if already {
			return nil
		}
		if err := w.src.add(p); err != nil {
			w.opt.Log("could not watch %s: %v", p, err)
			return nil
		}
		w.mu.Lock()
		w.watched[p] = true
		w.mu.Unlock()
		w.fresh = append(w.fresh, p)
		return nil
	})
}

// watchAgain repeats the watch on each directory added since the last call.
// On macOS fsnotify itself watches a new directory for its removal alone, at
// the same time as addTree watches it for everything, and the last one wins.
func (w *Watcher) watchAgain() {
	for _, p := range w.fresh {
		w.mu.Lock()
		still := w.watched[p]
		w.mu.Unlock()
		if still {
			// It can only fail for a directory that is gone, and its Remove follows.
			w.src.add(p)
		}
	}
	w.fresh = nil
}

// forget drops a directory that went away and everything that was under it.
// A watch on a deleted directory is already gone, so only a renamed one has a
// watch left to remove, and the error for the others means nothing.
func (w *Watcher) forget(dir string) {
	prefix := dir + string(filepath.Separator)
	w.mu.Lock()
	var gone []string
	for p := range w.watched {
		if p == dir || strings.HasPrefix(p, prefix) {
			gone = append(gone, p)
			delete(w.watched, p)
		}
	}
	w.mu.Unlock()
	for _, p := range gone {
		w.src.remove(p)
	}
}

// Watching reports how many watches are open: one per root where a watch
// covers its subtree, one per directory elsewhere.
func (w *Watcher) Watching() int {
	w.mu.Lock()
	defer w.mu.Unlock()
	return len(w.watched)
}
