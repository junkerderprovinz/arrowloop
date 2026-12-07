package web_test

import (
	"net/http/httptest"
	"testing"

	"github.com/junkerderprovinz/parleyport/kit/relay"
)

type relayUsage struct {
	Usage *struct {
		Used  int64 `json:"used"`
		Daily int64 `json:"daily"`
	} `json:"usage"`
	Connected bool `json:"connected"`
}

func relayWith(t *testing.T, limits relay.BridgeLimits) string {
	t.Helper()
	s := relay.New()
	s.BridgeLimits = limits
	srv := httptest.NewServer(s)
	t.Cleanup(srv.Close)
	return srv.URL
}

func TestTheRelayCardHearsTheGroupsDailyAllowance(t *testing.T) {
	a := newNode(t, relayWith(t, relay.BridgeLimits{Daily: 2_000_000_000}))
	makePhrase(t, a)
	eventually(t, "the relay naming its daily limit", func() bool {
		var v relayUsage
		a.get(t, "/api/relay/config", &v)
		return v.Usage != nil && v.Usage.Daily == 2_000_000_000 && v.Usage.Used == 0
	})
}

func TestARelayWithoutADailyLimitShowsNoUsage(t *testing.T) {
	a := newNode(t, relayWith(t, relay.BridgeLimits{}))
	makePhrase(t, a)
	var v relayUsage
	eventually(t, "the relay connected", func() bool {
		a.get(t, "/api/relay/config", &v)
		return v.Connected
	})
	if v.Usage != nil {
		t.Errorf("a relay without a daily limit reported a usage of %+v", *v.Usage)
	}
}
