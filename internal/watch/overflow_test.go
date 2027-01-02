package watch

import (
	"path/filepath"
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

// On macOS fsnotify can report a removed folder a second time without its
// name, followed by the folder the program was started in.
func TestOnlyPathsUnderARootAreReported(t *testing.T) {
	root := t.TempDir()
	w := &Watcher{opt: Options{Roots: []string{root}}}
	for name, want := range map[string]bool{
		"":                                 false,
		".":                                false,
		filepath.Dir(root):                 false,
		root + "-other":                    false,
		filepath.Join(root, "a.txt"):       true,
		filepath.Join(root, "..notes.txt"): true,
	} {
		if got := w.interesting(fsnotify.Event{Name: name, Op: fsnotify.Remove}); got != want {
			t.Errorf("a change at %q is reported: %v, want %v", name, got, want)
		}
	}
}
