package job_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/shares"
)

func TestSharedFoldersAreReadFromTheSettings(t *testing.T) {
	dir := t.TempDir()
	path, err := json.Marshal(dir)
	if err != nil {
		t.Fatal(err)
	}
	cfg := write(t, `{"jobs":[],"shares":[{"id":"docs","name":"Documents","path":`+string(path)+`,"write":true}]}`)
	want := []shares.Share{{ID: "docs", Name: "Documents", Path: dir, Write: true}}
	if len(cfg.Shares) != 1 || cfg.Shares[0] != want[0] {
		t.Errorf("shares = %+v, want %+v", cfg.Shares, want)
	}

	next, err := cfg.SaveSettings(map[string]any{"shares": []any{}})
	if err != nil || len(next.Shares) != 0 {
		t.Errorf("clearing the shares = %+v, %v", next, err)
	}
}

func TestASharedFolderWithoutAFullPathIsRefused(t *testing.T) {
	_, err := load(t, `{"jobs":[],"shares":[{"id":"docs","path":"documents"}]}`)
	if err == nil || !strings.Contains(err.Error(), "docs") {
		t.Errorf("a share with a relative path loaded: %v", err)
	}
}
