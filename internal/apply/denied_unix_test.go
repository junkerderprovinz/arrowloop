//go:build unix

package apply

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/failure"
	"github.com/junkerderprovinz/arrowloop/internal/plan"
)

// macOS copies between two local folders with copyfile, which reports a source
// it may not read as "errno -1". The reason still has to say the file was
// refused, so a job told to ignore such files does.
func TestACopyRefusedWithoutWordsIsCalledDenied(t *testing.T) {
	if os.Geteuid() == 0 {
		t.Skip("root reads every file")
	}
	j := newCopyJob(t)
	if err := os.WriteFile(filepath.Join(j.left, "tor"), []byte("binary"), 0o111); err != nil {
		t.Fatalf("write: %v", err)
	}
	act := plan.Action{Kind: plan.Copy, Path: "tor", Src: plan.Left, SrcPath: "tor", Dst: plan.Right, DstPath: "tor"}

	r := whyFailed(j.ends, couldHaveLocked(act), "copy", "stepFailed", errors.New("errno -1"))
	if f := failure.Of(r.Vars["error"]); f == nil || f.Code != failure.PermissionDenied {
		t.Fatalf("reason %+v, want the refusal in its error", r)
	}
}

func TestACopyThatFailsOnAReadableFileKeepsItsError(t *testing.T) {
	j := newCopyJob(t)
	writeAt(t, filepath.Join(j.left, "notes.txt"), "AAAA", j.stamp)
	act := plan.Action{Kind: plan.Copy, Path: "notes.txt", Src: plan.Left, SrcPath: "notes.txt", Dst: plan.Right, DstPath: "notes.txt"}

	r := whyFailed(j.ends, couldHaveLocked(act), "copy", "stepFailed", errors.New("errno -1"))
	if r.Vars["error"] != "errno -1" {
		t.Fatalf("reason %+v, want the backend's own error", r)
	}
}
