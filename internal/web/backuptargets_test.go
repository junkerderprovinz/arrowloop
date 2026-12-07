package web_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/remotes"
)

func savedNAS(t *testing.T) {
	t.Helper()
	withRcloneConfig(t)
	if err := remotes.Save("nas", "sftp", map[string]string{"host": "nas.lan", "user": "anna", "pass": "secret"}); err != nil {
		t.Fatal(err)
	}
}

func TestABackupBringsTheTargetsBack(t *testing.T) {
	for _, password := range []string{"", "open sesame"} {
		h := keyServer(t, "", testKey)
		savedNAS(t)
		status, backup := sendKey(t, sameSite(), h.srv, http.MethodPost, "/api/key/backup", asJSON(t, map[string]string{"password": password}))
		if status != http.StatusOK || !strings.Contains(backup, `"targets"`) {
			t.Fatalf("the backup with password %q = %d %s", password, status, backup)
		}
		if password != "" && strings.Contains(backup, "nas.lan") {
			t.Errorf("a backup with a password shows its targets: %s", backup)
		}
		if err := remotes.Delete("nas"); err != nil {
			t.Fatal(err)
		}

		status, body := sendKey(t, sameSite(), h.srv, http.MethodPost, "/api/config/restore", asJSON(t, map[string]string{"doc": backup, "password": password}))
		if status != http.StatusOK {
			t.Fatalf("the restore with password %q = %d %s", password, status, body)
		}
		if got := remotes.Sections()["nas"]; got["host"] != "nas.lan" || got["pass"] == "" {
			t.Errorf("with password %q the target came back as %v", password, got)
		}
	}
}

func TestAWrongPasswordPutsNoTargetBack(t *testing.T) {
	h := keyServer(t, "", testKey)
	savedNAS(t)
	_, backup := sendKey(t, sameSite(), h.srv, http.MethodPost, "/api/key/backup", `{"password":"open sesame"}`)
	if err := remotes.Delete("nas"); err != nil {
		t.Fatal(err)
	}
	status, body := sendKey(t, sameSite(), h.srv, http.MethodPost, "/api/config/restore", asJSON(t, map[string]string{"doc": backup, "password": "wrong"}))
	if status != http.StatusBadRequest || !strings.Contains(body, "backup-password") {
		t.Errorf("a wrong password = %d %s", status, body)
	}
	if _, ok := remotes.Sections()["nas"]; ok {
		t.Error("a wrong password put the target back anyway")
	}
}

func TestThePhonesBackupHandsItsTargetsBack(t *testing.T) {
	h := keyServer(t, "", testKey)
	savedNAS(t)
	_, out := sendKey(t, sameSite(), h.srv, http.MethodPost, "/api/key/backup", `{"password":"open sesame"}`)
	var backup struct{ AppKey, Targets json.RawMessage }
	if err := json.Unmarshal([]byte(out), &backup); err != nil {
		t.Fatal(err)
	}
	if err := remotes.Delete("nas"); err != nil {
		t.Fatal(err)
	}
	status, body := sendKey(t, sameSite(), h.srv, http.MethodPost, "/api/key/restore", asJSON(t, map[string]any{"appKey": backup.AppKey, "targets": backup.Targets, "password": "open sesame"}))
	if status != http.StatusOK {
		t.Fatalf("the phone's restore = %d %s", status, body)
	}
	if got := remotes.Sections()["nas"]; got["host"] != "nas.lan" {
		t.Errorf("the target came back as %v", got)
	}
}

func TestABackupWithATargetThatCannotBeWrittenReplacesNothing(t *testing.T) {
	h := keyServer(t, "", testKey)
	withRcloneConfig(t)
	before, err := os.ReadFile(h.configPath)
	if err != nil {
		t.Fatal(err)
	}
	doc := `{"targets":{"plain":{"leftover":{"host":"nas.lan"}}},"jobs":[]}`
	status, body := sendKey(t, sameSite(), h.srv, http.MethodPost, "/api/config/restore", asJSON(t, map[string]string{"doc": doc, "password": ""}))
	if status != http.StatusBadRequest || !strings.Contains(body, "has no type") {
		t.Errorf("the restore = %d %s", status, body)
	}
	if after, _ := os.ReadFile(h.configPath); !bytes.Equal(before, after) {
		t.Errorf("a refused restore replaced the configuration with %s", after)
	}
}
