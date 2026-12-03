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

// URL is where the other instances reach a listener at addr, "" when it
// listens on the loopback only or the machine has no address to offer.
func URL(addr net.Addr) string {
	return urlAmong(addr, localAddrs())
}

func urlAmong(addr net.Addr, local []netip.Addr) string {
	tcp, ok := addr.(*net.TCPAddr)
	if !ok || tcp.IP.IsLoopback() {
		return ""
	}
	ip, ok := netip.AddrFromSlice(tcp.IP)
	if !ok {
		return ""
	}
	ip = ip.Unmap()
	if ip.IsUnspecified() {
		if ip = reachable(local, ip.Is4()); !ip.IsValid() {
			return ""
		}
	}
	return "http://" + net.JoinHostPort(ip.String(), strconv.Itoa(tcp.Port))
}

// reachable is the address of this machine the others most likely reach: one
// on Yggdrasil, which works at home and away, then one on the home network,
// then any other IPv4 address, such as a VPN's.
func reachable(local []netip.Addr, ipv4Only bool) netip.Addr {
	var home, other netip.Addr
	for _, ip := range local {
		ip = ip.Unmap()
		switch {
		case ip.IsLoopback() || ip.IsLinkLocalUnicast():
		case yggdrasil.Contains(ip):
			if !ipv4Only {
				return ip
			}
		case !ip.Is4():
		case lan.PrivateIPv4(ip):
			if !home.IsValid() {
				home = ip
			}
		case !other.IsValid():
			other = ip
		}
	}
	if home.IsValid() {
		return home
	}
	return other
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
	// URL is where the others reach the route, "" when the machine has no
	// address to offer them.
	URL string
	// LAN announces the route on this network.
	LAN    *lan.Service
	server *http.Server
}

// Open listens on every address at Port, or at a free port while another
// program holds that one, answers the direct calls h takes there and
// announces the route.
func Open(h http.Handler) (*Route, error) {
	ln, err := listen(Port)
	if err != nil {
		return nil, err
	}
	return Serve(ln, URL(ln.Addr()), Announce(), h), nil
}

func listen(port int) (net.Listener, error) {
	if ln, err := net.Listen("tcp", ":"+strconv.Itoa(port)); err == nil {
		return ln, nil
	}
	return net.Listen("tcp", ":0")
}

// Serve answers the direct calls h takes at ln, which the others reach at url.
// The route closes network with itself.
func Serve(ln net.Listener, url string, network *lan.Service, h http.Handler) *Route {
	return &Route{URL: url, LAN: network, server: group.ServeDirect(ln, h)}
}

// Close stops the route and its announcement.
func (r *Route) Close() error {
	err := r.server.Close()
	if r.LAN != nil {
		err = errors.Join(err, r.LAN.Close())
	}
	return err
}
