package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// replaces returns the replace directives of a go.mod, old path to new.
func replaces(t *testing.T, path string) map[string]string {
	t.Helper()
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	out := map[string]string{}
	inBlock := false
	for line := range strings.Lines(string(raw)) {
		line = strings.TrimSpace(line)
		switch {
		case line == "replace (":
			inBlock = true
			continue
		case inBlock && line == ")":
			inBlock = false
			continue
		case strings.HasPrefix(line, "replace "):
			line = strings.TrimPrefix(line, "replace ")
		case !inBlock:
			continue
		}
		old, repl, ok := strings.Cut(line, "=>")
		if ok {
			out[strings.TrimSpace(old)] = strings.TrimSpace(repl)
		}
	}
	return out
}

// A replace in the engine's go.mod does not reach the desktop module, which
// has its own, so the desktop app would build the upstream module instead.
func TestTheDesktopBuildsEveryModuleTheEngineReplaces(t *testing.T) {
	root := filepath.Join("..", "..")
	desktop := replaces(t, filepath.Join(root, "desktop", "go.mod"))
	for old, repl := range replaces(t, filepath.Join(root, "go.mod")) {
		if desktop[old] != repl {
			t.Errorf("desktop/go.mod replaces %s with %q, the engine with %q", old, desktop[old], repl)
		}
	}
}
