package web_test

import (
	"encoding/json"
	"fmt"
	"io"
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

const usesJunk = `{"jobs":[{"name":"x","left":"%[1]s/left","right":"%[1]s/right","state":"%[1]s/x.db","excludeSets":["junk"]}]}`

type listAnswer struct {
	Name string `json:"name"`
	Text string `json:"text"`
	File string `json:"file"`
}

func TestAListFileReadsBackAsItIsWritten(t *testing.T) {
	h := engineFor(t, oneJob)
	text := "# Windows leaves these behind\r\nThumbs.db\n\n; and macOS\n.DS_Store\n"
	addListFile(t, h.dir, "junk.txt", text)

	var got listAnswer
	h.get(t, "/api/lists/junk", &got)
	if got.Text != text {
		t.Errorf("the list reads %q, want %q", got.Text, text)
	}
	if want := filepath.Join(h.dir, "lists", "junk.txt"); got.File != want {
		t.Errorf("the list names its file %q, want %q", got.File, want)
	}
}

func TestSavingAListFileKeepsItsCommentsAndBlankLines(t *testing.T) {
	h := engineFor(t, oneJob)
	addListFile(t, h.dir, "junk.txt", "Thumbs.db\n")

	text := "# Windows leaves these behind\nThumbs.db\n\n\n; and macOS\n.DS_Store"
	resp, body := h.put(t, "/api/lists/junk", jsonText(t, text))
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("save: %s %s", resp.Status, body)
	}
	if got := readListFile(t, h.dir, "junk.txt"); got != text {
		t.Errorf("the file reads %q, want %q", got, text)
	}
}

func TestAListLineThatIsNoPatternIsRefusedWithItsNumber(t *testing.T) {
	h := engineFor(t, oneJob)
	addListFile(t, h.dir, "junk.txt", "Thumbs.db\n")

	resp, body := h.put(t, "/api/lists/junk", jsonText(t, "# fine\nThumbs.db\n[abc]\n"))
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("a list with a [ ] set was answered %s %s", resp.Status, body)
	}
	var refused struct {
		Error  string            `json:"error"`
		Code   string            `json:"code"`
		Values map[string]string `json:"values"`
	}
	if err := json.Unmarshal([]byte(body), &refused); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(refused.Error, "line 3") || refused.Values["line"] != "3" {
		t.Errorf("the refusal does not name line 3: %+v", refused)
	}
	if got := readListFile(t, h.dir, "junk.txt"); got != "Thumbs.db\n" {
		t.Errorf("a refused list was written: %q", got)
	}
}

func TestAListNameThatLeadsOutOfTheListsFolderIsRefused(t *testing.T) {
	h := engineFor(t, oneJob)
	addListFile(t, h.dir, "junk.txt", "Thumbs.db\n")
	if err := os.WriteFile(filepath.Join(h.dir, "secret.txt"), []byte("keep out\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	config, err := os.ReadFile(h.configPath)
	if err != nil {
		t.Fatal(err)
	}

	for _, name := range []string{"..%2Fsecret", "%2E%2E%2Fsecret", "..%5Csecret", "%2E%2E", "sub%2Fjunk", "missing"} {
		get, err := h.srv.Client().Get(h.srv.URL + "/api/lists/" + name)
		if err != nil {
			t.Fatal(err)
		}
		read, _ := io.ReadAll(get.Body)
		get.Body.Close()
		if get.StatusCode == http.StatusOK || strings.Contains(string(read), "keep out") {
			t.Errorf("GET %s answered %s %s", name, get.Status, read)
		}
		if resp, body := h.put(t, "/api/lists/"+name, jsonText(t, "x\n")); resp.StatusCode == http.StatusOK {
			t.Errorf("PUT %s answered %s %s", name, resp.Status, body)
		}
	}
	if got := readListFile(t, h.dir, "../secret.txt"); got != "keep out\n" {
		t.Errorf("a file outside the lists folder was written: %q", got)
	}
	if now, _ := os.ReadFile(h.configPath); string(now) != string(config) {
		t.Errorf("the configuration was written:\n%s", now)
	}
}

func TestASavedListReachesItsJobsWithoutARestart(t *testing.T) {
	h := engineFor(t, oneJob)
	addListFile(t, h.dir, "junk.txt", "Thumbs.db\n")
	if _, err := h.runner.FreshConfig(); err != nil {
		t.Fatal(err)
	}
	if resp, body := h.put(t, "/api/config", fmt.Sprintf(usesJunk, filepath.ToSlash(h.dir))); resp.StatusCode != http.StatusOK {
		t.Fatalf("give the job the list: %s %s", resp.Status, body)
	}

	resp, body := h.put(t, "/api/lists/junk", jsonText(t, "Thumbs.db\n*.tmp\n"))
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("save: %s %s", resp.Status, body)
	}
	cfg := h.runner.Config()
	if got := cfg.FileLists()["junk"]; !slices.Contains(got, "*.tmp") {
		t.Fatalf("the engine still filters by %q", got)
	}
	opt, err := cfg.Jobs[0].Options()
	if err != nil {
		t.Fatal(err)
	}
	if !opt.Exclude.Excluded("cache/a.tmp") {
		t.Error("the job that excludes the list still takes a .tmp file")
	}
}

func jsonText(t *testing.T, text string) string {
	t.Helper()
	body, err := json.Marshal(map[string]string{"text": text})
	if err != nil {
		t.Fatal(err)
	}
	return string(body)
}

func readListFile(t *testing.T, dir, name string) string {
	t.Helper()
	data, err := os.ReadFile(filepath.Join(dir, "lists", name))
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}
