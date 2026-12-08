package failure_test

import (
	"errors"
	"os"
	"reflect"
	"strings"
	"testing"

	"golang.org/x/sys/windows"

	"github.com/junkerderprovinz/arrowloop/internal/failure"
)

var refused, timedOut error = windows.WSAECONNREFUSED, windows.WSAETIMEDOUT

// germanFileErrors are file errors as a German Windows words them.
var germanFileErrors = map[string]struct {
	err  error
	want *failure.Failure
}{
	"access denied": {
		&os.PathError{Op: "open", Path: `D:\Fotos\a.jpg`, Err: worded{"Zugriff verweigert", windows.ERROR_ACCESS_DENIED}},
		&failure.Failure{Code: failure.PermissionDenied},
	},
	"file missing": {
		&os.PathError{Op: "open", Path: `\\?\D:\Fotos\a.jpg`, Err: worded{"Das System kann die angegebene Datei nicht finden.", windows.ERROR_FILE_NOT_FOUND}},
		&failure.Failure{Code: failure.NotFound, Params: map[string]string{"path": `D:\Fotos\a.jpg`}},
	},
	"path missing": {
		&os.PathError{Op: "CreateFile", Path: `D:\Fotos`, Err: worded{"Das System kann den angegebenen Pfad nicht finden.", windows.ERROR_PATH_NOT_FOUND}},
		&failure.Failure{Code: failure.NotFound, Params: map[string]string{"path": `D:\Fotos`}},
	},
	"wrong password": {
		&os.PathError{Op: "open", Path: `\\nas\fotos`, Err: worded{"Der Benutzername oder das Kennwort ist falsch.", windows.ERROR_LOGON_FAILURE}},
		&failure.Failure{Code: failure.SignInFailed},
	},
}

func TestAFileErrorIsNamedInAnyLanguage(t *testing.T) {
	for name, c := range germanFileErrors {
		if got := failure.OfError(c.err); !reflect.DeepEqual(got, c.want) {
			t.Errorf("%s: OfError(%q) = %+v, want %+v", name, c.err, got, c.want)
		}
	}
}

func TestTheReasonForAFileErrorIsNamedFromItsTextAlone(t *testing.T) {
	for name, c := range germanFileErrors {
		reason := failure.Reason(c.err)
		if got := failure.Of(reason); !reflect.DeepEqual(got, c.want) {
			t.Errorf("%s: Of(%q) = %+v, want %+v", name, reason, got, c.want)
		}
		if !strings.HasSuffix(reason, c.err.Error()) {
			t.Errorf("%s: reason %q, want the system's own words %q at its end", name, reason, c.err.Error())
		}
		quoted := "the last 3 runs failed: " + reason
		if got := failure.Of(quoted); !reflect.DeepEqual(got, c.want) {
			t.Errorf("%s: Of(%q) = %+v, want %+v", name, quoted, got, c.want)
		}
	}
	text := `open D:\Fotos\a.jpg: Access is denied.`
	if got := failure.Reason(errors.New(text)); got != text {
		t.Errorf("Reason(%q) = %q, want it as it is", text, got)
	}
}
