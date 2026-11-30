package daemon

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/job"
)

// A list kept for rsync is edited by hand, so the next run has to follow it
// without a restart.
func TestARunFollowsAnEditedListFile(t *testing.T) {
	root := t.TempDir()
	left, right := filepath.Join(root, "left"), filepath.Join(root, "right")
	lists := filepath.Join(root, job.ListsFolder)
	for _, d := range []string{left, right, lists} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	list := filepath.Join(lists, "junk.txt")
	writeFile(t, list, "Thumbs.db\n")
	path := filepath.Join(root, "arrowloop.json")
	writeFile(t, path, `{"jobs":[{"name":"x","left":`+quote(left)+`,"right":`+quote(right)+`,"state":"x.db","quietPeriod":"0s","direction":"leftToRight","excludeSets":["junk"]}]}`)
	cfg, err := job.Load(path)
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	r := smallRunner(t, cfg)

	writeFile(t, list, "Thumbs.db\n*.log\n")
	later := time.Now().Add(time.Minute)
	if err := os.Chtimes(list, later, later); err != nil {
		t.Fatal(err)
	}
	writeFile(t, filepath.Join(left, "debug.log"), "noise")
	writeFile(t, filepath.Join(left, "notes.txt"), "a note")

	if _, err := r.Run(context.Background(), "x"); err != nil {
		t.Fatalf("run: %v", err)
	}
	if _, err := os.Stat(filepath.Join(right, "notes.txt")); err != nil {
		t.Errorf("the note did not arrive: %v", err)
	}
	if _, err := os.Stat(filepath.Join(right, "debug.log")); err == nil {
		t.Error("a file the edited list keeps out was copied")
	}
}

func TestARunWhoseListFileNoLongerReadsFailsAndSaysWhy(t *testing.T) {
	root := t.TempDir()
	left, right := filepath.Join(root, "left"), filepath.Join(root, "right")
	lists := filepath.Join(root, job.ListsFolder)
	for _, d := range []string{left, right, lists} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	list := filepath.Join(lists, "junk.txt")
	writeFile(t, list, "*.log\n")
	path := filepath.Join(root, "arrowloop.json")
	writeFile(t, path, `{"jobs":[{"name":"x","left":`+quote(left)+`,"right":`+quote(right)+`,"state":"x.db","quietPeriod":"0s","direction":"leftToRight","excludeSets":["junk"]}]}`)
	cfg, err := job.Load(path)
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	r := smallRunner(t, cfg)

	writeFile(t, list, "*.log\n+ keep.log\n")
	later := time.Now().Add(time.Minute)
	if err := os.Chtimes(list, later, later); err != nil {
		t.Fatal(err)
	}
	writeFile(t, filepath.Join(left, "notes.txt"), "a note")

	rec, err := r.Run(context.Background(), "x")
	if err == nil {
		t.Fatal("a run went ahead with a list file that does not read")
	}
	if !strings.Contains(rec.Err, "junk.txt") {
		t.Errorf("the run log does not name the list file: %q", rec.Err)
	}
	if _, err := os.Stat(filepath.Join(right, "notes.txt")); err == nil {
		t.Error("the run copied files although its list did not read")
	}
}

func writeFile(t *testing.T, path, text string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
		t.Fatal(err)
	}
}
