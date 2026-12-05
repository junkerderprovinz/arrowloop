package vpnconn

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/security"
)

// loginBeforeAge is a Mullvad login as a build that sealed with AES-GCM wrote
// it under a key of 32 sevens.
const loginBeforeAge = "sealed:A+m29pDsMWGqe4+/TQIIP2BAb6Gf9oGcIJ6Fs/Ml9d8lhmZ9zFpxkOyzYhYTk9eqx3gU+clq3lj0xGnA7ivxjtrxnlkmzVp27eba4R5prxnca8Jq"

func TestALoginSealedBeforeAgeIsSealedWithAgeOnOpen(t *testing.T) {
	key := bytes.Repeat([]byte{7}, 32)
	for name, older := range map[string]string{
		"tunnels": `{"tunnels":[{"id":"mullvad","provider":"mullvad","place":"se-got","login":"` + loginBeforeAge + `"}]}`,
		"logins":  `{"provider":"mullvad","logins":{"mullvad":"` + loginBeforeAge + `"}}`,
	} {
		t.Run(name, func(t *testing.T) {
			dir := t.TempDir()
			path := filepath.Join(dir, FileName)
			if err := os.WriteFile(path, []byte(older), 0o600); err != nil {
				t.Fatal(err)
			}
			s, err := openStore(dir, key, func(l Login) string { return l["location"] })
			if err != nil {
				t.Fatal(err)
			}
			login, err := s.login("mullvad")
			if err != nil || login["accountNumber"] != "1234123412341234" {
				t.Fatalf("the login read as %v, %v", login, err)
			}
			raw, err := os.ReadFile(path)
			if err != nil {
				t.Fatal(err)
			}
			if bytes.Contains(raw, []byte(`"sealed:`)) || !bytes.Contains(raw, []byte(`"age:`)) {
				t.Errorf("%s is not sealed with age:\n%s", FileName, raw)
			}
			other, err := openStore(dir, bytes.Repeat([]byte{8}, 32), func(Login) string { return "" })
			if err != nil {
				t.Fatal(err)
			}
			if _, err := other.login("mullvad"); !errors.Is(err, security.ErrWrongKey) {
				t.Errorf("another key gave %v, want ErrWrongKey", err)
			}
		})
	}
}
