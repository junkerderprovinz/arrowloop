package security_test

import (
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/autobackup"
	"github.com/junkerderprovinz/arrowloop/internal/pairing"
	"github.com/junkerderprovinz/arrowloop/internal/security"
	"github.com/junkerderprovinz/arrowloop/internal/vpnconn"
)

// An unfinished key file is replaced only while none of these exists, so a
// renamed store has to be renamed in the list too.
func TestEveryStoreSealedWithTheKeyKeepsAnUnfinishedKeyFile(t *testing.T) {
	for _, name := range []string{security.FileName, security.SignInFileName, pairing.FileName, vpnconn.FileName, autobackup.LockFile} {
		if !slices.Contains(security.KeyedFiles, name) {
			t.Errorf("%s is sealed with the key but missing from the list", name)
		}
	}
}

// The phone app moves these aside itself when the Android Keystore lost the
// key, before the engine runs, so its list has to name every one of them. The
// backup password stays, since moved aside it would let the targets go out in
// the backups unlocked.
func TestThePhoneMovesAsideEveryStoreSealedWithALostKey(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "..", "mobile", "native", "java", "arrowloop", "halleluja", "design", "AppKey.kt"))
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range security.KeyedFiles {
		moved := strings.Contains(string(raw), strconv.Quote(name))
		if name == autobackup.LockFile && moved {
			t.Errorf("AppKey.kt moves %s aside", name)
		}
		if name != autobackup.LockFile && !moved {
			t.Errorf("AppKey.kt does not move %s aside", name)
		}
	}
}
