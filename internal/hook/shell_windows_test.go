package hook

import (
	"context"
	"testing"

	"golang.org/x/sys/windows"
)

// The desktop app has no console, so cmd.exe started from it would open a
// console window of its own for as long as the command runs, and closing that
// window would stop the command.
func TestTheShellOpensNoConsoleWindow(t *testing.T) {
	cmd := shell(context.Background(), "exit 0")
	if cmd.SysProcAttr.CreationFlags&windows.CREATE_NO_WINDOW == 0 {
		t.Errorf("cmd.exe starts with the flags %#x, which open a console window", cmd.SysProcAttr.CreationFlags)
	}
}
