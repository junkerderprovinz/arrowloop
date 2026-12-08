package web_test

import (
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

const oneJob = `{"jobs":[{"name":"x","left":"%[1]s/left","right":"%[1]s/right","state":"%[1]s/x.db"}]}`

func TestTheSettingsShowTheListsFromTheListsFolder(t *testing.T) {
	h := engineFor(t, oneJob)
	addListFile(t, h.dir, "junk.txt", "Thumbs.db\n")

	var settings struct {
		ListFiles map[string][]string `json:"listFiles"`
	}
	h.get(t, "/api/settings", &settings)
	if got := settings.ListFiles["junk"]; !slices.Contains(got, "Thumbs.db") {
		t.Errorf("the settings show the list file as %q", got)
	}
}

func TestTheSettingsNameTheFolderTheListFilesAreReadFrom(t *testing.T) {
	h := engineFor(t, oneJob)

	var settings struct {
		ListsFolder string `json:"listsFolder"`
	}
	h.get(t, "/api/settings", &settings)
	if want := filepath.Join(h.dir, "lists"); settings.ListsFolder != want {
		t.Errorf("the settings name the lists folder %q, want %q", settings.ListsFolder, want)
	}
}

// A page sends back the settings it read, and the lists from files must not
// end up in the configuration, where they would clash with their own files.
func TestSavingTheSettingsLeavesTheListFilesOutOfTheConfiguration(t *testing.T) {
	h := engineFor(t, oneJob)
	addListFile(t, h.dir, "junk.txt", "Thumbs.db\n")

	resp, body := h.put(t, "/api/settings", `{"parallelJobs":2,"listFiles":{"junk":["Thumbs.db"]},"listsFolder":"/config/lists"}`)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("save: %s %s", resp.Status, body)
	}
	raw, err := os.ReadFile(h.configPath)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(raw), "listFiles") || strings.Contains(string(raw), "Thumbs.db") || strings.Contains(string(raw), "listsFolder") {
		t.Errorf("the list file was written into the configuration:\n%s", raw)
	}
}

func addListFile(t *testing.T, dir, name, text string) {
	t.Helper()
	lists := filepath.Join(dir, "lists")
	if err := os.MkdirAll(lists, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(lists, name), []byte(text), 0o644); err != nil {
		t.Fatal(err)
	}
}
