package job_test

import (
	"strings"
	"testing"
)

const chainJobs = `{"jobs": [
  {"id":"ssd","name":"SSD to HDD","left":"/ssd","right":"/hdd","state":"ssd.db","then":%s},
  {"id":"hdd","name":"HDD to cloud","left":"/hdd","right":"/cloud","state":"hdd.db","then":%s}
]}`

func chain(first, second string) string {
	q := func(s string) string {
		if s == "" {
			return `""`
		}
		return `"` + s + `"`
	}
	return strings.Replace(strings.Replace(chainJobs, "%s", q(first), 1), "%s", q(second), 1)
}

func TestAJobNamesTheJobThatRunsAfterIt(t *testing.T) {
	cfg, err := load(t, chain("hdd", ""))
	if err != nil {
		t.Fatal(err)
	}
	ssd, _ := cfg.Find("ssd")
	if ssd.Then != "hdd" {
		t.Errorf("then is %q, want hdd", ssd.Then)
	}
}

func TestAJobCannotStartItself(t *testing.T) {
	_, err := load(t, chain("ssd", ""))
	if err == nil || !strings.Contains(err.Error(), "SSD to HDD") {
		t.Fatalf("a job that starts itself loaded: %v", err)
	}
}

func TestAChainCannotComeBackRound(t *testing.T) {
	_, err := load(t, chain("hdd", "ssd"))
	if err == nil {
		t.Fatal("two jobs that start each other loaded")
	}
	for _, name := range []string{"SSD to HDD", "HDD to cloud"} {
		if !strings.Contains(err.Error(), name) {
			t.Errorf("the refusal does not name %s: %v", name, err)
		}
	}
}

func TestAChainFindsTheNextJobByName(t *testing.T) {
	_, err := load(t, chain("HDD to cloud", "SSD to HDD"))
	if err == nil {
		t.Fatal("a loop written with names loaded")
	}
}

func TestAJobWhoseNextJobIsGoneStillLoads(t *testing.T) {
	if _, err := load(t, chain("deleted", "")); err != nil {
		t.Fatalf("a job after a deleted one does not load: %v", err)
	}
}
