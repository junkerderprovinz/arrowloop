package autostart

import (
	"errors"
	"fmt"
	"strings"

	"golang.org/x/sys/windows/registry"
)

const supported = true

var errUnsupported = errors.New("autostart is not supported on this system")

// runKey is read by Windows on sign-in. It lives under HKCU, which needs no
// administrative rights to write.
const runKey = `Software\Microsoft\Windows\CurrentVersion\Run`

// approvedKey is where Task Manager's Startup tab and the Startup page in
// Settings record an entry switched off, while the Run value stays. A value
// whose first byte is odd means off, and Windows then skips the entry.
const approvedKey = `Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run`

func enabled() (bool, error) {
	k, err := registry.OpenKey(registry.CURRENT_USER, runKey, registry.QUERY_VALUE)
	if err != nil {
		if errors.Is(err, registry.ErrNotExist) {
			return false, nil
		}
		return false, fmt.Errorf("open %s: %w", runKey, err)
	}
	defer k.Close()

	if _, _, err := k.GetStringValue(Name); err != nil {
		if errors.Is(err, registry.ErrNotExist) {
			return false, nil
		}
		return false, fmt.Errorf("read %s: %w", Name, err)
	}
	off, err := switchedOff()
	return !off, err
}

// switchedOff reports whether the entry was switched off in Task Manager or
// Settings.
func switchedOff() (bool, error) {
	k, err := registry.OpenKey(registry.CURRENT_USER, approvedKey, registry.QUERY_VALUE)
	if err != nil {
		if errors.Is(err, registry.ErrNotExist) {
			return false, nil
		}
		return false, fmt.Errorf("open %s: %w", approvedKey, err)
	}
	defer k.Close()

	state, _, err := k.GetBinaryValue(Name)
	if err != nil {
		if errors.Is(err, registry.ErrNotExist) {
			return false, nil
		}
		return false, fmt.Errorf("read %s: %w", Name, err)
	}
	return len(state) > 0 && state[0]&1 != 0, nil
}

// pointsAt reports whether the registered value already names this executable.
func pointsAt(exe string) (bool, error) {
	k, err := registry.OpenKey(registry.CURRENT_USER, runKey, registry.QUERY_VALUE)
	if err != nil {
		if errors.Is(err, registry.ErrNotExist) {
			return false, nil
		}
		return false, fmt.Errorf("open %s: %w", runKey, err)
	}
	defer k.Close()

	got, _, err := k.GetStringValue(Name)
	if err != nil {
		if errors.Is(err, registry.ErrNotExist) {
			return false, nil
		}
		return false, fmt.Errorf("read %s: %w", Name, err)
	}
	// Windows paths are case-insensitive; a lower-case drive letter would
	// otherwise rewrite the value on every sign-in.
	return strings.EqualFold(got, command(exe)), nil
}

// enable writes the Run value and clears a switch-off recorded in Task
// Manager, which would otherwise keep Windows from starting the entry.
func enable(exe string) error {
	k, _, err := registry.CreateKey(registry.CURRENT_USER, runKey, registry.SET_VALUE)
	if err != nil {
		return fmt.Errorf("open %s: %w", runKey, err)
	}
	defer k.Close()
	if err := k.SetStringValue(Name, command(exe)); err != nil {
		return err
	}

	a, err := registry.OpenKey(registry.CURRENT_USER, approvedKey, registry.SET_VALUE)
	if err != nil {
		if errors.Is(err, registry.ErrNotExist) {
			return nil
		}
		return fmt.Errorf("open %s: %w", approvedKey, err)
	}
	defer a.Close()
	if err := a.DeleteValue(Name); err != nil && !errors.Is(err, registry.ErrNotExist) {
		return fmt.Errorf("switch %s on in %s: %w", Name, approvedKey, err)
	}
	return nil
}

func disable() error {
	k, err := registry.OpenKey(registry.CURRENT_USER, runKey, registry.SET_VALUE)
	if err != nil {
		if errors.Is(err, registry.ErrNotExist) {
			return nil
		}
		return fmt.Errorf("open %s: %w", runKey, err)
	}
	defer k.Close()
	if err := k.DeleteValue(Name); err != nil && !errors.Is(err, registry.ErrNotExist) {
		return fmt.Errorf("remove %s: %w", Name, err)
	}
	return nil
}

// command is the string Windows executes on sign-in. Windows splits the value
// like a command line, so the path is quoted for profile folders with spaces.
func command(exe string) string { return `"` + exe + `" ` + arg }
