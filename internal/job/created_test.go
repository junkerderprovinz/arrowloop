package job_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/job"
)

const datedJobs = `{"jobs": [
  {"id":"photos","name":"Photos","left":"/a","right":"/b","state":"photos.db","created":"2026-03-01T10:00:00Z"},
  {"id":"music","name":"Music","left":"/c","right":"/d","state":"music.db"}
]}`

func loadAt(t *testing.T, body string, written time.Time) (*job.Config, string) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "arrowloop.json")
	if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.Chtimes(path, written, written); err != nil {
		t.Fatal(err)
	}
	cfg, err := job.Load(path)
	if err != nil {
		t.Fatal(err)
	}
	return cfg, path
}

func TestAJobFromBeforeCreationTimesDatesFromTheFile(t *testing.T) {
	written := time.Date(2026, 5, 4, 12, 0, 0, 0, time.UTC)
	cfg, path := loadAt(t, datedJobs, written)
	music, _ := cfg.Find("music")
	if music.Created != "2026-05-04T12:00:00Z" {
		t.Errorf("Music was created %q", music.Created)
	}
	photos, _ := cfg.Find("photos")
	if photos.Created != "2026-03-01T10:00:00Z" {
		t.Errorf("Photos was created %q", photos.Created)
	}
	data, _ := os.ReadFile(path)
	if !strings.Contains(string(data), `"created": "2026-05-04T12:00:00Z"`) {
		t.Errorf("the file does not keep Music's date:\n%s", data)
	}
}

func TestAnOldJobDatesFromItsFirstRunWhenThatCameEarlier(t *testing.T) {
	cfg, _ := loadAt(t, datedJobs, time.Date(2026, 5, 4, 12, 0, 0, 0, time.UTC))
	first := time.Date(2026, 1, 2, 8, 30, 0, 0, time.UTC)
	cfg = cfg.Backdate(map[string]time.Time{"music": first, "photos": first}, t.Logf)
	music, _ := cfg.Find("music")
	if music.Created != "2026-01-02T08:30:00Z" {
		t.Errorf("Music was created %q", music.Created)
	}
	// Photos had a date of its own, which a run cannot move.
	photos, _ := cfg.Find("photos")
	if photos.Created != "2026-03-01T10:00:00Z" {
		t.Errorf("Photos was created %q", photos.Created)
	}
}

func TestANewJobIsDatedWhenItIsSaved(t *testing.T) {
	cfg, _ := loadAt(t, datedJobs, time.Now())
	before := time.Now().Add(-time.Second)
	next, err := cfg.SaveJobs([]map[string]any{
		{"id": "photos", "name": "Photos", "left": "/a", "right": "/b", "state": "photos.db"},
		{"name": "Copy", "left": "/a", "right": "/b", "state": "copy.db", "created": "2026-03-01T10:00:00Z"},
	})
	if err != nil {
		t.Fatal(err)
	}
	photos, _ := next.Find("Photos")
	if photos.Created != "2026-03-01T10:00:00Z" {
		t.Errorf("a save without the date gave Photos %q", photos.Created)
	}
	copied, _ := next.Find("Copy")
	at, err := time.Parse(time.RFC3339, copied.Created)
	if err != nil || at.Before(before) {
		t.Errorf("the new job was created %q, want now", copied.Created)
	}
}

func TestAnOldJobStillDatesFromItsFirstRunAfterASave(t *testing.T) {
	cfg, _ := loadAt(t, datedJobs, time.Date(2026, 5, 4, 12, 0, 0, 0, time.UTC))
	next, err := cfg.SaveJobs([]map[string]any{
		{"id": "photos", "name": "Photos", "left": "/a", "right": "/b", "state": "photos.db"},
		{"id": "music", "name": "Music", "left": "/c", "right": "/d", "state": "music.db"},
	})
	if err != nil {
		t.Fatal(err)
	}
	first := time.Date(2026, 1, 2, 8, 30, 0, 0, time.UTC)
	next = next.Backdate(map[string]time.Time{"music": first}, t.Logf)
	music, _ := next.Find("music")
	if music.Created != "2026-01-02T08:30:00Z" {
		t.Errorf("Music was created %q", music.Created)
	}
}
