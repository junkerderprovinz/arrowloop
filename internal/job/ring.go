package job

import (
	"fmt"
	"path"
	"path/filepath"
	"slices"
	"strconv"
	"strings"

	"github.com/junkerderprovinz/arrowloop/internal/filter"
	"github.com/junkerderprovinz/arrowloop/internal/plan"
)

// ringSteps bounds how many places the files of one side are followed to.
// Real configurations settle after a few; the bound only stops a pathological
// one from holding up the start.
const ringSteps = 4096

// A spot is a folder rel, slash-separated, below side number side.
type spot struct {
	side int
	rel  string
}

// A flow is one direction a job carries files in.
type flow struct {
	job      int
	from, to int
	exclude  *filter.Set
}

// A carry is one flow a walk took: the files of origin, a folder below the
// side the walk started at, lay at base below the flow's source.
type carry struct {
	flow
	origin, base string
}

type rings struct {
	places []place
	flows  []flow
	// near holds for each side the flows whose source is that side, lies
	// inside it or holds it. Only those can take its files along, and finding
	// them once spares each walk a look at every flow on every step.
	near [][]int
}

// refuseRings refuses the jobs that between them carry the files of a folder
// into a folder inside it. Each such job may have its sides apart: A syncing
// X with Y and B syncing Y with X/sub carry Y into X/sub and on into Y/sub,
// one folder deeper on every round of runs.
func (c *Config) refuseRings(excludes []*filter.Set) {
	var r rings
	for i, j := range c.Jobs {
		if j.refused != nil || j.Left == "" || j.Right == "" {
			continue
		}
		left, errL := locate(j.Left)
		right, errR := locate(j.Right)
		if errL != nil || errR != nil {
			continue
		}
		l, rt := r.add(left), r.add(right)
		d := plan.ParseDirection(j.Direction)
		if d != plan.RightToLeft {
			r.flows = append(r.flows, flow{job: i, from: l, to: rt, exclude: excludes[i]})
		}
		if d != plan.LeftToRight {
			r.flows = append(r.flows, flow{job: i, from: rt, to: l, exclude: excludes[i]})
		}
	}
	r.findNear()
	for start := range r.places {
		jobs := r.ringFrom(start)
		if jobs == nil {
			continue
		}
		quoted := make([]string, len(jobs))
		for k, i := range jobs {
			quoted[k] = strconv.Quote(c.Jobs[i].Name)
		}
		err := fmt.Errorf("jobs %s carry files in a ring back into a folder inside the one they came from, so every round of runs would nest them one folder deeper; pick folders apart, or keep the inner folder out of one of the jobs with an exclusion", strings.Join(quoted, ", "))
		for _, i := range jobs {
			if c.Jobs[i].refused == nil {
				c.Jobs[i].refused = err
			}
		}
	}
}

// findNear fills near, looking at each pair of sides once.
func (r *rings) findNear() {
	leaving := make([][]int, len(r.places))
	for k, f := range r.flows {
		leaving[f.from] = append(leaving[f.from], k)
	}
	r.near = make([][]int, len(r.places))
	for a := range r.places {
		r.near[a] = append(r.near[a], leaving[a]...)
		for b := a + 1; b < len(r.places); b++ {
			if r.related(a, b) {
				r.near[a] = append(r.near[a], leaving[b]...)
				r.near[b] = append(r.near[b], leaving[a]...)
			}
		}
	}
	// A walk tries the flows in the order of the jobs, whichever side it is at.
	for _, n := range r.near {
		slices.Sort(n)
	}
}

// related reports whether one of two sides lies inside the other or is it.
func (r *rings) related(a, b int) bool {
	pa, pb := r.places[a], r.places[b]
	if pa.local == "" || pb.local == "" {
		_, in := r.holds(a, b)
		_, out := r.holds(b, a)
		return in || out
	}
	rel, err := filepath.Rel(pa.local, pb.local)
	if err != nil {
		return false
	}
	// b lies below a, or the way to it only climbs out of a.
	steps := strings.Split(rel, string(filepath.Separator))
	return steps[0] != ".." || !slices.ContainsFunc(steps, func(s string) bool { return s != ".." })
}

// add keeps a side's place, a folder on this machine by the spelling the disk
// agrees on, so that comparing two of them needs no look at the disk.
func (r *rings) add(p place) int {
	if p.local != "" {
		p.local = resolved(p.local)
	}
	r.places = append(r.places, p)
	return len(r.places) - 1
}

// ringFrom follows the files of side start through the flows and returns the
// jobs that carry some of them into a folder inside the one they left, or nil.
func (r *rings) ringFrom(start int) []int {
	type walk struct {
		origin string
		at     spot
		took   []carry
	}
	queue := []walk{{at: spot{side: start}}}
	seen := map[[2]spot]bool{{{side: start}, {side: start}}: true}
	for len(queue) > 0 && len(seen) < ringSteps {
		w := queue[0]
		queue = queue[1:]
		for _, k := range r.near[w.at.side] {
			f := r.flows[k]
			c := carry{flow: f, origin: w.origin}
			if base, ok := r.under(f.from, w.at); ok {
				if base != "" && keptOut(f.exclude, base) {
					continue
				}
				c.base = base
			} else if below, ok := r.above(w.at, f.from); ok {
				// Only the files inside the flow's source go on.
				c.origin = path.Join(w.origin, below)
			} else {
				continue
			}
			next := walk{origin: c.origin, at: spot{side: f.to, rel: c.base}, took: append(slices.Clone(w.took), c)}
			if inner, ok := r.inside(start, next.origin, next.at); ok && carried(next.took, path.Join(next.origin, inner)) {
				jobs := make([]int, len(next.took))
				for k, t := range next.took {
					jobs[k] = t.job
				}
				slices.Sort(jobs)
				return slices.Compact(jobs)
			}
			key := [2]spot{{side: start, rel: next.origin}, next.at}
			if !seen[key] {
				seen[key] = true
				queue = append(queue, next)
			}
		}
	}
	return nil
}

// carried reports whether every flow of a walk takes the folder rel, below the
// side the walk started at, along. An exclusion of it in any of them breaks
// the ring.
func carried(took []carry, rel string) bool {
	for _, c := range took {
		within := rel
		if c.origin != "" {
			within = strings.TrimPrefix(rel, c.origin+"/")
		}
		if keptOut(c.exclude, path.Join(c.base, within)) {
			return false
		}
	}
	return true
}

// inside reports whether the folder at lies strictly inside the folder origin
// below side start, and where.
func (r *rings) inside(start int, origin string, at spot) (string, bool) {
	rel, ok := r.under(start, at)
	if !ok {
		return "", false
	}
	if origin == "" {
		return rel, rel != ""
	}
	return strings.CutPrefix(rel, origin+"/")
}

// under reports whether folder x lies inside side s or is it, and where.
func (r *rings) under(s int, x spot) (string, bool) {
	if h, ok := r.holds(s, x.side); ok {
		return path.Join(h, x.rel), true
	}
	if h, ok := r.holds(x.side, s); ok {
		if x.rel == h {
			return "", true
		}
		return strings.CutPrefix(x.rel, h+"/")
	}
	return "", false
}

// above reports whether side s lies strictly inside folder x, and where.
func (r *rings) above(x spot, s int) (string, bool) {
	h, ok := r.holds(x.side, s)
	if !ok || h == "" {
		return "", false
	}
	if x.rel == "" {
		return h, true
	}
	return strings.CutPrefix(h, x.rel+"/")
}

// holds reports whether side b lies inside side a or is it, and where.
func (r *rings) holds(a, b int) (string, bool) {
	pa, pb := r.places[a], r.places[b]
	if pa.local == "" && pb.local == "" {
		if same, known := pa.match(pb); same && known {
			return "", true
		}
		return pa.holds(pb)
	}
	if pa.local == "" || pb.local == "" {
		return "", false
	}
	rel, err := filepath.Rel(pa.local, pb.local)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return "", false
	}
	if rel == "." {
		return "", true
	}
	return filepath.ToSlash(rel), true
}
