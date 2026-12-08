// Package direct is where an instance takes the calls of the others in its
// group straight from them, without the relay, and how it tells the network
// where that is.
package direct

import (
	"errors"
	"net"
	"net/http"
	"net/netip"
	"strconv"
	"sync"
	"time"

	"github.com/junkerderprovinz/parleyport/kit/group"
	"github.com/junkerderprovinz/parleyport/kit/lan"
)

// Port is where the desktop and phone apps take direct calls. Their interface
// answers only the app itself, so the group gets a port of its own.
const Port = 8423

// Ports are where an instance of the group may take direct calls: the port a
// server's interface listens on, and the apps' own.
var Ports = []int{8422, Port}

// Multicast is where the ArrowLoop instances on one network announce
// themselves, apart from the addresses the other apps of the family use.
var Multicast = netip.MustParseAddrPort("239.255.77.50:8752")

// yggdrasil is the range Yggdrasil numbers its nodes from. Such an address
// reaches the node from anywhere on that network, at home or away.
var yggdrasil = netip.MustParsePrefix("200::/7")

// Announce starts telling the instances on this network where this one takes
// direct calls.
func Announce() *lan.Service {
	network := lan.New(lan.Config{Group: Multicast, Ports: Ports})
	network.Start()
	return network
}

// URL is where the other instances on this network reach a listener at addr,
// "" when it listens on the loopback only or the machine has no address to
// offer.
func URL(addr net.Addr) string {
	return urlAmong(addr, localAddrs())
}

// WideURL is where instances beyond this network reach a listener at addr: its
// address on Yggdrasil, "" when the machine has none.
func WideURL(addr net.Addr) string {
	return wideAmong(addr, localAddrs())
}

func urlAmong(addr net.Addr, local []netip.Addr) string {
	return listenURL(addr, local, near)
}

func wideAmong(addr net.Addr, local []netip.Addr) string {
	return listenURL(addr, local, wide)
}

// listenURL is the address of a listener at addr, with pick choosing among
// this machine's addresses when it listens on all of them.
func listenURL(addr net.Addr, local []netip.Addr, pick func([]netip.Addr, bool) netip.Addr) string {
	tcp, ok := addr.(*net.TCPAddr)
	if !ok || tcp.IP.IsLoopback() {
		return ""
	}
	ip, ok := netip.AddrFromSlice(tcp.IP)
	if !ok {
		return ""
	}
	ip = ip.Unmap()
	switch {
	case ip.IsUnspecified():
		if ip = pick(local, ip.Is4()); !ip.IsValid() {
			return ""
		}
	case pick([]netip.Addr{ip}, false) != ip:
		return ""
	}
	return "http://" + net.JoinHostPort(ip.String(), strconv.Itoa(tcp.Port))
}

// near is the address of this machine the others on its network most likely
// reach: one on the home network, then any other IPv4 address, such as a
// VPN's, then any other, such as one on Yggdrasil.
func near(local []netip.Addr, ipv4Only bool) netip.Addr {
	var home, other, rest netip.Addr
	for _, ip := range local {
		ip = ip.Unmap()
		switch {
		case ip.IsLoopback() || ip.IsLinkLocalUnicast():
		case !ip.Is4():
			if !ipv4Only && !rest.IsValid() {
				rest = ip
			}
		case lan.PrivateIPv4(ip):
			if !home.IsValid() {
				home = ip
			}
		case !other.IsValid():
			other = ip
		}
	}
	switch {
	case home.IsValid():
		return home
	case other.IsValid():
		return other
	}
	return rest
}

// wide is this machine's address on Yggdrasil, which reaches it from anywhere
// on that network.
func wide(local []netip.Addr, ipv4Only bool) netip.Addr {
	if ipv4Only {
		return netip.Addr{}
	}
	for _, ip := range local {
		if yggdrasil.Contains(ip.Unmap()) {
			return ip.Unmap()
		}
	}
	return netip.Addr{}
}

func localAddrs() []netip.Addr {
	found, err := net.InterfaceAddrs()
	if err != nil {
		return nil
	}
	var out []netip.Addr
	for _, a := range found {
		if ipnet, ok := a.(*net.IPNet); ok {
			if ip, ok := netip.AddrFromSlice(ipnet.IP); ok {
				out = append(out, ip)
			}
		}
	}
	return out
}

// Route is an app's own way in for the group: a port on the network that
// answers direct calls and nothing else, and the announcement of it there.
type Route struct {
	server   *http.Server
	where    func() (url, wide string)
	announce func() *lan.Service
	done     chan struct{}

	mu        sync.Mutex
	url, wide string
	network   *lan.Service
}

// Open listens on every address at Port, or at a free port while another
// program holds that one, answers the direct calls h takes there and
// announces the route.
func Open(h http.Handler) (*Route, error) {
	ln, err := listen(Port)
	if err != nil {
		return nil, err
	}
	addr := ln.Addr()
	return Serve(ln, func() (string, string) { return URL(addr), WideURL(addr) }, Announce, h), nil
}

func listen(port int) (net.Listener, error) {
	if ln, err := net.Listen("tcp", ":"+strconv.Itoa(port)); err == nil {
		return ln, nil
	}
	return net.Listen("tcp", ":0")
}

// Serve answers the direct calls h takes at ln. where tells where the others
// reach it, on this network and beyond it, and is asked again while the route
// follows the network. announce starts the route's announcement on the
// network, nil where there is none. The route closes it with itself.
func Serve(ln net.Listener, where func() (url, wide string), announce func() *lan.Service, h http.Handler) *Route {
	r := &Route{server: group.ServeDirect(ln, h), where: where, announce: announce, done: make(chan struct{})}
	r.url, r.wide = where()
	if announce != nil {
		r.network = announce()
	}
	return r
}

// LAN announces the route on this network, nil where nothing does.
func (r *Route) LAN() *lan.Service {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.network
}

// Reannounce starts the announcement afresh. It joins the network only as it
// is when it starts, and stops for good when there is none to join.
func (r *Route) Reannounce() {
	if r.announce == nil {
		return
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	select {
	case <-r.done:
		return
	default:
	}
	_ = r.network.Close()
	r.network = r.announce()
}

// URLs are where the others reach the route, on this network and beyond it on
// Yggdrasil, each "" where the machine has no address to offer.
func (r *Route) URLs() (url, wide string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.url, r.wide
}

// Follow asks where the others reach the route every period until it closes,
// and calls moved once that changed: a phone or laptop changes networks, and
// an app started before the network was up has no address at first.
func (r *Route) Follow(every time.Duration, moved func()) {
	go func() {
		tick := time.NewTicker(every)
		defer tick.Stop()
		for {
			select {
			case <-r.done:
				return
			case <-tick.C:
			}
			url, wide := r.where()
			r.mu.Lock()
			// The route may have closed while the network was asked.
			select {
			case <-r.done:
				r.mu.Unlock()
				return
			default:
			}
			changed := url != r.url || wide != r.wide
			r.url, r.wide = url, wide
			r.mu.Unlock()
			if changed {
				moved()
			}
		}
	}()
}

// Close stops the route and its announcement.
func (r *Route) Close() error {
	r.mu.Lock()
	close(r.done)
	network := r.network
	r.mu.Unlock()
	err := r.server.Close()
	if network != nil {
		err = errors.Join(err, network.Close())
	}
	return err
}
