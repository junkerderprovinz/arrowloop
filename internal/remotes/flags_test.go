package remotes

import (
	"context"
	"strings"
	"testing"

	"github.com/rclone/rclone/backend/memory"
	rclonefs "github.com/rclone/rclone/fs"
	"github.com/rclone/rclone/fs/config"
	"github.com/rclone/rclone/fs/config/configmap"
)

// observing is a backend that remembers the rclone settings it was started
// with, which is where an HTTP client reads them.
const observing = "arrowloop-test-observing"

type started struct {
	rclonefs.ConfigInfo
	password string
}

func observingBackend(t *testing.T) *started {
	seen := new(started)
	fakeBackend(t, &rclonefs.RegInfo{
		Name: observing,
		NewFs: func(ctx context.Context, name, root string, m configmap.Mapper) (rclonefs.Fs, error) {
			seen.ConfigInfo = *rclonefs.GetConfig(ctx)
			seen.password, _ = m.Get("password")
			return memory.NewFs(ctx, name, root, m)
		},
	})
	return seen
}

func flagsOf(t *testing.T, name string) string {
	t.Helper()
	for _, r := range List() {
		if r.Name != name {
			continue
		}
		for _, s := range r.Settings {
			if strings.HasPrefix(s.Key, overridePrefix) {
				t.Errorf("%s shows rclone's own key %s beside the flag line", name, s.Key)
			}
			if s.Key == FlagsKey {
				return s.Value
			}
		}
		return ""
	}
	t.Fatalf("no target called %s", name)
	return ""
}

func TestFlagsReachTheBackendWhenItStarts(t *testing.T) {
	seen := observingBackend(t)
	saved(t, "koofr", observing, map[string]string{FlagsKey: "--disable-http2 --tpslimit 4"})

	if _, err := rclonefs.NewFs(context.Background(), "koofr:"); err != nil {
		t.Fatalf("open: %v", err)
	}
	if !seen.DisableHTTP2 || seen.TPSLimit != 4 {
		t.Fatalf("the backend started with disable_http2=%v tpslimit=%v, want true and 4", seen.DisableHTTP2, seen.TPSLimit)
	}
	if rclonefs.GetConfig(context.Background()).DisableHTTP2 {
		t.Fatal("the flag changed every other target too")
	}
}

func TestFlagsReadBackAsOneLine(t *testing.T) {
	observingBackend(t)
	saved(t, "koofr", observing, map[string]string{FlagsKey: `--tpslimit=4 --user-agent "my sync/1.0" --disable-http2`})

	want := `--disable-http2 --tpslimit 4 --user-agent "my sync/1.0"`
	if got := flagsOf(t, "koofr"); got != want {
		t.Fatalf("the flag line reads %q, want %q", got, want)
	}
	if got, _ := config.LoadedData().GetValue("koofr", "override.user_agent"); got != "my sync/1.0" {
		t.Fatalf("rclone.conf holds user_agent %q", got)
	}
}

func TestAnEmptiedFlagLineClearsEveryFlag(t *testing.T) {
	observingBackend(t)
	saved(t, "koofr", observing, map[string]string{FlagsKey: "--disable-http2 --timeout 1m"})
	if err := Save("koofr", observing, map[string]string{FlagsKey: "--timeout 2m"}); err != nil {
		t.Fatalf("save: %v", err)
	}
	if got := flagsOf(t, "koofr"); got != "--timeout 2m" {
		t.Fatalf("the flag line reads %q after dropping a flag", got)
	}
	if err := Save("koofr", observing, map[string]string{FlagsKey: ""}); err != nil {
		t.Fatalf("save: %v", err)
	}
	if got := flagsOf(t, "koofr"); got != "" {
		t.Fatalf("the flag line reads %q after emptying it", got)
	}
}

func TestAFormWithoutTheFlagLineKeepsTheFlags(t *testing.T) {
	observingBackend(t)
	saved(t, "koofr", observing, map[string]string{FlagsKey: "--disable-http2"})
	if err := Save("koofr", observing, map[string]string{LabelKey: "Koofr"}); err != nil {
		t.Fatalf("save: %v", err)
	}
	if got := flagsOf(t, "koofr"); got != "--disable-http2" {
		t.Fatalf("a rename left the flag line at %q", got)
	}
}

// ArrowLoop sets these itself, or they would take the target around the VPN
// or past the certificate the person chose to trust. The rest are not network
// settings, which are all a target can carry.
func TestFlagsThatAreNotTheTargetsToSetAreRefused(t *testing.T) {
	observingBackend(t)
	saved(t, "koofr", observing, map[string]string{FlagsKey: "--disable-http2"})

	for _, line := range []string{
		"--bwlimit 1M",
		"--http-proxy http://elsewhere.invalid:3128",
		"--no-check-certificate",
		"--dry-run",
		"--delete-before",
		"--transfers 8",
		"--no-such-flag",
		"--timeout",
		"--timeout soon",
		"disable-http2",
		`--user-agent "unclosed`,
	} {
		if err := Save("koofr", observing, map[string]string{FlagsKey: line}); err == nil {
			t.Errorf("%q was saved", line)
		}
	}
	if got := flagsOf(t, "koofr"); got != "--disable-http2" {
		t.Fatalf("a refused line changed the saved flags to %q", got)
	}
}

func TestATestRunsWithTheFormsFlags(t *testing.T) {
	seen := observingBackend(t)
	ownConfig(t)

	if _, err := Try(context.Background(), "", observing, map[string]string{FlagsKey: "--disable-http2"}); err != nil {
		t.Fatalf("try: %v", err)
	}
	if !seen.DisableHTTP2 {
		t.Fatal("the test connected without the form's flags")
	}
}

func TestATestOfASavedTargetKeepsItsSecretsBesideTheFlags(t *testing.T) {
	seen := observingBackend(t)
	saved(t, "koofr", observing, map[string]string{FlagsKey: "--disable-http2", "password": "letmein"})

	form := map[string]string{FlagsKey: "--disable-http2", "password": Placeholder}
	if _, err := Try(context.Background(), "koofr", observing, form); err != nil {
		t.Fatalf("try: %v", err)
	}
	if seen.password == "" {
		t.Fatal("the test connected without the saved password")
	}
}
