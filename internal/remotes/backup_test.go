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

func TestPutSectionsRestoresATargetWhoseNameHasASpace(t *testing.T) {
	useConfigFile(t, "[My Drive]\ntype = alias\nremote = /data\n")
	doc, err := AddToBackup([]byte(`{"jobs":[]}`), "")
	if err != nil {
		t.Fatal(err)
	}
	useConfigFile(t, "")
	_, sections, err := TakeFromBackup(doc, "")
	if err != nil {
		t.Fatal(err)
	}

	if err := PutSections(sections); err != nil {
		t.Fatal(err)
	}
	if got := Sections()["My Drive"]["remote"]; got != "/data" {
		t.Errorf("the restored target reads %v", Sections())
	}
}

func TestPutSectionsRestoresANameTheAppAcceptsThoughRcloneWouldNot(t *testing.T) {
	useConfigFile(t, "")
	sections := map[string]map[string]string{}
	for _, name := range []string{"Büro(alt)", "nas#1", "nas-", "-nas"} {
		sections[name] = map[string]string{"type": "alias", "remote": "/data"}
	}

	if err := PutSections(sections); err != nil {
		t.Fatal(err)
	}
	if got := Sections(); len(got) != len(sections) {
		t.Errorf("the restored targets read %v", got)
	}
}

func TestPutSectionsRefusesANameRcloneCannotRead(t *testing.T) {
	useConfigFile(t, "[box]\ntype = alias\nremote = /data\n")

	if err := PutSections(map[string]map[string]string{"nas:/x": {"type": "sftp"}}); err == nil {
		t.Error("a target with a colon in its name was written")
	}
}

func TestSameBackupLooksPastTheLock(t *testing.T) {
	useConfigFile(t, "[nas]\ntype = sftp\nhost = nas.lan\npass = OBSCURED\n")
	doc := []byte("{\n  \"jobs\": []\n}\n")
	backup, err := AddToBackup(doc, "open sesame")
	if err != nil {
		t.Fatal(err)
	}
	plain, err := AddToBackup(doc, "")
	if err != nil {
		t.Fatal(err)
	}

	if !SameBackup(backup, doc, "open sesame") {
		t.Error("a locked backup of the same setup differs")
	}
	for name, same := range map[string]bool{
		"another password":  SameBackup(backup, doc, "another"),
		"no password":       SameBackup(backup, doc, ""),
		"another file":      SameBackup(backup, []byte(`{"jobs":[],"bwlimit":"1M"}`), "open sesame"),
		"a backup in clear": SameBackup(plain, doc, "open sesame"),
	} {
		if same {
			t.Errorf("%s reads as the same backup", name)
		}
	}

	if err := PutSections(map[string]map[string]string{"nas": {"type": "sftp", "host": "other.lan"}}); err != nil {
		t.Fatal(err)
	}
	if SameBackup(backup, doc, "open sesame") {
		t.Error("a changed target reads as the same backup")
	}
}
