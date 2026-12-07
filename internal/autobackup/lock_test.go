package autobackup

import (
	"bytes"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/security"
)

var lockKey = bytes.Repeat([]byte{7}, 32)

func TestABackupPasswordIsKeptSealed(t *testing.T) {
	dir := t.TempDir()
	l := OpenLock(dir, lockKey)
	if l.On() {
		t.Fatal("a new install locks its backups")
	}
	if err := l.Set("open sesame"); err != nil {
		t.Fatal(err)
	}

	raw, err := os.ReadFile(filepath.Join(dir, LockFile))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(raw), "open sesame") {
		t.Errorf("the password is kept in clear: %s", raw)
	}
	if runtime.GOOS != "windows" {
		if info, _ := os.Stat(filepath.Join(dir, LockFile)); info.Mode().Perm() != 0o600 {
			t.Errorf("the file is readable as %v", info.Mode().Perm())
		}
	}

	again := OpenLock(dir, lockKey)
	got, err := again.Password()
	if !again.On() || err != nil || got != "open sesame" {
		t.Errorf("the password reads back as %q, %v", got, err)
	}
}

func TestAnEmptyPasswordUnlocksTheBackups(t *testing.T) {
	dir := t.TempDir()
	l := OpenLock(dir, lockKey)
	if err := l.Set("open sesame"); err != nil {
		t.Fatal(err)
	}
	if err := l.Set(""); err != nil {
		t.Fatal(err)
	}
	if got, err := l.Password(); l.On() || got != "" || err != nil {
		t.Errorf("after clearing it reads %q, %v", got, err)
	}
	if _, err := os.Stat(filepath.Join(dir, LockFile)); !os.IsNotExist(err) {
		t.Errorf("the file stays after clearing: %v", err)
	}
	if err := l.Set(""); err != nil {
		t.Errorf("clearing twice: %v", err)
	}
}

func TestABackupPasswordDoesNotOpenUnderAnotherKey(t *testing.T) {
	dir := t.TempDir()
	if err := OpenLock(dir, lockKey).Set("open sesame"); err != nil {
		t.Fatal(err)
	}
	other := OpenLock(dir, bytes.Repeat([]byte{8}, 32))
	if got, err := other.Password(); err == nil || got != "" {
		t.Errorf("another key opened it as %q", got)
	}
	if !other.On() {
		t.Error("a password that does not open reads as none")
	}
}

// A restored backup's key waits for a start that can take it, and the backup
// password sealed with the key in use is one reason to wait.
func TestARestoredKeyLeavesTheBackupPasswordOpen(t *testing.T) {
	t.Setenv(security.KeyEnv, "")
	dir := t.TempDir()
	config := filepath.Join(dir, "arrowloop.json")
	key, err := security.LoadKey(config)
	if err != nil {
		t.Fatal(err)
	}
	if err := OpenLock(dir, key).Set("open sesame"); err != nil {
		t.Fatal(err)
	}
	if err := security.StageKey(dir, bytes.Repeat([]byte{9}, 32)); err != nil {
		t.Fatal(err)
	}

	next, err := security.LoadKey(config)
	if err != nil {
		t.Fatal(err)
	}
	if got, err := OpenLock(dir, next).Password(); got != "open sesame" {
		t.Errorf("after the next start the password reads %q, %v", got, err)
	}
}
