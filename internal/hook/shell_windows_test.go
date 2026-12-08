package hook

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"golang.org/x/sys/windows"
)

// The desktop app has no console, so cmd.exe started from it would open a
// console window of its own for as long as the command runs, and closing that
// window would stop the command.
func TestTheShellOpensNoConsoleWindow(t *testing.T) {
	cmd, done, err := shell(context.Background(), "exit 0")
	if err != nil {
		t.Fatal(err)
	}
	defer done()
	if cmd.SysProcAttr.CreationFlags&windows.CREATE_NO_WINDOW == 0 {
		t.Errorf("cmd.exe starts with the flags %#x, which open a console window", cmd.SysProcAttr.CreationFlags)
	}
}

// runSeen runs command with every SEEN in it replaced by the path of a new
// file, and returns what the command wrote there.
func runSeen(t *testing.T, command string) (string, error) {
	t.Helper()
	seen := filepath.Join(t.TempDir(), "seen")
	err := Run(context.Background(), strings.ReplaceAll(command, "SEEN", `"`+seen+`"`), nil)
	got, _ := os.ReadFile(seen)
	return strings.TrimSpace(string(got)), err
}

func TestACommentLineLeavesTheLinesAfterItToRun(t *testing.T) {
	for _, comment := range []string{"rem stop the database", ":: stop the database"} {
		got, err := runSeen(t, comment+"\r\necho started> SEEN\r\nexit 4")
		if got != "started" {
			t.Errorf("after %q the next line did not run", comment)
		}
		if err == nil {
			t.Errorf("after %q a command whose last line exits 4 passed", comment)
		}
	}
}

func TestAVariableSetOnOneLineIsSeenOnTheNext(t *testing.T) {
	got, err := runSeen(t, "set NAME=db\r\necho [%NAME%]> SEEN")
	if err != nil {
		t.Fatal(err)
	}
	if got != "[db]" {
		t.Errorf("the second line wrote %q, want [db]", got)
	}
}

func TestABlockMaySpanLines(t *testing.T) {
	got, err := runSeen(t, "if exist . (\r\n  echo inside> SEEN\r\n)")
	if err != nil {
		t.Fatal(err)
	}
	if got != "inside" {
		t.Errorf("the block wrote %q, want inside", got)
	}
}

func TestACommandOfSeveralLinesKeepsNamesOutsideTheCodePage(t *testing.T) {
	name := filepath.Join(t.TempDir(), "Müller ☂ Фото")
	if err := Run(context.Background(), "set NAME=db\r\necho %NAME%> \""+name+"\"", nil); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(name); err != nil {
		t.Errorf("the command did not write %s: %v", name, err)
	}
}

// A command of one line keeps the rules of cmd /C that it was written for,
// where a for variable has one percent sign and a batch file wants two.
func TestAOneLineCommandFollowsTheCommandLinesRules(t *testing.T) {
	got, err := runSeen(t, "for %i in (photos) do echo %i> SEEN")
	if err != nil {
		t.Fatal(err)
	}
	if got != "photos" {
		t.Errorf("the loop wrote %q, want photos", got)
	}
}
