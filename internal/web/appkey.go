package web

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"

	"github.com/junkerderprovinz/arrowloop/internal/security"
)

// The codes a backup with a password is refused with, so the interface can
// ask for the password or say it was the wrong one.
const (
	backupLocked   = "backup-locked"
	backupPassword = "backup-password"
)

// downloadBackup hands out the configuration with the install's key in it,
// locked with the password when one is given. Whoever holds the key opens
// the pairing, the VPN logins and the password, so it wants a sign-in from
// moments ago, as the phrase does.
func (s *Server) downloadBackup(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Password string `json:"password"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, fmt.Errorf("send the password as {\"password\": \"...\"}: %w", err))
		return
	}
	if !s.signedInMoments(w, r) {
		return
	}
	doc := s.Runner.Config().Raw()
	if s.Key != nil {
		var err error
		if doc, err = security.AddBackupKey(doc, s.Key, body.Password); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(doc)
}

// restoreBackup puts a downloaded backup back, opening the key it carries
// with the password.
func (s *Server) restoreBackup(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Doc      string `json:"doc"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 5<<20)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, fmt.Errorf("send the backup as {\"doc\": \"...\", \"password\": \"...\"}: %w", err))
		return
	}
	s.restore(w, []byte(body.Doc), body.Password)
}

// restoreKey keeps the key of a phone's own backup, whose settings and jobs
// go back through their own calls.
func (s *Server) restoreKey(w http.ResponseWriter, r *http.Request) {
	var body struct {
		AppKey   json.RawMessage `json:"appKey"`
		Password string          `json:"password"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&body); err != nil || body.AppKey == nil {
		writeError(w, http.StatusBadRequest, errors.New(`send the key as {"appKey": {...}, "password": "..."}`))
		return
	}
	doc, err := json.Marshal(map[string]json.RawMessage{"appKey": body.AppKey})
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	_, key, err := security.TakeBackupKey(doc, body.Password)
	if err != nil {
		refuseBackup(w, err)
		return
	}
	if err := s.keepKey(key); err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{})
}

// restore checks the backup's key before anything is replaced, so a wrong
// password leaves the setup as it was.
func (s *Server) restore(w http.ResponseWriter, doc []byte, password string) {
	doc, key, err := security.TakeBackupKey(doc, password)
	if err != nil {
		refuseBackup(w, err)
		return
	}
	s.saving.Lock()
	defer s.saving.Unlock()
	s.backUpFirst()
	next, err := s.Runner.Config().Replace(doc)
	if err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	s.Runner.Reload(next)
	if err := s.keepKey(key); err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"jobs": len(next.Jobs)})
}

// keepKey stages a key other than the one in use for the next start. The
// running engine keeps its own: the sign-in, the pairing and the VPN hold it.
func (s *Server) keepKey(key []byte) error {
	if key == nil || bytes.Equal(key, s.Key) {
		return nil
	}
	if err := security.StageKey(s.Runner.Config().Dir(), key); err != nil {
		return fmt.Errorf("keep the key of the backup: %w", err)
	}
	s.logf("kept the key of the restored backup for the next start")
	return nil
}

func refuseBackup(w http.ResponseWriter, err error) {
	body := map[string]string{"error": err.Error()}
	switch {
	case errors.Is(err, security.ErrBackupLocked):
		body["code"] = backupLocked
	case errors.Is(err, security.ErrBackupPassword):
		body["code"] = backupPassword
	}
	writeJSON(w, http.StatusBadRequest, body)
}
