package job_test

import (
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/job"
)

func TestATextFileInTheListsFolderIsASharedList(t *testing.T) {
	cfg := withLists(t, `{"jobs": [{"name":"x","excludeSets":["junk"],`+sides+`}]}`,
		map[string]string{"junk.txt": "Thumbs.db\n# a comment\n\n; another one\n/notes.txt\n"})

	want := []string{"Thumbs.db", "**/Thumbs.db/**", "/notes.txt"}
	if got := cfg.FileLists()["junk"]; !slices.Equal(got, want) {
		t.Errorf("the list reads %q, want %q", got, want)
	}
	opt, err := cfg.Jobs[0].Options()
	if err != nil {
		t.Fatalf("options: %v", err)
	}
	for _, rel := range []string{"Thumbs.db", "a/b/Thumbs.db", "notes.txt"} {
		if !opt.Exclude.Excluded(rel) {
			t.Errorf("%s is taken by a job that excludes the list", rel)
		}
	}
	if opt.Exclude.Excluded("a/notes.txt") {
		t.Error("a pattern with a leading slash matched below the top")
	}
}

func TestAListFileCanBeIncluded(t *testing.T) {
	cfg := withLists(t, `{"jobs": [{"name":"x","includeSets":["photos"],`+sides+`}]}`,
		map[string]string{"photos.txt": "*.jpg\r\n*.heic\r\n"})
	opt, err := cfg.Jobs[0].Options()
	if err != nil {
		t.Fatalf("options: %v", err)
	}
	if opt.Exclude.Excluded("DCIM/a.jpg") {
		t.Error("a photo is kept out of a job that includes the photo list")
	}
	if !opt.Exclude.Excluded("DCIM/clip.mp4") {
		t.Error("a video is taken by a job that includes only the photo list")
	}
}

// rsync reads a pattern without a leading slash at any depth, and a folder it
// excludes takes everything inside it along.
func TestAListFileReadsPatternsTheWayRsyncDoes(t *testing.T) {
	cases := []struct {
		line     string
		excluded []string
		kept     []string
	}{
		{"node_modules", []string{"node_modules/a.js", "web/node_modules/a.js"}, []string{"node_modules_old/a.js"}},
		{"cache/", []string{"cache", "cache/a.bin", "app/cache", "app/cache/a.bin"}, []string{"cached/a.bin"}},
		{"/build", []string{"build", "build/a.o"}, []string{"src/build/a.o"}},
		{"/build/", []string{"build", "build/a.o"}, []string{"src/build/a.o"}},
		{"src/gen", []string{"src/gen", "app/src/gen/a.go"}, []string{"gen/a.go"}},
		{"- *.log", []string{"a.log", "logs/b.log"}, []string{"a.txt"}},
		{"**/tmp/**", []string{"tmp/a", "x/tmp/a"}, []string{"tmpfile"}},
	}
	for _, tc := range cases {
		t.Run(tc.line, func(t *testing.T) {
			cfg := withLists(t, `{"jobs": [{"name":"x","excludeSets":["l"],`+sides+`}]}`,
				map[string]string{"l.txt": tc.line + "\n"})
			opt, err := cfg.Jobs[0].Options()
			if err != nil {
				t.Fatalf("options: %v", err)
			}
			for _, rel := range tc.excluded {
				if !opt.Exclude.Excluded(rel) {
					t.Errorf("%q does not keep out %s (patterns %q)", tc.line, rel, cfg.FileLists()["l"])
				}
			}
			for _, rel := range tc.kept {
				if opt.Exclude.Excluded(rel) {
					t.Errorf("%q keeps out %s (patterns %q)", tc.line, rel, cfg.FileLists()["l"])
				}
			}
		})
	}
}

// An include rule in an exclude file only works through rsync's order of
// rules, which a list of patterns has no way to keep, so the file is refused
// rather than read as something it does not say.
func TestAListFileWithRulesArrowLoopCannotFollowIsRefused(t *testing.T) {
	for _, line := range []string{"+ *.jpg", "!", "photo[12].jpg", `a\*b`} {
		t.Run(line, func(t *testing.T) {
			_, err := loadWithLists(t, `{"jobs": []}`, map[string]string{"mixed.txt": "*.tmp\n" + line + "\n"})
			if err == nil {
				t.Fatalf("a list file with the line %q was read", line)
			}
			if !strings.Contains(err.Error(), "mixed.txt") || !strings.Contains(err.Error(), "line 2") {
				t.Errorf("the refusal does not say where: %v", err)
			}
		})
	}
}

func TestAListInTheFileAndInTheFolderUnderOneNameIsRefused(t *testing.T) {
	_, err := loadWithLists(t, `{"excludeSets": {"junk": ["*.tmp"]}, "jobs": []}`,
		map[string]string{"junk.txt": "Thumbs.db\n"})
	if err == nil {
		t.Fatal("two lists called junk were accepted")
	}
	if !strings.Contains(err.Error(), "junk") {
		t.Errorf("the refusal does not name the list: %v", err)
	}
}

func TestOnlyTextFilesInTheListsFolderAreLists(t *testing.T) {
	cfg := withLists(t, `{"jobs": []}`, map[string]string{"junk.txt": "a\n", "junk.txt~": "b\n", "notes.md": "c\n"})
	if got := cfg.FileLists(); len(got) != 1 || got["junk"] == nil {
		t.Errorf("the lists read are %v, want junk alone", got)
	}
	if _, ok := cfg.ExcludeSets["junk"]; !ok {
		t.Error("the list from the folder is not among the shared lists")
	}
}

func TestAConfigurationWithoutAListsFolderHasNoFileLists(t *testing.T) {
	cfg := write(t, `{"jobs": []}`)
	if len(cfg.FileLists()) != 0 {
		t.Errorf("file lists without a folder: %v", cfg.FileLists())
	}
	if cfg.ListsChanged() {
		t.Error("a missing folder counts as changed")
	}
}

func TestAnEditedListFileIsNoticed(t *testing.T) {
	cfg := withLists(t, `{"jobs": []}`, map[string]string{"junk.txt": "a\n"})
	if cfg.ListsChanged() {
		t.Fatal("the lists count as changed right after they were read")
	}
	path := filepath.Join(cfg.Dir(), "lists", "junk.txt")
	if err := os.WriteFile(path, []byte("a\nb\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	later := time.Now().Add(time.Minute)
	if err := os.Chtimes(path, later, later); err != nil {
		t.Fatal(err)
	}
	if !cfg.ListsChanged() {
		t.Error("an edited list file is not noticed")
	}
}

func TestAListFileAddedLaterIsNoticed(t *testing.T) {
	cfg := write(t, `{"jobs": []}`)
	dir := filepath.Join(cfg.Dir(), "lists")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "junk.txt"), []byte("a\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if !cfg.ListsChanged() {
		t.Error("a new list file is not noticed")
	}
}

func withLists(t *testing.T, body string, files map[string]string) *job.Config {
	t.Helper()
	cfg, err := loadWithLists(t, body, files)
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	return cfg
}

func loadWithLists(t *testing.T, body string, files map[string]string) (*job.Config, error) {
	t.Helper()
	dir := t.TempDir()
	lists := filepath.Join(dir, "lists")
	if err := os.MkdirAll(lists, 0o755); err != nil {
		t.Fatal(err)
	}
	for name, text := range files {
		if err := os.WriteFile(filepath.Join(lists, name), []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	path := filepath.Join(dir, "arrowloop.json")
	if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	return job.Load(path)
}
