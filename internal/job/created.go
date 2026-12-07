package job

import (
	"strings"
	"time"
)

// A job's creation time is the engine's to set. A job new to the file is
// dated when it is saved, so a copy that carries its original's date gets a
// date of its own. A job from before the field existed is dated by the file's
// last change, the latest it can have been made, and Backdate moves that to
// its first run where the history still holds an earlier one.

func dated(s string) bool {
	_, err := time.Parse(time.RFC3339, s)
	return err == nil
}

func stamp(t time.Time) string { return t.UTC().Truncate(time.Second).Format(time.RFC3339) }

// giveCreated dates every job without a creation time by written, when the
// file last changed, and reports whether it dated any.
func (c *Config) giveCreated(written time.Time) bool {
	for i := range c.Jobs {
		j := &c.Jobs[i]
		if dated(j.Created) {
			continue
		}
		j.Created = stamp(written)
		if c.guessed == nil {
			c.guessed = map[string]bool{}
		}
		c.guessed[j.ID] = true
	}
	return len(c.guessed) > 0
}

// settleCreated writes into doc the creation time each job already has, and
// now for a job neither c nor the file on disk held before, whatever the
// client sent. c comes first, since the dates Backdate moved are in it alone
// until this write.
func (c *Config) settleCreated(doc map[string]any, onDisk *Config, now time.Time) {
	for _, j := range docJobs(doc) {
		created := stamp(now)
		for _, from := range []*Config{c, onDisk} {
			if was, ok := from.Find(idOf(j)); ok && was.ID == idOf(j) && dated(was.Created) {
				created = was.Created
				break
			}
		}
		for k := range j {
			if strings.EqualFold(k, "created") {
				delete(j, k)
			}
		}
		j["created"] = created
	}
}

// Backdate moves the date of each job load dated by the file to its first
// run, from first by id or by name, where that came earlier, and writes the
// dates back. A file that cannot be written keeps the dates it has.
func (c *Config) Backdate(first map[string]time.Time, log func(format string, args ...any)) *Config {
	next := *c
	next.Jobs = append([]Job(nil), c.Jobs...)
	moved := false
	for i := range next.Jobs {
		j := &next.Jobs[i]
		if !c.guessed[j.ID] {
			continue
		}
		run, ok := first[j.ID]
		if !ok {
			run, ok = first[j.Name]
		}
		at, err := time.Parse(time.RFC3339, j.Created)
		if !ok || err != nil || !run.Before(at) {
			continue
		}
		j.Created = stamp(run)
		moved = true
	}
	if !moved {
		return c
	}
	saved, err := next.save(func(map[string]any) {})
	if err != nil {
		log("the jobs keep the dates of the configuration file: %v", err)
		return c
	}
	return saved
}
