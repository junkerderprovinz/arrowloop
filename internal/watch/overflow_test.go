package watch

import (
	"testing"

	"github.com/fsnotify/fsnotify"

	"github.com/junkerderprovinz/arrowloop/internal/filter"
)

// When more changes arrive than its buffer holds, the Windows source reports a
// single change at the root, which no exclude pattern may hide.
func TestAChangeAtTheRootIsNeverExcluded(t *testing.T) {
	root := t.TempDir()
	hidden, err := filter.New([]string{".*"})
	if err != nil {
		t.Fatal(err)
	}
	w := &Watcher{opt: Options{Roots: []string{root}, Exclude: hidden}}
	if !w.interesting(fsnotify.Event{Name: root, Op: fsnotify.Write}) {
		t.Error("a job that leaves out dotfiles does not hear of a change at its root")
	}
}
