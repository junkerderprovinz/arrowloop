package web_test

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/junkerderprovinz/parleyport/kit/member"
	"github.com/junkerderprovinz/parleyport/kit/phrase"
	"github.com/junkerderprovinz/parleyport/kit/relay"

	"github.com/junkerderprovinz/arrowloop/internal/pairing"
)

// silentMember puts an instance of the phrase's group on the relay at url,
// where the others list it, but drops every call it gets and makes none, as a
// device does whose calls never arrive.
func silentMember(t *testing.T, url, words string) {
	t.Helper()
	secret, err := phrase.Decode(words)
	if err != nil {
		t.Fatal(err)
	}
	id, err := member.NewIdentity(member.KindInstance)
	if err != nil {
		t.Fatal(err)
	}
	c, err := relay.NewClient(relay.ClientOptions{
		URL:      url,
		Key:      pairing.Domain.GroupKey(secret),
		FrameKey: pairing.Domain.FrameKey(secret),
		Signing:  pairing.Domain.Signing(),
		Self:     relay.Announce{Name: "Pocket", Deployment: "phone"},
		Identity: &id,
		Serve: func(context.Context, relay.ProxyCall) (int, []byte) {
			return relay.StatusDrop, nil
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	c.Start()
	t.Cleanup(func() { _ = c.Close() })
}

func TestAnInstanceListedButNeverReachedIsNotShownAsWaiting(t *testing.T) {
	url := testRelay(t)
	a := newNodeAs(t, url, "desktop")
	status, body := a.send(t, http.MethodPost, "/api/connect/activate", "{}")
	if status != http.StatusOK {
		t.Fatalf("activate = %d %s", status, body)
	}
	var made struct {
		Phrase string `json:"phrase"`
	}
	if err := json.Unmarshal(body, &made); err != nil || len(strings.Fields(made.Phrase)) != 12 {
		t.Fatalf("activate answered %s, want twelve words", body)
	}
	silentMember(t, url, made.Phrase)

	var seen struct {
		Members []struct {
			Name     string `json:"name"`
			Approved bool   `json:"approved"`
			Reached  *bool  `json:"reached"`
		} `json:"members"`
		Pending []struct{} `json:"pending"`
	}
	eventually(t, "the silent member listed", func() bool {
		a.get(t, "/api/connect", &seen)
		return len(seen.Members) == 1
	})
	m := seen.Members[0]
	if m.Name != "Pocket" || m.Approved || len(seen.Pending) != 0 {
		t.Fatalf("members %+v, pending %d, want Pocket listed, not approved and not pending", seen.Members, len(seen.Pending))
	}
	if m.Reached == nil || *m.Reached {
		t.Errorf("reached = %v, want false for an instance whose calls never arrived", m.Reached)
	}
}
