package job

import (
	"strings"
	"testing"
)

// A target inside its own source is copied into itself on every run, one
// folder deeper each time.
func TestASideInsideTheOtherIsRefused(t *testing.T) {
	for _, c := range []struct {
		name        string
		left, right string
		inner       string
	}{
		{"the target in a folder of the source", "/storage/emulated/0", "/storage/emulated/0/ALZiel", "ALZiel"},
		{"the source in a folder of the target", "/fotos/2026", "/fotos", "2026"},
		{"a few folders down", "/fotos", "/fotos/2026/sommer/", "2026/sommer"},
		{"the root of the filesystem", "/", "/sicherung", "sicherung"},
	} {
		t.Run(c.name, func(t *testing.T) {
			err := loadWithSides(t, c.left, c.right)
			if err == nil || !strings.Contains(err.Error(), "inside the other side") {
				t.Fatalf("left=%q right=%q was not refused: %v", c.left, c.right, err)
			}
			if !strings.Contains(err.Error(), "keep "+c.inner+" out") {
				t.Errorf("the refusal does not name the folder to keep out, %q: %v", c.inner, err)
			}
		})
	}
}

func TestSidesThatOnlyShareABeginningAreApart(t *testing.T) {
	for _, c := range []struct{ left, right string }{
		{"/fotos", "/fotos-alt"},
		{"/fotos/2026", "/fotos/2025"},
		{"/fotos", "/sicherung"},
	} {
		if err := loadWithSides(t, c.left, c.right); err != nil {
			t.Errorf("left=%q right=%q was refused: %v", c.left, c.right, err)
		}
	}
}

// Excluding the inner folder is how such a job is made to work, since the
// outer side then never lists it.
func TestAnExclusionOfTheInnerSideLetsTheJobRun(t *testing.T) {
	for _, filter := range []string{
		`"exclude":["ALZiel/"]`,
		`"exclude":["/ALZiel"]`,
		`"exclude":["ALZiel"]`,
		`"exclude":["/ALZiel/**"]`,
		`"include":["DCIM/**"]`,
		`"excludeSets":["ziel"]`,
	} {
		cfg := loadBody(t, `{"excludeSets":{"ziel":["ALZiel/"]},"jobs":[{"name":"Handy","left":"/storage/emulated/0","right":"/storage/emulated/0/ALZiel",`+filter+`,"state":"state/x.db"}]}`)
		j, _ := cfg.Find("Handy")
		if err := j.Refused(); err != nil {
			t.Errorf("with %s the job was refused: %v", filter, err)
		}
	}
}

// The scan never opens an excluded folder, so whatever lies below it is out
// of sight as well.
func TestAnExcludedParentKeepsADeeperSideOut(t *testing.T) {
	cfg := loadBody(t, `{"jobs":[{"name":"Fotos","left":"/fotos","right":"/fotos/2026/sommer","exclude":["2026/"],"state":"state/x.db"}]}`)
	j, _ := cfg.Find("Fotos")
	if err := j.Refused(); err != nil {
		t.Errorf("a side below an excluded folder was refused: %v", err)
	}
}

func TestAnExclusionOfSomethingElseStillRefuses(t *testing.T) {
	cfg := loadBody(t, `{"jobs":[{"name":"Handy","left":"/storage/emulated/0","right":"/storage/emulated/0/ALZiel","exclude":["*.tmp","Android/"],"state":"state/x.db"}]}`)
	j, _ := cfg.Find("Handy")
	if err := j.Refused(); err == nil || !strings.Contains(err.Error(), "inside the other side") {
		t.Errorf("a job whose exclusions leave the inner side in was not refused: %v", err)
	}
}

func TestASaveThatPutsOneSideInsideTheOtherIsRefused(t *testing.T) {
	cfg := loadBody(t, `{"jobs":[{"name":"Handy","left":"/storage/emulated/0/DCIM","right":"/storage/emulated/0/ALZiel","state":"state/x.db"}]}`)
	jobs, err := cfg.JobsAsMaps()
	if err != nil {
		t.Fatal(err)
	}
	jobs[0]["left"] = "/storage/emulated/0"
	if _, err := cfg.SaveJobs(jobs); err == nil || !strings.Contains(err.Error(), "inside the other side") {
		t.Errorf("a save that puts the target inside the source went through: %v", err)
	}
}
