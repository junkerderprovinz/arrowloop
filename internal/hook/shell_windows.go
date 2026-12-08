package hook

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"syscall"

	"golang.org/x/sys/windows"
)

// shell hands a command of one line to cmd /C, whose rules it was written
// for. A command of several lines goes into a batch file, where a rem line
// ends at its line break, a variable set on one line is seen on the next and a
// block may span lines, as in any .cmd file. The command line is handed to
// cmd.exe as written, since Go would escape its quotes the C way, which cmd
// does not read. The desktop app has no console, and without CREATE_NO_WINDOW
// cmd.exe would open a console window for the whole command.
func shell(ctx context.Context, command string) (*exec.Cmd, func(), error) {
	line, done := strings.TrimSpace(command), func() {}
	if strings.ContainsAny(line, "\r\n") {
		script, err := batch(line)
		if err != nil {
			return nil, nil, fmt.Errorf("write the command to a batch file: %w", err)
		}
		line, done = `"`+script+`"`, func() { os.Remove(script) }
	}
	cmd := exec.CommandContext(ctx, "cmd")
	cmd.SysProcAttr = &syscall.SysProcAttr{
		CmdLine:       `cmd /S /C "` + line + `"`,
		CreationFlags: windows.CREATE_NO_WINDOW,
	}
	return cmd, done, nil
}

// batch writes the lines to a new .cmd file and returns its path. cmd reads
// the file in the console's code page, which chcp turns to UTF-8 so that
// names outside the system's code page stay intact.
func batch(lines string) (string, error) {
	f, err := os.CreateTemp("", "arrowloop-*.cmd")
	if err != nil {
		return "", err
	}
	lines = strings.ReplaceAll(strings.ReplaceAll(lines, "\r\n", "\n"), "\n", "\r\n")
	_, err = f.WriteString("@echo off\r\nchcp 65001 >nul\r\n" + lines + "\r\n")
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		os.Remove(f.Name())
		return "", err
	}
	return f.Name(), nil
}

var resumeProcess = windows.NewLazySystemDLL("ntdll.dll").NewProc("NtResumeProcess")

// run puts the shell in a job object, which every process it starts joins, so
// stopping it stops what it started in the background as well. The shell is
// started suspended and only let go once it is in the job, or a quick command
// could start something before then. The job is not set to kill on close, so
// a helper a successful command leaves running keeps running.
func run(cmd *exec.Cmd) error {
	job, err := windows.CreateJobObject(nil, nil)
	if err != nil {
		return fmt.Errorf("create a job object: %w", err)
	}
	defer windows.CloseHandle(job)

	cmd.SysProcAttr.CreationFlags |= windows.CREATE_SUSPENDED
	cmd.Cancel = func() error { return windows.TerminateJobObject(job, 1) }
	if err := cmd.Start(); err != nil {
		return err
	}
	if err := enter(job, cmd.Process.Pid); err != nil {
		cmd.Process.Kill()
		cmd.Wait()
		return err
	}
	return cmd.Wait()
}

// enter moves a suspended process into the job and lets it run.
func enter(job windows.Handle, pid int) error {
	const access = windows.PROCESS_SET_QUOTA | windows.PROCESS_TERMINATE | windows.PROCESS_SUSPEND_RESUME
	h, err := windows.OpenProcess(access, false, uint32(pid))
	if err != nil {
		return fmt.Errorf("open the command's shell: %w", err)
	}
	defer windows.CloseHandle(h)
	if err := windows.AssignProcessToJobObject(job, h); err != nil {
		return fmt.Errorf("put the command's shell in a job object: %w", err)
	}
	if status, _, _ := resumeProcess.Call(uintptr(h)); status != 0 {
		return fmt.Errorf("start the command's shell: NTSTATUS %#x", status)
	}
	return nil
}
