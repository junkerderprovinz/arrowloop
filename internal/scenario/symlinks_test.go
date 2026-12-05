package scenario

import (
	"context"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"
	"time"

	rclonefs "github.com/rclone/rclone/fs"

	"github.com/junkerderprovinz/arrowloop/internal/apply"
	"github.com/junkerderprovinz/arrowloop/internal/engine"
	"github.com/junkerderprovinz/arrowloop/internal/plan"
	"github.com/junkerderprovinz/arrowloop/internal/scan"
	"github.com/junkerderprovinz/arrowloop/internal/state"
)

// linkJob is a job that keeps symlinks. Its sides are opened under the job's
// configured context, as the daemon opens them, because that is where both
// backends read the setting from.
type linkJob struct {
	ctx  context.Context
	ends apply.Ends
	db   *state.DB
	opt  engine.Options
}

func newLinkJob(t *testing.T, left, right string) *linkJob {
	t.Helper()
	opt := quick()
	opt.Links = true
	ctx := engine.Configure(t.Context(), opt)
	open := func(remote string) rclonefs.Fs {
		f, err := rclonefs.NewFs(ctx, remote)
		if err != nil {
			t.Fatalf("open %s: %v", remote, err)
		}
		return f
	}
	db, err := state.Open(ctx, filepath.Join(t.TempDir(), "state.db"))
	if err != nil {
		t.Fatalf("state: %v", err)
	}
	t.Cleanup(func() { db.Close() })
	return &linkJob{ctx: ctx, ends: apply.Ends{Left: open(left), Right: open(right)}, db: db, opt: opt}
}

func (j *linkJob) sync(t *testing.T) (*plan.Plan, apply.Result) {
	t.Helper()
	p, res, err := engine.Once(j.ctx, j.ends, j.db, j.opt)
	if err != nil {
		t.Fatalf("sync: %v", err)
	}
	if len(res.Skipped) != 0 {
		t.Fatalf("the run postponed %d things: %+v", len(res.Skipped), res.Skipped)
	}
	return p, res
}

// link makes a symlink, replacing one already there, and skips the test where
// the system does not let it.
func link(t *testing.T, root, rel, target string) {
	t.Helper()
	full := filepath.Join(root, filepath.FromSlash(rel))
	if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
		t.Fatalf("mkdir for %s: %v", rel, err)
	}
	if err := os.Remove(full); err != nil && !os.IsNotExist(err) {
		t.Fatalf("remove %s: %v", rel, err)
	}
	if err := os.Symlink(target, full); err != nil {
		// Windows needs developer mode or elevation for a symlink.
		if runtime.GOOS != "windows" {
			t.Fatalf("could not create a symlink on %s: %v", runtime.GOOS, err)
		}
		t.Skipf("this system will not create a symlink: %v", err)
	}
}

// linksIn maps every symlink under root to its target, leaving out the tool's
// reserved area unless asked.
func linksIn(t *testing.T, root string, reserved bool) map[string]string {
	t.Helper()
	out := map[string]string{}
	err := filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		rel, _ := filepath.Rel(root, p)
		rel = filepath.ToSlash(rel)
		if !reserved && scan.IsReserved(rel) {
			if d.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		if d.Type()&fs.ModeSymlink == 0 {
			return nil
		}
		target, err := os.Readlink(p)
		if err != nil {
			return err
		}
		out[rel] = target
		return nil
	})
	if err != nil {
		t.Fatalf("walk %s: %v", root, err)
	}
	return out
}

func requireSameLinks(t *testing.T, leftRoot, rightRoot, when string) map[string]string {
	t.Helper()
	left, right := linksIn(t, leftRoot, false), linksIn(t, rightRoot, false)
	if !maps.Equal(left, right) {
		t.Fatalf("%s: the sides hold different symlinks\n left:  %v\n right: %v", when, left, right)
	}
	return left
}

func requireSettled(t *testing.T, j *linkJob, when string) {
	t.Helper()
	if p, _ := j.sync(t); len(p.Actions) != 0 {
		t.Fatalf("%s: the job did not settle, the next run still wants %d actions: %+v", when, len(p.Actions), p.Actions)
	}
}

func TestKeptSymlinksTravelBetweenTwoSFTPServers(t *testing.T) {
	leftRoot, rightRoot := t.TempDir(), t.TempDir()
	write(t, leftRoot, "docs/real.txt", "the real file")
	link(t, leftRoot, "docs/shortcut.txt", "real.txt")
	link(t, leftRoot, "dangling.txt", "nowhere.txt")
	j := newLinkJob(t, startSFTP(t, leftRoot), startSFTP(t, rightRoot))

	j.sync(t)
	got := requireSameLinks(t, leftRoot, rightRoot, "after the first run")
	if want := map[string]string{"docs/shortcut.txt": "real.txt", "dangling.txt": "nowhere.txt"}; !maps.Equal(got, want) {
		t.Fatalf("the symlinks arrived as %v, want %v", got, want)
	}
	if data, err := os.ReadFile(filepath.Join(rightRoot, "docs", "real.txt")); err != nil || string(data) != "the real file" {
		t.Fatalf("the real file did not arrive beside its symlink: %q, %v", data, err)
	}
	requireSettled(t, j, "after the first run")

	// The right side points the link somewhere else, and the left follows.
	link(t, rightRoot, "docs/shortcut.txt", "elsewhere.txt")
	j.sync(t)
	if got := requireSameLinks(t, leftRoot, rightRoot, "after a change on the right"); got["docs/shortcut.txt"] != "elsewhere.txt" {
		t.Fatalf("the changed link did not travel: %v", got)
	}
	requireSettled(t, j, "after a change on the right")

	// A target of the same length keeps the size, so only the time can show
	// the change. SFTP rounds times to the second and the engine allows that
	// much, so a same-size change within a second of the last run goes unseen
	// for any file.
	time.Sleep(2 * time.Second)
	link(t, leftRoot, "docs/shortcut.txt", "somewhere.txt")
	j.sync(t)
	if got := requireSameLinks(t, leftRoot, rightRoot, "after a change of the same length"); got["docs/shortcut.txt"] != "somewhere.txt" {
		t.Fatalf("the changed link did not travel: %v", got)
	}
	requireSettled(t, j, "after a change of the same length")

	// Both sides change it: both versions stay, each still a symlink.
	link(t, leftRoot, "docs/shortcut.txt", "left.txt")
	link(t, rightRoot, "docs/shortcut.txt", "the-right-one.txt")
	if _, res := j.sync(t); res.Conflicts != 1 {
		t.Fatalf("expected one conflict, got %d", res.Conflicts)
	}
	got = requireSameLinks(t, leftRoot, rightRoot, "after the conflict")
	var targets []string
	for rel, target := range got {
		if strings.HasPrefix(rel, "docs/shortcut.txt") {
			targets = append(targets, target)
		}
	}
	if len(targets) != 2 || !(slices.Contains(targets, "left.txt") && slices.Contains(targets, "the-right-one.txt")) {
		t.Fatalf("the conflict did not keep both links: %v", got)
	}
	requireSettled(t, j, "after the conflict")

	// A link deleted on the left goes to the right side's trash, still a link.
	if err := os.Remove(filepath.Join(leftRoot, "dangling.txt")); err != nil {
		t.Fatal(err)
	}
	if _, res := j.sync(t); res.Trashed != 1 {
		t.Fatalf("the deletion did not travel: %d trashed", res.Trashed)
	}
	if _, ok := requireSameLinks(t, leftRoot, rightRoot, "after a deletion")["dangling.txt"]; ok {
		t.Fatal("the deleted link is still there")
	}
	var binned bool
	for rel, target := range linksIn(t, rightRoot, true) {
		if scan.IsReserved(rel) && target == "nowhere.txt" {
			binned = true
		}
	}
	if !binned {
		t.Errorf("the deleted link was not kept in the trash as a link: %v", linksIn(t, rightRoot, true))
	}
}

func TestKeptSymlinksTravelBetweenALocalFolderAndSFTP(t *testing.T) {
	localRoot, remoteRoot := t.TempDir(), t.TempDir()
	write(t, localRoot, "real.txt", "the real file")
	link(t, localRoot, "from-local.txt", "real.txt")
	link(t, remoteRoot, "from-sftp.txt", "real.txt")
	j := newLinkJob(t, localRoot, startSFTP(t, remoteRoot))

	p, _ := j.sync(t)
	if len(p.Skipped) != 0 {
		t.Fatalf("a symlink was reported as something the job cannot carry: %+v", p.Skipped)
	}
	got := requireSameLinks(t, localRoot, remoteRoot, "after the first run")
	if want := map[string]string{"from-local.txt": "real.txt", "from-sftp.txt": "real.txt"}; !maps.Equal(got, want) {
		t.Fatalf("the symlinks arrived as %v, want %v", got, want)
	}
	requireSettled(t, j, "after the first run")
}

func TestWithoutKeepingSymlinksAnSFTPLinkArrivesAsItsTarget(t *testing.T) {
	leftRoot, rightRoot := t.TempDir(), t.TempDir()
	write(t, leftRoot, "real.txt", "the real file")
	link(t, leftRoot, "shortcut.txt", "real.txt")
	m := newRemoteJob(t, startSFTP(t, leftRoot))
	m.local = rightRoot
	right, err := rclonefs.NewFs(t.Context(), rightRoot)
	if err != nil {
		t.Fatal(err)
	}
	m.ends.Left, m.ends.Right = m.ends.Right, right

	m.sync(t)
	if got := linksIn(t, rightRoot, false); len(got) != 0 {
		t.Fatalf("a symlink arrived although the job does not keep them: %v", got)
	}
	if data, err := os.ReadFile(filepath.Join(rightRoot, "shortcut.txt")); err != nil || string(data) != "the real file" {
		t.Fatalf("the link did not arrive as a copy of its target: %q, %v", data, err)
	}
}
