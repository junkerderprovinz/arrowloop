package apply

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/plan"
	"github.com/junkerderprovinz/arrowloop/internal/scan"
	"github.com/junkerderprovinz/arrowloop/internal/state"
)

// The progress total has to be what the run will report, and a move reports
// twice.
func TestAMoveCountsAsTheTwoStepsItReports(t *testing.T) {
	cases := []struct {
		name string
		p    plan.Plan
		want int
	}{
		{
			name: "a copy is one",
			p:    plan.Plan{Actions: []plan.Action{{Kind: plan.Copy}}},
			want: 1,
		},
		{
			name: "a relocate is two: the copy, then the source going",
			p:    plan.Plan{Actions: []plan.Action{{Kind: plan.Relocate}}},
			want: 2,
		},
		{
			name: "a relocate the destination already holds is one: the source going",
			p:    plan.Plan{Actions: []plan.Action{{Kind: plan.Relocate, Arrived: true}}},
			want: 1,
		},
		{
			name: "a delete is one",
			p:    plan.Plan{Actions: []plan.Action{{Kind: plan.Delete}}},
			want: 1,
		},
		{
			name: "an agreed file is one, the same as any other line",
			p:    plan.Plan{Agreed: []plan.Action{{Kind: plan.Copy}}},
			want: 1,
		},
		{
			name: "mixed, which is what a real move job looks like",
			p: plan.Plan{
				Actions: []plan.Action{
					{Kind: plan.Relocate},
					{Kind: plan.Relocate},
					{Kind: plan.Copy},
				},
				Agreed: []plan.Action{{Kind: plan.Copy}},
			},
			want: 6,
		},
		{
			// A folder made or removed is a step; a folder merely recorded is
			// not, and neither is one with nowhere to be made.
			name: "folders count only where something happens to them",
			p: plan.Plan{
				Dirs: []plan.DirAction{
					{Kind: plan.MakeDir, DstPath: "neu"},
					{Kind: plan.RecordDir, DstPath: "schon da"},
					{Kind: plan.MakeDir},
				},
			},
			want: 1,
		},
	}

	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := countWork(&c.p); got != c.want {
				t.Errorf("countWork = %d, want %d", got, c.want)
			}
		})
	}
}

// counted remembers where the last step left the count.
type counted struct{ total, done int }

func (p *counted) Starting(total int)                 { p.total = total }
func (p *counted) Did(_, _, _, _ string, done, _ int) { p.done = done }

// A delete that finds no file on the destination only clears the record. That is
// a step like any other, or the run ends short of its total with nothing undone.
func TestClearingARecordMovesTheProgressOn(t *testing.T) {
	j := newCopyJob(t)
	ctx := context.Background()
	for _, key := range []string{"gone.txt", "kept.txt"} {
		if err := j.db.Put(ctx, state.Entry{Path: key, LeftPath: key, RightPath: key}); err != nil {
			t.Fatalf("put: %v", err)
		}
	}
	writeAt(t, filepath.Join(j.left, "kept.txt"), "AAAA", j.stamp)
	p := &plan.Plan{Actions: []plan.Action{
		{Kind: plan.Delete, Path: "gone.txt", Dst: plan.Right, DstPath: "gone.txt"},
		// Gone from the right only, so there is nothing there to delete.
		{Kind: plan.Delete, Path: "kept.txt", Dst: plan.Right, DstPath: "kept.txt",
			LeftNow: &scan.Entry{Path: "kept.txt", Size: 4, Mod: j.stamp}},
	}}

	seen := &counted{}
	if _, err := RunWatched(ctx, j.ends, j.db, p, plan.Options{ModWindow: 2 * time.Second, Transfers: 1}, seen); err != nil {
		t.Fatalf("run: %v", err)
	}
	if j.recorded(t, "gone.txt") || j.recorded(t, "kept.txt") {
		t.Fatal("a record stayed")
	}
	if seen.done != seen.total {
		t.Errorf("the run ended at %d of %d steps", seen.done, seen.total)
	}
}
