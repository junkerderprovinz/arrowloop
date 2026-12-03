package web_test

import (
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/junkerderprovinz/parleyport/kit/signin"

	"github.com/junkerderprovinz/arrowloop/internal/web"
)

const keyPassword = "a long enough passphrase"

// keyServer stands a server on the test's key up, with keyPassword set in the
// interface unless password is empty.
func keyServer(t *testing.T, password string, key []byte) *httptest.Server {
	t.Helper()
	t.Setenv(web.PasswordHashEnv, "")
	h := newHarness(t)
	auth := web.OpenSignIn(t, h.dir, testKey, password)
	return newServer(t, &web.Server{History: h.history, Runner: h.runner, SignIn: auth, Key: key})
}

func sendKey(t *testing.T, c *http.Client, srv *httptest.Server, path, body string, header ...string) (int, string) {
	t.Helper()
	req, err := http.NewRequest(http.MethodPost, srv.URL+path, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	for i := 0; i+1 < len(header); i += 2 {
		req.Header.Set(header[i], header[i+1])
	}
	resp, err := c.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	out, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, string(out)
}

func shownKey(t *testing.T, body string) string {
	t.Helper()
	var v struct{ Key string }
	if err := json.Unmarshal([]byte(body), &v); err != nil {
		t.Fatalf("the answer %s is not the key: %v", body, err)
	}
	return v.Key
}

func TestTheKeyIsShownWhileNobodyCanSignIn(t *testing.T) {
	srv := keyServer(t, "", testKey)
	status, body := sendKey(t, sameSite(), srv, "/api/key/show", "{}")
	if status != http.StatusOK || shownKey(t, body) != hex.EncodeToString(testKey) {
		t.Fatalf("the key = %d %s, want %x", status, body, testKey)
	}
}

func TestTheKeyIsShownOnlyToAFreshSignIn(t *testing.T) {
	srv := keyServer(t, keyPassword, testKey)
	c := sameSite()
	if status, body := sendKey(t, c, srv, "/api/key/show", "{}"); status != http.StatusUnauthorized {
		t.Fatalf("the key before signing in = %d %s", status, body)
	}
	if status, body := sendKey(t, c, srv, signin.APIPrefix+"login", `{"password":"`+keyPassword+`"}`); status != http.StatusOK {
		t.Fatalf("sign in = %d %s", status, body)
	}
	status, body := sendKey(t, c, srv, "/api/key/show", "{}")
	if status != http.StatusOK || shownKey(t, body) != hex.EncodeToString(testKey) {
		t.Fatalf("the key after signing in = %d %s, want %x", status, body, testKey)
	}
}

// A token is never a sign-in from moments ago, however much it may open.
func TestAnAPITokenNeverGetsTheKey(t *testing.T) {
	srv := keyServer(t, keyPassword, testKey)
	c := sameSite()
	sendKey(t, c, srv, signin.APIPrefix+"login", `{"password":"`+keyPassword+`"}`)
	status, body := sendKey(t, c, srv, signin.APIPrefix+"me/tokens", `{"name":"everything","scopes":["all"]}`)
	if status != http.StatusOK {
		t.Fatalf("making a token = %d %s", status, body)
	}
	var token struct{ Value string }
	_ = json.Unmarshal([]byte(body), &token)

	status, body = sendKey(t, &http.Client{}, srv, "/api/key/show", "{}", "Authorization", "Bearer "+token.Value)
	if status != http.StatusForbidden || !strings.Contains(body, "signInAgain") || strings.Contains(body, hex.EncodeToString(testKey)) {
		t.Errorf("the key with a token for everything = %d %s", status, body)
	}
}

func TestTheTokenForOtherProgramsNeverGetsTheKey(t *testing.T) {
	t.Setenv(web.APITokenEnv, "a-long-random-token-for-a-file-manager")
	srv := keyServer(t, "", testKey)
	status, body := sendKey(t, &http.Client{}, srv, "/api/key/show", "{}", "X-ArrowLoop-Token", "a-long-random-token-for-a-file-manager")
	if status != http.StatusUnauthorized || strings.Contains(body, hex.EncodeToString(testKey)) {
		t.Errorf("the key with the API token = %d %s", status, body)
	}
}

func TestAServerWithoutAnInstallKeyHasNoKeyToShow(t *testing.T) {
	srv := keyServer(t, "", nil)
	if status, body := sendKey(t, sameSite(), srv, "/api/key/show", "{}"); status != http.StatusNotFound {
		t.Errorf("the key of a server without one = %d %s", status, body)
	}
}
