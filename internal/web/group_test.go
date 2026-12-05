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

func TestTheEditorReadsAndWritesTheGroups(t *testing.T) {
	h := newHarness(t)
	resp, body := h.put(t, "/api/groups", `{"groups":[{"id":"backup","name":"Backup","color":"teal"}],"jobs":[{"job":"photos","group":"backup"}]}`)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("write: %s %s", resp.Status, body)
	}
	var got struct {
		Groups []struct{ ID, Name, Color string } `json:"groups"`
		Jobs   []map[string]any                   `json:"jobs"`
	}
	h.get(t, "/api/config", &got)
	if len(got.Groups) != 1 || got.Groups[0].Color != "teal" {
		t.Fatalf("the groups read back as %+v", got.Groups)
	}
	if got.Jobs[0]["group"] != "backup" {
		t.Errorf("photos is in %v, want backup", got.Jobs[0]["group"])
	}
}

func TestAGroupInAColourOfItsOwnIsKept(t *testing.T) {
	h := newHarness(t)
	resp, body := h.put(t, "/api/groups", `{"groups":[{"id":"b","name":"Backup","color":"#123456"}],"jobs":[]}`)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("write: %s %s", resp.Status, body)
	}
}

func TestAGroupInAColourNobodyKnowsIsRefused(t *testing.T) {
	h := newHarness(t)
	resp, _ := h.put(t, "/api/groups", `{"groups":[{"id":"b","name":"Backup","color":"beige"}],"jobs":[]}`)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("write: %s, want 400", resp.Status)
	}
}
