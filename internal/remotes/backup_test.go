package remotes

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/rclone/rclone/fs/config"
	"github.com/rclone/rclone/fs/config/configfile"
)

func useConfigFile(t *testing.T, content string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "rclone.conf")
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := config.SetConfigPath(path); err != nil {
		t.Fatal(err)
	}
	configfile.Install()
	return path
}

func TestSectionsHandOutEveryTargetAsRcloneKeepsIt(t *testing.T) {
	useConfigFile(t, "[nas]\ntype = sftp\nhost = nas.lan\npass = OBSCURED\n\n[box]\ntype = alias\nremote = /data\n")

	got := Sections()
	if len(got) != 2 || got["nas"]["pass"] != "OBSCURED" || got["nas"]["host"] != "nas.lan" || got["box"]["type"] != "alias" {
		t.Errorf("the targets came out as %v", got)
	}
}

func TestPutSectionsReplacesATargetOfTheSameNameAndKeepsTheOthers(t *testing.T) {
	path := useConfigFile(t, "[nas]\ntype = sftp\nhost = old.lan\nport = 2222\n\n[box]\ntype = alias\nremote = /data\n")

	err := PutSections(map[string]map[string]string{
		"nas": {"type": "sftp", "host": "nas.lan", "pass": "OBSCURED"},
	})
	if err != nil {
		t.Fatal(err)
	}
	got := Sections()
	if got["nas"]["host"] != "nas.lan" || got["nas"]["port"] != "" || got["nas"]["pass"] != "OBSCURED" {
		t.Errorf("the restored target reads %v", got["nas"])
	}
	if got["box"]["remote"] != "/data" {
		t.Errorf("a target the backup does not name changed: %v", got["box"])
	}
	if raw, _ := os.ReadFile(path); !strings.Contains(string(raw), "nas.lan") {
		t.Errorf("the file was not written:\n%s", raw)
	}
}

func TestPutSectionsRefusesATargetWithoutAType(t *testing.T) {
	useConfigFile(t, "[box]\ntype = alias\nremote = /data\n")

	if err := PutSections(map[string]map[string]string{"nas": {"host": "nas.lan"}}); err == nil {
		t.Error("a target without a type was written")
	}
	if got := Sections(); len(got) != 1 {
		t.Errorf("a refused restore changed the targets: %v", got)
	}
}
