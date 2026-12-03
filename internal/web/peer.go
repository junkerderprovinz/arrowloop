package web

import (
	"net/http"

	"github.com/junkerderprovinz/arrowloop/internal/peerfs"
	"github.com/junkerderprovinz/arrowloop/internal/shares"
)

// sharedFolders answers the other instances of the group for the folders the
// settings share, as they stand at each call.
func (s *Server) sharedFolders() *shares.Server {
	s.sharedOnce.Do(func() {
		s.shared = shares.New(func() []shares.Share { return s.Runner.Config().Shares })
	})
	return s.shared
}

func (s *Server) peerCall(w http.ResponseWriter, r *http.Request) {
	s.sharedFolders().Handler().ServeHTTP(w, r)
}

// instanceShares lists the folders another instance of the group shares, for
// the form of a paired-device target.
func (s *Server) instanceShares(w http.ResponseWriter, r *http.Request) {
	s.toInstance(w, r, shares.CallPath+"shares")
}

// Peer is the group this instance is in, as the paired-device backend reaches
// the other instances through it, or nil outside one.
func (s *Server) Peer() peerfs.Peer {
	if g := s.joined(); g != nil {
		return g
	}
	return nil
}
