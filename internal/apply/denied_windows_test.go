package apply

import (
	"fmt"
	"os"
	"strings"
	"testing"

	"golang.org/x/sys/windows"

	"github.com/junkerderprovinz/arrowloop/internal/failure"
)

// Windows words a denial in the system's language, which the error's text
// alone would not tell.
func TestARefusedCopyNamesItsKindBesideTheSystemsWords(t *testing.T) {
	err := fmt.Errorf("copy: %w", &os.PathError{Op: "open", Path: `D:\Fotos\tor.bin`, Err: windows.ERROR_ACCESS_DENIED})
	r := whyFailed(Ends{}, nil, "copy", "stepFailed", err)
	if r.Vars["failure"] != failure.PermissionDenied {
		t.Errorf("reason %+v, want it named %s", r, failure.PermissionDenied)
	}
	if !strings.HasPrefix(err.Error(), r.Vars["error"]) {
		t.Errorf("the error text became %q, want the system's own %q", r.Vars["error"], err.Error())
	}
}
