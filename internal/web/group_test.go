package web_test

import (
	"net/http"
	"os"
	"path/filepath"
	"testing"
)

func TestAGroupRunsFromTheList(t *testing.T) {
	h := engineFor(t, `{"groups":[{"id":"backup","name":"Backup"}],
		"jobs":[{"name":"photos","group":"backup","left":"%[1]s/left","right":"%[1]s/right","state":"%[1]s/photos.db","quietPeriod":"0s"}]}`)
	write(t, h.left, "a.txt", "a")

	resp := h.post(t, "/api/groups/backup/run", ``)
	resp.Body.Close()
	if resp.StatusCode != http.StatusAccepted {
		t.Fatalf("run: %s", resp.Status)
	}
	waitForRun(t, h, 1)
	if _, err := os.Stat(filepath.Join(h.right, "a.txt")); err != nil {
		t.Errorf("the group's job did not run: %v", err)
	}
}

func TestAGroupThatIsNotThereIsNotFound(t *testing.T) {
	h := newHarness(t)
	resp := h.post(t, "/api/groups/nowhere/run", ``)
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("run: %s, want 404", resp.Status)
	}
}
