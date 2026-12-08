package job

import (
	"bufio"
	"bytes"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

// ListsFolder is the folder beside the configuration whose text files are
// shared lists, each named after its file, so lists kept for rsync can be
// used as they are.
const ListsFolder = "lists"

// FileLists returns the shared lists read from the lists folder, with their
// lines as the patterns they became.
func (c *Config) FileLists() map[string][]string { return c.fileLists }

// ListsDir is the folder the configuration reads its list files from.
func (c *Config) ListsDir() string { return filepath.Join(c.dir, ListsFolder) }

// ListsChanged reports whether a list file was added, removed or edited since
// the configuration was read, so a run can read them again first.
func (c *Config) ListsChanged() bool {
	if c.path == "" {
		return false
	}
	stamp, err := listStamp(c.ListsDir())
	return err != nil || stamp != c.listStamp
}

// readFileLists adds the list files to the shared lists. A name both the file
// and the folder define is refused, since either one silently winning would
// filter by a list somebody did not mean.
func (c *Config) readFileLists() error {
	dir := c.ListsDir()
	stamp, err := listStamp(dir)
	if err != nil {
		return err
	}
	c.listStamp = stamp
	names, err := listFiles(dir)
	if err != nil {
		return err
	}
	for _, file := range names {
		name := strings.TrimSuffix(file, ".txt")
		if _, ok := c.ExcludeSets[name]; ok {
			return fmt.Errorf("the shared list %q is defined both in the configuration and in %s, so keep one of them", name, filepath.Join(ListsFolder, file))
		}
		data, err := os.ReadFile(filepath.Join(dir, file))
		if err != nil {
			return fmt.Errorf("read the list %s: %w", filepath.Join(ListsFolder, file), err)
		}
		patterns, err := rsyncPatterns(data)
		if err != nil {
			return fmt.Errorf("the list %s, %w", filepath.Join(ListsFolder, file), err)
		}
		if c.ExcludeSets == nil {
			c.ExcludeSets = map[string][]string{}
		}
		if c.fileLists == nil {
			c.fileLists = map[string][]string{}
		}
		c.ExcludeSets[name] = patterns
		c.fileLists[name] = patterns
	}
	return nil
}

// listFiles names the text files in the lists folder. Only .txt counts, so an
// editor's backup copy beside a list does not become a second list.
func listFiles(dir string) ([]string, error) {
	entries, err := os.ReadDir(dir)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read the lists folder: %w", err)
	}
	var names []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".txt") && e.Name() != ".txt" {
			names = append(names, e.Name())
		}
	}
	slices.Sort(names)
	return names, nil
}

// listStamp sums up the list files by name, size and time of change.
func listStamp(dir string) (string, error) {
	names, err := listFiles(dir)
	if err != nil {
		return "", err
	}
	var b strings.Builder
	for _, name := range names {
		info, err := os.Stat(filepath.Join(dir, name))
		if err != nil {
			return "", err
		}
		fmt.Fprintf(&b, "%s %d %d\n", name, info.Size(), info.ModTime().UnixNano())
	}
	return b.String(), nil
}

// rsyncPatterns reads an rsync exclude file into ArrowLoop's patterns. rsync
// matches a pattern without a leading slash at any depth and takes a matched
// folder's contents along, where ArrowLoop anchors a pattern with a slash and
// keeps a bare name to the name itself, so each line is widened to match what
// rsync would.
func rsyncPatterns(data []byte) ([]string, error) {
	var out []string
	sc := bufio.NewScanner(bytes.NewReader(data))
	for n := 1; sc.Scan(); n++ {
		line := strings.TrimSuffix(sc.Text(), "\r")
		if strings.TrimSpace(line) == "" || line[0] == '#' || line[0] == ';' {
			continue
		}
		line = strings.TrimPrefix(line, "- ")
		if strings.Trim(line, "/") == "" {
			return nil, lineError(n, "line %d is %q, which would match the whole job", n, line)
		}
		switch {
		case strings.HasPrefix(line, "+ "):
			return nil, lineError(n, "line %d includes %q, which rsync applies before the exclusions below it and a shared list cannot, so put it in a list of its own and include that", n, strings.TrimPrefix(line, "+ "))
		case line == "!":
			return nil, lineError(n, "line %d clears the rules above it, which a shared list cannot do", n)
		case strings.ContainsAny(line, `[\`):
			return nil, lineError(n, "line %d is %q, and ArrowLoop's patterns know * ? and ** but no [ ] sets or backslash escapes", n, line)
		}
		out = append(out, rsyncPattern(line)...)
	}
	return out, sc.Err()
}

// rsyncPattern turns one rsync line into the patterns that match what it does.
// A trailing slash names folders alone.
func rsyncPattern(line string) []string {
	folder := strings.HasSuffix(line, "/")
	p := strings.TrimSuffix(line, "/")
	anchored := strings.HasPrefix(p, "/")
	bare := !anchored && !strings.Contains(p, "/") && !strings.Contains(p, "**")
	if !anchored && !bare && !strings.HasPrefix(p, "**") {
		p = "**/" + p
	}
	if strings.HasSuffix(p, "/**") {
		return []string{p}
	}
	switch {
	case bare && folder:
		return []string{"**/" + p + "/**"}
	case bare:
		return []string{p, "**/" + p + "/**"}
	case folder:
		return []string{p + "/**"}
	case anchored:
		// A pattern tied to the top takes the folder's contents by itself.
		return []string{p}
	}
	return []string{p, p + "/**"}
}
