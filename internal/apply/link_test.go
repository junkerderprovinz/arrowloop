package apply

import (
	"bytes"
	"cmp"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/junkerderprovinz/parleyport/kit/group"
	rclonefs "github.com/rclone/rclone/fs"
	"github.com/rclone/rclone/fs/accounting"
	"github.com/rclone/rclone/fs/config"
	"github.com/rclone/rclone/fs/config/configmap"
	"github.com/rclone/rclone/fs/fserrors"

	"github.com/junkerderprovinz/arrowloop/internal/failure"
	"github.com/junkerderprovinz/arrowloop/internal/peerfs"
	"github.com/junkerderprovinz/arrowloop/internal/plan"
	"github.com/junkerderprovinz/arrowloop/internal/scan"
)

// flaky is a destination across a network that goes away, an SFTP host unless
// kind names another backend. While it is down it answers nothing. A stalled
// upload takes its first bytes and then nothing more, as a connection that
// died without a word, and only lets go once it is given up. With holds set,
// an upload reads its first chunk and then takes that long to send it before
// it reads on, as a backend that uploads in chunks does.
type flaky struct {
	rclonefs.Fs
	kind   string
	down   atomic.Bool
	stalls atomic.Int32
	puts   atomic.Int32
	refuse error
	holds  time.Duration
}

var errNoNetwork = errors.New("dial tcp 192.0.2.7:22: connect: network is unreachable")

func (f *flaky) Name() string { return cmp.Or(f.kind, "sftp") }

func (f *flaky) Features() *rclonefs.Features {
	ft := *f.Fs.Features()
	ft.Copy, ft.Move = nil, nil
	return &ft
}

func (f *flaky) NewObject(ctx context.Context, remote string) (rclonefs.Object, error) {
	if f.down.Load() {
		return nil, errNoNetwork
	}
	return f.Fs.NewObject(ctx, remote)
}

func (f *flaky) List(ctx context.Context, dir string) (rclonefs.DirEntries, error) {
	if f.down.Load() {
		return nil, errNoNetwork
	}
	return f.Fs.List(ctx, dir)
}

func (f *flaky) Put(ctx context.Context, in io.Reader, src rclonefs.ObjectInfo, options ...rclonefs.OpenOption) (rclonefs.Object, error) {
	f.puts.Add(1)
	switch {
	case f.refuse != nil:
		return nil, f.refuse
	case f.down.Load():
		return nil, errNoNetwork
	case f.stalls.Add(-1) >= 0:
		_, _ = io.CopyN(io.Discard, in, 4)
		<-ctx.Done()
		return nil, ctx.Err()
	case f.holds > 0:
		chunk := make([]byte, src.Size()/2)
		if _, err := io.ReadFull(in, chunk); err != nil {
			return nil, err
		}
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(f.holds):
		}
		in = io.MultiReader(bytes.NewReader(chunk), in)
	}
	return f.Fs.Put(ctx, in, src, options...)
}

// quickly shortens every wait the run makes for a connection, so a test of an
// outage takes moments.
func quickly(t *testing.T) {
	t.Helper()
	was := struct {
		stall time.Duration
		pause time.Duration
		waits []time.Duration
	}{stallAfter, retryPause, reconnectWaits}
	stallAfter, retryPause = 300*time.Millisecond, time.Millisecond
	reconnectWaits = []time.Duration{10 * time.Millisecond, 10 * time.Millisecond, 10 * time.Millisecond}
	t.Cleanup(func() { stallAfter, retryPause, reconnectWaits = was.stall, was.pause, was.waits })
}

// films writes n files on the left and the plan that copies them right.
func (j *copyJob) films(t *testing.T, n int) *plan.Plan {
	t.Helper()
	p := &plan.Plan{}
	for i := range n {
		name := fmt.Sprintf("film-%02d.mkv", i)
		writeAt(t, filepath.Join(j.left, name), strings.Repeat("frame ", 16), j.stamp)
		p.Actions = append(p.Actions, plan.Action{
			Kind: plan.Copy, Path: name, Src: plan.Left, Dst: plan.Right, SrcPath: name, DstPath: name,
			LeftNow: &scan.Entry{Path: name, Size: 96, Mod: j.stamp},
		})
	}
	return p
}

// connection is the run's lines about its connection, by code.
func connection(res Result) []string {
	var codes []string
	for _, e := range res.Entries {
		if e.Kind == KindConnection {
			codes = append(codes, e.Code)
		}
	}
	return codes
}

func skips(res Result) int {
	n := 0
	for _, e := range res.Entries {
		if e.Kind == "skip" {
			n++
		}
	}
	return n
}

// listening flips the network back on once the run says it tries for the
// time given.
type listening struct {
	back  int
	dst   *flaky
	tries int
}

func (l *listening) Starting(int)                                 {}
func (l *listening) Did(string, string, string, string, int, int) {}
func (l *listening) Logged(e Entry) {
	if e.Code == "connectionRetry" {
		l.tries++
		if l.tries == l.back {
			l.dst.down.Store(false)
		}
	}
}

func TestATransferThatStopsMovingIsGivenUpAndSentAgain(t *testing.T) {
	quickly(t)
	j := newCopyJob(t)
	dst := &flaky{Fs: j.ends.Right}
	dst.stalls.Store(1)
	j.ends.Right = dst
	ctx := accounting.WithStatsGroup(context.Background(), t.Name())

	started := time.Now()
	res, err := j.run(ctx, j.films(t, 1))
	if err != nil {
		t.Fatalf("run: %v", err)
	}
	if !j.recorded(t, "film-00.mkv") {
		t.Errorf("the file never arrived: %+v", res.Entries)
	}
	if got := strings.Join(connection(res), " "); got != "connectionLost connectionRetry connectionBack" {
		t.Errorf("the log says %q about the connection", got)
	}
	if waited := time.Since(started); waited > 10*time.Second {
		t.Errorf("took %v to give up a transfer that stopped moving", waited)
	}
}

func TestAnUploadSentInChunksIsNotGivenUpWhileAChunkIsOnItsWay(t *testing.T) {
	quickly(t)
	j := newCopyJob(t)
	dst := &flaky{Fs: j.ends.Right, kind: "drive", holds: 3 * stallAfter}
	j.ends.Right = dst
	ctx := accounting.WithStatsGroup(context.Background(), t.Name())

	res, err := j.run(ctx, j.films(t, 1))
	if err != nil {
		t.Fatalf("run: %v", err)
	}
	if !j.recorded(t, "film-00.mkv") {
		t.Errorf("the file never arrived: %+v", res.Entries)
	}
	if got := connection(res); len(got) != 0 || dst.puts.Load() != 1 {
		t.Errorf("a slow chunk was taken for a lost connection: %v after %d uploads", got, dst.puts.Load())
	}
}

func TestOnlyADestinationThatSendsWhatItReadsIsWatched(t *testing.T) {
	sections := map[string]string{"nas": "sftp", "photos": "drive", "paired": peerfs.Name, "bucket": "s3"}
	for name, kind := range sections {
		config.FileSetValue(name, "type", kind)
	}
	t.Cleanup(func() {
		for name := range sections {
			config.LoadedData().DeleteSection(name)
		}
	})
	j := newCopyJob(t)
	for name, want := range map[string]bool{
		"nas": true, "paired": true, "sftp{4b2e}": true, "ftp": true, "smb": true, "local": true,
		"photos": false, "bucket": false, "onedrive": false, "dropbox{19af}": false, "b2": false,
	} {
		if got := streams(&flaky{Fs: j.ends.Right, kind: name}); got != want {
			t.Errorf("a destination named %q is watched: %v, want %v", name, got, want)
		}
	}
}

func TestARunWaitsForTheConnectionAndCarriesOnOnceItIsBack(t *testing.T) {
	quickly(t)
	j := newCopyJob(t)
	dst := &flaky{Fs: j.ends.Right}
	dst.down.Store(true)
	j.ends.Right = dst
	watcher := &listening{back: 2, dst: dst}

	res, err := RunWatched(context.Background(), j.ends, j.db, j.films(t, 12), plan.Options{ModWindow: 2 * time.Second, Transfers: 4}, watcher)
	if err != nil {
		t.Fatalf("run: %v", err)
	}
	if res.Copied != 12 || skips(res) != 0 {
		t.Errorf("copied %d of 12 and left %d for later", res.Copied, skips(res))
	}
	if got := strings.Join(connection(res), " "); got != "connectionLost connectionRetry connectionRetry connectionBack" {
		t.Errorf("the log says %q about the connection", got)
	}
}

func TestARunStopsOnceTheConnectionStaysAway(t *testing.T) {
	quickly(t)
	j := newCopyJob(t)
	dst := &flaky{Fs: j.ends.Right}
	dst.down.Store(true)
	j.ends.Right = dst

	res, err := Run(context.Background(), j.ends, j.db, j.films(t, 20), plan.Options{ModWindow: 2 * time.Second, Transfers: 4})
	var lost *LostError
	if !errors.As(err, &lost) || lost.Side != plan.Right {
		t.Fatalf("run = %v, want the right side lost", err)
	}
	if f := failure.Of(err.Error()); f == nil || f.Code != failure.Unreachable || f.Params["side"] != "right" {
		t.Errorf("%q reads as %+v, want the right side out of reach", err, f)
	}
	if n := skips(res); n != 0 {
		t.Errorf("the run reported %d files as failed, each for the same lost connection", n)
	}
	want := "connectionLost " + strings.Repeat("connectionRetry ", len(reconnectWaits)) + "connectionGone"
	if got := strings.Join(connection(res), " "); got != want {
		t.Errorf("the log says %q about the connection, want %q", got, want)
	}
}

func TestAFailureTheBackendCallsFatalStopsTheRunAtTheFirstFile(t *testing.T) {
	quickly(t)
	j := newCopyJob(t)
	limit := errors.New("the relay has carried all it allows for this group today")
	dst := &flaky{Fs: j.ends.Right, refuse: fserrors.FatalError(limit)}
	j.ends.Right = dst

	res, err := Run(context.Background(), j.ends, j.db, j.films(t, 20), plan.Options{ModWindow: 2 * time.Second, Transfers: 1})
	if !errors.Is(err, limit) {
		t.Fatalf("run = %v, want the backend's own reason", err)
	}
	if n := dst.puts.Load(); n != 1 {
		t.Errorf("tried %d uploads after the first said none would go", n)
	}
	if n := skips(res); n != 0 {
		t.Errorf("the run reported %d files as failed", n)
	}
}

func TestAFileTheServerRefusesIsStillLeftForLater(t *testing.T) {
	quickly(t)
	j := newCopyJob(t)
	dst := &flaky{Fs: j.ends.Right, refuse: os.ErrPermission}
	j.ends.Right = dst

	res, err := Run(context.Background(), j.ends, j.db, j.films(t, 3), plan.Options{ModWindow: 2 * time.Second, Transfers: 1})
	if err != nil {
		t.Fatalf("run: %v", err)
	}
	if n := skips(res); n != 3 {
		t.Errorf("left %d of 3 refused files for later", n)
	}
	if got := connection(res); len(got) != 0 {
		t.Errorf("a refusal was taken for a lost connection: %v", got)
	}
}

// gonePeer is a group whose only member has just left the network: every way
// to it fails as the group words a route that is no longer there.
type gonePeer struct{}

func (gonePeer) Call(context.Context, string, string, string, []byte) (int, []byte, error) {
	return 0, nil, fmt.Errorf("%w", group.ErrUnreachable)
}

func (gonePeer) Stream(context.Context, string, string) (int, io.ReadCloser, error) {
	return 0, nil, fmt.Errorf("%w", group.ErrUnreachable)
}

func (gonePeer) Upload(context.Context, string, string, io.Reader, int64) (int, []byte, error) {
	return 0, nil, fmt.Errorf("%w", group.ErrUnreachable)
}

func TestARunStopsOnceAPairedDeviceStaysAway(t *testing.T) {
	quickly(t)
	peerfs.Use(func() peerfs.Peer { return gonePeer{} })
	t.Cleanup(func() { peerfs.Use(nil) })
	j := newCopyJob(t)
	right, err := peerfs.NewFs(context.Background(), "paired", "", configmap.Simple{"member": "phone", "share": "photos"})
	if err != nil {
		t.Fatalf("paired device: %v", err)
	}
	j.ends.Right = right

	res, err := Run(context.Background(), j.ends, j.db, j.films(t, 5), plan.Options{ModWindow: 2 * time.Second, Transfers: 2})
	var lost *LostError
	if !errors.As(err, &lost) || lost.Side != plan.Right {
		t.Errorf("run = %v, want the right side lost", err)
	}
	if n := skips(res); n != 0 {
		t.Errorf("the run reported %d files as failed, each for the same lost connection", n)
	}
}

func TestARunBetweenTwoServersNamesTheOneThatWentAway(t *testing.T) {
	quickly(t)
	j := newCopyJob(t)
	src := &flaky{Fs: j.ends.Left}
	src.down.Store(true)
	j.ends.Left = src
	j.ends.Right = &flaky{Fs: j.ends.Right, kind: "drive"}

	res, err := Run(context.Background(), j.ends, j.db, j.films(t, 3), plan.Options{ModWindow: 2 * time.Second, Transfers: 1})
	var lost *LostError
	if !errors.As(err, &lost) || lost.Side != plan.Left {
		t.Fatalf("run = %v, want the left side lost", err)
	}
	for _, e := range res.Entries {
		if e.Kind == KindConnection && e.Side != "left" {
			t.Errorf("a line about the connection names the %s side: %+v", e.Side, e)
		}
	}
}
