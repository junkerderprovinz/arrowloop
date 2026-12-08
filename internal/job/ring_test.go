package job

import (
	"path/filepath"
	"strings"
	"testing"
)

// ringJob is one job of a ring test between two folders under dir, written
// with slashes so the cases read the same on every system.
func ringJob(dir, name, left, right, extra string) string {
	return `{"name":"` + name + `","left":` + quote(filepath.Join(dir, filepath.FromSlash(left))) +
		`,"right":` + quote(filepath.Join(dir, filepath.FromSlash(right))) +
		`,"state":"state/` + name + `.db"` + extra + `}`
}

func loadRing(t *testing.T, jobs ...string) *Config {
	t.Helper()
	return loadBody(t, `{"jobs":[`+strings.Join(jobs, ",")+`]}`)
}

func refusedAsRing(cfg *Config, name string) bool {
	j, _ := cfg.Find(name)
	return j.Refused() != nil && strings.Contains(j.Refused().Error(), "one folder deeper")
}

// Each job alone has its sides apart, but between them the files come back
// inside the folder they left, so every round of runs nests the tree again.
func TestJobsThatCopyIntoEachOtherDeeperAreRefused(t *testing.T) {
	dir := t.TempDir()
	for _, c := range []struct {
		name string
		jobs []string
	}{
		{"two two-way jobs", []string{
			ringJob(dir, "a", "x", "y", ""),
			ringJob(dir, "b", "y", "x/sub", "")}},
		{"two backups that feed each other", []string{
			ringJob(dir, "a", "x", "y", `,"direction":"leftToRight"`),
			ringJob(dir, "b", "y", "x/sub", `,"direction":"leftToRight"`)}},
		{"the way back through a parent folder", []string{
			ringJob(dir, "a", "p/x", "y", ""),
			ringJob(dir, "b", "y", "p", "")}},
		{"three jobs", []string{
			ringJob(dir, "a", "x", "y", `,"direction":"leftToRight"`),
			ringJob(dir, "b", "y", "z", `,"direction":"leftToRight"`),
			ringJob(dir, "c", "z", "x/old", `,"direction":"leftToRight"`)}},
	} {
		t.Run(c.name, func(t *testing.T) {
			cfg := loadRing(t, c.jobs...)
			for _, j := range cfg.Jobs {
				if !refusedAsRing(cfg, j.Name) {
					t.Errorf("job %s takes part in the ring and was not refused: %v", j.Name, j.Refused())
				}
			}
		})
	}
}

func TestJobsOverNestedFoldersWithoutARingRun(t *testing.T) {
	dir := t.TempDir()
	for _, c := range []struct {
		name string
		jobs []string
	}{
		{"a phone folder inside a folder that is backed up", []string{
			ringJob(dir, "phone", "data/photos", "phone", ""),
			ringJob(dir, "backup", "data", "nas", `,"direction":"leftToRight"`)}},
		{"a phone folder inside a folder synced both ways", []string{
			ringJob(dir, "phone", "data/photos", "phone", ""),
			ringJob(dir, "nas", "data", "nas", "")}},
		{"a chain that never comes back", []string{
			ringJob(dir, "a", "x", "y", `,"direction":"leftToRight"`),
			ringJob(dir, "b", "y", "x/sub", `,"direction":"rightToLeft"`)}},
		{"the inner folder kept out", []string{
			ringJob(dir, "a", "x", "y", `,"exclude":["sub/"]`),
			ringJob(dir, "b", "y", "x/sub", "")}},
		{"a draft beside a job", []string{
			ringJob(dir, "a", "x", "y", ""),
			`{"name":"b","left":"","right":"","state":"state/b.db"}`}},
	} {
		t.Run(c.name, func(t *testing.T) {
			cfg := loadRing(t, c.jobs...)
			for _, j := range cfg.Jobs {
				if err := j.Refused(); err != nil {
					t.Errorf("job %s was refused: %v", j.Name, err)
				}
			}
		})
	}
}

func TestASaveThatClosesARingIsRefused(t *testing.T) {
	dir := t.TempDir()
	cfg := loadRing(t, ringJob(dir, "a", "x", "y", ""), ringJob(dir, "b", "y", "z", ""))
	jobs, err := cfg.JobsAsMaps()
	if err != nil {
		t.Fatal(err)
	}
	for _, j := range jobs {
		if j["name"] == "b" {
			j["right"] = filepath.Join(dir, "x", "sub")
		}
	}
	if _, err := cfg.SaveJobs(jobs); err == nil || !strings.Contains(err.Error(), "one folder deeper") {
		t.Errorf("a save that closes a ring went through: %v", err)
	}
}
