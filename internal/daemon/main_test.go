package daemon

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"

	"github.com/rclone/rclone/fs/config"
	"github.com/rclone/rclone/fs/config/configfile"
)

// rcloneConf is the empty rclone configuration the tests run on, since an
// automatic backup carries the targets and would otherwise copy those of
// whoever runs the tests.
var rcloneConf string

func TestMain(m *testing.M) {
	dir, err := os.MkdirTemp("", "arrowloop-daemon-test")
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	rcloneConf = filepath.Join(dir, "rclone.conf")
	if err = os.WriteFile(rcloneConf, nil, 0o600); err == nil {
		err = config.SetConfigPath(rcloneConf)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	configfile.Install()
	config.LoadedData()
	code := m.Run()
	os.RemoveAll(dir)
	os.Exit(code)
}
