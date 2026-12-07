package autostart

import (
	"testing"

	"golang.org/x/sys/windows/registry"
)

func TestTheRunValueIsQuoted(t *testing.T) {
	const exe = `C:\Users\Jane Doe\Desktop\ArrowLoop.exe`
	got := command(exe)

	if want := `"` + exe + `" --tray`; got != want {
		t.Fatalf("the Run value is %s, expected the quoted path and the tray flag: %s", got, want)
	}
}

// switchOffInTaskManager does what Task Manager's Startup tab does: it leaves
// the Run value and records the entry as off, with the time it was switched.
func switchOffInTaskManager(t *testing.T) {
	t.Helper()
	k, _, err := registry.CreateKey(registry.CURRENT_USER, approvedKey, registry.SET_VALUE)
	if err != nil {
		t.Fatalf("open %s: %v", approvedKey, err)
	}
	defer k.Close()
	if err := k.SetBinaryValue(Name, []byte{3, 0, 0, 0, 0x10, 0x2a, 0x6b, 0x7d, 0x5f, 0x2a, 0xdb, 0x01}); err != nil {
		t.Fatalf("switch off: %v", err)
	}
}

func TestAnEntrySwitchedOffInTaskManagerReadsAsOffUntilSwitchedOn(t *testing.T) {
	old := Name
	Name = "ArrowLoopTestStartupApproved"
	t.Cleanup(func() {
		disable()
		if k, err := registry.OpenKey(registry.CURRENT_USER, approvedKey, registry.SET_VALUE); err == nil {
			k.DeleteValue(Name)
			k.Close()
		}
		Name = old
	})

	const exe = `C:\nowhere\ArrowLoop.exe`
	if err := enable(exe); err != nil {
		t.Fatalf("enable: %v", err)
	}
	switchOffInTaskManager(t)
	if on, err := enabled(); err != nil || on {
		t.Fatalf("enabled() = %v, %v for an entry Windows skips at sign-in, want false", on, err)
	}

	if err := enable(exe); err != nil {
		t.Fatalf("enable: %v", err)
	}
	if on, err := enabled(); err != nil || !on {
		t.Fatalf("enabled() = %v, %v after switching the entry on, want true", on, err)
	}
}
