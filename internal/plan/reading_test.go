package plan

import (
	"context"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/rclone/rclone/fs"
	"github.com/rclone/rclone/fs/config/obscure"
	"github.com/rclone/rclone/fs/object"

	_ "github.com/rclone/rclone/backend/crypt"
	_ "github.com/rclone/rclone/backend/local"

	"github.com/junkerderprovinz/arrowloop/internal/scan"
)

// heard collects what a comparison reports, from any goroutine.
type heard struct {
	mu   sync.Mutex
	list []scan.Reading
}

func (h *heard) watch(r scan.Reading) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.list = append(h.list, r)
}

func (h *heard) summing() []scan.Reading {
	h.mu.Lock()
	defer h.mu.Unlock()
	var out []scan.Reading
	for _, r := range h.list {
		if r.Summing {
			out = append(out, r)
		}
	}
	return out
}

func TestComparingReportsEachFileAndThenTheEnd(t *testing.T) {
	side := scan.Side{
		"a.txt": live("a.txt", 1, 0),
		"b.txt": live("b.txt", 2, 0),
		"c.txt": live("c.txt", 3, 0),
	}
	h := &heard{}
	ctx := scan.WithWatch(context.Background(), h.watch)

	if _, err := Build(ctx, listing(side), listing(side), nil, noQuiet()); err != nil {
		t.Fatal(err)
	}

	want := []scan.Reading{
		{Stage: scan.StageCompare, Done: 0, Total: 3, Path: "a.txt"},
		{Stage: scan.StageCompare, Done: 1, Total: 3, Path: "b.txt"},
		{Stage: scan.StageCompare, Done: 2, Total: 3, Path: "c.txt"},
		{Stage: scan.StageCompare, Done: 3, Total: 3},
	}
	if len(h.list) != len(want) {
		t.Fatalf("heard %+v, want %+v", h.list, want)
	}
	for i := range want {
		if h.list[i] != want[i] {
			t.Errorf("reading %d is %+v, want %+v", i, h.list[i], want[i])
		}
	}
}

// sideWith writes song.flac dated at mod through the remote open makes of a
// new folder, and lists that side.
func sideWith(t *testing.T, content string, mod time.Time, open func(dir string) string) *scan.Listing {
	t.Helper()
	f, err := fs.NewFs(context.Background(), open(t.TempDir()))
	if err != nil {
		t.Fatalf("fs: %v", err)
	}
	obj, err := f.Put(context.Background(), strings.NewReader(content), object.NewStaticObjectInfo("song.flac", mod, int64(len(content)), true, nil, f))
	if err != nil {
		t.Fatalf("put: %v", err)
	}
	if err := obj.SetModTime(context.Background(), mod); err != nil {
		t.Fatalf("set time: %v", err)
	}
	l, err := scan.List(context.Background(), f, scan.Options{})
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	return l
}

func plainFolder(dir string) string { return dir }

func encrypted(dir string) string {
	return ":crypt,remote='" + dir + "',password='" + obscure.MustObscure("secret") + "':"
}

// Two copies of one file that met for the first time with different times
// leave only their checksums to tell them apart.
func TestComparingNamesAFileItReadsForAChecksum(t *testing.T) {
	left := sideWith(t, "AAAA", base, plainFolder)
	right := sideWith(t, "AAAA", base.Add(time.Hour), plainFolder)
	h := &heard{}
	ctx := scan.WithWatch(context.Background(), h.watch)

	p, err := Build(ctx, left, right, nil, noQuiet())
	if err != nil {
		t.Fatal(err)
	}
	if len(p.Agreed) != 1 {
		t.Errorf("the plan is %+v, want the pair agreed by checksum", p)
	}
	got := h.summing()
	if len(got) != 2 {
		t.Fatalf("heard %+v while reading checksums, want one reading for each side", got)
	}
	for _, r := range got {
		if r.Stage != scan.StageCompare || r.Path != "song.flac" || r.Done != 0 || r.Total != 1 {
			t.Errorf("a checksum was announced as %+v, want song.flac as the first of one file compared", r)
		}
	}
}

func TestAPairIsNotReadWhenOneSideKeepsNoChecksum(t *testing.T) {
	left := sideWith(t, "AAAA", base, plainFolder)
	right := sideWith(t, "AAAA", base.Add(time.Hour), encrypted)
	h := &heard{}
	ctx := scan.WithWatch(context.Background(), h.watch)

	p, err := Build(ctx, left, right, nil, noQuiet())
	if err != nil {
		t.Fatal(err)
	}
	if got := h.summing(); len(got) != 0 {
		t.Errorf("read %+v for a checksum the other side could never match", got)
	}
	if len(p.Actions) != 1 || p.Actions[0].Kind != Conflict {
		t.Errorf("the plan is %+v, want the pair a conflict by size and time", p)
	}
}
