package web_test

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/rclone/rclone/fs/config"

	"github.com/junkerderprovinz/arrowloop/internal/remotes"
	"github.com/junkerderprovinz/arrowloop/internal/web"
)

// testRcloneConf is the rclone configuration every test in this package
// starts from. Without it the first route that reads the remotes would load
// the rclone.conf of whoever runs the tests.
var testRcloneConf string

func TestMain(m *testing.M) {
	dir, err := os.MkdirTemp("", "arrowloop-web-test")
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	web.SettleJoinsWithin(200 * time.Millisecond)
	testRcloneConf = filepath.Join(dir, "rclone.conf")
	if err := useRcloneConfig(testRcloneConf); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	code := m.Run()
	os.RemoveAll(dir)
	os.Exit(code)
}

// useRcloneConfig creates an empty configuration at path and points rclone at
// it.
func useRcloneConfig(path string) error {
	if err := os.WriteFile(path, nil, 0o600); err != nil {
		return fmt.Errorf("create a configuration file: %w", err)
	}
	if err := config.SetConfigPath(path); err != nil {
		return fmt.Errorf("point rclone at it: %w", err)
	}
	remotes.Install()
	// rclone reads the file on first use without a lock, and the trash opens
	// its sides in parallel. The server's start reads it before anything runs.
	config.LoadedData()
	return nil
}
