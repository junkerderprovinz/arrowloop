package job_test

import (
	"strings"
	"testing"
)

const groupedJobs = `{"keepJobOrder": true,
  "groups": [{"id":"backup","name":"Backup","color":"teal"}, {"name":"Photos"}],
  "jobs": [
    {"id":"cloud","name":"HDD to cloud","left":"/hdd","right":"/cloud","state":"cloud.db","group":"backup"},
    {"id":"loose","name":"Notes","left":"/notes","right":"/nas","state":"notes.db","color":"magenta"},
    {"id":"ssd","name":"SSD to HDD","left":"/ssd","right":"/hdd","state":"ssd.db","group":"backup"},
    {"id":"gone","name":"Music","left":"/music","right":"/nas","state":"music.db","group":"nowhere"}
  ]}`

func TestAGroupListsItsJobsInTheListsOrder(t *testing.T) {
	cfg, err := load(t, groupedJobs)
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, j := range cfg.InGroup("backup") {
		names = append(names, j.Name)
	}
	if strings.Join(names, ", ") != "HDD to cloud, SSD to HDD" {
		t.Errorf("the group holds %v", names)
	}
}

func TestAGroupWithoutAnIdGetsOne(t *testing.T) {
	cfg, err := load(t, groupedJobs)
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Groups[1].ID == "" || cfg.Groups[1].ID == cfg.Groups[0].ID {
		t.Errorf("the second group's id is %q", cfg.Groups[1].ID)
	}
}

func TestAJobInAGroupThatIsGoneStandsAlone(t *testing.T) {
	cfg, err := load(t, groupedJobs)
	if err != nil {
		t.Fatal(err)
	}
	music, _ := cfg.Find("gone")
	if g := cfg.GroupOf(music); g != "" {
		t.Errorf("Music is in group %q, want none", g)
	}
}

func TestAColourOutsideThePaletteIsRefused(t *testing.T) {
	_, err := load(t, strings.Replace(groupedJobs, `"color":"magenta"`, `"color":"#ff0000"`, 1))
	if err == nil || !strings.Contains(err.Error(), "Notes") {
		t.Fatalf("a job with a colour of its own loaded: %v", err)
	}
	_, err = load(t, strings.Replace(groupedJobs, `"color":"teal"`, `"color":"beige"`, 1))
	if err == nil || !strings.Contains(err.Error(), "Backup") {
		t.Fatalf("a group with a colour of its own loaded: %v", err)
	}
}

func TestAGroupNeedsAName(t *testing.T) {
	_, err := load(t, strings.Replace(groupedJobs, `{"name":"Photos"}`, `{"id":"p"}`, 1))
	if err == nil {
		t.Fatal("a group without a name loaded")
	}
}

func TestTwoGroupsCannotShareAName(t *testing.T) {
	_, err := load(t, strings.Replace(groupedJobs, `{"name":"Photos"}`, `{"name":"Backup"}`, 1))
	if err == nil {
		t.Fatal("two groups called Backup loaded")
	}
}
