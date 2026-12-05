package job_test

import (
	"strings"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/job"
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

func TestAColourMixedOutsideThePaletteIsKept(t *testing.T) {
	cfg, err := load(t, strings.Replace(groupedJobs, `"color":"teal"`, `"color":"#C0398A"`, 1))
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Groups[0].Color != "#C0398A" {
		t.Errorf("the group's colour is %q", cfg.Groups[0].Color)
	}
}

func TestAColourThatIsNeitherANameNorAHexIsRefused(t *testing.T) {
	_, err := load(t, strings.Replace(groupedJobs, `"color":"magenta"`, `"color":"#ff00"`, 1))
	if err == nil || !strings.Contains(err.Error(), "Notes") {
		t.Fatalf("a job with a short hex colour loaded: %v", err)
	}
	_, err = load(t, strings.Replace(groupedJobs, `"color":"teal"`, `"color":"beige"`, 1))
	if err == nil || !strings.Contains(err.Error(), "Backup") {
		t.Fatalf("a group with an unknown colour name loaded: %v", err)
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

func TestMovingAJobIntoAGroupKeepsTheRestOfTheFile(t *testing.T) {
	cfg, err := load(t, groupedJobs)
	if err != nil {
		t.Fatal(err)
	}
	photos := cfg.Groups[1]
	next, err := cfg.SaveGroups(
		[]job.Group{{ID: "backup", Name: "Backup", Color: "teal"}, photos},
		[]job.Placed{{Job: "Notes", Group: photos.ID}, {Job: "SSD to HDD", Group: "backup"}, {Job: "HDD to cloud", Group: "backup"}, {Job: "Music"}})
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, j := range next.Jobs {
		names = append(names, j.Name+"/"+next.GroupOf(j))
	}
	want := "Notes/" + photos.ID + ", SSD to HDD/backup, HDD to cloud/backup, Music/"
	if got := strings.Join(names, ", "); got != want {
		t.Errorf("the list is %s, want %s", got, want)
	}
	if notes, _ := next.Find("loose"); notes.Color != "magenta" {
		t.Errorf("Notes lost its colour: %q", notes.Color)
	}
}

func TestDeletingAGroupLeavesItsJobs(t *testing.T) {
	cfg, err := load(t, groupedJobs)
	if err != nil {
		t.Fatal(err)
	}
	next, err := cfg.SaveGroups(nil, []job.Placed{{Job: "HDD to cloud"}, {Job: "Notes"}, {Job: "SSD to HDD"}, {Job: "Music"}})
	if err != nil {
		t.Fatal(err)
	}
	if len(next.Groups) != 0 || len(next.Jobs) != 4 {
		t.Fatalf("got %d groups and %d jobs", len(next.Groups), len(next.Jobs))
	}
	if ssd, _ := next.Find("ssd"); ssd.Group != "" {
		t.Errorf("SSD to HDD still names group %q", ssd.Group)
	}
}

func TestAddingAGroupLeavesTheJobsAndTheirOrderAlone(t *testing.T) {
	cfg, err := load(t, strings.Replace(groupedJobs, `"keepJobOrder": true,`, ``, 1))
	if err != nil {
		t.Fatal(err)
	}
	next, err := cfg.SaveGroups(append(cfg.Groups, job.Group{ID: "music", Name: "Music"}), nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(next.Groups) != 3 {
		t.Fatalf("got %d groups", len(next.Groups))
	}
	if strings.Contains(string(next.Raw()), "keepJobOrder") {
		t.Error("adding a group made the job order the person's own")
	}
	if ssd, _ := next.Find("ssd"); ssd.Group != "backup" {
		t.Errorf("SSD to HDD is in %q", ssd.Group)
	}
}
