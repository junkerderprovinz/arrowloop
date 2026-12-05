package web

import (
	"encoding/hex"
	"errors"
	"net/http"
)

// showKey hands out the install's key for a backup. Whoever holds it opens
// the pairing, the VPN logins and the password of a copied configuration, so
// it wants a sign-in from moments ago, as the phrase does.
func (s *Server) showKey(w http.ResponseWriter, r *http.Request) {
	if s.Key == nil {
		writeError(w, http.StatusNotFound, errors.New("this server has no install key"))
		return
	}
	if !s.signedInMoments(w, r) {
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, map[string]string{"key": hex.EncodeToString(s.Key)})
}
