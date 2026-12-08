package direct

import (
	"io"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/junkerderprovinz/parleyport/kit/group"
	"github.com/junkerderprovinz/parleyport/kit/lan"
)

func addrs(list ...string) []netip.Addr {
	out := make([]netip.Addr, len(list))
	for i, s := range list {
		out[i] = netip.MustParseAddr(s)
	}
	return out
}

func TestTheURLIsWhereTheNetworkReachesTheListener(t *testing.T) {
	local := addrs("127.0.0.1", "192.168.10.10")
	for _, tc := range []struct {
		name   string
		listen *net.TCPAddr
		want   string
	}{
		{"loopback only", &net.TCPAddr{IP: net.IPv4(127, 0, 0, 1), Port: 8422}, ""},
		{"one address", &net.TCPAddr{IP: net.IPv4(192, 168, 10, 10), Port: 8422}, "http://192.168.10.10:8422"},
		{"one IPv6 address", &net.TCPAddr{IP: net.ParseIP("fd00::10"), Port: 8422}, "http://[fd00::10]:8422"},
		{"every address", &net.TCPAddr{IP: net.IPv6unspecified, Port: 8423}, "http://192.168.10.10:8423"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := urlAmong(tc.listen, local); got != tc.want {
				t.Errorf("urlAmong(%v) = %q, want %q", tc.listen, got, tc.want)
			}
		})
	}
}

func TestTheNetworkHearsTheHomeAddressAndTheWideOneIsYggdrasil(t *testing.T) {
	local := addrs("127.0.0.1", "fe80::1", "192.168.10.10", "201:5d3a:9c4e::1", "fd00::10")
	every := &net.TCPAddr{IP: net.IPv6unspecified, Port: 8423}
	if got, want := urlAmong(every, local), "http://192.168.10.10:8423"; got != want {
		t.Errorf("the near address = %q, want %q", got, want)
	}
	if got, want := wideAmong(every, local), "http://[201:5d3a:9c4e::1]:8423"; got != want {
		t.Errorf("the wide address = %q, want %q", got, want)
	}
}

func TestAMachineOnYggdrasilAloneOffersItNearAndWide(t *testing.T) {
	local := addrs("127.0.0.1", "201:5d3a:9c4e::1")
	every := &net.TCPAddr{IP: net.IPv6unspecified, Port: 8423}
	if got, want := urlAmong(every, local), "http://[201:5d3a:9c4e::1]:8423"; got != want {
		t.Errorf("the near address = %q, want %q", got, want)
	}
}

func TestAListenerForIPv4AloneNeverOffersYggdrasil(t *testing.T) {
	local := addrs("201:5d3a:9c4e::1", "192.168.10.10")
	ipv4 := &net.TCPAddr{IP: net.IPv4zero, Port: 8422}
	if got, want := urlAmong(ipv4, local), "http://192.168.10.10:8422"; got != want {
		t.Errorf("the address offered = %q, want %q", got, want)
	}
	if got := wideAmong(ipv4, local); got != "" {
		t.Errorf("the wide address = %q, want none", got)
	}
}

func TestAMachineWithoutYggdrasilHasNoWideAddress(t *testing.T) {
	if got := wideAmong(&net.TCPAddr{IP: net.IPv6unspecified, Port: 8423}, addrs("192.168.10.10", "fd00::10")); got != "" {
		t.Errorf("the wide address = %q, want none", got)
	}
}

func TestTheHomeNetworkComesBeforeAnyOtherAddress(t *testing.T) {
	local := addrs("100.101.102.103", "169.254.3.4", "10.0.0.7")
	got := urlAmong(&net.TCPAddr{IP: net.IPv6unspecified, Port: 8423}, local)
	if want := "http://10.0.0.7:8423"; got != want {
		t.Errorf("the address offered = %q, want %q", got, want)
	}
	vpnOnly := urlAmong(&net.TCPAddr{IP: net.IPv6unspecified, Port: 8423}, addrs("100.101.102.103"))
	if want := "http://100.101.102.103:8423"; vpnOnly != want {
		t.Errorf("with a VPN address alone = %q, want %q", vpnOnly, want)
	}
}

func TestAMachineWithNoAddressOnTheNetworkOffersNone(t *testing.T) {
	if got := urlAmong(&net.TCPAddr{IP: net.IPv6unspecified, Port: 8423}, addrs("127.0.0.1", "fe80::1")); got != "" {
		t.Errorf("the address offered = %q, want none", got)
	}
}

func TestThisMachinesOwnAddressStandsForEveryAddress(t *testing.T) {
	every := URL(&net.TCPAddr{IP: net.IPv4zero, Port: 8422})
	if every != "" && (!strings.HasPrefix(every, "http://") || !strings.HasSuffix(every, ":8422") || strings.Contains(every, "0.0.0.0")) {
		t.Errorf("listening on every address gives %q, want this machine's own address on the port", every)
	}
}

func TestATakenPortGivesWayToAFreeOne(t *testing.T) {
	held, err := net.Listen("tcp", ":0")
	if err != nil {
		t.Fatal(err)
	}
	defer held.Close()
	port := held.Addr().(*net.TCPAddr).Port
	ln, err := listen(port)
	if err != nil {
		t.Fatalf("listen beside a taken port: %v", err)
	}
	defer ln.Close()
	if got := ln.Addr().(*net.TCPAddr).Port; got == port || got == 0 {
		t.Errorf("listening on port %d, which another program holds", got)
	}
}

func TestTheAppsPortIsOneTheGroupDials(t *testing.T) {
	found := false
	for _, p := range Ports {
		found = found || p == Port
	}
	if !found {
		t.Errorf("Ports = %v leaves out the apps' own port %d", Ports, Port)
	}
}

func TestARouteAnswersTheGroupAndNothingElse(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	base := "http://" + ln.Addr().String()
	r := Serve(ln, func() (string, string) { return base, "" }, nil, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, "group")
	}))
	if url, _ := r.URLs(); url != base {
		t.Errorf("URL = %q, want %q", url, base)
	}
	resp, err := http.Post(base+group.DirectPath, "application/octet-stream", nil)
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK || string(body) != "group" {
		t.Errorf("a direct call = %d %q, want the group's answer", resp.StatusCode, body)
	}
	resp, err = http.Get(base + "/api/jobs")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("the interface on the group's port = %d, want 404", resp.StatusCode)
	}
	if err := r.Close(); err != nil {
		t.Fatal(err)
	}
	if _, err := http.Get(base + "/api/jobs"); err == nil {
		t.Error("the route still answers once closed")
	}
}

func TestARouteFollowsItsAddressUntilItCloses(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	var mu sync.Mutex
	url := ""
	r := Serve(ln, func() (string, string) {
		mu.Lock()
		defer mu.Unlock()
		return url, ""
	}, nil, http.NotFoundHandler())
	moved := make(chan struct{}, 1)
	r.Follow(5*time.Millisecond, func() { moved <- struct{}{} })

	mu.Lock()
	url = "http://192.168.1.20:8423"
	mu.Unlock()
	select {
	case <-moved:
	case <-time.After(5 * time.Second):
		t.Fatal("the route never noticed its new address")
	}
	if got, _ := r.URLs(); got != "http://192.168.1.20:8423" {
		t.Errorf("URL = %q after the network changed", got)
	}
	if err := r.Close(); err != nil {
		t.Fatal(err)
	}
	mu.Lock()
	url = "http://10.0.0.9:8423"
	mu.Unlock()
	select {
	case <-moved:
		t.Error("a closed route still followed the network")
	case <-time.After(50 * time.Millisecond):
	}
}

func TestARouteAnnouncesItselfAfreshUntilItCloses(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	var started []*lan.Service
	r := Serve(ln, func() (string, string) { return "", "" }, func() *lan.Service {
		s := lan.New(lan.Config{Group: Multicast})
		started = append(started, s)
		return s
	}, http.NotFoundHandler())

	r.Reannounce()
	if len(started) != 2 || r.LAN() != started[1] {
		t.Fatalf("the route announces itself on %d services, want the second of two", len(started))
	}
	if err := r.Close(); err != nil {
		t.Fatal(err)
	}
	r.Reannounce()
	if len(started) != 2 {
		t.Error("a closed route started announcing again")
	}
}
