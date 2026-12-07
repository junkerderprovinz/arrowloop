package job

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// A state database has no column for the job, so a job that shares one
// forgets the other job's files on every run and brings back what was deleted.
func TestTwoJobsKeepingOneRecordAreRefused(t *testing.T) {
	for _, c := range []struct{ name, first, second string }{
		{"the same path", "state/shared.db", "state/shared.db"},
		{"another spelling of it", "state/shared.db", "./state/../state/shared.db"},
	} {
		t.Run(c.name, func(t *testing.T) {
			cfg := loadBody(t, `{"jobs":[
				{"name":"docs","left":"/x","right":"/y","state":"`+c.first+`"},
				{"name":"music","left":"/p","right":"/q","state":"`+c.second+`"},
				{"name":"photos","left":"/f","right":"/g","state":"state/photos.db"}]}`)
			for _, name := range []string{"docs", "music"} {
				j, _ := cfg.Find(name)
				if err := j.Refused(); err == nil || !strings.Contains(err.Error(), "also keeps its record") {
					t.Errorf("%s shares its record and was not refused: %v", name, err)
				}
			}
			if j, _ := cfg.Find("photos"); j.Refused() != nil {
				t.Errorf("a job with a record of its own was refused: %v", j.Refused())
			}
		})
	}
}

func TestARecordReachedThroughALinkIsStillShared(t *testing.T) {
	dir := t.TempDir()
	real := filepath.Join(dir, "records")
	if err := os.MkdirAll(real, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(real, "shared.db"), nil, 0o600); err != nil {
		t.Fatal(err)
	}
	link := filepath.Join(dir, "link")
	if err := os.Symlink(real, link); err != nil {
		t.Skipf("no symlinks here: %v", err)
	}
	cfg := loadBody(t, `{"jobs":[
		{"name":"docs","left":"/x","right":"/y","state":`+quote(filepath.Join(real, "shared.db"))+`},
		{"name":"music","left":"/p","right":"/q","state":`+quote(filepath.Join(link, "shared.db"))+`}]}`)
	j, _ := cfg.Find("music")
	if err := j.Refused(); err == nil || !strings.Contains(err.Error(), "also keeps its record") {
		t.Errorf("a record shared through a link was not refused: %v", err)
	}
}

func TestASaveThatPointsAJobAtAnotherJobsRecordIsRefused(t *testing.T) {
	cfg := loadBody(t, `{"jobs":[
		{"name":"docs","left":"/x","right":"/y","state":"state/docs.db"},
		{"name":"music","left":"/p","right":"/q","state":"state/music.db"}]}`)
	jobs, err := cfg.JobsAsMaps()
	if err != nil {
		t.Fatal(err)
	}
	for _, j := range jobs {
		if j["name"] == "music" {
			j["state"] = cfg.Jobs[0].State
		}
	}
	if _, err := cfg.SaveJobs(jobs); err == nil || !strings.Contains(err.Error(), "also keeps its record") {
		t.Errorf("a save that gives music the record of docs went through: %v", err)
	}
}
