package cli

import (
	"path/filepath"

	"github.com/junkerderprovinz/arrowloop/internal/autobackup"
	"github.com/junkerderprovinz/arrowloop/internal/daemon"
	"github.com/junkerderprovinz/arrowloop/internal/security"
	"github.com/junkerderprovinz/arrowloop/internal/vpnconn"
)

// withSealed gives runner what is kept sealed beside the configuration: the
// VPNs, so a job that goes through one runs from the command line as it does
// in the app, and the password the automatic backups are locked with. Nothing
// connects until a run asks. The returned func closes the tunnels.
func withSealed(runner *daemon.Runner, configPath string, logf func(string, ...any)) (func(), error) {
	key, err := security.LoadKey(configPath)
	if err != nil {
		return nil, err
	}
	runner.SetBackupLock(autobackup.OpenLock(filepath.Dir(configPath), key))
	tunnel, err := vpnconn.New(vpnconn.Options{Dir: filepath.Dir(configPath), Key: key, Logf: logf})
	if err != nil {
		return nil, err
	}
	runner.SetVPN(tunnel)
	return tunnel.Close, nil
}
